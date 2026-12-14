import {expect,it} from 'vitest';
import {dailyRequest,dayContext,picture} from '../work/briefing';
import {emptyPlan,type Stream} from '../work/tracker';

const row:Stream={owner_id:'owner',customer:'factory',title:'Factory plan',id:'tree',revision:1,plan:{...emptyPlan(),kind:'tree',outcome:'Check weight',conditions:[{id:'1',text:'A common method'}],steps:[{id:'a',condition:'1',what:'Agree sampling'}]}};
const work:Stream={...row,title:'Comparison',id:'work',plan:{...emptyPlan(),note:'private note',review:'2026-12-14',supports:'tree/a',actions:[{id:'a',what:'Review log',who:'Sam',done:false,due:'2026-12-12'}]}};
it('distinguishes a greeting from a question or instruction with extra context',()=>{
  expect(dailyRequest('Morning Luna, where are we?')).toBe(true);
  expect(dailyRequest('Good morning Luna, start a walk')).toBe(false);
  expect(dailyRequest('Where are we on quality?')).toBe(false);
});
it('keeps proposed steps out of both agreement and due counts',()=>{
  expect(picture([row]).queue).toEqual([]);
  const b=picture([row,work],'2026-12-14');
  expect(b.due.map(a=>a.what)).toEqual(['Review log','Review workstream']);
  expect(b.edges.get('tree/a')).toContain('Agree sampling');
});
it('keeps notes, ids and document links out and distinguishes failed loads',()=>{
  const data=dayContext('Factory',[row,work],[{kind:'Report',href:'secret',name:'Log',at:1}],[]);
  expect(data).not.toMatch(/private note|secret|tree\/a|owner_id/);
  expect(JSON.parse(data).privateWork[0].supports).toContain('Agree sampling');
  expect(JSON.parse(dayContext('Factory',null,null,[])).plans).toBeNull();
});
