import {comparison,pairPointer,type PairContext} from '../treePair';
import {describe,expect,it} from 'vitest';
import {changedConnection,treeJoin,correctConnection,pendingConnection,reviewedConnection} from '../treeJoin';
import type {Plan,Stream} from '../tracker';

const row=(id:string,title:string,plan:Partial<Plan>={}):Stream=>({
  owner_id:'me',customer:'site',revision:3,id,title,
  plan:{kind:'tree',status:'Active',outcome:'Goal',conditions:[{id:'c'+id,text:'Condition'}],
    steps:[{id:'s'+id,condition:'c'+id,what:'Step'}],next:'',note:'Private text',review:'',dashboard:'',actions:[],history:[],...plan}
});
const a=row('a','Shift basics'),b=row('b','Quality');
const rows=[a,b,row('c','Health and Safety')];
const join=(words:string,items=rows)=>treeJoin(items,'me','Site',words);
const goals={parent:'a',branch:'purpose',child:'b',focus:'purpose'};
describe('Propose a strategy map connection',()=>{
  it.each([
    'Join the Shift basics and Quality Lever Trees.',
    'Luna, could you connect the Shift basics Lever Tree with Quality?',
    'Link the Quality Lever Tree under the Shift basics Lever Tree.',
    'Join Lever Trees “Shift basics” and “Quality”.'
  ])('prefills goals without writing for %s',words=>{
    const before=structuredClone(rows);
    const proposal=join(words);
    expect(proposal?.edge).toEqual(goals);
    expect(JSON.stringify(proposal)).not.toMatch(/Private text|saved/i);
    expect(rows).toEqual(before);
  });
  it('resolves numbered branches and complete titles containing and',()=>{
    expect(join('Connect Shift basics Lever Tree branch 1 to Quality Lever Tree')?.edge).toEqual({...goals,branch:'ca'});
    expect(join('Link Quality to branch 1.1 of the Shift basics Lever Tree')?.edge).toEqual({...goals,branch:'sa'});
    expect(join('Connect branch 1 of Shift basics Lever Tree to step 1.1 of Quality Lever Tree')?.edge).toEqual({...goals,branch:'ca',focus:'sb'});
    expect(join('Join Shift basics and Health and Safety Lever Trees')?.edge).toEqual({...goals,child:'c'});
  });
  it('requires unique available endpoints for this customer and owner',()=>{
    const words='Link Shift basics Lever Tree to Quality Lever Tree';
    for(const other of [{...b,owner_id:'you'},{...b,customer:'elsewhere'},row('b','Quality',{deletedOn:'today'}),
      row('b','Quality',{kind:'work',outcome:'',conditions:[]}),row('b','Quality',{outcome:''}),
      row('b','Quality',{collection:{type:'presentation',title:'Presentation',entries:[]}})]){
      expect(join(words,[a,other])?.edge).toBeUndefined();
    }
    expect(join(words,[a,b,{...b,id:'private',owner_id:'you'}])?.edge).toEqual(goals);
    expect(join(words,[a,b,{...b,id:'other'}])?.edge).toBeUndefined();
    expect(treeJoin(rows,'','Site',words)?.edge).toBeUndefined();
    expect(treeJoin(rows,'me','',words)?.edge).toBeUndefined();
    expect(join('Join Shift basics and Shift basics Lever Trees')?.edge).toBeUndefined();
    expect(join('Link branch 2 of Shift basics Lever Tree to Quality')?.edge).toBeUndefined();
  });
  it('rejects duplicates and loops using the existing map',()=>{
    for(const link of [goals,{...goals,parent:'b',child:'a'}]){
      const cfg={links:[link]};
      expect(treeJoin(rows,'me','Site','Join Shift basics and Quality Lever Trees',cfg)?.edge).toBeUndefined();
      expect(cfg.links).toEqual([link]);
    }
  });
  it('clarifies merge requests and leaves unrelated actions alone',()=>{
    const answer=join('Merge Shift basics and Quality Lever Trees');
    expect(answer?.message).toMatch(/one draft/);
    expect(answer?.edge).toBeUndefined();
    expect(join('Join these two Lever Trees')?.message).toMatch(/full names/);
    for(const q of ['Do not connect the trees','Link a file to Quality','Link a file to the Quality Lever Tree',
      'Link inspection evidence to the Quality Lever Tree','Connect the findings to Shift basics Lever Tree',
      'Link Quality Lever Tree to a file','Link Shift basics Lever Tree to a dashboard','Join the morning meeting','Connect to Microsoft','How do I link two trees?'])
      expect(join(q)).toBeUndefined();
  });
});

