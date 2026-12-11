/* A live dashboard's controls. Period and line are filters the query engine already understands.
   The choices come from an unfiltered reading. A filtered picture never drops a line from the list.
   No new arithmetic: a date is a YYYY-MM-DD bound, and a line is an equality on the column grouped by.
   A custom range, a hidden KPI and a temporary line are a look at the picture. Tracking uses them only
   when that look is pinned. */
import type { Filter, Query } from '../lib/workbook/query';
import { bucket } from '../lib/workbook/parts';

const DAY = 86_400_000;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface DashboardView { period?: string; line?: string }
export interface DashboardChoice { value: string; label: string }
export interface DashboardChoices { periods: DashboardChoice[]; lines: string[] }

/** Closed date bounds for the picture being looked at. Presets write these dates; they are not re-rolled later. */
export type RangePreset = '7' | '30' | '90' | 'this-week' | 'last-week' | 'both-weeks';
export interface DashboardSlice { period?: string; line?: string; from?: string; to?: string }
/**
 * The look on one dashboard. Optional on older artifacts, which have none of these fields.
 * `line: null` is an explicit all-lines look. Absent `line` keeps the tracking line.
 * `pinned` is the only way this look becomes what tracking refreshes.
 */
export interface DashboardViewState {
  from?: string;
  to?: string;
  preset?: RangePreset | 'custom';
  hiddenKpis?: string[];
  line?: string | null;
  pinned?: boolean;
}
export const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
  { id: 'both-weeks', label: 'This week vs last week' },
  { id: 'this-week', label: 'This week' },
  { id: 'last-week', label: 'Last week' },
];

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The dates a bucket covers, in the same weeks and months the query engine groups by. */
export function periodRange(by: 'day' | 'week' | 'month' | 'year', period: string): { from: string; to: string } | { eq: string } | undefined {
  if (by === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(period)) return { eq: period };
  if (by === 'year' && /^\d{4}$/.test(period)) return { from: `${period}-01-01`, to: `${period}-12-31` };
  const month = /^(\d{4})-(\d{2})$/.exec(period);
  if (by === 'month' && month) {
    const n = Number(month[2]);
    if (n < 1 || n > 12) return undefined;
    const last = new Date(Date.UTC(Number(month[1]), n, 0)).getUTCDate();
    return { from: `${month[1]}-${month[2]}-01`, to: `${month[1]}-${month[2]}-${String(last).padStart(2, '0')}` };
  }
  const week = /^(\d{4})-W(\d{2})$/.exec(period);
  if (by === 'week' && week) {
    const year = Number(week[1]);
    const n = Number(week[2]);
    if (n < 1 || n > 53) return undefined;
    const jan4 = Date.UTC(year, 0, 4);
    const jan4Day = new Date(jan4).getUTCDay() || 7;
    const monday = jan4 - (jan4Day - 1) * DAY + (n - 1) * 7 * DAY;
    if (bucket(monday, 'week') !== period) return undefined;
    return { from: isoDay(monday), to: isoDay(monday + 6 * DAY) };
  }
  return undefined;
}

/** A filter on the date column. Rolling windows are `gte` from the first day. A bucket is that bucket's own dates. */
export function periodFilter(column: string, by: 'day' | 'week' | 'month' | 'year', period: string, now: number): Filter | undefined {
  if (!column) return undefined;
  if (period === '7' || period === '30' || period === '90') {
    const days = Number(period);
    return { column, op: 'gte', value: isoDay(now - (days - 1) * DAY) };
  }
  const range = periodRange(by, period);
  if (!range) return undefined;
  if ('eq' in range) return { column, op: 'eq', value: range.eq };
  return { column, op: 'between', from: range.from, to: range.to };
}

export function lineColumn(query: Partial<Query>): string | undefined {
  return (query.groupBy ?? []).find(name => /\bline\b/i.test(name));
}

