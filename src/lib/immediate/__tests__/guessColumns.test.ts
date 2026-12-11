import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { damerau } from '../spell';
import { guessColumns } from '../guessColumns';
import { forgetColumns, layoutSignature, nearLayout, recallColumns, rememberColumns, resetColumnMapStore } from '../columnMap';
import { lossReport, minutesOf, type ImmediateSheet } from '../lossReport';

const col = (names: readonly string[], type?: string): ImmediateSheet['columns'] => names.map(name => ({ name, ...(type ? { type } : {}) }));
const role = (header: string, type?: string) => guessColumns([{ name: 'S', columns: [{ name: header, ...(type ? { type } : {}) }] }]).picked.map(p => p.role);

describe('spelling', () => {
  it('counts a transposition as one edit and leaves a short word alone in the guess', () => {
    expect(damerau('reaosn', 'reason')).toBe(1);
    expect(damerau('downtiem', 'downtime')).toBe(1);
    expect(damerau('opertor', 'operator')).toBe(1);
    expect(damerau('date', 'rate')).toBe(1);
    expect(role('Shirt')).not.toContain('shift');
    expect(role('Updated')).not.toContain('date');
    expect(role('M')).not.toContain('downtime');
    expect(role('Hrs')).not.toContain('shiftLength');
  });
});

