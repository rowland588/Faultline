import {describe, expect, it} from 'vitest';
import {comparisonProfile, comparisonScale} from '../comparisonProfile';

describe('visual comparison scales', () => {
  it('keeps the same scale for capability indices across different stages', () => {
    const headings = ['Measure','Cp','Cpk','What it says'];
    const rows = [['Divider','0.37','0.36','Variation'],['Packing','1.33','0.43','Centring']];
    expect(comparisonProfile(headings, rows[0], rows)).toEqual([null, 0.37 / 1.33, 0.36 / 1.33, null]);
    expect(comparisonScale({headings, rows})).toContain('one scale across all stages');
  });
  it('compares exact paired quantities and leaves text, mixed units, identifiers and negative values alone', () => {
    const h = ['Measure','Line A','Line B'];
    expect(comparisonProfile(h,['Time','0 min','12 min'])).toEqual([null,0,1]);
    expect(comparisonProfile(h,['Cost','£1,200','£800'])).toEqual([null,1,2/3]);
    expect(comparisonProfile(['Measure','Mass (kg)','Time (min)'], ['Packing','10','5'])).toBeUndefined();
    expect(comparisonProfile(['Measure','Total cost','Crew size'], ['Packing','100','5'])).toBeUndefined();
    for (const row of [['Time','2 s','3 min'],['Speed','~10','12'],['Serial','42','35'],['Cost','-1','2'],['Code','3','4']])
      expect(comparisonProfile(h,row)).toBeUndefined();
  });
});