describe('Combining saved tree outlines into a separate proposal',()=>{
  it.each(['Merge Shift basics and Quality Lever Trees','Combine the Shift basics Lever Tree with the Quality Lever Tree into one new tree.',
    'Merge the two Lever Trees Shift basics and Quality into a single draft.'])('separates source checks from the authoring brief for %s',words=>{
    const first=row('internal-id','Shift basics',{kind:'work',outcome:'Protect flow',next:'PRIVATE next',
      actions:[{id:'todo',what:'PRIVATE task',who:'PRIVATE assignee',due:'',done:false}]});
    const second=row('other-id','Quality',{outcome:'Keep quality high',discussion:['PRIVATE discussion']});
    const items=[first,second,...rows.slice(2)];
    const before=structuredClone(items);
    const result=join(words,items);
    expect(result?.edge).toBeUndefined();
    expect(result?.merge?.sources).toEqual([{id:first.id,revision:first.revision},{id:second.id,revision:second.revision}]);
    const request=result!.merge!.request;
    expect(request).toMatch(/shared purpose/);
    expect(request).not.toMatch(/PRIVATE|internal-id|other-id|Health and Safety|owner_id|revision/i);
    expect(JSON.parse(request.split('\n').pop()!)).toEqual([first,second].map(s=>({title:s.title,nodes:[
      {key:'root',text:s.plan.outcome},{key:'1',text:'Condition'},{key:'1.1',text:'Step'}
    ]})));
    expect(items).toEqual(before);
  });
  it('asks for both whole trees before supplying a brief',()=>{
    for(const words of ['Merge them','Merge both trees','Combine Shift basics and Shift basics Lever Trees',
      'Merge branch 1.1 of Shift basics Lever Tree with Quality','Merge Shift basics and Unknown Lever Trees']){
      const result=join(words);
      expect(result?.message).toBeTruthy();
      expect(result?.merge).toBeUndefined();
      expect(result?.edge).toBeUndefined();
    }
  });
  it('withholds ambiguous, unscoped, unavailable or oversized sources without truncating',()=>{
    const words='Merge Shift basics and Quality Lever Trees';
    for(const items of [[a,b,{...b,id:'second'}],[a,{...b,owner_id:'someone else'}],
      [a,{...b,customer:'elsewhere'}],[a,row('b','Quality',{outcome:'  '})],
      [a,row('b','Quality',{deletedOn:'today'})],[a,row('b','Quality',{outcome:'x'.repeat(12000)})]]){
      const result=join(words,items);
      expect(result?.message).toBeTruthy();
      expect(result?.merge).toBeUndefined();
      expect(result?.edge).toBeUndefined();
    }
  });
});