describe('factory headings', () => {
  it('reads the words a UK food export actually uses', () => {
    const expectRole = (header: string, want: string, type = 'text') => expect(role(header, type)).toContain(want);
    expectRole('Stoppage', 'downtime', 'number');
    expectRole('DT mins', 'downtime', 'number');
    expectRole('Down mins', 'downtime', 'number');
    expectRole('Loss mins', 'downtime', 'number');
    expectRole('Event duration', 'downtime', 'number');
    expectRole('DT hrs', 'downtime', 'number');
    expectRole('Stop code', 'reason');
    expectRole('Reason code', 'reason');
    expectRole('Fault description', 'reason');
    expectRole('DT code', 'reason');
    expectRole('Category', 'reason');
    expectRole('Article', 'product');
    expectRole('Material code', 'product');
    expectRole('Recipe', 'product');
    expectRole('Batch number', 'product');
    expectRole('Filler', 'machine');
    expectRole('Packer', 'machine');
    expectRole('Work cell', 'machine');
    expectRole('Resource', 'machine');
    expectRole('Shift team', 'person');
    expectRole('Crew name', 'person');
    expectRole('Qty produced', 'actual', 'number');
    expectRole('Cases', 'actual', 'number');
    expectRole('Units produced', 'actual', 'number');
    expectRole('Good units', 'good', 'number');
    expectRole('Rejects qty', 'scrap', 'number');
    expectRole('Giveaway', 'scrap', 'number');
    expectRole('Yield loss', 'scrap', 'number');
    expectRole('Planned qty', 'planned', 'number');
    expectRole('Schedule qty', 'planned', 'number');
    expectRole('Order qty', 'planned', 'number');
    expectRole('Run hrs', 'run', 'number');
    expectRole('Available hrs', 'shiftLength', 'number');
    expectRole('Shift hrs', 'shiftLength', 'number');
    expectRole('Op name', 'person');
    expectRole('Ln', 'line');
    expectRole('Co mins', 'changeover', 'number');
  });

  it('does not pick a column the guards rule out', () => {
    const gone = (header: string, want: string, type = 'text') => {
      const g = guessColumns([{ name: 'S', columns: [{ name: header, type }] }]);
      expect(g.picked.find(p => p.role === want)).toBeUndefined();
      expect(g.ambiguous.find(a => a.role === want)).toBeUndefined();
    };
    gone('Order', 'planned');
    gone('Line speed', 'line');
    gone('Start date', 'start');
    gone('DT code', 'downtime');
    gone('Product category', 'reason');
    gone('Target rate', 'planned', 'number');
    gone('Shift hours', 'shift', 'number');
    gone('Shift hours', 'downtime', 'number');
    gone('Run hrs', 'downtime', 'number');
    gone('Good units', 'actual', 'number');
    gone('Cases per min', 'actual', 'number');
    expect(role('Product category')).toContain('product');
    expect(role('Start date', 'date')).toContain('date');
    expect(role('Target rate', 'number')).toContain('rate');
    expect(role('Shift hours', 'number')).toContain('shiftLength');
    const both = guessColumns([{ name: 'S', columns: [{ name: 'Stop reason', type: 'text' }, { name: 'Category', type: 'text' }] }]);
    expect(both.picked.find(p => p.role === 'reason')?.column).toBe('Stop reason');
    expect(both.ambiguous.find(a => a.role === 'reason')).toBeUndefined();
  });

  it('reads a misspelt heading, and an exact heading still wins', () => {
    expect(role('Downtiem (mins)', 'number')).toContain('downtime');
    expect(role('Stop Reaosn')).toContain('reason');
    expect(role('Opertor')).toContain('person');
    expect(role('Downtiem (min)', 'number')).toContain('downtime');
    const said = lossReport({
      fileName: 'misspelt.csv',
      sheets: [{
        name: 'Stops',
        columns: col(['Downtiem (mins)', 'Stop Reaosn', 'Opertor', 'Ln']),
        rows: [[40, 'Film break', 'Ana', 'Line 2'], [30, 'Film break', 'Ana', 'Line 2'], [10, 'Jam', 'Ben', 'Line 2']],
      }],
    });
    expect(said.mapping).toBeUndefined();
    expect(said.text).toContain('80 min');
    expect(said.text).toContain('Film break leads');
    expect(said.text).toContain('Ana holds 70 of the 80 minutes.');
    expect(said.text).toContain('All of this is on Line 2.');
    const g = guessColumns([{ name: 'S', columns: [
      { name: 'Downtime (mins)', type: 'number' },
      { name: 'Downtiem (mins)', type: 'number' },
      { name: 'Stop reason', type: 'text' },
    ] }]);
    expect(g.picked.find(p => p.role === 'downtime')?.column).toBe('Downtime (mins)');
    expect(g.ambiguous.find(a => a.role === 'downtime')).toBeUndefined();
  });

  it('suggests from the values and does not use them', () => {
    const columns = [
      { name: 'Col A', type: 'text', distinct: 3, filled: 12, top: [['Film break', 6], ['Jam', 4], ['No film', 2]] as [string, number][] },
      { name: 'Col B', type: 'number', min: 4, max: 90, distinct: 10, filled: 12 },
    ];
    const g = guessColumns([{ name: 'Export', columns }]);
    expect(g.picked).toEqual([]);
    expect(g.suggestions.map(s => s.role)).toEqual(['downtime', 'reason']);
    expect(g.suggestions[0].why).toContain('minutes');
    const sheet: ImmediateSheet = { name: 'Export', columns, rows: [['Film break', 111], ['Jam', 222]] };
    const report = lossReport({ fileName: 'odd.csv', sheets: [sheet] });
    expect(report.mapping?.role).toBe('downtime');
    expect(report.mapping?.options.map(o => o.column)).toEqual(['Col B']);
    expect(report.text).toContain('Does “Col B” record downtime minutes?');
    expect(report.text).not.toContain('333');
    expect(report.analysable).toBe(false);
    const confirmed = lossReport({
      fileName: 'odd.csv',
      sheets: [sheet],
      remembered: [
        { role: 'downtime', column: 'Col B', sheet: 'Export' },
        { role: 'reason', column: 'Col A', sheet: 'Export' },
      ],
    });
    expect(confirmed.mapping).toBeUndefined();
    expect(confirmed.text).toContain('333');
  });
});

describe('hours', () => {
  it('turns an hours column into minutes and leaves a blank empty', () => {
    expect(minutesOf(8, 'Shift hrs')).toBe(480);
    expect(minutesOf(7.5, 'Run hrs')).toBe(450);
    expect(minutesOf(1.5, 'DT hrs')).toBe(90);
    expect(minutesOf(null, 'Shift hrs')).toBeNull();
    expect(minutesOf('', 'Run hrs')).toBeNull();
    const text = lossReport({
      fileName: 'hours.csv',
      sheets: [{
        name: 'Shift',
        columns: col(['Date', 'Stop reason', 'DT mins', 'Run hrs', 'Shift hrs']),
        rows: [
          ['2026-11-02', 'Jam', 30, 7.5, 8],
          ['2026-11-03', 'Jam', 10, 7, null],
        ],
      }],
    }).text;
    expect(text).toContain('40 min');
    expect(text).toContain('downtime minutes “DT mins”');
    expect(text).not.toContain('960');
    expect(text).toContain('shift length “Shift hrs”');
    expect(text).toContain('run time “Run hrs”');
  });
});

