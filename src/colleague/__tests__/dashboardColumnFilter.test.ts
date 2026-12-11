import {describe,expect,it} from 'vitest';
import {readColumnEdit,workbookColumnFilter} from '../dashboardColumnFilter';
const columns=[{name:'Shift',type:'text'},{name:'Pressure',type:'number'}];
describe('workbook filters requested in conversation',()=>{
  it('understands add, select and remove instructions and leaves discussion alone',()=>{
    expect(readColumnEdit('Luna, can you add a filter for Shift?')).toEqual({field:'Shift'});
    expect(readColumnEdit('Filter Shift to Nights')).toEqual({field:'Shift',value:'Nights'});
    expect(readColumnEdit('Filter Shift to Nights on this chart')).toEqual({field:'Shift',value:'Nights',selected:true});
    expect(readColumnEdit('Remove the Shift filter')).toEqual({field:'Shift',remove:true});
    expect(readColumnEdit('What would happen if I add a Shift filter?')).toBeUndefined();
    expect(readColumnEdit('Never add a Shift filter')).toBeUndefined();
  });
  it('uses sheet types and inclusive bounds and rejects unavailable or invalid ranges',()=>{
    expect(readColumnEdit('Filter Pressure between -2 and 8.5')).toEqual({field:'Pressure',range:[-2,8.5]});
    expect(workbookColumnFilter({field:'pressure',range:[-2,8.5]},columns,'Cell')).toEqual({column:'Pressure',op:'between',from:-2,to:8.5});
    expect(()=>workbookColumnFilter({field:'Shift',range:[1,3]},columns,'Cell')).toThrow('exact value');
    expect(()=>workbookColumnFilter({field:'Crew'},columns,'Packing')).toThrow('Packing');
    expect(()=>workbookColumnFilter({field:'Pressure',range:[5,2]},columns,'Cell')).toThrow('minimum');
  });
});
