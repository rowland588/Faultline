/* A live dashboard's two controls. Period and line are filters the query engine already understands.
   The choices come from an unfiltered reading. A filtered picture never drops a line from the list.
   No new arithmetic: a date is a YYYY-MM-DD bound, and a line is an equality on the column grouped by. */
import type { Filter, Query } from '../lib/workbook/query';
import { bucket } from '../lib/workbook/parts';

const DAY = 86_400_000;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface DashboardView { period?: string; line?: string }
export interface DashboardChoice { value: string; label: string }
export interface DashboardChoices { periods: DashboardChoice[]; lines: string[] }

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
