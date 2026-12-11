import { describe, expect, it } from 'vitest';
import type { DataResult } from '../outputs';
import { dashboardStatuses, validDashboardTarget } from '../dashboardTargets';
import { reportHtmlDocument } from '../reportHtml';

function reading(id:string, column:string, value:number, site='Alder'):DataResult {
  const measure='sum of '+column;
  return {id,title:column,query:{filters:[],measures:[{op:'sum',column}]},source:{id,kind:'workbook',name:id},at:1,
    result:{sheet:'Production',measures:[measure],rowsMatched:2,rowsScanned:2,groupsTotal:1,totals:[value],
      groupBy:['Site','Line','Day by month'],groups:[{key:[site,'Line 01','2025-01'],values:[value],rows:2,refs:[]}],notes:[],skipped:[]}};
}

describe('Excel dashboard targets',()=>{
  it('compares actual and plan in matching visible scope, including equality',()=>{
    const a=reading('A','Good units',95),p=reading('P','Planned units',100);
    expect(dashboardStatuses([a,p]).get('A/0')).toMatchObject({tone:'bad',label:'Below target'});
    expect(dashboardStatuses([a,reading('P','Planned units',95)]).get('A/0')?.tone).toBe('good');
    expect(dashboardStatuses([a,p]).has('P/0')).toBe(false);
    expect(dashboardStatuses([a,reading('P','Planned units',100,'Birch')]).size).toBe(0);
    expect(dashboardStatuses([a,p,reading('P2','Planned units',100)]).size).toBe(0);
    expect(dashboardStatuses([a,reading('P','Planned cases',100)]).size).toBe(0);
    p.query.filters=[{column:'SKU',op:'eq',value:'Frozen'}];
    expect(dashboardStatuses([a,p]).size).toBe(0);
  });
  it('leaves unqualified waste neutral, and respects a maximum, warning edge and missing records',()=>{
    const w=reading('W','Waste kg',10);
    expect(dashboardStatuses([w]).size).toBe(0);
    const status=(n:number)=>dashboardStatuses([reading('W','Waste kg',n)],{'W/0':{direction:'at-most',value:10,warning:12}}).get('W/0')?.tone;
    expect([0,10,12,13].map(status)).toEqual(['good','good','warning','bad']);
    w.result.rowsMatched=0;
    expect(dashboardStatuses([w],{'W/0':{direction:'at-most',value:10}}).get('W/0')?.tone).toBe('neutral');
    expect(validDashboardTarget({direction:'at-least',value:5,warning:6})).toBe(false);
    expect(validDashboardTarget({direction:'at-most',value:NaN})).toBe(false);
  });
  it('uses displayed percent units, and carries labels into the downloadable HTML',()=>{
    const r=reading('M','OEE',0.82);
    r.result.derived=[{as:'OEE',op:'ratio',a:'Good seconds',b:'Planned seconds',format:'percent'}];
    const html=reportHtmlDocument({dashboard:true,targets:{'M/0':{direction:'at-least',value:85,warning:80}},
      report:{id:'h',title:'Review',form:'report',at:0,updated:0,version:1,sections:[{id:'x',kind:'table',heading:'OEE',resultId:r.id,evidence:[r.id]}]},
      results:new Map([[r.id,r]]),charts:new Map(),printed:'Today'});
    expect(html).toContain('data-tone="warning"');expect(html).toContain('Near target');expect(html).toContain('Minimum 85%');
  });
});

describe('Operating ranges and attributable loss',()=>{
  it('checks both inclusive boundaries and both warning bands',()=>{
    const target={direction:'between' as const,value:10,upper:20,warning:2};
    expect([7,8,10,20,22,23].map(n=>dashboardStatuses([reading('M','Average fill',n)],{'M/0':target}).get('M/0')?.tone))
      .toEqual(['bad','warning','good','good','warning','bad']);
    expect(validDashboardTarget({...target,upper:10})).toBe(false);
    expect(validDashboardTarget({...target,warning:-1})).toBe(false);
  });
  it('shows a reconciled recorded contribution and suppresses incomplete or ambiguous rankings',async()=>{
    const {lossContribution}=await import('../dashboardAnalysis');
    const r=reading('W','Waste kg',100);
    const q=r.result;
    q.groupBy=['Reason']; q.groupsTotal=2;
    q.groups=['Trim','Damaged'].map((key,i)=>({key:[key],values:[i===0?75:25],refs:[],rows:1}));
    expect(lossContribution(r,0)).toMatchObject({label:'Trim',percentage:'75%',detail:'75 of 100 recorded Waste kg.'});
    q.groupsTotal=3;expect(lossContribution(r,0)).toBeUndefined();
    q.groupsTotal=2;q.groups[0].values[0]=25;expect(lossContribution(r,0)).toBeUndefined();
    q.groups[0].values[0]=74;expect(lossContribution(r,0)).toBeUndefined();
    q.groups[0].values[0]=75;q.derived=[{as:'Waste kg',op:'ratio',a:'Waste',b:'Output',format:'percent'}];
    expect(lossContribution(r,0)).toBeUndefined();
  });
});
