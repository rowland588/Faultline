/* Tracking keeps the saved period and line. A range, a hidden KPI and a temporary line stay on the look
 * until that look is pinned. An artifact with none of the new fields is refreshed as it always was. */
import { afterEach, expect, it, vi } from 'vitest';
import type { HtmlArtifact } from '../htmlArtifacts';
import { exploreDashboard, pinDashboardView, refreshDashboard, resetDashboardView } from '../dashboardTracking';

const painted = vi.hoisted(() => ({ calls: [] as { caption?: string; empty?: boolean; headings: string[] }[] }));
const { allSources, askSource, getStanding, patchArtifact } = vi.hoisted(() => ({
  allSources: vi.fn(), askSource: vi.fn(), getStanding: vi.fn(), patchArtifact: vi.fn(),
}));
vi.mock('../../capabilities/data', () => ({ allSources, resolveId: vi.fn(), askSource }));
vi.mock('../../db', () => ({ getStudy: async () => undefined, patchStudy: vi.fn() }));
vi.mock('../../lib/activeClient', () => ({ activeClientNow: async () => ({ client: 'Packing' }) }));
vi.mock('../htmlArtifacts', () => ({ getStandingArtifact: getStanding, patchHtmlArtifact: patchArtifact, metricsFromResults: () => [] }));
vi.mock('../../lib/data/reportHtml', () => ({
  reportHtml: (input: { slice?: { caption?: string; empty?: boolean }; report: { sections: { heading: string }[] } }) => {
    const paint = { caption: input.slice?.caption, empty: input.slice?.empty, headings: input.report.sections.map(section => section.heading) };
    painted.calls.push(paint);
    return new Blob([JSON.stringify(paint) + (paint.empty ? 'No data in this range.' : '')]);
  },
}));
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); painted.calls.length = 0; });

const NOW = Date.UTC(2026, 11, 5);
const query = {
  id: 'q', title: 'Minutes', source: { id: 's1', name: 'Packing', kind: 'workbook' as const },
  query: { sheet: 'Line', measures: [{ op: 'sum' as const, column: 'minutes' }], time: { column: 'Day', by: 'day' as const }, groupBy: ['Line'] },
};
const report = {
  id: 'r', form: 'report' as const, title: 'Packing', at: 1, updated: 1, version: 1,
  sections: [
    { id: 'down', kind: 'table' as const, heading: 'Downtime', resultId: 'q' },
    { id: 'scrap', kind: 'table' as const, heading: 'Scrap', resultId: 'q' },
  ],
};

function last<T>(items: readonly T[]): T {
  return items[items.length - 1];
}
function filtersOf(call: unknown[]) {
  return (call[3] as { filters?: unknown[] }).filters ?? [];
}

it('refreshes an older artifact from its saved period and line', async () => {
  const recipe = { client: 'Packing', queries: [query], charts: [], report, view: { period: '7', line: 'Line 2' } };
  let saved: HtmlArtifact = { id: 'a', title: 'Packing', html: '<p>old</p>', at: 1, updatedAt: 1, reportId: 'r', reportVersion: 1, recipe };
  getStanding.mockImplementation(() => saved);
  patchArtifact.mockImplementation((_id: string, change: (a: HtmlArtifact) => HtmlArtifact) => (saved = change(saved)));
  allSources.mockResolvedValue([]);
  askSource.mockResolvedValue({ ok: true, id: 's1', name: 'Packing', result: { sheet: 'Line', rowsScanned: 4, rowsMatched: 4, groups: [], groupsTotal: 0, totals: [4], measures: ['sum of minutes'], groupBy: ['Line'], skipped: [], notes: [] } });
  await refreshDashboard({ now: NOW, conversationId: 'conv' }, 'conv', 'a');
  expect(filtersOf(last(askSource.mock.calls))).toEqual([
    { column: 'Line', op: 'eq', value: 'Line 2' },
    { column: 'Day', op: 'gte', value: '2026-11-29' },
  ]);
  expect(saved.viewState).toBeUndefined();
  expect(saved.viewHtml).toBeUndefined();
  expect(saved.paintKey).toBeUndefined();
  expect(saved.recipe?.view).toEqual({ period: '7', line: 'Line 2' });
  expect(last(painted.calls).headings).toEqual(['Downtime', 'Scrap']);
  expect(last(painted.calls).caption).toBeUndefined();
});

