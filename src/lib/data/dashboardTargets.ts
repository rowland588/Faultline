import { derivedAt, derivedSaid } from '../workbook/derive';
import { productionQuantity, siteAxis, lineAxis } from './operationsReview';
import type { DataResult } from './outputs';

/** Limits are expressed in the displayed units, including percentage points. */
export interface DashboardTarget { direction: 'at-least' | 'at-most'; value: number; warning?: number }
export type DashboardTargets = Record<string, DashboardTarget>;
interface Reading { result: DataResult; index: number; name: string }
interface Status { tone: 'good' | 'bad' | 'warning' | 'neutral'; label: string; detail?: string }

export function validDashboardTarget(target:DashboardTarget) {
  const min=target.direction==='at-least';
  return (min || target.direction==='at-most') && Number.isFinite(target.value)
    && (target.warning===undefined || (Number.isFinite(target.warning) && (min ? target.warning<target.value : target.warning>target.value)));
}

function usable(r: DataResult, index: number) {
  const q=r.result;
  return q.rowsMatched > 0 && typeof q.totals[index] === 'number' && Number.isFinite(q.totals[index])
    && !q.skipped.some(skip=>skip.count && skip.measure===q.measures[index])
    && !q.notes.some(note=>/rest were not counted/i.test(note));
}

function matchingScope(a: DataResult, p: DataResult) {
  if (a.id===p.id) return true;
  const group=a.result.groupBy;
  if (!group.some(s=>siteAxis.test(s)) || !group.some(s=>lineAxis.test(s)) || !group.some(s=>/ by (day|week|month|year)$/i.test(s))
      || JSON.stringify(group)!==JSON.stringify(p.result.groupBy)) return false;
  const comparableFilters=(r: DataResult,lifecycle: string)=> ((r.query.filters ?? []) as {column:string;op:string;value?:unknown}[])
    .filter(f=>!(f.column.toLowerCase()==='state' && f.op==='eq' && String(f.value).toLowerCase()===lifecycle))
    .map(f=>JSON.stringify(f)).sort();
  if (JSON.stringify(comparableFilters(a,'posted'))!==JSON.stringify(comparableFilters(p,'current'))) return false;
  const keys=(r: DataResult)=>r.result.groups.map(g=>JSON.stringify(g.key)).sort();
  return [a,p].every(r=>r.result.groups.length && r.result.groupsTotal===r.result.groups.length && !r.result.top && !r.result.only)
    && JSON.stringify(keys(a))===JSON.stringify(keys(p));
}

export function dashboardStatuses(results: readonly DataResult[], targets: DashboardTargets = {}) {
  const readings: Reading[]=results.flatMap(result=>result.result.measures.map((m,index)=>({result,index,name:/^sum of (.+)$/i.exec(m)?.[1] ?? ''})));
  const plans=readings.filter(r=>productionQuantity(r.name)?.kind==='plan');
  const statuses=new Map<string,Status>();
  for (const {result:r,index,name} of readings) {
    const key=r.id+'/'+index;
    let target=targets[key];
    let detail: string | undefined;
    const raw=r.result.totals[index];
    const percent=derivedSaid(1,derivedAt(r.result,index))?.endsWith('%') ?? false;
    const shown=typeof raw==='number' ? raw*(percent?100:1) : NaN;
    const quantity=productionQuantity(name);
    if (!target && quantity?.kind==='actual') {
      const matches=plans.filter(p=>productionQuantity(p.name)?.unit===quantity.unit && matchingScope(r,p.result));
      if(matches.length===1 && usable(matches[0].result,matches[0].index)) {
        const p=matches[0], value=p.result.result.totals[p.index] as number;
        if(value>0) {
          target={direction:'at-least',value};
          detail='Plan '+value.toLocaleString('en-GB')+' · '+p.result.source.name+' › '+p.result.result.sheet;
        }
      }
    }
    if(!target || !validDashboardTarget(target)) continue;
    if(!usable(r,index)) {statuses.set(key,{tone:'neutral',label:'Insufficient data'}); continue;}
    const meets=target.direction==='at-most' ? shown<=target.value : shown>=target.value;
    const near=!meets && target.warning!==undefined && (target.direction==='at-most' ? shown<=target.warning : shown>=target.warning);
    const label=meets?'On target':near?'Near target':target.direction==='at-most'?'Above limit':'Below target';
    statuses.set(key,{tone:meets?'good':near?'warning':'bad',label,detail:detail ?? (target.direction==='at-most'?'Maximum ':'Minimum ')+target.value.toLocaleString('en-GB',{maximumFractionDigits:8})+(percent?'%':'')});
  }
  return statuses;
}
