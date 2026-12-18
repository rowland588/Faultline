import {branchUpdate} from '../work/branchUpdate';
import {changeTree} from '../work/WorkBin';
import {describe,expect,it} from 'vitest';
import {reviewBranchWork,branchLinks,addDependency,supportingWork,linkedWork,progress,reviewDependencies,validLinks,workSources} from '../work/dependencies';
import {approved} from '../work/review';
import {emptyPlan,type Stream} from '../work/tracker';

const tree:Stream={id:'quality',title:'Reduce giveaway',owner_id:'owner',customer:'bakery',revision:1,plan:{
  ...emptyPlan(),kind:'tree',outcome:'Consistent weights',conditions:[{id:'c1',text:'Repeatable'},{id:'c2',text:'Calibrated'}],
  steps:[{id:'a',condition:'c2',what:'Weigh a sample'},{id:'b',parent:'a',condition:'c2',what:'Audit the log'}],
  dependencies:[{node:'b',stream:'w',task:'t'},{node:'c2',stream:'w'}]
}};
const source:Stream={id:'w',title:'Sampling',owner_id:'owner',customer:'bakery',revision:7,plan:{
  ...emptyPlan(),note:'Private remark',status:'Waiting',review:'2027-01-05',
  actions:[{id:'t',what:'Check scale',who:'Sam',done:false,due:'2027-01-02'}]
}};
const selected=new Set(['quality','quality-tree','quality-branch-c2']);
describe('Lever Tree dependencies',()=>{
  it('uses the original action status without grading a condition or copying private tasks',()=>{
    const work=structuredClone(source);
    expect(linkedWork(tree.plan,[work]).map(i=>i.state)).toEqual(['Waiting','Waiting']);
    work.plan.actions[0].what='Read calibration log';
    work.plan.actions[0].done=true;
    const links=linkedWork(tree.plan,[work]);
    expect(links[0]).toMatchObject({state:'Complete',title:'Read calibration log',who:'Sam',due:'2027-01-02'});
    expect(progress(links)).toBe('1 of 2 complete');
    expect(tree.plan.actions).toEqual([]);
    expect(tree.plan.grades).toBeUndefined();
  });
  it('never substitutes a similarly named, missing, deleted or out-of-scope record',()=>{
    const rows=[{...source,customer:'mill'},{...source,owner_id:'other'},{...source,plan:{...source.plan,deletedOn:'2027-01-01'}},{...source,id:'other'}];
    const links=linkedWork(tree.plan,workSources(rows,'owner','bakery'));
    expect(links.map(l=>l.state)).toEqual(['Unavailable','Unavailable']);
    expect(reviewDependencies(tree,rows,selected)).toEqual([]);
    const removed={...source,plan:{...source.plan,actions:[]}};
    expect(linkedWork(tree.plan,[removed])[0].state).toBe('Unavailable');
    expect(linkedWork(tree.plan,[source])[0].title).toBe('Check scale');
  });
  it('keeps the current branch after renumbering and rejects a stale approval',()=>{
    const rows=[tree,source];
    const options=reviewDependencies(tree,rows,selected);
    expect(options[1].label).toContain('1.1.1 Audit the log');
    const pick=new Set([...selected,options[1].key]);
    const visible=approved(rows,pick)[0];
    expect(visible.dependencies).toEqual([options[1].label]);
    expect(JSON.stringify(visible)).not.toMatch(/Private remark|Sampling/);
    const changed={...source,plan:{...source.plan,actions:[{...source.plan.actions[0],what:'Different action'}]}};
    expect(approved([tree,changed],pick)[0].dependencies).toBeUndefined();
    pick.delete('quality-branch-c2');
    expect(approved(rows,pick)[0].dependencies).toBeUndefined();
  });
  it('ignores removed nodes and duplicate references without deleting the work',()=>{
    const p={...tree.plan,steps:[],dependencies:tree.plan.dependencies!.concat(tree.plan.dependencies!)};
    expect(validLinks(p)).toEqual([{node:'c2',stream:'w'}]);
    expect(source.plan.actions).toHaveLength(1);
  });
});

