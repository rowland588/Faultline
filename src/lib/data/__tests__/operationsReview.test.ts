import { describe, expect, it } from 'vitest';
import { operationsReview, productionPair } from '../operationsReview';
import type { DataResult } from '../outputs';

function reading(name:string, columns:string[], values:number[][]): DataResult {
  const groups=values.map((v,i)=>({key:['Line '+(i+1),'2026-12-07'],values:v,rows:1,refs:['D'+(i+2)]}));
  return {id:name,title:name,source:{kind:'workbook',id:name,name,sheet:'Daily'},query:{},at:0,
    result:{sheet:'Daily',groupBy:['Line','Day by day'],measures:columns.map(c=>'sum of '+c),groups,
      totals:columns.map((_,i)=>values.reduce((n,row)=>n+row[i],0)),rowsScanned:groups.length,rowsMatched:groups.length,groupsTotal:groups.length,skipped:[],notes:[]}};
}
const production=()=>reading('Packing.xlsx',['Units produced','Target units'],[[9,10],[2,1]]);

describe('production plan review',()=>{
  it('requires explicit additive quantities with the same unit and an unambiguous pairing',()=>{
    expect(productionPair(['Target cases','Actual cases'])).toMatchObject({unit:'case'});
    for (const columns of [['Good units'],['Good units','Plan packs'],['Good units','Actual units','Plan units'],['Good units per hour','Planned units']])
      expect(productionPair(columns)).toBeUndefined();
  });
  it('keeps production but withholds stop rankings when line dates are swapped',()=>{
    const r=production(), stop=reading('Stops.xlsx',['Minutes'],[[90],[5]]);
    r.result.groups[1].key[1]='2026-12-08';
    stop.result.groups[0].key[1]='2026-12-08';
    const review=operationsReview([r,stop]);
    expect(review?.hasStops).toBe(false);
    expect(review?.rows.map(row=>row.minutes)).toEqual([undefined,undefined]);
    expect(review?.investigation.join(' ')).toContain('Stop minutes excluded');
    stop.result.groups.reverse();
    stop.result.groups.forEach(g=>{g.key[1]=g.key[0]==='Line 1'?'2026-12-07':'2026-12-08';});
    expect(operationsReview([r,stop])?.rows.map(row=>row.minutes)).toEqual([90,5]);
    stop.result.groupBy[1]='Date by week';
    expect(operationsReview([r,stop])?.hasStops).toBe(false);
  });
  it('distinguishes the net outcome and the line shortfall',()=>{
    const review=operationsReview([production()]);
    expect(review?.balance).toBe('Output met plan overall.');
    expect(review?.rows.map(r=>r.gap)).toEqual([1,-1]);
    expect(review?.investigation[0]).toContain('Line 1');
  });
  it('withholds comparisons when the line listing or the planned figures are incomplete',()=>{
    const r=production(); r.result.groupsTotal++;
    expect(operationsReview([r])).toBeUndefined();
    r.result.groupsTotal--;r.result.skipped.push({measure:'sum of Target units',count:1,refs:['D4']});
    expect(operationsReview([r])).toBeUndefined();
    expect(operationsReview([production(),production()])).toBeUndefined();
  });
  it('ranks identically named lines at different sites independently and checks stop scope',()=>{
    const r=production();
    r.result.groupBy=['Site','Line','Day by day'];
    r.result.groups.forEach((g,i)=>{g.key=[i?'Birch':'Alder','Line 01','2026-12-07'];});
    const stop=reading('Stops.xlsx',['Minutes'],[[3]]);
    expect(operationsReview([r,stop])?.rows.map(row=>[row.line,row.gap])).toEqual([['Alder · Line 01',1],['Birch · Line 01',-1]]);
    expect(operationsReview([r,stop])?.hasStops).toBe(false);
    stop.result.groupBy=r.result.groupBy;
    stop.result.groups[0].key=r.result.groups[1].key;
    expect(operationsReview([r,stop])?.rows.map(row=>row.minutes)).toEqual([undefined,3]);
  });
  it('keeps incompatible event periods, different filters and ambiguous minutes out of the comparison',()=>{
    const r=production(), stop=reading('Stops.xlsx',['Minutes'],[[3]]);
    expect(operationsReview([r,stop])?.hasStops).toBe(true);
    stop.result.groups[0].key[1]='2026-12-08';
    expect(operationsReview([r,stop])?.hasStops).toBe(false);
    stop.result.groups[0].key[1]='2026-12-07';stop.query.filters=[{column:'Shift',op:'eq',value:'A'}];
    expect(operationsReview([r,stop])?.hasStops).toBe(false);
    expect(operationsReview([r,reading('Training.xlsx',['Minutes'],[[3]])])?.hasStops).toBe(false);
  });
});
