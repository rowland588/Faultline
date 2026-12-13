import {describe,expect,it} from 'vitest';
import {parseWork,emptyPlan,attention} from '../work/tracker';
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