describe('Continue a two-tree design discussion',()=>{
  const question='How do the Quality and Shift basics Lever Trees fit together?';
  const history=['You · '+question,'Luna · Consider Health and Safety as well.'];
  const expected={...goals,parent:'b',child:'a'};
  const ctx={objective:'goal',node:'purpose',history};
  const ref=pairPointer([b,a],'me','Site',{...ctx,history:[]});
  const follow=(words:string,items=rows,changes:Partial<PairContext>={})=>
    treeJoin(items,'me','Site',words,undefined,{...ctx,treePair:ref,...changes});
  it('uses the person’s order, regardless of storage order or a suggestion in the reply',()=>{
    expect(comparison(rows,question)?.pair).toEqual([b,a]);
    for(const phrase of ['Join those two','Luna, link them together please','Connect both Lever Trees','Could you join these two?'])
      expect(follow(phrase)?.edge).toEqual(expected);
    const separate=follow('Combine those two into one new tree');
    expect(separate?.edge).toBeUndefined();
    expect(separate?.merge?.sources).toEqual(ref.sources);
    expect(separate?.merge?.request).not.toContain('Health and Safety');
  });
  it('rechecks both versions, identities, eligibility and ambiguity after a reload',()=>{
    for(const items of [[a], [a,{...b,revision:4}], [{...a,revision:4},b],
      [a,{...b,id:'other'}],[a,{...b,owner_id:'other'}],[a,{...b,customer:'other'}],
      [a,{...b,plan:{...b.plan,kind:'work' as const}}],[...rows,{...a,id:'copy'}],
      [a,{...b,plan:{...b.plan,removedTree:{at:'today'}}}]]){
      expect(follow('Join those two',items)?.edge).toBeUndefined();
      expect(follow('Merge those two',items)?.merge).toBeUndefined();
    }
  });
  it('does not infer a pair from pins, replies, an interrupted turn or a different thread',()=>{
    for(const changes of [{treePair:undefined},{node:'ca'},{objective:'other'},
      {history:history.slice(0,1)},{history:history.concat('You · A different issue','Luna · Fine')},
      {history:['You · What next?',history[1]]},{history:[history[0],'Luna · Confidential notes']},
      {history:['You · Compare the Shift basics, Quality and Health and Safety Lever Trees',history[1]]}]){
      expect(follow('Join those two',rows,changes)).toEqual({message:expect.stringMatching(/Which two/)});
    }
    expect(treeJoin(rows,'me','Site','Merge those two')?.message).toMatch(/Which two/);
    expect(follow('Do not link them')).toBeUndefined();
    expect(follow('Link those two documents')).toBeUndefined();
  });
});


