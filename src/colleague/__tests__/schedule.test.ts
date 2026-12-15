import {expect,it} from 'vitest';
import {bar,monthGrid,overlaps,scheduled} from '../work/schedule';
import {emptyPlan,type Stream} from '../work/tracker';
import {workProposal} from '../work/workAdvice';

const row:Stream={id:'blend',customer:'mill',title:'Blend',owner_id:'1',revision:1,plan:{
  ...emptyPlan(),review:'2028-03-06',
  actions:[{id:'a',what:'Check',who:'Sam',start:'2028-02-28',due:'2028-03-02',done:false},
    {id:'b',what:'Audit',who:'',due:'',done:false}]
}};
it('handles local leap dates, month boundaries and January rollover',()=>{
  const feb=monthGrid('2028-03-31',-1);
  expect(feb.offset).toBe(1);expect(feb.days).toHaveLength(29);
  expect(monthGrid('2027-12-31',1).first).toBe('2028-01-01');
  const [action,review,unscheduled]=scheduled([row]);
  expect(overlaps(action,'2028-02-29')).toBe(true);
  expect(overlaps(action,'2028-03-03')).toBe(false);
  expect(overlaps(unscheduled,feb.first,feb.last)).toBe(false);
  expect(review.from).toBe(review.to);
  expect(parseFloat(bar(action,feb.days).width)).toBeCloseTo(200/29);
  expect(parseFloat(bar(action,monthGrid('2028-03-01').days).width)).toBeCloseTo(200/31);
});
it('keeps meetings out and preserves a due-only milestone without assuming a start date',()=>{
  expect(scheduled([{...row,plan:{...row.plan,kind:'tree'}}])).toEqual([]);
  const [milestone]=scheduled([{...row,plan:{...row.plan,actions:[{...row.plan.actions[0],start:undefined}]}}]);
  expect(milestone.from).toBe('2028-03-02');
});
it('reschedules in a Luna draft without overwriting the saved action or reversing its dates',()=>{
  const ask=(start:string)=>workProposal(row.plan,row.title,'',JSON.stringify({reply:'Draft',changes:{actions:[{number:1,start}]}}));
  expect(ask('2028-03-01').next.actions[0]).toMatchObject({start:'2028-03-01',due:'2028-03-02',id:'a'});
  expect(row.plan.actions[0].start).toBe('2028-02-28');
  expect(()=>ask('2028-03-03')).toThrow();
});