describe('a remembered layout', () => {
  beforeEach(async () => {
    vi.stubGlobal('indexedDB', new (await import('fake-indexeddb')).IDBFactory());
    await resetColumnMapStore();
  });

  const messy = (): ImmediateSheet => ({
    name: 'Log',
    columns: col(['Cause', 'Duration', 'Lost time']),
    rows: [['Film break', 10, 111], ['Jam', 10, 333]],
  });

  it('skips the card on the same headings, and a near layout, until it is forgotten or overwritten', async () => {
    const sheet = messy();
    const layout = [{ name: sheet.name, columns: sheet.columns.map(c => ({ name: c.name })) }];
    const first = lossReport({ fileName: 'messy.csv', sheets: [sheet] });
    expect(first.mapping?.roleLabel).toBe('downtime minutes');
    await rememberColumns(layout, [{ role: 'downtime', column: 'Duration', sheet: 'Log' }]);
    const saved = await recallColumns(layout);
    expect(saved).toEqual([{ role: 'downtime', column: 'Duration', sheet: 'Log' }]);
    const second = lossReport({ fileName: 'messy.csv', sheets: [sheet], remembered: saved });
    expect(second.mapping).toBeUndefined();
    expect(second.text).toContain('20 min');
    expect(second.text).not.toContain('111');
    expect(second.text).toContain('columns you confirmed');
    expect(second.suggestions[0]).toBe('Choose the columns again');

    const near = [{ name: 'Log', columns: [...layout[0].columns, { name: 'Note' }] }];
    expect(nearLayout(
      [{ name: 'log', headers: ['cause', 'duration', 'lost time'] }],
      [{ name: 'log', headers: ['cause', 'duration', 'lost time', 'note'] }],
    )).toBe(true);
    expect(layoutSignature(near)).not.toBe(layoutSignature(layout));
    expect(await recallColumns(near)).toEqual([{ role: 'downtime', column: 'Duration', sheet: 'Log' }]);
    expect(await recallColumns(layout, 'Acme')).toEqual([]);

    await rememberColumns(layout, [{ role: 'downtime', column: 'Lost time', sheet: 'Log' }]);
    expect(await recallColumns(layout)).toEqual([{ role: 'downtime', column: 'Lost time', sheet: 'Log' }]);
    await forgetColumns(layout);
    expect(await recallColumns(layout)).toEqual([]);
    expect(await recallColumns(near)).toEqual([]);
  });

  it('keeps one customer’s map off another customer’s file', async () => {
    const layout = [{ name: 'Log', columns: [{ name: 'Cause' }, { name: 'Duration' }] }];
    await rememberColumns(layout, [{ role: 'downtime', column: 'Duration', sheet: 'Log' }], 'Acme');
    expect(await recallColumns(layout, 'Acme')).toEqual([{ role: 'downtime', column: 'Duration', sheet: 'Log' }]);
    expect(await recallColumns(layout, 'Branston')).toEqual([]);
    expect(await recallColumns(layout)).toEqual([]);
  });
});

it('keeps calendar headings out of role choices, including old saved person mappings', () => {
  const dates = ['7th Aug', '8th August', 'Aug 7', '2026-08-09'];
  const calendar = dates.map(name => ({ name, type: 'text', top: [['Amber', 6], ['Green', 4]] as [string, number][] }));
  const sheet = { name: 'Checks', columns: calendar };
  const saved = { role: 'person', sheet: sheet.name, column: dates[0] };
  const guess = guessColumns([sheet], saved, [saved]);
  expect(guess).toEqual({ picked: [], ambiguous: [], suggestions: [], fromMemory: [] });
  expect(guessColumns([{ ...sheet, columns: [...calendar, { name: 'Operator', type: 'text', top: [] }] }]).picked)
    .toContainEqual({ role: 'person', sheet: 'Checks', column: 'Operator' });
});