describe('Correcting a proposed tree connection in the same discussion',()=>{
  const words='Connect branch 1 of Shift basics Lever Tree to step 1.1 of Quality Lever Tree';
  const request=join(words);
  const ctx={objective:'c',node:'sc',history:[] as string[]};
  const ref=request?.edge&&pendingConnection(rows,'me','site',ctx,request.edge);
  const done={...ctx,history:['You · '+words,'Luna · '+request?.message]};
  const current=reviewedConnection(rows,'me','site',done,structuredClone(ref));
  const reverse='Actually, the other way round.';
  it('swaps the numbered endpoints, reopens, swaps back or cancels without touching the originals',()=>{
    const before=structuredClone(rows);
    expect(current?.edge).toEqual({...goals,branch:'ca',focus:'sb'});
    const result=correctConnection(reverse,current);
    expect(result?.edge).toEqual({parent:'b',branch:'sb',child:'a',focus:'ca'});
    expect(result?.message).toContain('Quality (1.1)');
    const next=result?.edge&&pendingConnection(rows,'me','site',done,result.edge);
    const reopened=reviewedConnection(rows,'me','site',{...done,history:[...done.history,'You · '+reverse,'Luna · '+result?.message]},next);
    expect(correctConnection('Could you swap them please?',reopened)?.edge).toEqual(current?.edge);
    expect(correctConnection('Cancel that connection',reopened)?.message).toMatch(/cancelled/i);
    expect(correctConnection('Cancel that connection',reopened)?.edge).toBeUndefined();
    expect(rows).toEqual(before);
  });
  // Both trees contain 1.2. A nested 1.1.1 comes first in the displayed outline.
  const twins=[a,b].map(({id,title})=>row(id,title,{steps:[
    {id:'s'+id,condition:'c'+id,what:'Log the issue'},
    {id:'detail'+id,condition:'c'+id,parent:'s'+id,what:'Mark the line'},
    {id:'return'+id,condition:'c'+id,what:'Report back'}
  ]}));
  const change='Actually use branch 1.2 instead';
  const review=join(words,twins);
  const pointer=review?.edge&&pendingConnection(twins,'me','site',ctx,review.edge);
  const initial=reviewedConnection(twins,'me','site',done,pointer);
  const moved={...goals,branch:'returna',focus:'sb'};
  it('checks current wording after renumbering and never renews the previous approval',()=>{
    const changed=structuredClone(twins);
    changed[0].revision++;
    changed[0].plan.steps!.unshift({id:'new',condition:'ca',what:'Inspect the isolation'});
    expect(reviewedConnection(changed,'me','site',done,pointer)).toBeUndefined();
    const words='Use branch 1.1 instead';
    expect(changedConnection(words,changed,'me','site',done,pointer)).toEqual({
      message:expect.stringMatching(/1.1 now means “Inspect the isolation”/)
    });
    expect(changedConnection('Use supporting branch 1.1',changed,'me','site',done,pointer)?.message).toContain('Log the issue');
    expect(changedConnection('What else?',changed,'me','site',done,pointer)).toBeUndefined();
    expect(changedConnection(words,changed,'you','site',done,pointer)).toBeUndefined();
    expect(changedConnection(words,changed,'me','other',done,pointer)).toBeUndefined();
    expect(changedConnection(words,changed,'me','site',{...done,node:'elsewhere'},pointer)).toBeUndefined();
    expect(changedConnection(words,changed,'me','site',{...done,history:done.history.concat('Later')},pointer)).toBeUndefined();
    expect(changedConnection(words,changed.slice(0,1),'me','site',done,pointer)?.message).not.toContain('Inspect');
    expect(join('Connect branch 1.1 of Shift basics to Quality',changed)?.edge).toEqual({...goals,branch:'new'});
  });
  it('moves just the requested endpoint, then reopens for a further correction',()=>{
    const before=structuredClone(twins);
    const result=correctConnection(change,initial);
    expect(result?.edge).toEqual(moved);
    expect(result?.message).toContain('Shift basics (1.2)');
    expect(result?.message).toContain('Quality (1.1)');
    const next=result?.edge&&pendingConnection(twins,'me','site',done,result.edge);
    const after={...done,history:[...done.history,'You · '+change,'Luna · '+result?.message]};
    const reopened=reviewedConnection(twins,'me','site',after,structuredClone(next));
    expect(reopened?.edge).toEqual(moved);
    expect(reviewedConnection(twins,'me','site',after,pointer)).toBeUndefined();
    expect(correctConnection('Change the supporting branch to 1.2',reopened)?.edge).toEqual({...moved,focus:'returnb'});
    expect(correctConnection('Put it under 1.1 instead',reopened)?.edge).toEqual({...moved,branch:'sa'});
    expect(correctConnection('Use the goal instead',reopened)?.edge).toEqual({...moved,branch:'purpose'});
    expect(twins).toEqual(before);
    expect(initial?.edge).toEqual({...goals,branch:'ca',focus:'sb'});
  });
  it('cannot retarget stale, cancelled or foreign proposals even when the same numbers exist',()=>{
    const cancelled={...done,history:[...done.history,'You · Cancel','Luna · Connection cancelled. The map is unchanged.']};
    for(const old of [
      reviewedConnection(twins,'me','site',cancelled,pointer),
      reviewedConnection(twins.map(t=>({...t,customer:'other'})),'me','other',done,pointer),
      reviewedConnection(twins.map(t=>({...t,owner_id:'another'})),'another','site',done,pointer),
      ...twins.map(source=>reviewedConnection(twins.map(t=>t===source?{...t,revision:4}:t),'me','site',done,pointer))
    ]){
      expect(old).toBeUndefined();
      const result=correctConnection(change,old);
      expect(result?.edge).toBeUndefined();
      expect(result?.message||'').not.toMatch(/Shift basics|Quality/);
    }
  });
  it('checks map conflicts and refuses approval or unrelated requests as corrections',()=>{
    for(const link of [moved,{...goals,parent:'b',child:'a'}]){
      const cfg={links:[link]};
      const result=correctConnection(change,initial,cfg);
      expect(result?.edge).toBeUndefined();
      expect(result?.message).toMatch(/already linked|loop/);
      expect(cfg.links).toEqual([link]);
    }
    for(const phrase of ['Approve it','Use branch 1.2 and save','Don’t use branch 1.2',
      'Use branch 1.2 or 1.1','Use branch 1.2 for the whiteboard']){
      expect(correctConnection(phrase,initial)?.edge).toBeUndefined();
    }
  });
  it('keeps an invalid number open only for clarification and checks both sources again',()=>{
    const invalid='Use branch 9.4 instead';
    const result=correctConnection(invalid,initial);
    expect(result?.edge).toBeUndefined();
    expect(result?.retry).toBe(true);
    const retry=initial&&pendingConnection(twins,'me','site',done,initial.edge,true);
    const after={...done,history:[...done.history,'You · '+invalid,'Luna · '+result?.message]};
    const reopened=reviewedConnection(twins,'me','site',after,structuredClone(retry));
    expect(reopened?.retry).toBe(true);
    expect(correctConnection('Approve it',reopened)?.edge).toBeUndefined();
    expect(correctConnection('1.2',reopened)?.edge).toEqual(moved);
    const missing='Change the supporting branch to 9.4';
    const result2=correctConnection(missing,initial);
    const pending=initial&&pendingConnection(twins,'me','site',done,initial.edge,result2?.retry);
    const asked={...done,history:[...done.history,'You · '+missing,'Luna · '+result2?.message]};
    const other=reviewedConnection(twins,'me','site',asked,pending);
    expect(correctConnection('1.2',other)?.edge).toEqual({...goals,branch:'ca',focus:'returnb'});
    expect(correctConnection(change,reopened)?.edge).toEqual(moved);
    expect(reviewedConnection(twins,'me','site',after,pointer)).toBeUndefined();
    expect(reviewedConnection(twins,'me','site',{...after,history:[...after.history.slice(0,-1),'Luna · Approved']},retry)).toBeUndefined();
    for(const changed of twins){
      const fresh=twins.map(t=>t===changed?{...t,revision:4}:t);
      expect(reviewedConnection(fresh,'me','site',after,retry)).toBeUndefined();
    }
  });
  it('checks both trees, both endpoints, the thread and the most recent response before displaying a review',()=>{
    expect(ref).toBeDefined();
    for(const key of ['a','b']){
      for(const change of [{revision:4},{owner_id:'else'},{customer:'else'},{plan:{...a.plan,conditions:[],steps:[]}}]){
        const other=rows.map(r=>r.id===key?{...r,...change}:r);
        expect(reviewedConnection(other,'me','site',done,ref)).toBeUndefined();
      }
    }
    for(const change of [{node:'purpose'},{objective:'b'},{history:done.history.slice(0,1)},
      {history:[...done.history,'You · explain more','Luna · Done']},{history:[done.history[0],'Luna · wrong tree']}]){
      expect(reviewedConnection(rows,'me','site',{...done,...change},ref)).toBeUndefined();
    }
    expect(reviewedConnection(rows,'me','other',done,ref)).toBeUndefined();
    expect(reviewedConnection(rows,'other','site',done,ref)).toBeUndefined();
    expect(correctConnection(reverse,undefined)?.edge).toBeUndefined();
    expect(correctConnection('Reverse the connection',undefined)?.message).toContain('no current connection');
    for(const phrase of ['Don’t reverse it','Reverse the chart','Cancel the document','Swap them and publish']){
      expect(correctConnection(phrase,current)).toBeUndefined();
    }
  });
});