it('keeps an unpinned look off the tracking refresh, then pins and resets it', async () => {
  const look = { from: '2020-01-01', to: '2020-01-07', preset: 'custom' as const, hiddenKpis: ['scrap'], line: 'Line 9' };
  const recipe = { client: 'Packing', queries: [query], charts: [], report, view: { period: '7', line: 'Line 2' } };
  let saved: HtmlArtifact = { id: 'a', title: 'Packing', html: '<p>old</p>', at: 1, updatedAt: 1, reportId: 'r', reportVersion: 1, recipe, viewState: look };
  getStanding.mockImplementation(() => saved);
  patchArtifact.mockImplementation((_id: string, change: (a: HtmlArtifact) => HtmlArtifact) => (saved = change(saved)));
  allSources.mockResolvedValue([]);
  askSource.mockImplementation(async (_ctx: unknown, _id: unknown, _sheet: unknown, question: { filters?: { op: string; from?: string }[] }) => {
    const empty = (question.filters ?? []).some(filter => filter.op === 'between' && filter.from === '2020-01-01');
    return { ok: true, id: 's1', name: 'Packing', result: { sheet: 'Line', rowsScanned: 4, rowsMatched: empty ? 0 : 4, groups: [], groupsTotal: 0, totals: [empty ? 0 : 4], measures: ['sum of minutes'], groupBy: ['Line'], skipped: [], notes: [] } };
  });
  const ctx = { now: NOW, conversationId: 'conv' };
  await refreshDashboard(ctx, 'conv', 'a');
  expect(filtersOf(last(askSource.mock.calls))).toEqual([
    { column: 'Line', op: 'eq', value: 'Line 2' },
    { column: 'Day', op: 'gte', value: '2026-11-29' },
  ]);
  expect(saved.recipe?.view).toEqual({ period: '7', line: 'Line 2' });
  expect(saved.viewState).toEqual(look);
  expect(last(painted.calls).headings).toEqual(['Downtime', 'Scrap']);
  const trackingHtml = saved.html;

  await exploreDashboard(ctx, 'conv', 'a', look);
  expect(filtersOf(last(askSource.mock.calls))).toEqual([
    { column: 'Line', op: 'eq', value: 'Line 9' },
    { column: 'Day', op: 'between', from: '2020-01-01', to: '2020-01-07' },
  ]);
  expect(saved.html).toBe(trackingHtml);
  expect(saved.recipe?.view).toEqual({ period: '7', line: 'Line 2' });
  expect(last(painted.calls)).toMatchObject({ empty: true, headings: ['Downtime'], caption: 'Showing 1 Jan 2020 – 7 Jan 2020. Hidden: Scrap.' });
  expect(saved.viewHtml).toContain('No data in this range.');

  await pinDashboardView(ctx, 'conv', 'a');
  expect(filtersOf(last(askSource.mock.calls))).toEqual([
    { column: 'Line', op: 'eq', value: 'Line 9' },
    { column: 'Day', op: 'between', from: '2020-01-01', to: '2020-01-07' },
  ]);
  expect(saved.viewState?.pinned).toBe(true);
  expect(saved.recipe?.view).toEqual({ period: '7', line: 'Line 2' });
  expect(last(painted.calls).headings).toEqual(['Downtime']);
  expect(saved.html).toContain('No data in this range.');

  await resetDashboardView(ctx, 'conv', 'a');
  expect(filtersOf(last(askSource.mock.calls))).toEqual([
    { column: 'Line', op: 'eq', value: 'Line 2' },
    { column: 'Day', op: 'gte', value: '2026-11-29' },
  ]);
  expect(saved.viewState).toBeUndefined();
  expect(saved.viewHtml).toBeUndefined();
  expect(saved.recipe?.view).toEqual({ period: '7', line: 'Line 2' });
  expect(last(painted.calls).headings).toEqual(['Downtime', 'Scrap']);
});

it('refuses to pin a dashboard that has no look', async () => {
  const recipe = { client: 'Packing', queries: [query], charts: [], report };
  const saved: HtmlArtifact = { id: 'a', title: 'Packing', html: '<p>old</p>', at: 1, updatedAt: 1, reportId: 'r', reportVersion: 1, recipe };
  getStanding.mockImplementation(() => saved);
  await expect(pinDashboardView({ now: NOW, conversationId: 'conv' }, 'conv', 'a')).rejects.toThrow(/pinning/);
});
