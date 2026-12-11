import type { DataResult } from './outputs';
import { derivedAt, derivedSaid } from '../workbook/derive';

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

// Compare only actual groups of one measure in one result. Different workbooks can
// describe the same shift at different grains, so never add or correlate their totals here.
export function dashboardFinding(r: DataResult, index: number): string | undefined {
  const q = r.result;
  if (q.notes.some(note => /rest were not counted/i.test(note)) || q.groupBy.length !== 1 || q.groups.length < 2 || q.groups.length !== q.groupsTotal || q.only || q.top) return;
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
