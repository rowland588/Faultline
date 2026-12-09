/* Period and line are filters on the saved question. Choices are read from the groups supplied,
 * so a caller that passes a filtered result would hide the other lines — the refresh passes the unfiltered one. */
import { describe, expect, it } from 'vitest';
import { acceptsLine, acceptsPeriod, applyHidden, customRange, exploreSlice, periodFilter, periodRange, presetRange, rangeHasNoData, sliceCaption, sliceChoices, toggleKpi, trackingSlice, withSlice, withView, type DashboardView } from '../dashboardView';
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

describe('a custom range', () => {
  it('uses a closed span for a typed range and the presets, and leaves a backwards range unused', () => {
    expect(customRange('2026-01-02', '2026-01-01')).toBeUndefined();
    expect(presetRange('7', NOW)).toEqual({ from: '2026-11-29', to: '2026-12-05' });
    expect(presetRange('30', NOW)).toEqual({ from: '2026-11-06', to: '2026-12-05' });
    expect(presetRange('90', NOW)?.to).toBe('2026-12-05');
    const days = (from: string, to: string) => (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000 + 1;
    expect(days(presetRange('90', NOW)!.from, presetRange('90', NOW)!.to)).toBe(90);
    const thisWeek = presetRange('this-week', NOW)!;
    const lastWeek = presetRange('last-week', NOW)!;
    expect(thisWeek.from <= '2026-12-05' && thisWeek.to >= '2026-12-05').toBe(true);
    expect(days(thisWeek.from, thisWeek.to)).toBe(7);
    expect(days(lastWeek.from, lastWeek.to)).toBe(7);
    expect(lastWeek.to < thisWeek.from).toBe(true);
    expect(presetRange('both-weeks', NOW)).toEqual({ from: lastWeek.from, to: thisWeek.to });
    const saved: Partial<Query> = { ...monthQuery, filters: [{ column: 'Shift', op: 'eq', value: 'A' }] };
    expect(withSlice(saved, { from: '2026-01-01', to: '2026-01-31', period: '7', line: 'Line 2' }, NOW).filters).toEqual([
      { column: 'Shift', op: 'eq', value: 'A' },
      { column: 'Line', op: 'eq', value: 'Line 2' },
      { column: 'Day', op: 'between', from: '2026-01-01', to: '2026-01-31' },
    ]);
    expect(saved.filters).toHaveLength(1);
    expect(withSlice(saved, { from: '2026-02-01', to: '2026-01-01', period: '7' }, NOW).filters).toEqual(withView(saved, { period: '7' }, NOW).filters);
    expect(withSlice(monthQuery, undefined, NOW)).toBe(monthQuery);
  });

  it('says when the range matched nothing, and names the range', () => {
    expect(rangeHasNoData([])).toBe(false);
    expect(rangeHasNoData([{ result: { rowsMatched: 0 } }, { result: { rowsMatched: 0 } }])).toBe(true);
    expect(rangeHasNoData([{ result: { rowsMatched: 0 } }, { result: { rowsMatched: 4 } }])).toBe(false);
    expect(sliceCaption({ from: '2026-01-01', to: '2026-01-07', hidden: ['Scrap'] })).toBe('Showing 1 Jan 2026 – 7 Jan 2026. Hidden: Scrap.');
    expect(sliceCaption({ from: '2026-02-01', to: '2026-01-01' })).toBe('');
  });
});

describe('KPI visibility', () => {
  const ids = ['down', 'scrap', 'oee'];
  it('hides and shows one metric, and always leaves one', () => {
    expect(toggleKpi([], 'scrap', ids)).toEqual(['scrap']);
    expect(toggleKpi(['scrap', 'oee'], 'down', ids)).toEqual(['scrap', 'oee']);
    expect(toggleKpi(['scrap'], 'scrap', ids)).toEqual([]);
    const picked = applyHidden([{ id: 'down' }, { id: 'scrap' }], ['scrap']);
    expect(picked.sections.map(section => section.id)).toEqual(['down']);
    expect(picked.hidden.map(section => section.id)).toEqual(['scrap']);
    expect(applyHidden([{ id: 'down' }], ['down']).sections.map(section => section.id)).toEqual(['down']);
  });
});

describe('a look is not the tracking view', () => {
  const look = { from: '2026-01-01', to: '2026-01-07', hiddenKpis: ['scrap'], line: 'Line 9' as const };
  it('ignores an unpinned look and uses it once it is pinned', () => {
    expect(trackingSlice({ period: '30', line: 'Line 2' }, look)).toEqual({ period: '30', line: 'Line 2' });
    expect(trackingSlice({ period: '30', line: 'Line 2' }, undefined)).toEqual({ period: '30', line: 'Line 2' });
    expect(exploreSlice({ period: '30', line: 'Line 2' }, { ...look, pinned: true })).toEqual({ from: '2026-01-01', to: '2026-01-07', line: 'Line 9' });
    expect(trackingSlice({ period: '30', line: 'Line 2' }, { ...look, pinned: true })).toEqual({ from: '2026-01-01', to: '2026-01-07', line: 'Line 9' });
    expect(trackingSlice({ line: 'Line 2' }, { pinned: true, line: null })).toEqual({});
  });
});