export function acceptsPeriod(query: Partial<Query>, period: string): boolean {
  const time = query.time;
  if (!time?.column || !time.by) return false;
  return !!periodFilter(time.column, time.by, period, Date.UTC(2026, 0, 15));
}

export function acceptsLine(query: Partial<Query>): boolean {
  return !!lineColumn(query);
}

/** The saved question plus the view. A query that has no date, or no line column, is left as it was. */
export function withView(query: Partial<Query>, view: DashboardView | undefined, now: number): Partial<Query> {
  if (!view?.period && !view?.line) return query;
  const filters = [...(query.filters ?? [])];
  let added = false;
  if (view.line) {
    const column = lineColumn(query);
    if (column) { filters.push({ column, op: 'eq', value: view.line }); added = true; }
  }
  if (view.period && query.time?.column && query.time.by) {
    const filter = periodFilter(query.time.column, query.time.by, view.period, now);
    if (filter) { filters.push(filter); added = true; }
  }
  return added ? { ...query, filters } : query;
}

function periodLabel(value: string): string {
  if (value === '7') return 'Last 7 days';
  if (value === '30') return 'Last 30 days';
  if (value === '90') return 'Last 90 days';
  const month = /^(\d{4})-(\d{2})$/.exec(value);
  if (month) {
    const n = Number(month[2]);
    return n >= 1 && n <= 12 ? `${MON[n - 1]} ${month[1]}` : value;
  }
  const week = /^(\d{4})-W(\d{2})$/.exec(value);
  if (week) return `Week ${Number(week[2])} ${week[1]}`;
  return value;
}

function timeIndex(query: Partial<Query>, groupBy: readonly string[]): number {
  const by = query.time?.by;
  if (!by) return -1;
  const wanted = `${query.time?.column ?? ''} by ${by}`.toLowerCase();
  const named = groupBy.findIndex(name => name.toLowerCase() === wanted);
  if (named >= 0) return named;
  return groupBy.findIndex(name => new RegExp(` by ${by}$`, 'i').test(name));
}

/** Periods and lines present in an unfiltered result. Rolling windows are offered only when a question has a date. */
export function sliceChoices(
  queries: readonly { id: string; query: Partial<Query> }[],
  results: ReadonlyMap<string, { result: { groupBy: readonly string[]; groups: readonly { key: readonly string[] }[] } }>,
): DashboardChoices {
  const periods = new Set<string>();
  const lines = new Set<string>();
  let dated = false;
  for (const binding of queries) {
    if (binding.query.time?.column) dated = true;
    const result = results.get(binding.id)?.result;
    if (!result?.groupBy) continue;
    const lineAt = result.groupBy.findIndex(name => /\bline\b/i.test(name));
    if (lineAt >= 0) {
      for (const group of result.groups) {
        const name = group.key[lineAt] ?? '';
        if (name.trim()) lines.add(name);
      }
    }
    const at = timeIndex(binding.query, result.groupBy);
    const by = binding.query.time?.by;
    if (at < 0 || !by) continue;
    for (const group of result.groups) {
      const key = group.key[at] ?? '';
      if (periodRange(by, key)) periods.add(key);
    }
  }
  const buckets = [...periods].sort((a, b) => a < b ? -1 : a > b ? 1 : 0).map(value => ({ value, label: periodLabel(value) }));
  return {
    periods: dated ? [{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, ...buckets] : [],
    lines: [...lines].sort((a, b) => a.localeCompare(b)),
  };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A closed range a person typed. The end is included. An end before the start is not a range. */
export function customRange(from: string, to: string): { from: string; to: string } | undefined {
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to) || from > to) return undefined;
  return { from, to };
}

function weekSpan(now: number, which: 'this' | 'last'): { from: string; to: string } | undefined {
  const stamp = which === 'this' ? now : now - 7 * DAY;
  const span = periodRange('week', bucket(stamp, 'week'));
  if (!span || !('from' in span)) return undefined;
  return span;
}

