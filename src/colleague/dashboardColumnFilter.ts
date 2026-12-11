import type { Filter } from '../lib/workbook/query';

export interface DashboardColumnFilter { field:string; resultId?:string; value?:string; range?:[number,number] }
export type ColumnEdit = DashboardColumnFilter & { remove?:boolean; selected?:boolean };

export function readColumnEdit(words:string):ColumnEdit | undefined {
  const clean=words.trim().replace(/^(?:luna[, ]+)?(?:please |(?:can|could|would) you (?:please )?)?/i,'').replace(/[.?!]+$/,'').trim();
  const here=/(?:\s+(?:just |only )?(?:on|for|in) (?:just )?this (?:chart|panel|measure|kpi)(?: only)?|\s+here)$/i;
  const selected=here.test(clean) ? {selected:true} : {};
  const text=clean.replace(here,'').trim();
  const tidy=(field:string)=>field.trim().replace(/^["“']|["”']$/g,'').trim();
  const number='(-?\\d+(?:\\.\\d+)?)';
  const range=text.match(new RegExp('^(?:add (?:a |an )?(?:range )?filter (?:for|on) |filter (?:by )?)(.{1,80}?) (?:between|from) '+number+' (?:and|to) '+number+'$','i'));
  if (range) return {...selected,field:tidy(range[1]),range:[Number(range[2]),Number(range[3])]};
  const set=/^(?:add (?:a |an )?filter (?:for|on) |filter (?:by )?)(.{1,80}?)\s*(?:=|\s+to\s+|\s+equals\s+)\s*(.{1,100})$/i.exec(text);
  if (set) return {...selected,field:tidy(set[1]),value:tidy(set[2])};
  const create=/^(?:add|create|include|give me) (?:a |an )?(?:range )?filter (?:for|on|by) (.{1,80})$/i.exec(text) ?? /^(?:add|create) (?:a |an )?(.{1,80}?) (?:range )?filter$/i.exec(text);
  if (create) return {...selected,field:tidy(create[1])};
  const remove=/^remove (?:the )?(.{1,80}?) filter$/i.exec(text);
  if(remove) return {...selected,field:tidy(remove[1]),remove:true};
}

export function workbookColumnFilter(rule:DashboardColumnFilter,columns:readonly {name:string;type:string}[],source:string): Filter | undefined {
  const matches=columns.filter(c=>c.name.trim().toLowerCase()===rule.field.toLowerCase());
  if(matches.length!==1) throw new Error('“'+source+'” has '+(matches.length?'several columns':'no column')+' matching “'+rule.field+'”. Choose a field shared by the dashboard sources.');
  const column=matches[0].name;
  if(rule.range) {
    const [from,to]=rule.range;
    if(!Number.isFinite(from)||!Number.isFinite(to)||from>to) throw new Error('Enter a minimum at or below the maximum.');
    if(!/^(?:number|numeric|integer|decimal)$/i.test(matches[0].type)) throw new Error('“'+column+'” in “'+source+'” needs an exact value. A numeric range requires a number column.');
    return {column,op:'between',from,to};
  }
  if(rule.value!==undefined && rule.value!=='') return {column,op:'eq',value:rule.value};
}
