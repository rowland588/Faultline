import { describe, expect, it } from 'vitest';
import { workbookLabels, applyEdition, type WorkbookEdition } from '../dashboardEditions';
import { scopedDashboardQuery } from '../dashboardView';
import { dashboardEdit } from '../dashboardDesignEdit';

const first: WorkbookEdition = {sourceId:'one',name:'Production',hash:'aaa',from:'2026-06-01',to:'2026-06-07'};
const second: WorkbookEdition = {sourceId:'two',name:'Production',hash:'bbb',from:'2026-06-08',to:'2026-06-14'};
const original = {active:[first],retired:[]};
describe('weekly dashboard data',()=>{
  it('names the sheets used by each namesake workbook and keeps a single control per source',()=>{
    const issue={source:{kind:'workbook' as const,id:'row',sourceId:'a',name:'Finishing',sheet:'Issues'},query:{},title:'Material'};
    const cases={...issue,source:{...issue.source,sourceId:'b',sheet:'Complaints'},title:'Quality'};
    const other={...issue,source:{...issue.source,id:'c',sourceId:undefined,name:'Orders'}};
    expect([...workbookLabels([issue,cases,issue,{...issue,query:{sheet:'Returns'}},other])]).toEqual([
      ['a','1 of 2 · Finishing · Issues, Returns'],['b','2 of 2 · Finishing · Complaints'],['c','Orders']
    ]);
    expect(workbookLabels([issue,{...cases,query:{sheet:'Issues'}}]).get('b')).toBe('2 of 2 · Finishing · Issues · Quality');
  });
  it('retains history and rejects overlap, reversal to a retired file and incomplete cumulative updates',()=>{
    const both=applyEdition(original,second,'append');
    expect(applyEdition(both,{...second,name:'Copy.xlsx'},'append')).toBe(both);
    expect(()=>applyEdition(both,{...second,hash:'new',sourceId:'overlap',from:'2026-06-06'},'append')).toThrow(/overlap/);
    expect(()=>applyEdition(both,{...second,hash:'new',sourceId:'subset'},'replace')).toThrow(/history/);
    const fixed={...second,hash:'correct',sourceId:'fix'};
    const correction=applyEdition(both,fixed,'correct');
    expect(correction).toEqual({active:[first,fixed],retired:[second]});
    expect(()=>applyEdition(correction,second,'correct')).toThrow(/superseded/);
    const cumulative={...fixed,sourceId:'full',hash:'all',from:first.from};
    expect(applyEdition(correction,cumulative,'replace')).toEqual({active:[cumulative],retired:[second,first,fixed]});
    expect(both.active).toEqual([first,second]);
  });
  it('applies a shared filter without changing scalar grain and rejects an ambiguous field',()=>{
    const q={measures:[{op:'sum' as const,column:'Cost'}]};
    const slice={line:'P1',period:'2026-06'};
    const columns=[{name:'Packing line',type:'text'},{name:'Work date',type:'date'}];
    expect(scopedDashboardQuery(q,slice,0,columns,'Packing cost')).toEqual({...q,filters:[
      {column:'Packing line',op:'eq',value:'P1'}, {column:'Work date',op:'between',from:'2026-06-01',to:'2026-06-30'}]});
    expect(()=>scopedDashboardQuery(q,slice,0,[],'Monthly wages')).toThrow(/Monthly wages/);
    expect(()=>scopedDashboardQuery(q,slice,0,[...columns,{name:'Invoice date',type:'date'}],'Wages')).toThrow(/date field/);
  });
  it('distinguishes discussing a chart from directing a design change',()=>{
    expect(dashboardEdit('Why use a pie chart?')).toBeUndefined();
    expect(dashboardEdit('Change the downtime bar chart to a pie chart and move it to the top')).toEqual({type:'pie',position:'first'});
  });
});