/** Last 7, 30 and 90 days end on the UTC day of `now`, the same first day as the rolling period filter.
 *  This week and last week are the ISO weeks the query engine already groups by. */
export function presetRange(preset: RangePreset, now: number): { from: string; to: string } | undefined {
  if (preset === '7' || preset === '30' || preset === '90') {
    const days = Number(preset);
    return { from: isoDay(now - (days - 1) * DAY), to: isoDay(now) };
  }
  if (preset === 'this-week' || preset === 'last-week') return weekSpan(now, preset === 'this-week' ? 'this' : 'last');
  const current = weekSpan(now, 'this');
  const previous = weekSpan(now, 'last');
  if (!current || !previous) return undefined;
  return { from: previous.from, to: current.to };
}

export function rangeFilter(column: string, from: string, to: string): Filter | undefined {
  const range = customRange(from, to);
  if (!column || !range) return undefined;
  return { column, op: 'between', from: range.from, to: range.to };
}

/** The saved question plus a slice. A custom range replaces the period for this picture. The saved question is not changed. */
export function withSlice(query: Partial<Query>, slice: DashboardSlice | undefined, now: number): Partial<Query> {
  if (!slice) return query;
  const range = slice.from && slice.to ? customRange(slice.from, slice.to) : undefined;
  const view: DashboardView = {};
  if (slice.line) view.line = slice.line;
  if (!range && slice.period) view.period = slice.period;
  const next = withView(query, view.period || view.line ? view : undefined, now);
  if (!range || !query.time?.column) return next;
  const filter = rangeFilter(query.time.column, range.from, range.to);
  if (!filter) return next;
  if (next === query) return { ...query, filters: [...(query.filters ?? []), filter] };
  return { ...next, filters: [...(next.filters ?? []), filter] };
}

/** Apply a shared dashboard filter at the source grain, even for scalar results.
 * Return a reason if this measure cannot truthfully answer for the selected scope. */
export function scopedDashboardQuery(query: Partial<Query>, slice: DashboardSlice | undefined, now: number,
  columns: readonly { name: string; type: string }[], title: string): Partial<Query> {
  if (!slice?.line && !slice?.period && !slice?.from && !slice?.to) return query;
  const filters = [...(query.filters ?? [])];
  if (slice.line) {
    const candidates = columns.filter(c => /^(?:(?:production|packing|assembly) )?line(?: name| id| number)?$/i.test(c.name.trim()));
    const column = lineColumn(query) ?? (candidates.length === 1 ? candidates[0].name : undefined);
    if (!column) throw new Error('“' + title + '” has no unambiguous line field. The previous view is still shown.');
    filters.push({column, op: 'eq', value: slice.line});
  }
  if (slice.period || slice.from || slice.to) {
    const candidates = columns.filter(c => c.type === 'date');
    const column = query.time?.column ?? (candidates.length === 1 ? candidates[0].name : undefined);
    if (!column) throw new Error('“' + title + '” has no unambiguous date field. The previous view is still shown.');
    const period = slice.period ?? '';
    const by = /^\d{4}$/.test(period) ? 'year' : period.includes('W') ? 'week' : /^\d{4}-\d{2}$/.test(period) ? 'month' : 'day';
    const filter = slice.from && slice.to ? rangeFilter(column, slice.from, slice.to) : periodFilter(column, by, period, now);
    if (!filter) throw new Error('That period is not in this data.');
    filters.push(filter);
  }
  return { ...query, filters };
}

export function rangeLabel(from: string, to: string): string {
  const say = (iso: string) => {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!parts) return iso;
    const month = MON[Number(parts[2]) - 1];
    return month ? `${Number(parts[3])} ${month} ${parts[1]}` : iso;
  };
  const range = customRange(from, to);
  if (!range) return '';
  return range.from === range.to ? say(range.from) : `${say(range.from)} – ${say(range.to)}`;
}