describe('Workstream and tree share a single dependency',()=>{
  it('links from a card and resolves the exact current task and nested branch',()=>{
    const updated={...tree,plan:addDependency(tree,source,'a','t')};
    expect(branchLinks(source,[updated]).map(l=>l.node.text)).toEqual(['Audit the log','Calibrated','Weigh a sample']);
    expect(()=>addDependency(updated,source,'a','t')).toThrow(/Already/);
    expect(()=>addDependency(tree,source,'missing','t')).toThrow();
    expect(()=>addDependency(tree,source,'a','gone')).toThrow();
    expect(()=>addDependency(tree,{...source,customer:'foreign'},'a','t')).toThrow();
    expect(()=>addDependency(tree,{...source,owner_id:'foreign'},'a','t')).toThrow();
    expect(branchLinks(source,[{...tree,customer:'other'},{...tree,owner_id:'other'}])).toEqual([]);
    expect(branchLinks({...source,plan:{...source.plan,actions:[]}},[tree]).map(l=>l.node.id)).toEqual(['c2']);
    expect(tree.plan.dependencies).toHaveLength(2);
  });
  it('retains earlier private support without adding actions to the business plan',()=>{
    const work={...source,plan:{...source.plan,supports:'quality/b'}};
    expect(supportingWork(tree.plan,[work],tree.id)[0].node.key).toBe('2.1.1');
    expect(supportingWork(tree.plan,[work],'other')).toEqual([]);
    expect(supportingWork({...tree.plan,steps:[]},[work],tree.id)).toEqual([]);
    expect(JSON.stringify(approved([tree,work],selected))).not.toContain('Sampling');
  });
  it('can restore a standalone tree without changing the source',()=>{
    const removed={...tree,plan:changeTree(tree.plan,true)};
    expect(branchLinks(source,[removed])).toEqual([]);
    expect(()=>changeTree(removed.plan,true)).toThrow();
    expect(()=>changeTree(tree.plan,false)).toThrow();
    const restored=changeTree(JSON.parse(JSON.stringify(removed.plan)),false);
    expect(restored.deletedOn).toBeUndefined();
    expect(restored.dependencies).toEqual(tree.plan.dependencies);
    expect(restored.steps).toEqual(tree.plan.steps);
    expect(source.plan.actions[0].done).toBe(false);
  });
  it('archives only the tree in a combined legacy record and keeps later tracker edits',()=>{
    const plan={...tree.plan,kind:'work' as const,actions:source.plan.actions,evidenceLinks:{work:['work-file'],b:['proof']}};
    const hidden=changeTree(plan,true);
    expect(hidden.conditions).toBeUndefined();
    expect(hidden.outcome).toBeUndefined();
    expect(hidden.steps).toEqual([]);
    expect(hidden.actions).toEqual(source.plan.actions);
    expect(hidden.evidenceLinks).toEqual({work:['work-file']});
    const updated={...hidden,actions:[{...hidden.actions[0],done:true}],evidenceLinks:{work:['added-later']}};
    const restored=changeTree(JSON.parse(JSON.stringify(updated)),false);
    expect(restored.actions[0].done).toBe(true);
    expect(restored.evidenceLinks).toEqual({work:['added-later'],b:['proof']});
    expect(restored.dependencies).toEqual(plan.dependencies);
    expect(restored.steps).toEqual(plan.steps);
    expect(()=>changeTree({...hidden,outcome:'Another plan'},false)).toThrow();
    expect(()=>changeTree(source.plan,true)).toThrow();
  });
});

it('only presents the exact approved task on its selected condition, with no private context',()=>{
  const work=structuredClone(source);
  work.plan.supports='quality/c2';
  const rows=[tree,work];
  const [item]=reviewBranchWork(tree,rows,selected);
  expect(item.label).toMatch(/Calibrated.*Check scale.*Sam.*2 Jan 2027.*Waiting/);
  expect(approved(rows,selected)[0].branchWork).toBeUndefined();
  const yes=new Set([...selected,item.key]);
  expect(approved(rows,yes)[0].branchWork).toEqual([item.label]);
  expect(JSON.stringify(approved(rows,yes))).not.toMatch(/Sampling|Private remark/);
  for(const patch of [{customer:'other'},{owner_id:'other'},{plan:{...work.plan,deletedOn:'2026-12-17'}}]){
    expect(reviewBranchWork(tree,[{...work,...patch}],yes)).toEqual([]);
  }
  expect(reviewBranchWork(tree,rows,new Set(['quality','quality-tree','quality-branch-c1']))).toEqual([]);
  work.plan.actions[0].who='Pat';
  expect(approved(rows,yes)[0].branchWork).toBeUndefined();
  work.plan.supports='quality/b';
  expect(reviewBranchWork(tree,rows,yes)).toEqual([]);
});

it('assembles only selected evidence of delivery and expires approval after a correction',()=>{
  const strategy=structuredClone(tree);
  strategy.plan.dependencies=[];
  strategy.plan.actions=[{id:'agreement',condition:'c2',what:'Check baseline',who:'Jo',due:'2027-01-04',done:false}];
  const work=structuredClone(source);
  work.plan.supports='quality/b';
  work.plan.finding='Two shifts used different weights';
  work.plan.next='Repeat with the same weight';
  const rows=[work,{...work,id:'other',customer:'mill'},{...work,id:'archived',plan:{...work.plan,deletedOn:'2026-12-17'}}];
  const prep=(steps:string[],picked=new Set<string>())=>branchUpdate(strategy,rows,'c2',steps,picked);
  const first=prep(['b']);
  expect(first.choices).toHaveLength(4);
  expect(first.update).toEqual({finding:'',next:'',actions:[]});
  const picked=new Set(first.choices.filter(c=>!c.text.includes('baseline')).map(c=>c.id));
  const page=prep(['b'],picked).update;
  expect(page.finding).toContain('different weights');
  expect(page.next).toContain('Repeat with the same weight');
  expect(page.actions).toEqual(['Audit the log — Check scale · Sam · Due 2027-01-02 · Waiting']);
  expect(JSON.stringify(page)).not.toMatch(/Sampling|Private remark|Jo|baseline/);
  expect(prep([],picked).update).toEqual(first.update);
  work.revision++;
  work.plan.finding='Correction';
  expect(prep(['b'],picked).update).toEqual(first.update);
});

it('offers only the linked action for an individual dependency',()=>{
  const work=structuredClone(source);
  work.plan.finding='Internal';
  work.plan.actions.push({...work.plan.actions[0],id:'internal',what:'Private follow-up'});
  const strategy={...tree,plan:{...tree.plan,dependencies:tree.plan.dependencies?.slice(0,1)}};
  const {choices}=branchUpdate(strategy,[work],'c2',['b'],new Set());
  expect(choices).toHaveLength(1);
  expect(choices[0].text).toContain('Check scale');
});
