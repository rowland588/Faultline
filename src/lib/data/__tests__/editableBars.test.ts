import { describe, it, expect } from 'vitest';
import { editableBars } from '../editableBars';
import type { ChartSpec, Series } from '../outputs';

const spec: ChartSpec = {title:'Handover', type:'bar', resultId:'R1', measure:0};
const series: Series = {labels:['West','East'], values:[12.25,0], measure:'Minutes', unit:'min', notes:[], total:12.25};
describe('PowerPoint workbook plots', () => {
  it('keeps zeros and decimals with the same categories when reversing horizontal bars', () => {
    expect(editableBars(spec,series)).toMatchObject({
      data:{labels:['East','West'], values:[0,12.25]}, direction:'bar', format:'#,##0.00',
    });
    expect(editableBars({...spec,type:'column'}, series)).toMatchObject({
      data:{labels:['West','East'],values:[12.25,0]}, direction:'col',
    });
    expect(series.labels).toEqual(['West','East']);
    expect(series.values).toEqual([12.25,0]);
  });
  it('keeps the existing graphic when replacing it could lose meaning', () => {
    for (const s of [{target:0},{note:'Use matched shifts'},{percent:true},{compareResultId:'R2'},
      {xLabel:'Day'},{type:'pareto' as const}]) {
      expect(editableBars({...spec,...s},series)).toBeUndefined();
    }
    for (const s of [{values:[0,0]},{values:[null,1]},{values:[1,-1]},{values:[1,1.005]},
      {values:[1,Infinity]},{labels:['East','East']},{labels:['East','A department with a long name']},
      {unit:'%'},{notes:['Excludes holidays']},{compare:[1,2]}]) {
      expect(editableBars(spec,{...series,...s})).toBeUndefined();
    }
  });
});
