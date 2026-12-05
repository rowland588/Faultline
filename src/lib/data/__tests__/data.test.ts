/* CONVERSATIONAL DATA, pure (docs/CONVERSATIONAL-DATA.md): a dataset is asked as a workbook is; not recorded is never zero; a field a
 * source does not hold is named; a chart is drawn only from a result and keeps its versions; a finding's figure no result holds is
 * flagged; a file is never picked because it is newest. Hand-worked figures. */
import { describe, it, expect } from 'vitest';
import { fieldCoverage, missingFields, runTable, NOT_RECORDED, type Dataset } from '../table';
import { stopsDataset, testsDataset } from '../datasets';
import { checkSection, applyReportOp, evidenceSaid, seriesOf, unbackedFigures, specChange, type Chart, type ChartSpec, type ConvReport, type DataResult } from '../outputs';
import { earlierReadings, fileKey, originKey, resolveSource, sourceSaid, suggestName, type Source } from '../sources';
import { chartSvg } from '../chartSvg';
import type { Observation } from '../../../types';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 2, 8);   // Mon 2 Nov 2026 08:00
const ob = (o: Partial<Observation>): Observation => ({ id: Math.random().toString(36).slice(2), workspaceId: 'L2', category: 'Jam', asset: 'Bagger', startedAt: T0, durationMs: 0, timing: 'stopwatch', count: 1, media: [], createdAt: T0, updatedAt: T0, ...o });

const stops = stopsDataset({ id: 'L2', name: 'Line 2' }, [
  ob({ category: 'Jam', durationMs: 10 * 60_000, shift: 'A' }),
  ob({ category: 'Jam', durationMs: 5 * 60_000, shift: 'B', startedAt: T0 + DAY }),
  ob({ category: 'Film', durationMs: 12 * 60_000, shift: 'A', asset: 'Wrapper' }),
  ob({ category: 'Film', timing: 'instant', durationMs: 0 }),           // counted only — no minutes, not zero
  ob({ category: 'Label', durationMs: 3 * 60_000, startedAt: T0 + 8 * DAY }),
  ob({ category: 'Jam', workspaceId: 'L9', durationMs: 99 * 60_000 }),  // another line — never in Line 2's
]);

