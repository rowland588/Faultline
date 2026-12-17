import {proposalFor} from '../work/treeAdvice';
import {describe,expect,it} from 'vitest';
import {meetingTree,populate,readDraft,sampleAreas,treeHandoff,treeRequest,writePrompt} from '../work/treeDraft';
import {emptyPlan} from '../work/tracker';

describe('Draft a complete business tree',()=>{
  it('takes a request for a tree, not a discussion or a refusal',()=>{
    for(const s of ['Luna make me a full lever tree meeting design system for all departments','Could you design a lever tree for stock control?','Build a meeting system for all departments'])expect(treeRequest(s)).toBe(true);
    for(const s of ['How do I create a lever tree?','Do not create a lever tree','Make a lever tree? Not yet.','Review this lever tree'])expect(treeRequest(s)).toBe(false);
  });
  it('uses only the author’s relevant turns for a referenced draft',()=>{
    const turns=['You · Irrelevant earlier work','You · Discuss a lever tree for Press 4.','Luna · PRIVATE inferred answer','You · Correction, Press 6. Late shift only.'];
    for(const question of ['Make that lever tree.','Turn that into a lever tree','Build it!','Create a lever tree from what we discussed.']){
      const request=treeHandoff(question,turns)?.request;
      expect(request).toMatch(/Press 4[\s\S]*Press 6.*Late shift/);
      expect(request).not.toMatch(/PRIVATE|Irrelevant/);
    }
    const fresh='Make a lever tree for labelling.';
    expect(treeHandoff(fresh,turns)).toEqual({request:fresh});
    expect(treeHandoff('Do not create that lever tree.',turns)).toBeUndefined();
    expect(treeHandoff('Make it',[])).toBeUndefined();
    expect(treeHandoff('Make it',[...turns,'You · A separate question about a dashboard'])).toBeUndefined();
    expect(treeHandoff('Make that lever tree',[])?.question).toBeTruthy();
    expect(treeHandoff('Make that lever tree',[...turns,...Array<string>(6).fill('You · A further correction')])?.question).toContain('too long');
    expect(treeHandoff('Make that lever tree',[...turns,'You · Keep this private'])?.request).toBeUndefined();
    expect(treeHandoff('Make that lever tree',[...turns,'You · '+'word '.repeat(400)])?.question).toContain('too long');
  });
  it('retains each department and offers decisions, timing, feedback and an impact check',()=>{
    const names=[...sampleAreas,'Paint shop','Stores','Production  ','STORES'];
    const tree=meetingTree(names);
    const plan=populate({...emptyPlan(),kind:'tree'},tree);
    expect(plan.conditions).toHaveLength(5);
    expect(plan.actions).toEqual([]);
    expect(new Set(plan.steps!.map(s=>s.id)).size).toBe(plan.steps!.length);
    expect(plan.steps!.every(s=>plan.conditions!.some(c=>c.id===s.condition))).toBe(true);
    for(const name of names.slice(0,-2))expect(plan.steps!.filter(s=>s.what.startsWith(name+' · '))).toHaveLength(1);
    expect(JSON.stringify(plan)).toMatch(/10 minutes.*access with Production.*sponsor.*next handover.*measured impact/);
    expect(()=>populate(plan,tree)).toThrow();
  });
  it('limits a rewrite to the selected branch and retains the original ID',()=>{
    const tree=populate({...emptyPlan(),kind:'tree'},meetingTree(['Assembly']));
    const raw=JSON.stringify({reply:'Shorter wording',edits:[{op:'rename',at:'2',text:'Each lead resolves or escalates gaps'}]});
    expect(()=>proposalFor(tree,raw,'1')).toThrow();
    const next=proposalFor(tree,raw,'2').next;
    expect(next.conditions![1].id).toBe(tree.conditions![1].id);
    expect(next.conditions![1].text).toBe('Each lead resolves or escalates gaps');
    expect(next.steps).toEqual(tree.steps);
  });
  it('rejects truncated work and missing departments, and strips extra instructions',()=>{
    const d=meetingTree(['Assembly','Paint']);
    expect(()=>readDraft(JSON.stringify(d),['Assembly','Welding'])).toThrow();
    expect(()=>readDraft('Here is your tree',[])).toThrow();
    expect(()=>readDraft(JSON.stringify({...d,branches:[{condition:'Safety',steps:[]}]}),[])).toThrow();
    const proposal=readDraft(JSON.stringify({...d,actions:['Do this'],grades:{}}),['Assembly','Paint']);
    expect(proposal).toEqual(d);
    const prompt=writePrompt('Meeting system',['Assembly','Paint'],proposal,'Include the night shift');
    expect(prompt).toContain('Include the night shift');
    expect(prompt).toContain(d.title);
  });
});

