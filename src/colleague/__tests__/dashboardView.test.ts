/* Period and line are filters on the saved question. Choices are read from the groups supplied,
 * so a caller that passes a filtered result would hide the other lines — the refresh passes the unfiltered one. */
import { describe, expect, it } from 'vitest';
import { acceptsLine, acceptsPeriod, periodFilter, periodRange, sliceChoices, withView, type DashboardView } from '../dashboardView';
import type { Query } from '../../lib/workbook/query';

const monthQuery = { time: { column: 'Day', by: 'month' as const }, groupBy: ['Line', 'Reason'], measures: [{ op: 'sum' as const, column: 'minutes' }] };
const weekQuery: Partial<Query> = { time: { column: 'Day', by: 'week' }, measures: [{ op: 'sum', column: 'minutes' }] };
const NOW = Date.UTC(2026, 11, 5);

describe('a period is a date filter', () => {
  it('covers a month, a short February, a year, a day and the first week of 2026', () => {
    expect(periodRange('month', '2026-08')).toEqual({ from: '2026-08-01', to: '2026-08-31' });
    expect(periodRange('month', '2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('year', '2026')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange('day', '2026-11-02')).toEqual({ eq: '2026-11-02' });
    expect(periodRange('week', '2026-W01')).toEqual({ from: '2025-12-29', to: '2026-01-04' });
    expect(periodRange('month', '2026-13')).toBeUndefined();
    expect(periodRange('week', '2026-W99')).toBeUndefined();
  });

  it('uses gte for a rolling window and between for a month', () => {
    expect(periodFilter('Day', 'month', '7', NOW)).toEqual({ column: 'Day', op: 'gte', value: '2026-11-29' });
    expect(periodFilter('Day', 'month', '2026-08', NOW)).toEqual({ column: 'Day', op: 'between', from: '2026-08-01', to: '2026-08-31' });
    expect(periodFilter('Day', 'week', '2026-08', NOW)).toBeUndefined();
  });
});

describe('the view is added to the saved question', () => {
  it('keeps the question filters and does not change the saved question', () => {
    const saved: Partial<Query> = { ...monthQuery, filters: [{ column: 'Shift', op: 'eq', value: 'A' }] };
    const view: DashboardView = { period: '2026-08', line: 'Line 2' };
    const next = withView(saved, view, NOW);
    expect(saved.filters).toHaveLength(1);
    expect(next.filters).toEqual([
      { column: 'Shift', op: 'eq', value: 'A' },
      { column: 'Line', op: 'eq', value: 'Line 2' },
      { column: 'Day', op: 'between', from: '2026-08-01', to: '2026-08-31' },
    ]);
  });

  it('leaves a question that cannot take the filter', () => {
    const saved: Partial<Query> = { groupBy: ['Reason'], measures: [{ op: 'count' }] };
    expect(withView(saved, { period: '7', line: 'Line 2' }, NOW)).toBe(saved);
    expect(acceptsPeriod(saved, '7')).toBe(false);
    expect(acceptsLine(saved)).toBe(false);
    expect(acceptsPeriod(weekQuery, '2026-08')).toBe(false);
    expect(acceptsPeriod(monthQuery, '7')).toBe(true);
    expect(acceptsLine({ groupBy: ['Packing line'] })).toBe(true);
  });

  it('reads periods and lines from the groups it is given', () => {
    const choices = sliceChoices(
      [{ id: 'M', query: monthQuery }, { id: 'W', query: weekQuery }],
      new Map([
        ['M', { result: { groupBy: ['Line', 'Reason', 'Day by month'], groups: [
          { key: ['Line 2', 'Jam', '2026-08'] },
          { key: ['Line 1', 'Film', '2026-09'] },
        ] } }],
        ['W', { result: { groupBy: ['Day by week'], groups: [{ key: ['2026-W45'] }, { key: ['(not recorded)'] }] } }],
      ]),
    );
    expect(choices.periods.map(period => period.value)).toEqual(['7', '30', '90', '2026-08', '2026-09', '2026-W45']);
    expect(choices.periods.find(period => period.value === '2026-08')?.label).toBe('Aug 2026');
    expect(choices.lines).toEqual(['Line 1', 'Line 2']);
    const filtered = sliceChoices([{ id: 'M', query: monthQuery }], new Map([
      ['M', { result: { groupBy: ['Line', 'Reason', 'Day by month'], groups: [{ key: ['Line 1', 'Film', '2026-09'] }] } }],
    ]));
    expect(filtered.lines).toEqual(['Line 1']);
  });
});
