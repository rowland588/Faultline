/* The four pictures: a busy ranking names what it leaves out, a time series is not cut, hours and a share
 * do not share an axis, a result by line is one chart per line, and a study's own limits are the picture. */
import { describe, expect, it } from 'vitest';
import { chartSvg } from '../chartSvg';
import { BUSY_CATEGORIES, facetOf, fitChart, seriesOf, type ChartSpec, type DataResult } from '../outputs';
import { chartFigures } from '../../../tools/chart/chart';
import { studySvg, svgDocuments } from '../studyPicture';
import { controlChartSvg } from '../../../tools/chart/chartPicture';
import { capabilityPictureSvg } from '../../../tools/capability/capabilityPicture';
import { sample, sampleLines, sampleSays } from '../../../tools/capability/sample';

function drawn(id: string, groups: { key: string[]; values: (number | null)[] }[], measures: string[], groupBy: string[], query?: Record<string, unknown>): DataResult {
  return {
    id, title: id, at: 0,
    source: { kind: 'dataset', id: 'stops:L2', name: 'Line 2 — stops' },
    query: query ?? { groupBy, measures: measures.map(column => ({ op: 'sum' as const, column })) },
    result: {
      sheet: 'Stops', rowsScanned: groups.length, rowsMatched: groups.length,
      groups: groups.map(g => ({ key: g.key, values: g.values, rows: 1, refs: [] })),
      groupsTotal: groups.length,
      totals: measures.map((_m, i) => groups.reduce((sum, g) => sum + (typeof g.values[i] === 'number' ? g.values[i] : 0), 0)),
      measures, groupBy, skipped: [], notes: [],
    },
  };
}

const column = (id: string): ChartSpec => ({ resultId: id, type: 'column', measure: 0, title: id });

describe('a busy ranking and a time series', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const busy = drawn('busy', names.map((name, i) => ({ key: [name], values: [10 - i] })), ['sum of minutes'], ['Reason']);

  it('keeps the largest eight and names the rest', () => {
    const spec = fitChart(column('busy'), busy);
    expect(spec.top).toBe(BUSY_CATEGORIES);
    expect(spec.topFit).toBe(true);
    const series = seriesOf(spec, new Map([['busy', busy]]));
    if ('why' in series) throw new Error(series.why);
    expect(series.labels).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    expect(series.notes.join(' ')).toContain('The rest, not drawn: I, J');
    expect(chartSvg(spec, series)).toContain('The rest, not drawn');
  });

  it('does not cut three categories, and an explicit top stays', () => {
    const three = drawn('three', [{ key: ['Jam'], values: [15] }, { key: ['Film'], values: [12] }, { key: ['Label'], values: [3] }], ['sum of minutes'], ['Reason']);
    expect(fitChart(column('three'), three).top).toBeUndefined();
    const asked = fitChart({ ...column('busy'), top: 3 }, busy);
    expect(asked.top).toBe(3);
    expect(asked.topFit).toBeUndefined();
    const series = seriesOf(asked, new Map([['busy', busy]]));
    if ('why' in series) throw new Error(series.why);
    expect(series.labels).toHaveLength(3);
  });

  it('a cleared top is not put back', () => {
    const fitted = fitChart(column('busy'), busy);
    const cleared = fitChart({ ...fitted, top: undefined, topFit: undefined, showAll: true }, busy);
    expect(cleared.top).toBeUndefined();
    expect(cleared.showAll).toBe(true);
  });

  it('leaves twelve months in order', () => {
    const groups: { key: string[]; values: number[] }[] = [];
    for (let month = 1; month <= 12; month += 1) groups.push({ key: [`2026-${String(month).padStart(2, '0')}`], values: [month === 12 ? 1 : 20 - month] });
    const year = drawn('year', groups, ['sum of minutes'], ['Day by month'], { time: { column: 'Day', by: 'month' }, measures: [{ op: 'sum', column: 'minutes' }] });
    const spec = fitChart({ ...column('year'), type: 'column' }, year);
    expect(spec.top).toBeUndefined();
    const series = seriesOf(spec, new Map([['year', year]]));
    if ('why' in series) throw new Error(series.why);
    expect(series.labels[0]).toBe('2026-01');
    expect(series.labels[11]).toBe('2026-12');
    expect(series.labels).toHaveLength(12);
  });

  it('does not cut a line of twelve categories, and an explicit top on a time series is not applied', () => {
    const groups = names.map(name => ({ key: [name], values: [1] }));
    groups.push({ key: ['K'], values: [1] }, { key: ['L'], values: [1] });
    const line = drawn('line', groups, ['sum of minutes'], ['Reason']);
    expect(fitChart({ ...column('line'), type: 'line' }, line).top).toBeUndefined();
    const timed = drawn('timed', groups, ['sum of minutes'], ['Day by month'], { time: { column: 'Day', by: 'month' } });
    const kept = fitChart({ ...column('timed'), top: 3 }, timed);
    expect(kept.top).toBe(3);
    const series = seriesOf(kept, new Map([['timed', timed]]));
    if ('why' in series) throw new Error(series.why);
    expect(series.labels).toHaveLength(12);
    expect(series.notes.join(' ')).toContain('not cut to the largest');
  });
});