describe('the table engine', () => {
  it('sums minutes by category, a count-only stop not counted as zero minutes, another line never in it', () => {
    const r = runTable(stops, { groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }, { op: 'count' }] });
    expect(r.rowsScanned).toBe(5);
    expect(r.groups.map(g => [g.key[0], g.values[0], g.values[1]])).toEqual([['Jam', 15, 2], ['Film', 12, 2], ['Label', 3, 1]]);
    expect(r.totals).toEqual([30, 5]);
    expect(r.notes.join(' ')).toMatch(/1 of the 5 matching rows have no minutes recorded — they are not counted as zero/);
  });
  it('a group with nothing recorded is "(not recorded)", and an average of nothing is null, not 0', () => {
    const r = runTable(stops, { groupBy: ['shift'], measures: [{ op: 'sum', column: 'minutes' }] });
    expect(r.groups.find(g => g.key[0] === NOT_RECORDED)?.values[0]).toBe(3);   // Label 3 min with no shift; the counted Film has none
    const onlyCounted = runTable(stops, { filters: [{ column: 'how known', op: 'eq', value: 'counted' }], measures: [{ op: 'avg', column: 'minutes' }] });
    expect(onlyCounted.totals[0]).toBeNull();
  });
  it('by week (ISO), filtered by a date range, and a field it does not hold refused with what it holds', () => {
    const r = runTable(stops, { time: { column: 'day', by: 'week' }, measures: [{ op: 'sum', column: 'minutes' }] });
    expect(r.groups.map(g => [g.key[0], g.values[0]])).toEqual([['2026-W45', 27], ['2026-W46', 3]]);
    const between = runTable(stops, { filters: [{ column: 'day', op: 'between', from: '2026-11-03', to: '2026-11-09' }], measures: [{ op: 'count' }] });
    expect(between.totals[0]).toBe(1);
    expect(missingFields(stops, { groupBy: ['downtime class'], measures: [{ op: 'count' }] })).toEqual(['downtime class']);
    type Q = Parameters<typeof missingFields>[1];
    expect(missingFields(stops, { groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], derive: [{ as: 'share' }] } as Q)).toEqual([]);
    expect(missingFields(stops, { lookups: [{ as: 'Std £' }], measures: [{ op: 'sum', column: 'Std £' }] } as Q)).toEqual([]);
    expect(() => runTable(stops, { groupBy: ['downtime class'], measures: [{ op: 'count' }] })).toThrow(/holds no “downtime class” — it holds day, hour, line/);
  });
  it('says what the stops cannot hold', () => {
    expect(stops.limits.join(' ')).toMatch(/no separate downtime classification such as mechanical/);
    const none = stopsDataset({ id: 'L3', name: 'Line 3' }, [ob({ workspaceId: 'L3' })]);
    expect(none.limits.join(' ')).toMatch(/No stop on this line has its shift recorded/);
    expect(fieldCoverage(stops).find(f => f.name === 'minutes')).toMatchObject({ recorded: 4, of: 5, min: 3, max: 12 });
  });
  it('a trial’s net rate only when minutes, packs and rejects were all written', () => {
    const d: Dataset = testsDataset({ id: 'L2', name: 'Line 2' },
      [{ id: 't1', projectId: '', title: 'Test 1', programId: 'p1', outcome: 'passed', runs: [{ id: 'r1', product: '1.25 kg', agreed: { rate: 75 }, day: { minutes: 60, packs: 3600, rejects: 30, speed: 75 }, ranOn: '2026-11-04' }, { id: 'r2', product: '2 kg', day: { minutes: 30, packs: 900 } }], sort: 0, createdAt: 0, updatedAt: 0 }],
      [{ id: 'p1', projectId: '', workspaceId: 'L2', what: 'PR-07', state: 'testing', sort: 0, createdAt: 0, updatedAt: 0 } as never], [], () => true);
    const r = runTable(d, { groupBy: ['product'], measures: [{ op: 'avg', column: 'net rate' }, { op: 'avg', column: 'short of aim' }] });
    expect(r.groups.map(g => [g.key[0], g.values[0], g.values[1]])).toEqual([['1.25 kg', 59.5, 15.5], ['2 kg', null, null]]);
    expect(r.notes.join(' ')).toMatch(/“net rate” is worked out by Faultline: \(packs − rejects\) ÷ minutes/);
  });
});

const res = (id: string, groups: [string, number | null][], title = id, column = 'minutes'): DataResult => ({
  id, title, at: 0, source: { kind: 'dataset', id: 'stops:L2', name: 'Line 2 — stops' }, query: { groupBy: ['shift'], measures: [{ op: 'sum', column }] },
  result: { sheet: 'x', rowsScanned: 10, rowsMatched: 10, groups: groups.map(([k, v]) => ({ key: [k], values: [v], rows: 1, refs: [] })), groupsTotal: groups.length, totals: [groups.reduce((s, [, v]) => s + (v ?? 0), 0)], measures: ['sum of ' + column], groupBy: ['shift'], skipped: [], notes: [] },
});

describe('a result’s paper trail', () => {
  it('says a join and a row calc in words (A9)', () => {
    const r: DataResult = {
      ...res('Rj', [['A', 10]]),
      query: {
        groupBy: ['shift'],
        measures: [{ op: 'sum', column: 'minutes' }],
        lookups: [{ as: 'Std £', sheet: 'Rates', match: 'product', on: 'code', take: '£ per pack' }],
        calcs: [{ as: 'Cost', a: 'minutes', op: '*', b: 'Std £' }],
      },
    };
    const said = evidenceSaid(r);
    expect(said).toMatch(/join — “Std £” — £ per pack from Rates/);
    expect(said).toMatch(/matched by product with code on the other side/);
    expect(said).toMatch(/“Cost” as minutes \* “Std £” on each row/);
  });
});