it('requires a specific customer and revision and never saves a question',async()=>{
  const {compose,currentVersion}=await import('../work/workspaceDraft');
  const {customerKey}=await import('../../lib/customers');
  const owner='author',client='Example Plant',customer=customerKey(client);
  const base={id:'one',revision:2,owner_id:owner,customer,title:'Verification',plan:emptyPlan()};
  const current={owner,customer,title:base.title,plan:base.plan,base,dirty:true};
  expect(currentVersion(current,[base],owner,client)).toBe(true);
  expect(currentVersion(current,[base],owner,'Second Plant')).toBe(false);
  expect(currentVersion(current,[base],'different',client)).toBe(false);
  expect(currentVersion(current,[{...base,revision:3}],owner,client)).toBe(false);
  expect(currentVersion(current,[{...base,plan:{...base.plan,deletedOn:'2026-12-16'}}],owner,client)).toBe(false);
  const context={owner,client,current,rows:[base],history:[],replace:()=>{throw Error('unexpected change');},
    persist:async()=>{throw Error('unexpected save');}};
  const signal=new AbortController().signal;
  expect(await compose(context,'Discard draft?',signal)).toMatch(/still open/);
  const choose={...context,current:undefined,choice:{kind:'workstream',ids:['one']}};
  expect(await compose({...choose,rows:[{...base,customer:'another'}]},'Verification',signal)).toMatch(/Which/);
  expect(await compose({...choose,rows:[{...base,id:'new'}]},'Verification',signal)).toMatch(/Which/);
  expect(await compose({...choose,rows:[{...base,title:'Save it'}],replace:()=>{}},'Save it',signal)).toMatch(/Opened/);
  expect(await compose(context,'Save it?',signal)).toMatch(/confirm/);
  expect(await compose(context,'Save the tree',signal)).toMatch(/different/);
  expect(await compose(context,'Open workstream Verification',signal)).toMatch(/unsaved/);
  expect(await compose({...context,current:undefined,rows:[{...base,customer:'other'}]},'Open workstream Verification',signal)).toMatch(/find that/);
  expect(await compose({...context,current:undefined,rows:[base,{...base,id:'two'}]},'Open workstream Verification',signal)).toMatch(/Which/);
});

it('resolves a compound draft against current local references and keeps private details out of the edition',async()=>{
  const {combined,connect,stamp}=await import('../work/workspaceLinks');
  const {keyOf}=await import('../work/collection');
  const owner_id='me',customer='plant';
  const tree={owner_id,customer,id:'A',revision:1,title:'Reducing waits',plan:populate({...emptyPlan(),kind:'tree'},{
    title:'Reducing waits',purpose:'Check like for like',branches:[{condition:'The check is repeatable',steps:['Check at handover']}]
  })};
  const work={owner_id,customer,id:'B',revision:3,title:'Investigation',plan:{...emptyPlan(),note:'private',
    actions:[{id:'task',what:'Check handover',done:false,who:'Private owner',due:''}]}};
  const source={name:'Line overview',href:'#/ai/test',at:10,kind:'Dashboard',workId:'board'};
  const index={rows:[tree,work,{...work,id:'other',customer:'other'}],sources:[source],findings:[]};
  const steps=[{kind:'dependency',name:work.title,at:'1.1',action:1},{kind:'dashboard',name:source.name,at:'1'}];
  const plan=connect(tree,index,steps).plan;
  expect(plan.sourceRefs).toEqual([{node:plan.conditions?.[0].id,key:keyOf(source),at:10}]);
  expect(connect({...tree,plan},index,steps).plan.dependencies).toHaveLength(1);
  expect(tree.plan.dependencies).toBeUndefined();
  expect(connect(work,index,[{kind:'supports',at:'1.1',name:tree.title}]).plan.supports).toBe('A/'+plan.steps?.[0].id);
  expect(connect(work,index,[{kind:'dashboard',at:'work',name:source.name}]).plan.dashboard).toBe('board');
  expect(()=>connect(tree,{...index,rows:[{...work,owner_id:'other'}]},steps)).toThrow();
  expect(()=>connect(tree,{...index,rows:[work,{...work,id:'copy'}]},steps)).toThrow();
  expect(()=>connect(tree,index,[...steps,{kind:'finding',name:'Other site',at:'1'}])).toThrow();
  const finding={key:'photo',kind:'Upload',name:'Shift photograph',excerpt:'',at:10};
  const available={...index,findings:[finding]};
  const goal={kind:'finding',name:finding.name,at:'purpose'};
  expect(connect(tree,available,[goal,goal]).plan.evidenceLinks).toEqual({purpose:['photo']});
  expect(()=>connect(tree,{...index,findings:[finding,{...finding,key:'other'}]},[goal])).toThrow();
  expect(()=>connect(work,available,[goal])).toThrow();
  expect(connect(work,index,[{kind:'supports',at:'1',name:tree.title}]).plan.supports).toBe('A/'+plan.conditions?.[0].id);
  const changed={...index,sources:[{...source,at:11}]};
  expect(stamp(plan,index)).not.toEqual(stamp(plan,changed));
  expect(()=>combined({...tree,plan},changed,'Team brief')).toThrow();
  const output=JSON.stringify(combined({...tree,plan},index,'Team brief'));
  expect(output).toContain('1 of 1');
  expect(output).not.toMatch(/Private owner|private|Line overview|Investigation/);
});
