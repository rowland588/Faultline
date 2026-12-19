import {describe,expect,it} from 'vitest';
import type {Receipt} from '../returnedStudy';
import {reviewStudy} from '../studyReview';

const form=(columns:string[],rows:string[][]):Receipt=>({
  tree:'study',node:'weigh',document:'sheet',digest:'abc',page:0,columns,fields:['','','',''],
  original:[{run:1,cells:['A7','Packing','?','0']}],rows:rows.map((cells,i)=>({run:i+1,cells}))
});
const headings=['Run','Location','Bread (g)','Dough (g)'];

describe('Separate checked mass readings',()=>{
  it('keeps the corrected reading, measured zero and blank distinct without a combined total',()=>{
    const review=reviewStudy(form(headings,[['A7','Packing','125','0'],['A8','Packing','','20']]))!;
    expect(review.finding).toBe('Row 1 · Bread 125 g · Dough 0 g. Row 2 · Bread missing · Dough 20 g.');
    expect(review.limit).toContain('missing');
    expect(review.next).toContain('throughput');
  });
  it('uses the actual stream names outside the bakery',()=>{
    expect(reviewStudy(form(['Trim (g)','Sprue (g)'],[['12','4']]))?.finding).toBe('Row 1 · Trim 12 g · Sprue 4 g.');
  });
  it('retains explicit kilogram units even with reversed columns',()=>{
    const review=reviewStudy(form(['Dough waste (kg)','Bread waste kg'],[['0.005','1.1']]))!;
    expect(review.finding).toBe('Row 1 · Dough 0.005 kg · Bread 1.1 kg.');
  });
  it('does not infer quantities from rates, duplicated streams, mixed units or unverified values',()=>{
    for(const columns of [['Bread (kg/h)','Dough (kg)'],['Bread (g)','Bread waste (g)'],
      ['Bread (g)','Dough (kg)'],['Bread (g)','Dough (g)','Total (g)']]){
      expect(reviewStudy(form(columns,[columns.map(()=>'1')]))?.finding).not.toContain('Bread');
    }
    for(const value of ['-5','2e4','1,200','1 kg','?']){
      expect(reviewStudy(form(headings,[['A7','Packing',value,'0']]))?.finding??'').not.toContain('Bread');
    }
    expect(reviewStudy(form(headings,[['A7','Total','125','0']]))?.finding).toContain('total');
  });
});
