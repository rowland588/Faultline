import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
import {beforeEach,it,expect,vi} from 'vitest';
import {emptyPlan,type Stream} from '../tracker';
import type {WorkspaceSession} from '../WorkspaceLuna';

beforeEach(()=>{vi.stubGlobal('indexedDB',new IDBFactory());vi.resetModules();});
const make=()=>import('../returnPoint').then(m=>m.deviceThreads('owner','Sample Bakery'));
const base:Stream={id:'tree',owner_id:'owner',customer:'sample bakery',title:'Waste',revision:3,
  plan:{...emptyPlan(),kind:'tree',objective:true,conditions:[{id:'packing',text:'Trace waste'}]}};
const thread=():WorkspaceSession=>({objective:'tree',node:'packing',history:['You · Give me the board','Luna · Ready to review'],
  draft:{input:'Keep both shifts',top:73,follow:false},item:{owner:'owner',customer:base.customer,base,dirty:true,title:base.title,
    materialDraft:true,plan:{...base.plan,materials:[{id:'draft',title:'Huddle',pages:[{heading:'Test',body:'Both shifts',question:'',answer:''}]}]}}});
it('reopens separate threads a day later, keeping proposal, reading position and text but no approvals',async()=>{
  const first=await make(),active=thread();
  await first.write({draft:{input:'Unrelated question'},history:[]});
  const start=Date.now();
  const clock=vi.spyOn(Date,'now').mockReturnValue(start+500);
  try{
    await first.write({...active,choice:{kind:'tree',ids:['tree']},proposal:'do not replay',request:'prior instruction'});
    clock.mockReturnValue(start+86400000);
    const saved=await (await make()).read([base]);
    expect(saved).toHaveLength(2);
    expect(saved[0].session).toEqual(active);
    expect(saved[1].session.draft.input).toBe('Unrelated question');
    expect(base.plan.materials).toBeUndefined();
  }finally{clock.mockRestore();}
});
it('checks current ownership, customer, deletion and objective eligibility before displaying work',async()=>{
  await (await make()).write(thread());
  const {deviceThreads}=await import('../returnPoint');
  for(const [user,name] of [['owner','Elsewhere'],['other','Sample Bakery'],['','Sample Bakery']])
    expect(await deviceThreads(user,name).read([base])).toHaveLength(0);
  for(const row of [{...base,owner_id:'someone'},{...base,customer:'other'},{...base,plan:{...base.plan,deletedOn:'today'}},
    {...base,plan:{...base.plan,objective:false}}])expect(await (await make()).read([row])).toHaveLength(0);
  expect(await (await make()).read([])).toHaveLength(0);
});
it('resumes an embedded objective on the same private workstream while the tree is live',async()=>{
  const work:Stream={...base,plan:{...base.plan,kind:'work',supports:'another/branch',
    actions:[{id:'private',what:'Review figures',who:'Consultant',due:'2026-12-21',done:false}],
    steps:[{id:'weigh',what:'Weigh the waste',condition:'packing'}],evidenceLinks:{weigh:['file']}}};
  const session:WorkspaceSession={objective:work.id,node:'weigh',history:['You · What should we check?'],
    draft:{input:'Keep the units'},item:{owner:work.owner_id,customer:work.customer,base:work,
      title:work.title,plan:work.plan,dirty:false}};
  await (await make()).write(session);
  const journal=await make();
  expect((await journal.read([work]))[0].session).toEqual(session);
  for(const plan of [{...work.plan,objective:false},{...work.plan,removedTree:{at:'today'}},
    {...work.plan,conditions:[],steps:[]},{...work.plan,collection:{type:'studio' as const,title:'Notes',entries:[]}}])
    expect(await journal.read([{...work,plan}])).toEqual([]);
  expect((await journal.read([work]))[0].session).toEqual(session);
});
it('does not silently rebase a proposal onto a newer edition',async()=>{
  await (await make()).write(thread());
  const newer={...base,revision:4,title:'Different'};
  const [result]=await (await make()).read([newer]);
  expect(result.stale).toBe(true);
  expect(result.session.item?.base?.revision).toBe(3);
  expect(result.session.item?.plan.materials?.[0].title).toBe('Huddle');
  expect(newer.plan.materials).toBeUndefined();
});
it('serialises fast typing and refuses an older tab overwriting the latest text',async()=>{
  const a=await make(),b=await make();
  await a.write(thread());
  const [earlier]=await b.read([base]);
  const text=thread();
  const writes=['s','se','sec','second'].map(input=>{text.draft.input=input;return a.write(text);});
  await Promise.all(writes);
  await expect(b.write(earlier.session)).rejects.toThrow('Another tab');
  const [last]=await (await make()).read([base]);
  expect(last.session.draft.input).toBe('second');
});

