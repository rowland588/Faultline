import {compareWording,settleWording,forgetWording,keepWording,readWording} from '../TreeWording';
import {expect,it,vi} from 'vitest';
import {objectiveMessage} from '../objectives';
import {newerTree,renamedTree,type Stream} from '../tracker';

function shiftTree(count:number):Stream{
  const conditions=Array.from({length:count},(_,i)=>({id:'c'+i,text:'The shift can resolve a stop in area '+(i+1)}));
  return {id:'tree',customer:'mill',owner_id:'owner',revision:1,title:'Shift control',
    plan:{kind:'tree',objective:true,next:'',status:'Active',note:'Private diagnosis',actions:[],history:[],dashboard:'',review:'',
      outcome:'Get a decision back to the line',conditions,
      steps:[...conditions.flatMap(c=>Array.from({length:5},(_,i)=>({
        id:c.id+'s'+i,condition:c.id,what:'Agree the authority and response for stop type '+(i+1)
      }))),{condition:'c0',parent:'c0s0',id:'readback',what:'Read the decision back to the operator'}]}};
}

it('keeps changed wording in this tab and matches stable branches independently of order',()=>{
  const storage=new Map<string,string>();
  vi.stubGlobal('sessionStorage',{
    setItem:(k:string,v:string)=>storage.set(k,v),getItem:(k:string)=>storage.get(k),removeItem:(k:string)=>storage.delete(k),
  });
  try{
    const base=shiftTree(2),latest=shiftTree(2),draft=shiftTree(2).plan;
    latest.revision++;
    latest.plan.conditions!.reverse();
    latest.plan.steps![0].condition='c1';
    const linkOnly=structuredClone(base.plan);
    linkOnly.evidenceLinks={c0:['private upload']};
    expect(newerTree(base,[latest])).toBe(latest);
    expect(newerTree(base,[latest,latest])).toBeUndefined();
    expect(newerTree(base,[base])).toBeUndefined();
    expect(keepWording(base,base.title,linkOnly,[latest])).toBeUndefined();
    expect(storage.size).toBe(0);
    draft.conditions![0].text='Local condition';
    draft.steps![0].what='Local step';
    draft.evidenceLinks={c0:['private upload']};
    expect(keepWording(base,base.title,draft,[latest])).toBe(latest);
    expect([...storage.values()].join()).not.toMatch(/private upload|Private diagnosis|Get a decision/);
    const copy=readWording(latest)!;
    expect(copy.fields.map(f=>f.text)).toEqual(['Local condition','Local step']);
    const comparison=compareWording(copy,latest.title,latest.plan);
    expect(comparison[0].now?.label).toBe('Condition 2');
    expect(comparison[1].now).toBeUndefined();
    expect(readWording(base)).toBeUndefined();
    for(const change of [{customer:'other'},{owner_id:'another'},{id:'other'},{plan:{...latest.plan,deletedOn:'today'}}]){
      const other={...latest,...change};
      expect(newerTree(base,[other])).toBeUndefined();
      expect(readWording(other)).toBeUndefined();
      expect(keepWording(base,base.title,draft,[other])).toBeUndefined();
    }
    expect(forgetWording(latest)).toBe(true);
    expect(readWording(latest)).toBeUndefined();
    vi.stubGlobal('sessionStorage',undefined);
    expect(keepWording(base,base.title,draft,[latest])).toBeUndefined();
  }finally{vi.unstubAllGlobals();}
});

it('settles only the confirmed wording and never reapplies text to a moved ancestor',()=>{
  const storage=new Map<string,string>();
  vi.stubGlobal('sessionStorage',{
    setItem:(k:string,v:string)=>storage.set(k,v),getItem:(k:string)=>storage.get(k),removeItem:(k:string)=>storage.delete(k),
  });
  try{
    const base=shiftTree(2),latest=shiftTree(2),draft=shiftTree(2).plan;
    latest.revision++;
    draft.outcome='New purpose';
    draft.steps![draft.steps!.length-1].what='Report to the operator';
    expect(keepWording(base,base.title,draft,[latest])).toBe(latest);
    const prior=readWording(latest)!;
    const match=()=>compareWording(prior,latest.title,latest.plan)[1].now;
    expect(match()?.text).toBe('Read the decision back to the operator');
    expect(match()?.label).toBe('Step 1.1.1 · The shift can resolve a stop in area 1');
    latest.plan.conditions!.reverse();
    expect(match()?.label).toBe('Step 2.1.1 · The shift can resolve a stop in area 1');
    expect(JSON.stringify(prior)).not.toContain('The shift can resolve');
    const steps=latest.plan.steps!;
    steps[0].parent='c0s1';
    expect(match()).toBeUndefined();
    steps[0].parent='readback';
    expect(match()).toBeUndefined();
    delete steps[0].parent;
    steps.push({...steps[0]});
    expect(match()).toBeUndefined();
    steps.pop();
    settleWording(latest);
    expect(readWording(latest)?.fields).toEqual(prior.fields);
    latest.plan.outcome=draft.outcome;
    settleWording(latest);
    expect(readWording(latest)?.fields).toEqual([prior.fields[1]]);
    steps[steps.length-1].what=draft.steps![draft.steps!.length-1].what;
    settleWording(latest);
    expect(readWording(latest)).toBeUndefined();
  }finally{vi.unstubAllGlobals();}
});

