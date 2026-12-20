import {describe,expect,it} from 'vitest';
import {picture} from '../briefing';
import {workSources} from '../dependencies';
import {changeTree} from '../WorkBin';
import {emptyPlan,hasLiveTree,separate,type Plan,type Stream} from '../tracker';

const condition={id:'loss',text:'Waste is visible'};
const action={id:'private',condition:condition.id,what:'Check the units',who:'Consultant',due:'2026-12-21',done:false};
const embedded:Plan={...emptyPlan(),objective:true,outcome:'Reduce waste',conditions:[condition],
  steps:[{id:'weigh',condition:condition.id,what:'Weigh each batch'}],actions:[action],
  dependencies:[{node:'weigh',stream:'other',task:'task'}],supports:'parent/branch',
  evidenceLinks:{work:['notes'],weigh:['reading']}};

describe('Lever Trees available to My objectives',()=>{
  it('recognises standalone trees and workstreams with a purpose or conditions',()=>{
    expect(hasLiveTree({...emptyPlan(),kind:'tree'})).toBe(true);
    expect(hasLiveTree({...emptyPlan(),outcome:'Reduce waste'})).toBe(true);
    expect(hasLiveTree({...emptyPlan(),kind:undefined,conditions:[condition]})).toBe(true);
    expect(hasLiveTree({...emptyPlan(),objective:true,actions:[action],supports:'parent/branch'})).toBe(false);
    expect(hasLiveTree({...embedded,deletedOn:'today'})).toBe(false);
    expect(hasLiveTree({...embedded,collection:{type:'studio',title:'Notes',entries:[]}})).toBe(false);
  });

  it('keeps the original private action separate from the proposed tree steps',()=>{
    const row:Stream={id:'work',owner_id:'owner',customer:'plant',title:'Waste',revision:4,plan:embedded};
    expect(workSources([row],'owner','plant')).toEqual([row]);
    const day=picture([row],'2026-12-21');
    expect(day.work).toEqual([row]);
    expect(day.queue).toMatchObject([{id:row.id,tree:false,what:action.what,who:action.who}]);
    const legacy=separate({...embedded,kind:undefined,steps:undefined,actions:[action,
      {...action,id:'weigh',what:'Weigh each batch',who:'',due:''}]});
    expect(legacy).toEqual({...embedded,kind:undefined});
    expect(hasLiveTree(legacy)).toBe(true);
  });

  it('hides a removed tree while preserving private work and restores its original branches and links',()=>{
    const hidden=changeTree(embedded,true);
    expect(hasLiveTree(hidden)).toBe(false);
    expect(hidden).toMatchObject({kind:'work',actions:[action],supports:embedded.supports,evidenceLinks:{work:['notes']}});
    const restored=changeTree(JSON.parse(JSON.stringify(hidden)),false);
    expect(hasLiveTree(restored)).toBe(true);
    expect(restored).toMatchObject({...embedded,history:expect.any(Array)});
  });
});