import type {Relay,Snapshot} from '../returnCloud';
function server(){
  const rows=new Map<string,Snapshot>();
  let offline=false;
  const relay:Relay={
    read:async()=>{if(offline)throw Error();return [...rows.values()];},
    put:async(thread,token,body,prior)=>{
      if(offline)throw Error();
      if(rows.get(thread)?.token!==prior)return;
      const updated_at=new Date().toISOString();
      rows.set(thread,{thread,token,payload:JSON.parse(JSON.stringify(body)),updated_at});
      return updated_at;
    }
  };
  return {rows,relay,setOffline:(value:boolean)=>{offline=value;}};
}
async function device(relay:Relay,chat?:{id:string;anchor:string},records:Stream[]=[base]){
  vi.resetModules();
  vi.stubGlobal('indexedDB',new IDBFactory());
  const {deviceThreads}=await import('../returnPoint');
  const status=vi.fn();
  const journal=deviceThreads('owner','Sample Bakery',{relay,status,chat});
  const first=await journal.read(records);
  return {journal,status,first};
}
const separateTree=():WorkspaceSession=>({
  objective:base.id,node:'packing',draft:{input:'Keep both shifts'},history:['You · Draft a separate tree for handover'],
  item:{owner:base.owner_id,customer:base.customer,title:'Handover',dirty:true,
    fromObjective:{id:base.id,revision:base.revision},plan:{...emptyPlan(),kind:'tree',outcome:'Make shift decisions visible',
      conditions:[{id:'decision',text:'The next shift can see the decision'}]}}
});
it('restores a separate new tree inside its objective on another device without an edit base',async()=>{
  const {relay,rows}=server();
  const phone=await device(relay);
  const original=structuredClone(base),draft=separateTree();
  await phone.journal.write(draft);
  await phone.journal.flush();
  expect([...rows.keys()]).toEqual([base.id]);
  const payload=rows.get(base.id)!.payload;
  expect(payload).toEqual({objective:base.id,node:draft.node,draft:draft.draft,history:draft.history,proposal:draft.item});
  expect(payload).not.toHaveProperty('base');
  const laptop=await device(relay);
  expect(laptop.first).toHaveLength(1);
  const [restored]=laptop.first;
  expect(restored.stale).toBe(false);
  expect(restored.session).toEqual(draft);
  expect(restored.session.item?.base).toBeUndefined();
  expect(base).toEqual(original);
});
it('only restores a separate tree for the original live objective and exact version',async()=>{
  const journal=await make();
  await journal.write(separateTree());
  for(const row of [{...base,id:'another'},{...base,revision:4},{...base,owner_id:'other'},{...base,customer:'other'},
    {...base,plan:{...base.plan,objective:false}},{...base,plan:{...base.plan,deletedOn:'today'}},
    {...base,plan:{...base.plan,removedTree:{at:'today'}}}]){
    expect(await journal.read([row])).toEqual([]);
  }
  expect(await journal.read([])).toEqual([]);
  const embedded:Stream={...base,plan:{...base.plan,kind:'work'}};
  expect((await journal.read([embedded]))[0].session).toEqual(separateTree());
});
const sourceTrees:Stream[]=[{...base,id:'oven',title:'Oven',revision:4},{...base,id:'line',title:'Line',revision:6}];
const combinedTree=(inObjective:boolean):WorkspaceSession=>{
  const {item,history,draft}=separateTree();
  return {history,draft,objective:inObjective?base.id:undefined,item:{...item!,
    fromObjective:inObjective?item!.fromObjective:undefined,mergeSources:sourceTrees.map(({id,revision})=>({id,revision}))}};
};
it.each([false,true])('restores a combined draft only with both live source editions (objective %s)',async inObjective=>{
  const journal=await make(),session=combinedTree(inObjective);
  await journal.write(session);
  const reopened=await make();
  for(const original of sourceTrees){
    const rest=[base,...sourceTrees.filter(row=>row!==original)];
    expect(await reopened.read(rest)).toEqual([]);
    for(const change of [{revision:original.revision+1},{owner_id:'someone'},{customer:'other'},
      {plan:{...original.plan,deletedOn:'today'}},{plan:{...original.plan,removedTree:{at:'today'}}}]){
      expect(await reopened.read([...rest,{...original,...change}])).toEqual([]);
    }
  }
  const [restored]=await reopened.read([base,...sourceTrees]);
  expect(restored.session).toEqual(session);
  expect(restored.session.item?.base).toBeUndefined();
});
it('hands the whole linked proposal to another device only while all three trees are available',async()=>{
  const {relay}=server(),session=combinedTree(true);
  const rows=[base,...sourceTrees];
  session.item!.mergeSources=rows.map(({id,revision})=>({id,revision}));
  session.item!.mergeMap={id:'strategy',revision:3};
  const phone=await device(relay,undefined,rows);
  await phone.journal.write(session);
  await phone.journal.flush();
  const laptop=await device(relay,undefined,rows.slice(0,2));
  expect(laptop.first).toEqual([]);
  expect((await laptop.journal.read(rows))[0].session).toEqual(session);
  expect(await laptop.journal.read(rows.map(r=>r.id===rows[2].id?{...r,revision:r.revision+1}:r))).toEqual([]);
});
it('rechecks combined tree sources on a second device and refuses a substituted edit base',async()=>{
  const {relay,rows}=server(),session=combinedTree(false);
  const phone=await device(relay,undefined,sourceTrees);
  await phone.journal.write(session);
  await phone.journal.flush();
  const laptop=await device(relay,undefined,sourceTrees.slice(1));
  expect(laptop.first).toEqual([]);
  expect((await laptop.journal.read(sourceTrees))[0].session).toEqual(session);
  const snapshot=rows.get('general')!;
  const payload=snapshot.payload as Record<string,unknown>;
  const [source]=session.item!.mergeSources!;
  for(const mergeSources of [null,[source],[source,source]]){
    snapshot.payload={...payload,proposal:{...session.item,mergeSources}};
    expect((await device(relay,undefined,sourceTrees)).first).toEqual([]);
  }
  snapshot.payload={...payload,base:source};
  expect((await device(relay,undefined,sourceTrees)).first).toEqual([]);
});
it('rejects mixed edit targets, saved proposals, collections and wrong objective identities',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  const draft=separateTree(),item=draft.item!;
  const invalid=[{...item,base},{...item,dirty:false},{...item,owner:'other'},{...item,customer:'other'},
    {...item,fromObjective:{id:'other',revision:3}},{...item,fromObjective:{id:base.id,revision:0}},
    {...item,plan:{...item.plan,kind:'work' as const}},
    {...item,plan:{...item.plan,collection:{type:'studio' as const,title:'Other',entries:[]}}}];
  for(const proposal of invalid)await journal.write({...draft,item:proposal});
  await journal.write({...draft,objective:undefined});
  expect(await journal.read([base])).toEqual([]);
  await journal.write(draft);
  await journal.flush();
  const snapshot=rows.get(base.id)!;
  const payload=snapshot.payload as Record<string,unknown>;
  for(const proposal of invalid){
    snapshot.payload={...payload,proposal};
    expect((await device(relay)).first).toEqual([]);
  }
  snapshot.payload={...payload,base:{id:base.id,revision:base.revision}};
  expect((await device(relay)).first).toEqual([]);
});
const request='Turn that into a whiteboard for branch 1.1.';
const board=():WorkspaceSession=>({
  history:['You · Line A, waste in kg','You · '+request,'Luna · Which Lever Tree?'],draft:{input:''},
  choice:{kind:'Lever Tree',ids:[base.id],edit:{board:true,request,versions:{[base.id]:base.revision}}}
});
it('restores a board question across devices without replaying a request or adding new trees',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  const session=board();
  await journal.write({...session,opening:{text:request,spoken:true,accept:vi.fn()}});
  await journal.flush();
  const payload=rows.get('general')!.payload;
  expect(payload).toEqual({history:session.history,draft:session.draft,boardChoice:{turn:1,versions:{tree:3}}});
  const laptop=await device(relay);
  expect(laptop.first[0].session).toEqual(session);
  const [saved]=await laptop.journal.read([base,{...base,id:'another'}]);
  expect(saved.session.choice).toEqual(session.choice);
  const followUp:WorkspaceSession={
    history:[...session.history,'You · '+base.title,'Luna · Which other measures?'],
    draft:{input:'Downtime',pendingBoard:{start:0,end:5,scope:JSON.stringify(['owner',base.customer,null,null,null]),
      target:base.id,revision:base.revision,node:'packing'}}
  };
  await laptop.journal.write(followUp);
  await laptop.journal.flush();
  expect((await device(relay)).first[0].session).toEqual(followUp);
});
const revise='Revise the saved whiteboard on branch 1 of the Waste Lever Tree. Change Mixing to Blending.';
const savedTree:Stream={...base,plan:{...base.plan,outcome:'Reduce waste',materials:['Morning','Evening'].map(title=>({
  id:title.toLowerCase(),title,origin:{node:'packing',subject:'Trace waste',title:'Waste / 1',at:'2026-12-20',revision:3,links:0},
  pages:[{heading:title,body:'Record the loss.',question:'',answer:'Private key',board:{lines:['Mixing'],kpis:['Waste (kg)']}}]
}))}};
const savedChoice=():WorkspaceSession=>({
  history:['You · '+revise,'Luna · Which whiteboard?'],draft:{input:''},
  choice:{kind:'whiteboard',ids:[base.id],edit:{board:true,request:revise,versions:{[base.id]:base.revision}}}
});
const boardChat={id:'chat-1',turn:'turn-1'};
const boardRef={tree:savedTree.id,revision:savedTree.revision,node:'packing',material:'evening'};
const savedSession=():WorkspaceSession=>({
  boardChat,boardRef,draft:{input:''},history:['You · Save it','Luna · Saved the board.'],
  item:{base:savedTree,owner:base.owner_id,customer:base.customer,title:base.title,plan:savedTree.plan,dirty:false}
});
it('resumes the exact saved board from the original chat a day later on another device',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  const saved=savedSession();
  await journal.write({...saved,opening:{text:'Revise that board',spoken:true,accept:vi.fn()}});
  await journal.flush();
  expect(rows.get('general')!.payload).toEqual({boardChat,boardRef,history:saved.history,draft:saved.draft,
    base:{id:savedTree.id,revision:savedTree.revision}});
  const clock=vi.spyOn(Date,'now').mockReturnValue(Date.now()+86400000);
  try{
    const laptop=await device(relay,undefined,[savedTree]);
    expect(laptop.first[0].session).toEqual(saved);
    const [later]=await laptop.journal.read([{...savedTree,revision:4}]);
    expect(later.stale).toBe(true);
    expect(later.session.boardRef).toBeUndefined();
    expect(later.session.history).toEqual(saved.history);
  }finally{clock.mockRestore();}
});
it('preserves another chat’s board across a second tree and device without transferring its conversation',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  const second={...savedTree,id:'tree-2',title:'Output'};
  const chatB={id:'chat-2',turn:'turn-2'},refB={...boardRef,tree:second.id};
  const sessionB:WorkspaceSession={boardChat:chatB,boardRef:refB,draft:{input:''},history:['You · Review output'],
    item:{...savedSession().item!,base:second,title:second.title}};
  await journal.write({...savedSession(),history:['You · Private history of chat A']});
  await journal.flush();
  await journal.write({boardChat:chatB,history:[],draft:{input:'Draw the output board'}});
  await journal.write(sessionB);
  await journal.flush();
  expect(rows.size).toBe(1);
  expect(rows.get('general')!.payload).toEqual({boardChat:chatB,boardRef:refB,history:sessionB.history,
    draft:sessionB.draft,base:{id:second.id,revision:3},previousBoards:[{boardChat,boardRef}]});
  const laptop=await device(relay,undefined,[savedTree,second]);
  expect(laptop.first[0].session).toEqual(sessionB);
  expect(laptop.first[0].previousBoards).toEqual([{boardChat,boardRef}]);
  const [missing]=await laptop.journal.read([savedTree]);
  expect(missing.previousBoards).toEqual([{boardChat,boardRef}]);
  expect(missing.session).toEqual({draft:{input:''},history:[]});
  for(const old of [{...savedTree,revision:4},{...savedTree,owner_id:'other'},{...savedTree,customer:'other'},
    {...savedTree,plan:{...savedTree.plan,conditions:[{id:'packing',text:'Changed step'}]}}]){
    expect((await laptop.journal.read([old,second]))[0].previousBoards).toBeUndefined();
  }
  await laptop.journal.write({...savedSession(),boardChat:{...boardChat,turn:'new-turn'}});
  await laptop.journal.flush();
  const next=await device(relay,undefined,[savedTree,second]);
  expect(next.first[0].previousBoards).toEqual([{boardChat:chatB,boardRef:refB}]);
});
it('filters malformed or duplicate board references and excludes objective conversations',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  await journal.write(savedSession());
  await journal.write({...savedSession(),objective:base.id,node:'packing'});
  await journal.flush();
  const earlier={boardChat:{id:'chat-2',turn:'first'},boardRef};
  const previousBoards=[null,{},earlier,{...earlier,boardChat:{id:'chat-2',turn:'older'}},
    {boardChat:{...boardChat,turn:'older'},boardRef},{boardChat:{id:'chat-3',turn:''},boardRef}];
  for(const row of rows.values())Object.assign(row.payload as object,{previousBoards});
  const {first}=await device(relay,undefined,[savedTree]);
  expect(first).toHaveLength(2);
  expect(first.find(r=>!r.session.objective)!.previousBoards).toEqual([earlier]);
  expect(first.find(r=>r.session.objective)!.previousBoards).toBeUndefined();
});
it('keeps the originating chat through a pending board choice and an unsaved draft',async()=>{
  const {relay}=server();
  const {journal}=await device(relay);
  const pending={...savedChoice(),boardChat};
  await journal.write(pending);
  await journal.flush();
  const laptop=await device(relay,undefined,[savedTree]);
  expect(laptop.first[0].session).toEqual(pending);
  const draft={...savedSession(),boardRef:undefined,item:{...savedSession().item!,dirty:true,materialDraft:true}};
  await laptop.journal.write(draft);
  await laptop.journal.flush();
  expect((await device(relay,undefined,[savedTree])).first[0].session).toEqual(draft);
});
it('does not retarget a board to another record, edition, objective branch or material',async()=>{
  const journal=await make();
  const saved=savedSession();
  for(const ref of [{...boardRef,tree:'other'},{...boardRef,revision:2},{...boardRef,node:'other'},
    {...boardRef,material:'missing'}]){
    await journal.write({...saved,boardRef:ref});
    const [result]=await journal.read([savedTree,{...savedTree,id:'other'}]);
    expect(result.session.boardRef).toBeUndefined();
  }
  const objective=async()=>{
    const entry=(await journal.read([savedTree])).find(r=>r.session.objective===base.id);
    expect(entry).toBeDefined();
    return entry!.session;
  };
  await journal.write({...saved,objective:base.id,node:'packing'});
  expect((await objective()).boardRef).toEqual(boardRef);
  await journal.write({...saved,objective:base.id,node:'purpose'});
  expect((await objective()).boardRef).toBeUndefined();
});
it('ignores malformed board pointers from the relay without losing the conversation',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  await journal.write(savedSession());
  await journal.flush();
  const payload=rows.get('general')!.payload as Record<string,unknown>;
  for(const [ref,chat] of [[{...boardRef,revision:'3'},{...boardChat,turn:''}],
    [{...boardRef,send:true},{...boardChat,id:42}],[null,{...boardChat,approval:true}]]){
    payload.boardRef=ref;
    payload.boardChat=chat;
    const [result]=(await device(relay,undefined,[savedTree])).first;
    expect(result.session.boardRef).toBeUndefined();
    expect(result.session.boardChat).toBeUndefined();
    expect(result.session.history).toEqual(savedSession().history);
  }
});
it('never transfers work pointers through the chat typing journal',async()=>{
  const {relay,rows}=server(),chat={id:'chat-1:turn-1',anchor:'turn-1'};
  const {journal}=await device(relay,chat);
  const typing={history:[],draft:{input:'Keep typing'}};
  await journal.write({...typing,boardChat,boardRef});
  await journal.flush();
  const payload=rows.get(chat.id)!.payload as Record<string,unknown>;
  expect(payload).toEqual({...typing,anchor:chat.anchor});
  Object.assign(payload,{boardChat,boardRef});
  expect((await device(relay,chat)).first[0].session).toEqual(typing);
});
it('rebuilds a saved whiteboard choice from the authorised tree on another device',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  const session=savedChoice();
  await journal.write({...session,opening:{text:revise,spoken:true,accept:vi.fn()}});
  await journal.flush();
  expect(rows.get('general')!.payload).toEqual({
    history:session.history,draft:session.draft,boardChoice:{turn:0,versions:{tree:3}}
  });
  const laptop=await device(relay);
  const [result]=await laptop.journal.read([savedTree,{...savedTree,id:'other',owner_id:'other'},
    {...savedTree,id:'different',customer:'different'}]);
  expect(result.session).toEqual(session);
});
it('retains unsent words when the original saved board choice becomes stale or ambiguous',async()=>{
  const journal=await make();
  await journal.write(savedChoice());
  const duplicate={...savedTree,id:'new-tree'};
  for(const rows of [[{...savedTree,revision:4}],[{...savedTree,owner_id:'other'}],[{...savedTree,customer:'other'}],
    [duplicate],[savedTree,duplicate],[base],[]]){
    const [result]=await journal.read(rows);
    expect(result.session.choice).toBeUndefined();
    expect(result.session.draft.input).toBe(revise);
    expect(result.session.history).toEqual(savedChoice().history);
  }
  await journal.write({...savedChoice(),draft:{input:'Evening'}});
  expect((await journal.read([]))[0].session.draft.input).toBe('Evening');
});
it('restores a saved whiteboard choice only on the original objective branch',async()=>{
  const journal=await make();
  const session={...savedChoice(),objective:base.id,node:'packing',
    item:{base:savedTree,owner:base.owner_id,customer:base.customer,title:base.title,plan:savedTree.plan,dirty:false}};
  await journal.write(session);
  expect((await journal.read([savedTree]))[0].session).toEqual(session);
  await journal.write({...session,node:'purpose'});
  const [different]=await journal.read([savedTree]);
  expect(different.session.choice).toBeUndefined();
  expect(different.session.draft.input).toBe(revise);
});
it('keeps the brief and unsent answer when the offered tree is no longer eligible',async()=>{
  const journal=await make();
  await journal.write(board());
  const embedded:Stream={...base,plan:{...base.plan,kind:'work',objective:true}};
  expect((await journal.read([embedded]))[0].session).toEqual(board());
  for(const row of [{...base,owner_id:'other'},{...base,customer:'elsewhere'},{...base,revision:4},
    {...base,plan:{...base.plan,deletedOn:'2026-12-19'}},
    {...embedded,plan:{...embedded.plan,objective:undefined}},
    {...embedded,plan:{...embedded.plan,removedTree:{at:'2026-12-19'}}}]){
    const [saved]=await journal.read([row]);
    expect(saved.session.choice).toBeUndefined();
    expect(saved.session.draft.input).toBe(request);
  }
  await journal.write({...board(),draft:{input:'Keep this text'}});
  const [missing]=await journal.read([]);
  expect(missing.session.draft.input).toBe('Keep this text');
  expect(missing.session.history).toEqual(board().history);
});
it('does not restore a choice pointing at an approval instead of a board request',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  await journal.write(board());
  await journal.flush();
  const payload=rows.get('general')!.payload as {history:string[]};
  payload.history[1]='You · Save it';
  expect((await device(relay)).first[0].session.choice).toBeUndefined();
});
it('hands off an unapproved proposal across separate databases and refuses a stale write',async()=>{
  const {relay,rows}=server();
  const phone=await device(relay);
  await phone.journal.write({...thread(),request:'never execute',choice:{kind:'tree',ids:['tree']}});
  await phone.journal.flush();
  expect(phone.status).toHaveBeenLastCalledWith('synced');
  expect(JSON.stringify([...rows.values()])).not.toContain('never execute');
  const office=await device(relay);
  expect(office.first[0].session).toEqual(thread());
  const edit=async(j:typeof phone.journal,input:string)=>{
    await j.write({...thread(),draft:{input}});await j.flush();
  };
  await edit(office.journal,'Laptop edit');
  await edit(phone.journal,'Phone edit');
  expect(phone.status).toHaveBeenLastCalledWith('conflict');
  const [choice]=phone.journal.choices();
  expect(choice.otherText).toBe('Laptop edit');
  expect((await phone.journal.read([base]))[0].session.draft.input).toBe('Phone edit');
  expect(await phone.journal.choose(choice.id,false)).toBe('Phone edit');
  await phone.journal.flush();
  expect((await office.journal.read([base]))[0].session.draft.input).toBe('Phone edit');
  await edit(phone.journal,'Newer edit');
  await edit(office.journal,'Second conflict');
  expect(await office.journal.choose(choice.id,true)).toBe('Newer edit');
  expect(office.journal.choices()).toHaveLength(0);
  expect(rows.size).toBe(1);
});
it('ignores an old relay response after another tab acknowledges a newer edit to that thread',async()=>{
  const {relay,setOffline}=server();
  const {journal}=await device(relay);
  await journal.write(thread());
  await journal.flush();
  // Both tabs share IndexedDB. Hold the first tab's copy of the old snapshot
  // while the second tab types and receives confirmation from the server.
  let started!:()=>void,release!:()=>void;
  const reading=new Promise<void>(resolve=>{started=resolve;});
  const paused=new Promise<void>(resolve=>{release=resolve;});
  const {deviceThreads}=await import('../returnPoint');
  const first=deviceThreads('owner','Sample Bakery',{status:vi.fn(),relay:{...relay,read:async()=>{
    const earlier=await relay.read();
    started();await paused;
    return earlier;
  }}});
  const pending=first.read([base]);
  await reading;
  const next={...thread(),draft:{input:'Add the response deadline'}};
  await journal.write(next);
  await journal.flush();
  expect((await relay.read())[0].payload).toMatchObject({draft:next.draft});
  release();
  expect((await pending)[0].session).toEqual(next);
  setOffline(true);
  expect((await journal.read([base]))[0].session).toEqual(next);
});
it('keeps offline changes through a restart and recovers a lost upload acknowledgement',async()=>{
  const {relay,setOffline,rows}=server();
  const {journal,status}=await device(relay);
  setOffline(true);
  await journal.write(thread());await journal.flush();
  expect(status).toHaveBeenLastCalledWith('local');
  expect(rows.size).toBe(0);
  setOffline(false);
  const {deviceThreads}=await import('../returnPoint');
  const restarted=deviceThreads('owner','Sample Bakery',{relay:{...relay,put:async(...args)=>{
    await relay.put(...args);return undefined;
  }},status});
  expect((await restarted.read([base]))[0].session).toEqual(thread());
  await restarted.flush();
  expect(status).toHaveBeenLastCalledWith('synced');
  expect((await device(relay)).first[0].session).toEqual(thread());
});
it('recovers typed words only on the matching walk and clears them on both devices',async()=>{
  const {relay}=server(),chat={id:'walk:entry',anchor:'folder,topic,entry'};
  const phone=await device(relay,chat);
  await phone.journal.write({history:[],draft:{input:'Where is the loss?'}});await phone.journal.flush();
  expect((await device(relay,{...chat,anchor:'different'})).first).toEqual([]);
  expect((await device(relay,{...chat,id:'walk:later'})).first).toEqual([]);
  const laptop=await device(relay,chat);
  expect(laptop.first[0].session.draft.input).toBe('Where is the loss?');
  await laptop.journal.write({history:[],draft:{input:''}});await laptop.journal.flush();
  expect(await phone.journal.read([])).toEqual([]);
});


it('offers the last edited objective first after switching rapidly across three drafts',async()=>{
  const {relay,rows}=server();
  const {journal}=await device(relay);
  const second={...base,id:'tree2',title:'Engineering'};
  await journal.write(thread());
  await journal.write({...thread(),objective:second.id,item:{...thread().item!,base:second,title:second.title}});
  await journal.write({history:[],draft:{input:'Other work'}});
  await journal.write({...thread(),draft:{input:'Tomorrow'}});
  await journal.flush();
  expect([...rows.keys()]).toEqual(['tree2','general','tree']);
  let time=Date.now();
  for(const row of rows.values())row.updated_at=new Date(++time).toISOString();
  const laptop=await device(relay);
  const saved=await laptop.journal.read([base,second]);
  expect(saved.map(entry=>entry.session.draft.input)).toEqual(['Tomorrow','Other work','Keep both shifts']);
});