/** Words for the HTML file, so a download says which slice it is. */
export function sliceCaption(input: { from?: string; to?: string; hidden?: string[] }): string {
  const parts: string[] = [];
  if (input.from && input.to && customRange(input.from, input.to)) parts.push('Showing ' + rangeLabel(input.from, input.to));
  if (input.hidden?.length) parts.push('Hidden: ' + input.hidden.join(', '));
  return parts.length ? parts.join('. ') + '.' : '';
}

/** True when every result that was asked matched no rows. An empty list is not a claim that the range is empty. */
export function rangeHasNoData(results: Iterable<{ result?: { rowsMatched?: number } }>): boolean {
  const list = [...results];
  return list.length > 0 && list.every(row => (row.result?.rowsMatched ?? 0) === 0);
}

export function kpiLabel(section: { heading?: string; id: string }): string {
  const heading = section.heading?.trim();
  return heading || section.id;
}

/** Hide one KPI, or show it again. The last visible KPI stays. */
export function toggleKpi(hidden: readonly string[], id: string, ids: readonly string[]): string[] {
  if (!ids.includes(id)) return [...hidden];
  if (hidden.includes(id)) return hidden.filter(item => item !== id);
  const visible = ids.filter(item => !hidden.includes(item));
  if (visible.length <= 1) return [...hidden];
  return [...hidden, id];
}

/** Sections still on the picture, and the ones actually left out. Hiding every KPI leaves the picture as it was. */
export function applyHidden<T extends { id: string }>(sections: readonly T[], hidden: readonly string[] | undefined): { sections: T[]; hidden: T[] } {
  if (!hidden?.length) return { sections: [...sections], hidden: [] };
  const hide = new Set(hidden);
  const shown = sections.filter(section => !hide.has(section.id));
  if (!shown.length) return { sections: [...sections], hidden: [] };
  return { sections: shown, hidden: sections.filter(section => hide.has(section.id)) };
}

/** Drop a range that is not a real span, and a hide list that would remove every KPI. */
export function tidyViewState(state: DashboardViewState, ids: readonly string[]): DashboardViewState | undefined {
  const range = state.from && state.to ? customRange(state.from, state.to) : undefined;
  const hiddenKpis = applyHidden(ids.map(id => ({ id })), state.hiddenKpis).hidden.map(section => section.id);
  const line = state.line === null ? null : state.line?.trim() ? state.line.trim() : undefined;
  const next: DashboardViewState = {
    ...(range ? { from: range.from, to: range.to, preset: state.preset ?? 'custom' } : {}),
    ...(hiddenKpis.length ? { hiddenKpis } : {}),
    ...(line !== undefined ? { line } : {}),
    ...(state.pinned ? { pinned: true } : {}),
  };
  if (!next.from && !next.hiddenKpis && next.line === undefined && !next.pinned) return undefined;
  return next;
}

/** A look the person has not pinned. Pinned is the tracking picture, not an exploration. */
export function explorationOn(state: DashboardViewState | undefined): boolean {
  if (!state || state.pinned) return false;
  return !!(state.from || state.to || state.preset || state.hiddenKpis?.length || state.line !== undefined);
}

/** The picture being looked at. A range replaces the period. A null line means all lines. */
export function exploreSlice(tracking: DashboardView | undefined, state: DashboardViewState): DashboardSlice {
  const range = state.from && state.to ? customRange(state.from, state.to) : undefined;
  const line = state.line === null ? undefined : state.line ?? tracking?.line;
  return {
    ...(range ? { from: range.from, to: range.to } : (tracking?.period ? { period: tracking.period } : {})),
    ...(line ? { line } : {}),
  };
}

/** What a tracking refresh asks. An unpinned look is ignored. A saved period and line are kept. */
export function trackingSlice(tracking: DashboardView | undefined, state: DashboardViewState | undefined): DashboardSlice {
  if (state?.pinned) return exploreSlice(tracking, state);
  return { ...(tracking?.period ? { period: tracking.period } : {}), ...(tracking?.line ? { line: tracking.line } : {}) };
}
