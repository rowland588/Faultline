import { derivedAt, derivedSaid } from '../workbook/derive';
import { productionComparisons } from './operationsReview';
import type { DataResult } from './outputs';

/** Limits are expressed in the displayed units, including percentage points. */
export interface DashboardTarget { direction: 'at-least' | 'at-most' | 'between'; value: number; upper?: number; warning?: number }
export type DashboardTargets = Record<string, DashboardTarget>;
interface Status { tone: 'good' | 'bad' | 'warning' | 'neutral'; label: string; detail?: string }

export function validDashboardTarget(target:DashboardTarget) {
  if (target.direction==='between') return Number.isFinite(target.value) && typeof target.upper==='number' && Number.isFinite(target.upper) && target.upper>target.value
    && (target.warning===undefined || (Number.isFinite(target.warning) && target.warning>0));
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

export function dashboardStatuses(results: readonly DataResult[], targets: DashboardTargets = {}) {
  const readings=results.flatMap(result=>result.result.measures.map((_,index)=>({result,index})));
  const comparisons=productionComparisons(results);
  const statuses=new Map<string,Status>();
  for (const {result:r,index} of readings) {
    const key=r.id+'/'+index;
    let target=targets[key];
    let detail: string | undefined;
    const raw=r.result.totals[index];
    const percent=derivedSaid(1,derivedAt(r.result,index))?.endsWith('%') ?? false;
    const shown=typeof raw==='number' ? raw*(percent?100:1) : NaN;
    const pair=comparisons.find(c=>c.actual.result===r && c.actual.index===index);
    if (!target && pair && usable(pair.plan.result,pair.plan.index)) {
      const p=pair.plan, value=p.result.result.totals[p.index] as number;
      if(value>0) {
        target={direction:'at-least',value};
        detail='Plan '+value.toLocaleString('en-GB')+' · '+p.result.source.name+' › '+p.result.result.sheet;
      }
    }
    if(!target || !validDashboardTarget(target)) continue;
    if(!usable(r,index)) {statuses.set(key,{tone:'neutral',label:'Insufficient data'}); continue;}
    if (target.direction==='between' && target.upper!==undefined) {
      const distance=Math.max(target.value-shown,shown-target.upper,0);
      const tone=distance===0 ? 'good' : distance<=(target.warning ?? 0) ? 'warning' : 'bad';
      statuses.set(key,{tone,label:tone==='good'?'Within range':tone==='warning'?'Near range':shown<target.value?'Below range':'Above range',
        detail:'Target '+target.value.toLocaleString('en-GB',{maximumFractionDigits:8})+'–'+target.upper.toLocaleString('en-GB',{maximumFractionDigits:8})+(percent?'%':'')});
      continue;
    }
    const meets=target.direction==='at-most' ? shown<=target.value : shown>=target.value;
    const near=!meets && target.warning!==undefined && (target.direction==='at-most' ? shown<=target.warning : shown>=target.warning);
    const label=meets?'On target':near?'Near target':target.direction==='at-most'?'Above limit':'Below target';
    statuses.set(key,{tone:meets?'good':near?'warning':'bad',label,detail:detail ?? (target.direction==='at-most'?'Maximum ':'Minimum ')+target.value.toLocaleString('en-GB',{maximumFractionDigits:8})+(percent?'%':'')});
  }
  return statuses;
}