describe('charts', () => {
  const R1 = res('R1', [['Shift 1', 120], ['Shift 2', 60], ['Shift 3', 20]]);
  const R0 = res('R0', [['Shift 1', 100], ['Shift 2', 80]]);
  const results = new Map([[R1.id, R1], [R0.id, R0]]);
  const base: ChartSpec = { resultId: 'R1', type: 'column', measure: 0, title: 'Downtime by shift' };
  it('percentages of what is shown, a category left out, compared with another result', () => {
    const p = seriesOf({ ...base, percent: true }, results);
    expect('why' in p ? p.why : p.values).toEqual([60, 30, 10]);
    const x = seriesOf({ ...base, percent: true, exclude: ['Shift 3'] }, results);
    expect('why' in x ? x.why : [x.values, x.notes[0], x.scopeNotes]).toEqual([[66.7, 33.3], 'Left out: Shift 3.', ['Left out: Shift 3.']]);
    const c = seriesOf({ ...base, compareResultId: 'R0', compareLabel: 'Previous week' }, results);
    expect('why' in c ? c.why : [c.compare, c.notes.join(' ')]).toEqual([[100, 80, null], 'Previous week has no value for Shift 3.']);
  });
  it('a value not recorded is said and drawn as a gap, never a zero', () => {
    const s = seriesOf({ resultId: 'R2', type: 'column', measure: 0, title: 't' }, new Map([['R2', res('R2', [['A', 5], ['B', null]])]]));
    if ('why' in s) throw new Error(s.why);
    expect(s.notes.join(' ')).toMatch(/Not recorded \(no value, not zero\): B/);
    expect(chartSvg({ resultId: 'R2', type: 'column', measure: 0, title: 't' }, s)).toMatch(/n\/r/);
  });
  it('a chart drawn from a cut result says its finding is about shown groups only, on screen and in the downloaded graphic', () => {
    const r = res('Rcut', [['A', 5], ['B', 9], ['C', 4]]);
    r.result.groupsTotal = 8;
    const spec: ChartSpec = { resultId: r.id, type: 'column', measure: 0, title: 'Stops' };
    const s = seriesOf(spec, new Map([[r.id, r]]));
    if ('why' in s) throw new Error(s.why);
    expect(s.notes.join(' ')).toContain('Showing 3 of 8 groups');
    expect(s.finding).toMatch(/^Showing 3 of 8 groups\. Among these:/);
    expect(chartSvg(spec, s)).toContain('Showing 3 of 8 groups');
    const one = res('Rone', [['A', 5]]);
    one.result.groupsTotal = 8;
    const single = seriesOf({ ...spec, resultId: one.id }, new Map([[one.id, one]]));
    if ('why' in single) throw new Error(single.why);
    expect(single.finding).toBe('Showing 1 of 8 groups; the other groups are not drawn.');
  });
  it('what changed between versions, in words', () => {
    const chart: Chart = { id: 'C1', at: 0, versions: [base, { ...base, percent: true }, { ...base, percent: true, exclude: ['Shift 3'] }] };
    expect(specChange(chart.versions[1], chart.versions[2])).toBe('left out Shift 3');
    expect(specChange(chart.versions[0], chart.versions[1])).toBe('percentages');
    expect(chartSvg(chart.versions[2], seriesOf(chart.versions[2], results) as never)).toMatch(/<svg[\s\S]*Downtime by shift[\s\S]*Shift 1/);
  });
});

