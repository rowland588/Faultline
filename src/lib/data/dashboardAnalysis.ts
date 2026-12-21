import type { DataResult } from './outputs';
import { derivedAt, derivedSaid } from '../workbook/derive';

/** Follow the named inputs of this figure only. Two missing inputs can be
 * on the same row, so never add their exclusion counts together. */
export function dashboardGap(r: DataResult, index: number): string | undefined {
  const q = r.result;
  if (q.notes.some(n => /rest were not counted/i.test(n))) return 'Partial · group limit reached';
  if (!q.skipped.length) return;
  const derived = derivedAt(q, index);
  const inputs = new Set([q.measures[index]]);
  for (let i = index; i >= 0; i--) {
    if (!inputs.has(q.measures[i])) continue;
    const calculation = derivedAt(q, i);
    if (!calculation) continue;
    inputs.add(calculation.a);
    if (calculation.b) inputs.add(calculation.b);
  }
  const gaps = q.skipped.filter(s => s.count > 0 && inputs.has(s.measure));
  if (!gaps.length) return;
  const size = (n: number) => n.toLocaleString('en-GB');
  const missing = gaps.map(s => {
    const count = size(s.count) + ' of ' + size(q.rowsMatched) + ' excluded';
    return derived ? s.measure.replace(/^sum of /i, '') + ' · ' + count : count;
  });
  return 'Partial · ' + missing.join(' / ');
}

export function dashboardValue(r: DataResult, index: number, raw: string | number | null | undefined): string {
  if (!r.result.rowsMatched) return 'No matching rows';
  if (raw == null) return 'Not recorded';
  return derivedSaid(raw, derivedAt(r.result, index)) ?? (typeof raw === 'number'
    ? raw.toLocaleString('en-GB', {maximumFractionDigits: 4}) : raw);
}

export function dashboardMeasures(results: readonly DataResult[]) {
  return results.flatMap(r => r.result.measures.map((measure, index) => {
    const metric = measure.replace(/^sum of /i, '');
    const source = [r.source.name, r.source.sheet ?? r.result.sheet].filter(Boolean).join(' › ');
    return { id: r.id, key: r.id + '/' + index, metric, source, title: r.title, value: dashboardValue(r, index, r.result.totals[index]) };
  }));
}

/** Coverage checks stay available in the detail view. A count-only result is a KPI in its own right. */
export function dashboardCoverageKeys(results: readonly DataResult[]): Set<string> {
  const keys = new Set<string>();
  for (const r of results) {
    const measures = r.query.measures;
    if (!Array.isArray(measures)) continue;
    const quantityColumns = new Set<string>();
    for (const m of measures) {
      if (m?.column && m.op !== 'count' && m.op !== 'distinct') quantityColumns.add(m.column);
    }
    if (!quantityColumns.size && !r.result.derived?.length) continue;
    measures.forEach((m, index) => {
      if (m?.op !== 'count' && m?.op !== 'distinct') return;
      if (!m.column || quantityColumns.has(m.column) || /(?:^|[ _-])(?:id|identifier|order|ticket|job|lot|batch|load)(?:$|[ _-](?:id|number|no|code)$)/i.test(m.column)) {
        keys.add(r.id + '/' + index);
      }
    });
  }
  return keys;
}

// Compare only actual groups of one measure in one result. Different workbooks can
// describe the same shift at different grains, so never add or correlate their totals here.
export function dashboardFinding(r: DataResult, index: number): string | undefined {
  const q = r.result;
  if (dashboardGap(r, index) || q.groupBy.length !== 1 || q.groups.length < 2 || q.groups.length !== q.groupsTotal || q.only || q.top) return;
  const points = q.groups.flatMap(group => {
    const value = group.values[index];
    return typeof value === 'number' && Number.isFinite(value) && group.key[0] != null
      ? [{ label: String(group.key[0]), value }] : [];
  });
  if (points.length !== q.groups.length) return;
  const show = (p: typeof points[number]) => p.label + ' (' + dashboardValue(r, index, p.value) + ')';
  const time = r.query.time as {by?:string} | undefined;
  if (time?.by && points.every(p => /^\d{4}(?:-W\d{2}|-\d{2}(?:-\d{2})?)?$/.test(p.label))) {
    const sorted = [...points].sort((a,b) => a.label.localeCompare(b.label));
    const [before, latest] = sorted.slice(-2);
    return 'Latest two recorded periods: ' + show(before) + ' → ' + show(latest) + '.';
  }
  const sorted = [...points].sort((a,b) => b.value - a.value);
  if (sorted[0].value === sorted[sorted.length-1].value) return 'Every recorded group has the same value (' + dashboardValue(r,index,sorted[0].value) + ').';
  const namesAt = (value: number) => sorted.filter(point => point.value === value).map(point => point.label).join(', ');
  const high = sorted[0].value, low = sorted[sorted.length-1].value;
  return 'Highest: ' + namesAt(high) + ' (' + dashboardValue(r,index,high) + '). Lowest: ' + namesAt(low) + ' (' + dashboardValue(r,index,low) + ').';
}

/** A contribution to the recorded amount is useful even without a target. Rates
 * and averages cannot be added, and a partial ranking cannot explain the whole. */
export function lossContribution(r:DataResult,index:number) {
  const q=r.result, measure=q.measures[index], total=q.totals[index];
  if (derivedAt(q,index) || /%|\b(?:rate|ratio|percent(?:age)?|per|average|mean)\b/i.test(measure) || !/^sum of /i.test(measure) || !/\b(?:waste|scrap|giveaway|overfill|downtime|stop minutes|lost time|rejects?)\b/i.test(measure)
      || typeof total!=='number' || !Number.isFinite(total) || total<=0 || q.top || q.only || q.groups.length!==q.groupsTotal
      || q.skipped.some(s=>s.measure===measure && s.count) || q.notes.some(n=>/rest were not counted/i.test(n))) return;
  const dimension=q.groupBy.findIndex(name=>/^(?:reason|stop reason|loss reason|cause|defect|product|sku|line|packing line|production line)$/i.test(name));
  if (dimension<0) return;
  const site=q.groupBy.findIndex(name=>/^(?:site|factory|plant)$/i.test(name));
  const amounts=new Map<string,number>();
  for (const group of q.groups) {
    const v=group.values[index], label=group.key[dimension], location=site>=0?group.key[site]:undefined;
    if (typeof v!=='number' || !Number.isFinite(v) || v<0 || !label || label==='(blank)' || (site>=0 && (!location || location==='(blank)'))) return;
    const key=JSON.stringify([location,label]);
    amounts.set(key,(amounts.get(key) ?? 0)+v);
  }
  const ranked=[...amounts].sort((a,b)=>b[1]-a[1]);
  const sum=ranked.reduce((n,p)=>n+p[1],0);
  if (ranked.length<2 || ranked[0][1]===ranked[1][1] || Math.abs(sum-total)>Math.max(1,total)*1e-9) return;
  const label=JSON.parse(ranked[0][0]).filter(Boolean).join(' · '), amount=ranked[0][1];
  const metric=measure.replace(/^sum of /i,'');
  const share=100*amount/total;
  return {metric, label, share, percentage:share.toLocaleString('en-GB',{maximumFractionDigits:1})+'%',
    detail:dashboardValue(r,index,amount)+' of '+dashboardValue(r,index,total)+' recorded '+metric+'.',
    next:'Check the '+q.groupBy[dimension].toLowerCase()+' entries for '+label+'. Compare production volume before judging relative performance.'};
}
