import {describe,expect,it} from 'vitest';
import {linkedWork,progress,reviewDependencies,validLinks,workSources} from '../work/dependencies';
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
