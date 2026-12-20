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
async function device(relay:Relay,chat?:{id:string;anchor:string}){
  vi.resetModules();
  vi.stubGlobal('indexedDB',new IDBFactory());
  const {deviceThreads}=await import('../returnPoint');
  const status=vi.fn();
  const journal=deviceThreads('owner','Sample Bakery',{relay,status,chat});
  const first=await journal.read([base]);
  return {journal,status,first};
}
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
  for(const row of [{...base,owner_id:'other'},{...base,customer:'elsewhere'},{...base,revision:4},
    {...base,plan:{...base.plan,deletedOn:'2026-12-19'}},{...base,plan:{...base.plan,kind:'work' as const}}]){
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