describe('a report built section by section', () => {
  const R1 = res('R1', [['Shift 1', 120], ['Shift 2', 60], ['Shift 3', 20]]);
  const results = new Map([[R1.id, R1]]);
  const charts = new Map<string, Chart>([['C1', { id: 'C1', at: 0, versions: [{ resultId: 'R1', type: 'column', measure: 0, title: 'x' }] }]]);
  let n = 0; const mk = () => `S${++n}`;
  const r0: ConvReport = { id: 'D1', title: 'Downtime', form: 'report', sections: [], at: 0, updated: 0, version: 1 };
  it('a report’s figures against a result that was cut, and against derived figures (22 November)', () => {
    /* four shifts — 120, 60, 20 and 50 minutes, 250 in all — of which the result shows the two biggest */
    const cut: DataResult = { ...R1, id: 'RC', result: { ...R1.result, groups: R1.result.groups.slice(0, 2), groupsTotal: 4, totals: [250] } };
    /* 120 of the 250 is 48%; 120 of the 180 SHOWN is 66.7% — a wrong share, and it is not held */
    expect(unbackedFigures('Shift 1 lost 120 minutes, 48% of all.', [cut])).toEqual([]);
    expect(unbackedFigures('Shift 1 lost 66.7% of the minutes.', [cut])).toEqual(['66.7%']);
    /* a rate and a change worked by the app in the question itself: said as percentages, held as the app's own */
    const derived: DataResult = { ...R1, id: 'RD', result: { ...R1.result, measures: ['sum of minutes', 'sum of planned', 'lost of planned', 'change %'], derived: [{ as: 'lost of planned', op: 'ratio', a: 'sum of minutes', b: 'sum of planned', fraction: true }, { as: 'change %', op: 'pct_change', a: 'sum of minutes', fraction: true }],
      groups: [{ key: ['Shift 1'], values: [120, 480, 0.25, null], rows: 1, refs: [] }, { key: ['Shift 2'], values: [60, 480, 0.125, -0.5], rows: 1, refs: [] }], groupsTotal: 2, totals: [180, 960, 0.1875, null] } };
    expect(unbackedFigures('Shift 1 lost 25% of its planned time and Shift 2 12.5% — 18.8% over both; Shift 2 lost 50% less than Shift 1.', [derived])).toEqual([]);
    /* the two rates averaged (18.75% happens to be right here; their SUM, 37.5%, is nobody's figure) */
    expect(unbackedFigures('Together they lost 37.5% of planned time.', [derived])).toEqual(['37.5%']);
  });

  it('a figure nothing holds stays flagged when another result is in the conversation (conversational-data)', () => {
    const R2 = res('R2', [['Days', 197], ['Nights', 203]]);
    const all = new Map([[R1.id, R1], [R2.id, R2]]);
    const b = applyReportOp(r0, { op: 'add', section: { kind: 'summary', heading: 'Executive summary', text: 'Line 2 lost 30 minutes, 45 of them to jams.', evidence: ['R1'] } }, all, charts, mk, 2);
    if (!b.ok) throw new Error(b.why);
    expect(b.r.sections[0].unbacked).toEqual(['45']);
    expect(b.r.sections[0].evidence).toEqual(['R1']);
  });

  it('fills evidence only when none was named; explicit evidence never borrows a coincidental figure from another result', () => {
    const R2 = res('R2', [['Line 3', -266568]], 'Packs below plan', 'packs');
    const all = new Map([[R1.id, R1], [R2.id, R2]]);
    const b = applyReportOp(r0, { op: 'add', section: { kind: 'finding', heading: 'Line 3', text: 'Line 3 is 266,568 packs below plan.', evidence: ['R1'] } }, all, charts, mk, 2);
    if (!b.ok) throw new Error(b.why);
    expect(b.r.sections[0].evidence).toEqual(['R1']);
    expect(b.r.sections[0].unbacked).toEqual(['266,568']);
    const unnamed = applyReportOp(r0, { op: 'add', section: { kind: 'summary', heading: 'Line 3', text: 'Line 3 is 266,568 packs below plan.' } }, all, charts, mk, 2);
    if (!unnamed.ok) throw new Error(unnamed.why);
    expect(unnamed.r.sections[0].evidence).toEqual(['R2']);
    expect(unnamed.r.sections[0].unbacked).toBeUndefined();
  });

  it('preserves the sign of currency variance and never adds averages to invent a total', () => {
    const costs = res('cost', [['A', -88536]], 'Cost variance', 'GBP');
    expect(unbackedFigures('Shift A variance was +£88,536.', [costs])).toEqual(['+£88,536']);
    expect(unbackedFigures('Shift A variance was −£88,536.', [costs])).toEqual([]);
    const oneGroup = res('one', [['A', -100]], 'Cost variance', 'GBP');
    expect(unbackedFigures('Variance was +£100.', [oneGroup])).toEqual(['+£100']);
    expect(unbackedFigures('The group was 100% of the recorded variance.', [oneGroup])).toEqual([]);
    const average = res('average', [['A', 40], ['B', 60]]);
    average.result.measures = ['average of weight'];
    average.result.totals = [52];
    expect(unbackedFigures('The measured average was 100 grams.', [average])).toEqual(['100']);
    expect(unbackedFigures('The overall average was 52 grams.', [average])).toEqual([]);
    expect(unbackedFigures('The adjustment was £4.', [])).toEqual(['4']);
  });

  it('checks the reported unit against its cited workbook measure', () => {
    expect(unbackedFigures('Idle labour cost £120.', [R1])).toEqual(['120']);
    expect(unbackedFigures('The shift lost 120 minutes.', [R1])).toEqual([]);
    const cost = {...R1, result:{...R1.result, measures:['sum of cost (GBP)']}};
    expect(unbackedFigures('Idle labour cost £120.', [R1, cost])).toEqual([]);
    expect(unbackedFigures('Idle labour cost €120.', [cost])).toEqual(['120']);
  });

  it('keeps a machine or pack label from vouching for the same digits as a result', () => {
    const packing = res('packing', [['Line 42', 25], ['Oats 500g', 7]]);
    expect(unbackedFigures('Line 42 recorded 42 minutes.', [packing])).toEqual(['42']);
    expect(unbackedFigures('Oats 500g lost £500.', [packing])).toEqual(['500']);
    expect(unbackedFigures('Line 42 recorded 25 minutes.', [packing])).toEqual([]);
  });

  it('500 in a product size is not a figure (22 November, job exam)', () => {
    const packs = { ...R1, id: 'Rp', result: { ...R1.result, groups: [{ key: ['Finest Red 500g'], values: [100], rows: 1, refs: [] }], groupsTotal: 1, totals: [100] } };
    expect(unbackedFigures('The line runs Finest Red 500g.', [packs])).toEqual([]);
  });

  it('a shortfall without its minus sign is held when the result is negative (22 November, job exam)', () => {
    const neg = res('Rn', [['Line 3', -266568]], 'Packs below plan', 'packs');
    expect(unbackedFigures('Line 3 shortfall 266,568 packs.', [neg])).toEqual([]);
  });

  it('a finding rests on results; its figures checked — 120 and 60% held, 75 not', () => {
    expect(unbackedFigures('Shift 1 lost 120 minutes, 60% of the 200; Shift 2 lost 75.', [R1])).toEqual(['75']);
    const a = applyReportOp(r0, { op: 'add', section: { kind: 'chart', heading: 'By shift', chartId: 'C1' } }, results, charts, mk, 1);
    if (!a.ok) throw new Error(a.why);
    const b = applyReportOp(a.r, { op: 'add', section: { kind: 'finding', heading: 'Shift 1 loses most', text: 'Shift 1 lost 120 minutes — 60% of all.', evidence: ['R1'] } }, results, charts, mk, 2);
    if (!b.ok) throw new Error(b.why);
    expect(b.r.sections.map(s => s.kind)).toEqual(['chart', 'finding']);
    expect(b.r.sections[1].unbacked).toBeUndefined();
    const nope = applyReportOp(b.r, { op: 'add', section: { kind: 'finding', heading: 'x', text: 'Shift 3 is fine.' } }, results, charts, mk, 3);
    expect(!nope.ok && nope.why).toMatch(/A finding rests on a result/);
    const flagged = applyReportOp(b.r, { op: 'replace', sectionId: b.r.sections[1].id, section: { text: 'Shift 1 lost 125 minutes.' } }, results, charts, mk, 4);
    expect(flagged.ok && flagged.r.sections[1].unbacked).toEqual(['125']);
    const rec = applyReportOp(b.r, { op: 'add', section: { kind: 'recommendation', heading: 'Train nights', text: 'Retrain the 22 people on nights.', by: 'luna' }, after: 'start' }, results, charts, mk, 5);
    expect(rec.ok && [rec.r.sections[0].kind, rec.r.sections[0].unbacked]).toEqual(['recommendation', undefined]);
    const gone = applyReportOp(b.r, { op: 'remove', sectionId: b.r.sections[0].id }, results, charts, mk, 6);
    expect(gone.ok && gone.r.sections.map(s => s.heading)).toEqual(['Shift 1 loses most']);
    const slides = applyReportOp(b.r, { op: 'form', form: 'presentation' }, results, charts, mk, 7);
    expect(slides.ok && [slides.r.form, slides.r.sections.length, slides.r.version]).toEqual(['presentation', 2, 4]);
  });
});