it('only adopts a newer name for the same unchanged tree, retaining the saved history',()=>{
  const old=shiftTree(2);
  const fresh={...old,revision:2,title:'Morning handover',plan:{...old.plan,history:[{text:'Plan updated',at:'2026-12-22'}]}};
  expect(renamedTree(old,old.title,[fresh])).toBe(fresh);
  expect(renamedTree(old,'My own title',[fresh])).toBeUndefined();
  expect(renamedTree(old,old.title,[fresh,fresh])).toBeUndefined();
  for(const change of [{id:'different'},{customer:'elsewhere'},{owner_id:'other'},{revision:1},{title:old.title}])
    expect(renamedTree(old,old.title,[{...fresh,...change}])).toBeUndefined();
  for(const change of [{note:'Changed'},{objective:false},{deletedOn:'today'},{evidenceLinks:{c0:['new']}},{conditions:[]}])
    expect(renamedTree(old,old.title,[{...fresh,plan:{...fresh.plan,...change}}])).toBeUndefined();
});

const data=(text:string)=>JSON.parse(text.slice(text.lastIndexOf('\n')+1));

it('keeps a design conversation about the decision, with no invented gaps or evidence',()=>{
  const text=objectiveMessage(shiftTree(1),'What do you think T1 should do here?',[]);
  expect(text).toContain('For advice give your recommendation');
  expect(text).toContain('ask what it means here');
  expect(text).toContain('Only audit progress or missing links when asked');
  expect(data(text).nodes[1]).toEqual({at:'1',text:'The shift can resolve a stop in area 1'});
  expect(data(text).findings).toEqual([]);
});

it('keeps the whole numbered tree for a mapped meeting pack within the workspace limit',()=>{
  const history=['You · T1 is the shift huddle.','You · Correction, engineering takes the escalation.'];
  const prior=[{heading:'Board',at:'1.1',columns:['Issue ID','Action','Owner','Due']},
    {heading:'Decisions',at:'10.5',columns:['Issue ID','Decision','Feedback']}];
  const text=objectiveMessage(shiftTree(10),'Revise the agenda to six minutes and keep both pages.',history,prior);
  expect(text.length).toBeLessThanOrEqual(11000);
  expect(data(text)).toMatchObject({discussion:history,prior,focus:'root'});
  expect(data(text).nodes).toHaveLength(62);
  expect(data(text).nodes[61].at).toBe('10.5');
});

it('fits an oversized branch request without renumbering, losing a correction or sending private notes',()=>{
  const row=shiftTree(16);
  const finding={name:'Shift log',key:'private-key',kind:'Report',at:42,excerpt:'Awaiting an engineering decision'};
  row.plan.evidenceLinks={c0s0:[finding.key]};
  row.plan.grades={c0s0:{day:'2026-12-19',percent:0,subject:'Agree the authority and response for stop type 1'}};
  const history=['You · T1 is the shift huddle.','You · Correction, the operator calls engineering directly.'];
  const prior=[{heading:'Board',columns:['Issue ID','Action','Owner','Due']}];
  const question='Revise this for six minutes and keep the board.';
  const text=objectiveMessage(row,question,history,prior,[finding],'c0s0');
  expect(text.length).toBeLessThanOrEqual(11000);
  expect(text).not.toMatch(/Private diagnosis|private-key/);
  expect(data(text)).toMatchObject({focus:'1.1',discussion:history,prior,question,
    findings:[{excerpt:finding.excerpt,linkedTo:['1.1']}]});
  expect(data(text).nodes).toEqual([
    {at:'root',text:row.plan.outcome},{at:'1',text:row.plan.conditions?.[0].text},
    {at:'1.1',text:row.plan.steps?.[0].what,grade:'0%',evidenceLinks:1},
    {at:'1.1.1',text:'Read the decision back to the operator'}
  ]);
});

it('leaves oversized cross-branch work intact for the workspace to decline',()=>{
  const text=objectiveMessage(shiftTree(16),'Map each page to the relevant branches.',[],undefined,[],'c0s0');
  expect(text.length).toBeGreaterThan(11000);
  expect(data(text).nodes).toHaveLength(98);
});