describe('more than one measure', () => {
  const rows = [{ key: ['Jam'], values: [10, 40] }, { key: ['Film'], values: [6, 20] }];

  it('puts hours and a share on separate charts', () => {
    const data = drawn('mix', rows, ['sum of hours', 'share of downtime'], ['Reason']);
    const spec: ChartSpec = { ...column('mix'), measures: [0, 1] };
    const series = seriesOf(fitChart(spec, data), new Map([['mix', data]]));
    if ('why' in series) throw new Error(series.why);
    expect(series.panels).toHaveLength(2);
    expect(series.panels?.every(panel => panel.columns.length === 1)).toBe(true);
    expect(series.notes.join(' ')).toContain('not the same unit');
    expect(series.panels?.[0].columns[0].values).toEqual([10, 6]);
    expect(series.panels?.[1].columns[0].values).toEqual([40, 20]);
    const svg = chartSvg(spec, series);
    expect(svg).toContain('data-unit="hours"');
    expect(svg).toContain('data-unit="%"');
  });

  it('groups two measures of the same unit, and refuses a stack of shares or of a loss', () => {
    const same = drawn('same', rows, ['sum of minutes', 'average minutes'], ['Reason']);
    const grouped = seriesOf({ ...column('same'), measures: [0, 1] }, new Map([['same', same]]));
    if ('why' in grouped) throw new Error(grouped.why);
    expect(grouped.panels).toHaveLength(1);
    expect(grouped.panels?.[0].layout).toBe('group');
    expect(grouped.panels?.[0].columns).toHaveLength(2);
    const shares = drawn('shares', rows, ['share of stops', 'share of hours'], ['Reason']);
    const unstacked = seriesOf({ ...column('shares'), measures: [0, 1], layout: 'stack' }, new Map([['shares', shares]]));
    if ('why' in unstacked) throw new Error(unstacked.why);
    expect(unstacked.panels?.[0].layout).toBe('group');
    expect(unstacked.notes.join(' ')).toContain('Shares are not stacked');
    const loss = drawn('loss', [{ key: ['Jam'], values: [5, -3] }, { key: ['Film'], values: [2, 4] }], ['sum of hours', 'sum of hours lost'], ['Reason']);
    const beside = seriesOf({ ...column('loss'), measures: [0, 1], layout: 'stack' }, new Map([['loss', loss]]));
    if ('why' in beside) throw new Error(beside.why);
    expect(beside.panels?.[0].layout).toBe('group');
    expect(beside.notes.join(' ')).toContain('below zero');
  });

  it('draws one chart per line', () => {
    const data = drawn('by', [
      { key: ['Line 1', 'Jam'], values: [10] },
      { key: ['Line 1', 'Film'], values: [4] },
      { key: ['Line 2', 'Jam'], values: [8] },
    ], ['sum of minutes'], ['Line', 'Reason']);
    expect(facetOf(column('by'), data)).toBe(0);
    const spec = fitChart(column('by'), data);
    expect(spec.facet).toBe(0);
    const series = seriesOf(spec, new Map([['by', data]]));
    if ('why' in series) throw new Error(series.why);
    expect(series.panels?.map(panel => panel.heading)).toEqual(['Line 1', 'Line 2']);
    expect(series.panels?.[0].labels).toEqual(['Jam', 'Film']);
    expect(series.panels?.[0].columns[0].values).toEqual([10, 4]);
    expect(chartSvg(spec, series)).toContain('data-panel="Line 1"');
  });
});

describe('a study picture uses the study limits', () => {
  const readings = [10, 11, 10.5, 12, 9.5].map((value, i) => ({ id: `r${i}`, value, at: 0 }));

  it('draws the control chart upper limit from the figures', () => {
    const agreed = { kind: 'xmr' as const, name: 'Fill weight', unit: 'g' };
    const figures = chartFigures(agreed, readings);
    if (figures.ucl === undefined) throw new Error('limits were not worked out');
    const svg = controlChartSvg(figures, agreed, 'Fill weight', true);
    expect(svg).toContain(`UCL ${figures.ucl.toFixed(figures.dp + 1)}`);
    expect(svg).toContain('<style>');
  });

  it('draws a capability limit from the sample lines', () => {
    const agreed = { kind: 'limits' as const, count: 5, lower: 9, upper: 13, unit: 'g' };
    const figures = sample(agreed, readings);
    const said = sampleSays(figures, agreed);
    const label = sampleLines(figures, agreed).find(line => line.kind === 'lim')?.label;
    if (!label) throw new Error('no limit line');
    expect(capabilityPictureSvg(figures, agreed, readings, said, true)).toContain(label);
  });

  it('gives the study paper the same picture as the slide, and leaves ticks on their own chart', () => {
    const agreed = { kind: 'xmr' as const, name: 'Fill weight', unit: 'g' };
    const figures = chartFigures(agreed, readings);
    if (figures.ucl === undefined || figures.lcl === undefined) throw new Error('limits were not worked out');
    const study = { name: 'Fill weight', tool: 'chart' as const, agreed: { chart: agreed }, facts: { readings } };
    const pic = studySvg(study as never, 'control');
    if ('why' in pic) throw new Error(pic.why);
    expect(pic.svg).toBe(controlChartSvg(figures, agreed, pic.caption, true));
    expect(pic.svg).toContain(`UCL ${figures.ucl.toFixed(figures.dp + 1)}`);
    expect(pic.svg).toContain(`LCL ${figures.lcl.toFixed(figures.dp + 1)}`);
    expect(svgDocuments(pic.svg).length).toBeGreaterThan(1);
    const ticks = studySvg({ name: 'Checks', tool: 'capability', agreed: { readings: { kind: 'ticks', count: 5 } }, facts: { readings: [] } } as never, 'capability');
    expect('why' in ticks).toBe(true);
  });
});