describe('the register', () => {
  const src = (id: string, name: string, fileName: string, at: number, extra: Partial<Source['facts']> = {}): Source => ({ id, at, facts: { name, named: 'person', fileName, kind: 'workbook', bytes: 1, at, fileId: `wb-${id}`, status: 'ready', ...extra } });
  const NOW = Date.UTC(2026, 10, 10);
  const list = [
    src('a', 'BrilloPak Speed Trials', 'brillo_trials_v3.xlsx', NOW - 2 * DAY),
    src('b', 'Packing line 1 downtime', 'pl1.xlsx', NOW - 9 * DAY, { sheets: [{ name: 'Downtime', rows: 900, columns: [] }] }),
    src('c', 'Packing line 2 downtime', 'pl2.xlsx', NOW - 3 * DAY, { sheets: [{ name: 'Downtime', rows: 700, columns: [] }] }),
  ];
  it('one meant by name, the two packing workbooks asked between, last week’s by when it came in, none said so', () => {
    expect('one' in resolveSource(list, 'open BrilloPak speed trials', NOW) && (resolveSource(list, 'open BrilloPak speed trials', NOW) as { one: Source }).one.id).toBe('a');
    const two = resolveSource(list, 'the packing line downtime workbook', NOW);
    expect('ask' in two && two.ask.map(s => s.id).sort()).toEqual(['b', 'c']);
    const lw = resolveSource(list, "last week's downtime workbook", NOW);
    expect('one' in lw && lw.one.id).toBe('b');
    expect(resolveSource(list, 'the yield file', NOW)).toEqual({ none: true });
    const l2 = resolveSource(list, 'packing line 2 downtime', NOW);
    expect('one' in l2 && l2.one.id).toBe('c');   /* the number tells line 2 from line 1 */
    expect(suggestName('brillo_trials_v3.xlsx', [{ name: 'A', rows: 1, columns: [] }, { name: 'B', rows: 1, columns: [] }])).toBe('Brillo Trials V3 (2 sheets)');
  });

  /* A LINKED FILE READ AGAIN (21 November, docs/LUNA-AGENT.md G2b): each reading is a record of its own with the same name */
  const link = (url: string) => ({ kind: 'link' as const, url, service: 'onedrive' as const, said: 'OneDrive', host: 'h', path: 'p', hash: 'x', modifiedAt: 0, checkedAt: 0 });
  const ms = (itemId: string) => ({ kind: 'microsoft' as const, driveId: 'd', itemId, path: 'Shared/Plan.xlsx', modifiedAt: 0 });
  it('the earlier readings of a linked file are named, by its link or its place — two uploads are never versions of each other', () => {
    const o = link('https://1drv.ms/x/shift');
    const all = [
      src('n', 'Shift report', 'shift.xlsx', NOW - 1 * DAY, { origin: o }),
      src('m', 'Shift report', 'shift.xlsx', NOW - 8 * DAY, { origin: { ...o, hash: 'older' } }),
      src('o', 'Shift report', 'shift.xlsx', NOW - 15 * DAY, { origin: { ...o, hash: 'oldest' } }),
      src('p1', 'Plan', 'plan.xlsx', NOW - 2 * DAY, { origin: ms('item1') }),
      src('p0', 'Plan', 'plan.xlsx', NOW - 20 * DAY, { origin: { ...ms('item1'), eTag: 'v1' } }),
      src('q', 'Plan', 'plan.xlsx', NOW - 3 * DAY, { origin: ms('item2') }),   /* another file of the same name */
      src('u1', 'Upload', 'u.xlsx', NOW - 1 * DAY), src('u2', 'Upload', 'u.xlsx', NOW - 2 * DAY),
    ];
    expect([...earlierReadings(all)].sort()).toEqual(['m', 'o', 'p0']);
    expect(originKey(o)).toBe('link:https://1drv.ms/x/shift');
    expect(originKey(ms('item1'))).toBe('ms:d:item1');
    expect(earlierReadings([])).toEqual(new Set());
  });
  it('a file belongs to a customer: the same link connected under two customers is two files — neither an earlier reading of the other', () => {
    const o = link('https://1drv.ms/x/shared');
    const branston = src('b', 'Plan', 'plan.xlsx', NOW - 9 * DAY, { origin: o, client: 'Branston' });
    const cobb = src('c', 'Plan', 'plan.xlsx', NOW - 1 * DAY, { origin: o, client: 'Cobb Foods' });
    const cobbOld = src('c0', 'Plan', 'plan.xlsx', NOW - 5 * DAY, { origin: { ...o, hash: 'older' }, client: 'cobb foods ' });
    expect([...earlierReadings([cobb, cobbOld, branston])]).toEqual(['c0']);
    expect(fileKey(branston)).toBe('link:https://1drv.ms/x/shared|branston');
    expect(fileKey(src('u', 'Upload', 'u.xlsx', NOW))).toBeUndefined();
  });
  it('a name means the NEWEST reading of a linked file — its earlier readings are never "another file" to ask between; a date said still finds the one of that time', () => {
    const o = link('https://1drv.ms/x/shift');
    const versions = [
      src('n', 'Shift report', 'shift.xlsx', NOW - 1 * DAY, { origin: o }),
      src('m', 'Shift report', 'shift.xlsx', NOW - 9 * DAY, { origin: { ...o, hash: 'older' } }),
      ...list,
    ];
    const r = resolveSource(versions, 'the shift report', NOW);
    expect('one' in r && r.one.id).toBe('n');
    /* "last week's" — only the reading of that time is in the running, so it is the one meant */
    const lw = resolveSource(versions, "last week's shift report", NOW);
    expect('one' in lw && lw.one.id).toBe('m');
    /* two DIFFERENT files of one name are still asked between */
    const two = resolveSource([...versions, src('z', 'Shift report', 'other.xlsx', NOW - 2 * DAY)], 'the shift report', NOW);
    expect('ask' in two && two.ask.map(s => s.id).sort()).toEqual(['n', 'z']);
  });
  it('an earlier reading is said in one short line; the newest in full', () => {
    const o = link('https://1drv.ms/x/shift');
    const s = src('m', 'Shift report', 'shift.xlsx', Date.UTC(2026, 10, 1, 9), { origin: o, sheets: [{ name: 'Shift report', rows: 270, columns: [] }] });
    expect(sourceSaid(s, undefined, { earlier: true })).toBe('“Shift report” — an earlier reading of the same file, came in 1 Nov; kept as it was read [source m]');
    expect(sourceSaid(s)).toBe('“Shift report” — shift.xlsx, came in 1 Nov, ready; holds Shift report (270 rows) [source m]');
  });
});

it('requires both underlying results before accepting a comparison chart as evidence', () => {
  const R1 = res('R1', [['A', 12], ['B', 7]]);
  const chart: Chart = { id: 'comparison', at: 0, versions: [{ resultId: R1.id, compareResultId: 'missing', title: 'Shift comparison', type: 'bar', measure: 0 }] };
  const section = { id: 'plot', heading: 'Shifts', kind: 'chart' as const, chartId: chart.id };
  expect(checkSection(section, new Map([[R1.id, R1]]), new Map([[chart.id, chart]])).ok).toBe(false);
});

it('verifies report percentages against the measured share even when raw minutes have the same number', () => {
  const r = res('R-jams', [['Jam',30],['Film',90]]);
  expect(unbackedFigures('Jams accounted for 30% of downtime.', [r])).toEqual(['30%']);
  expect(unbackedFigures('Jams cost 30 minutes, or 25% of downtime.', [r])).toEqual([]);
});
