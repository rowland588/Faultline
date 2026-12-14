import {expect,it} from 'vitest';
import {figures,quickAnswer,recall,type Pin} from '../work/continuity';
import {dayContext} from '../work/briefing';
import {emptyPlan,type Plan} from '../work/tracker';
import type {DataResult} from '../../lib/data/outputs';

const first:Pin={id:'1',kind:'Evidence',at:1,node:'a',text:'Shift check',reading:{metric:'Giveaway',unit:'%',value:5,goal:'Lower'}};
const second:Pin={...first,id:'2',at:2,reading:{...first.reading!,value:4}};
const plan:Plan={...emptyPlan(),kind:'tree',conditions:[{id:'a',text:'Standard is clear'},{id:'b',text:'Other'}],pins:[second,first]};
it('compares matching readings in recording order on one node only',()=>{
  expect(quickAnswer('what changed',recall(plan,'a'))).toContain('-1 percentage points · towards goal');
  for(const older of [{...first,node:'b'},{...first,reading:{...first.reading!,unit:'kg'}}]){
    expect(recall({...plan,pins:[second,older]})[0].detail).toContain('baseline');
  }
  expect(recall({...plan,conditions:[]})).toEqual([]);
  expect(quickAnswer('what changed for the team',recall(plan))).toBeUndefined();
});
it('keeps private notes, conversation, resolved items and URLs out of the daily snapshot',()=>{
  const p={...plan,discussion:['SECRET'],note:'SECRET',pins:[{...first,text:'SECRET',kind:'Question' as const,closed:true},
    {...second,source:{name:'Sample',kind:'Analysis',href:'/SECRET',at:1,figures:'Total 30'}}]};
  const context=dayContext('Sample',[{id:'x',title:'Losses',customer:'sample',owner_id:'u',revision:1,plan:p}],[],[]);
  expect(context).toContain('Total 30');
  expect(context).not.toContain('SECRET');
});
it('copies numerical totals and caveats without raw values',()=>{
  const result={source:{name:'Sample'},result:{sheet:'Weights',measures:['Count','Name'],totals:[5,'SECRET'],rowsMatched:8,rowsScanned:10,skipped:[{measure:'Count',count:3}],notes:['Incomplete']}} as unknown as DataResult;
  expect(figures(result)).toBe('Sample · Weights · 8 of 10 rows matched · Count = 5 · Count skipped 3 · Incomplete');
});
