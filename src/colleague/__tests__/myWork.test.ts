import {describe,expect,it} from 'vitest';
import {parseWork,emptyPlan,attention,changeAgreement} from '../work/tracker';
import {approved} from '../work/review';

describe('personal workload',()=>{
  it('keeps a title apart from the update and owner',()=>{
    expect(parseWork('Luna, create a work stream called Dough weights.')).toMatchObject({kind:'create',title:'Dough weights'});
    expect(parseWork('Update the dough weights tracker to Engineering visited today.')).toEqual({kind:'update',title:'dough weights',text:'Engineering visited today'});
    expect(parseWork('On the dough weights tracker, put the action on Sam to review the data.')).toMatchObject({kind:'assign',title:'dough weights',who:'Sam',text:'review the data'});
    expect(parseWork('Set my next step for Dough weights to sample again')).toMatchObject({kind:'next',title:'Dough weights',text:'sample again'});
    expect(parseWork('Update the document to show the loss')).toBeUndefined();
  });
  it('uses recorded dates only, excluding finished actions',()=>{
    const plan=emptyPlan();
    expect(attention(plan)).toBe('');
    plan.actions.push({id:'a',what:'check',who:'Me',done:true,due:'2025-01-01'});
    plan.review='2026-12-13';
    expect(attention(plan,'2026-12-13')).toBe('Today');
    expect(attention(plan,'2026-12-14')).toBe('Overdue');
    expect(attention(plan,'2026-12-12')).toBe('');
  });
  it('requires explicit selection and omits all private fields',()=>{
    const row={id:'1',title:'Yield',customer:'demo',owner_id:'secret',revision:1,plan:{...emptyPlan(),review:'secret',note:'secret',next:'secret',history:[{at:'secret',text:'secret'}]}};
    expect(approved([row],new Set())).toEqual([]);
    expect(approved([row],new Set(['1']))).toEqual([{title:'Yield',status:'Active',next:'',actions:[],outcome:'',situation:'',branches:[]}]);
  });
});

import {separate} from '../work/tracker';
import {belongsTo} from '../work/CustomerFiles';
import {pageFor} from '../work/Sheet';

it('keeps business steps out of commitments and protects an assigned legacy task',()=>{
  const conditions=[{id:'c',text:'Reliable process'}];
  const first={id:'a',condition:'c',what:'Set the standard',who:'',due:'',done:false};
  const assigned={...first,id:'b',what:'Personal follow up',who:'Me'};
  const p=separate({...emptyPlan(),steps:undefined,conditions,actions:[first,assigned]});
  expect(p.actions).toEqual([assigned]);
  expect(p.steps).toEqual([{id:'a',condition:'c',what:first.what}]);
  expect(separate(p)).toEqual(p);
  expect(pageFor('Test',p).branches[0].steps).toEqual([first.what]);
});
it('does not surface ambiguous or unassigned files in the selected customer',()=>{
  expect(belongsTo('Site A','site a','Site A')).toBe(true);
  expect(belongsTo('Site A','Site A','Site B')).toBe(false);
  expect(belongsTo('Site A',undefined,'')).toBe(false);
});

it('changes one agreed action and never promotes a proposal or edits private work',()=>{
  const agreed={id:'agreed',condition:'c',what:'Verify output',who:'Sam',due:'2026-12-15',done:false};
  const plan={...emptyPlan(),kind:'tree' as const,conditions:[{id:'c',text:'Steady output'}],
    actions:[agreed,{...agreed,id:'other'}],steps:[{id:'idea',condition:'c',what:'Review output'}]};
  const done=changeAgreement(plan,'agreed',true);
  expect(done.actions).toEqual([{...agreed,done:true},plan.actions[1]]);
  expect(done.steps).toEqual(plan.steps);
  expect(changeAgreement(done,'agreed',true)).toBe(done);
  const reopened=changeAgreement(done,'agreed',false);
  expect(reopened.actions).toEqual(plan.actions);
  expect(reopened.history.map(h=>h.text)).toEqual(['Reopened meeting action · Verify output · Sam','Completed meeting action · Verify output · Sam']);
  expect(()=>changeAgreement(plan,'idea',true)).toThrow();
  expect(()=>changeAgreement({...plan,actions:[agreed,agreed]},'agreed',true)).toThrow();
  expect(()=>changeAgreement({...plan,kind:'work'},'agreed',true)).toThrow();
});

it('keeps progress private until selected and never transfers a grade to a rewritten step',()=>{
  const p=emptyPlan();
  p.outcome='Reduce giveaway';
  p.conditions=[{id:'c',text:'Weigh by batch'}];
  p.steps=[{id:'s',condition:'c',what:'Calibrate scales'}];
  p.grades={c:{subject:'Weigh by batch',percent:10,stage:'In its infancy',day:'2026-12-15'},
    s:{subject:'Calibrate scales',stage:'Daily practice',day:'2026-12-15'}};
  const row={id:'a',title:'Yield',customer:'demo',owner_id:'private',revision:1,plan:p};
  const picks=new Set(['a','a-tree','a-branch-c']);
  expect(JSON.stringify(approved([row],picks))).not.toMatch(/infancy|Daily practice|10%/);
  picks.add('a-grade-s');
  expect(approved([row],picks)[0].branches[0].stepGrades).toEqual(['Daily practice']);
  expect(approved([row],picks)[0].branches[0].grade).toBe('');
  p.steps[0].what='Train operators';
  expect(approved([row],picks)[0].branches[0].stepGrades).toEqual(['']);
  expect(p.actions).toEqual([]);
});

it('shares the chosen business need without the source plan, another customer or private grades',()=>{
  const work={id:'w',title:'Checks',customer:'mix',owner_id:'owner',revision:1,plan:{...emptyPlan(),supports:'t/s'}};
  const tree={...work,id:'t',title:'Private title',plan:{...emptyPlan(),steps:[{id:'s',condition:'c',what:'Weigh by batch'}]}};
  const selected=new Set(['w']);
  expect(JSON.stringify(approved([work,tree],selected))).not.toContain('Weigh by batch');
  selected.add('w-supports');
  const review=approved([work,tree],selected);
  expect(review[0].supports).toBe('Weigh by batch');
  expect(JSON.stringify(review)).not.toMatch(/Private title|t\/s/);
  expect(approved([work,{...tree,customer:'mill'}],selected)[0].supports).toBe('');
});
