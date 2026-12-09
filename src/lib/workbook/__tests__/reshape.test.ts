/* Wide and pivot-style sheets, read as a long stop table before the loss report. A vertical sheet is the same object
 * and the same message. A planned / actual / good / scrap sheet is not melted. */
import { describe, expect, it } from 'vitest';
import { guessColumns } from '../../immediate/guessColumns';
import { PACKING_STOPS, OUTPUT_HEAD, SHIFT_MINUTES, STOP_HEAD, outputRows } from '../../immediate/fixtures/packingWeek';
import { lossReport, type Cell, type ImmediateSheet } from '../../immediate/lossReport';
import { sheetGrid } from '../query';
import { valueRole } from '../../immediate/columnValues';
import { columnCapFor, dateHeading, NARROW_COLUMN_CAP, reshapeForLoss, RESHAPE, WIDE_COLUMN_CAP } from '../reshape';
import { readTiny, type TinyCell } from './tinyBook';

const col = (names: readonly string[], type?: string): ImmediateSheet['columns'] => names.map(name => ({ name, ...(type ? { type } : {}) }));

function sheet(name: string, columns: ImmediateSheet['columns'], rows: Cell[][]): ImmediateSheet {
  return { name, columns, rows };
}

const VERTICAL = `Immediate loss report — Packing week.xlsx
Part counted — the time and the packs are in. The money is still missing.
Columns: downtime minutes “Downtime (mins)”, date “Date”, stop reason “Stop reason”, product “SKU”, person “Operator”, line “Line”, shift “Shift”, shift length “Shift length”.
On the floor, 354 minutes were lost. Measured.
Top losses: Film break 220 min, 62%. No film 66 min, 19%. Jam 36 min, 10%.
1 row had no minutes recorded, so it stays out of the total.
The minutes sit with Film break: 220 of 354.
Nights loses 4.5× as many minutes a run as Days.
Ana holds 286 of the 354 minutes.
Changeovers: 2, 32 minutes. Measured.
The week of 2 Nov lost 188 minutes; the week of 9 Nov lost 166. Lower.
All of this is on Line 2.
Planned 57,600 packs, made 54,060. 3,540 packs short. The planned and the made are measured. The gap is calculated.
Rejects were 0. Measured.
The rate is 10 packs a minute. Estimated: planned packs divided by the shift minutes.
Availability 93.9%, performance 100%, quality 100%. Calculated.
OEE 93.9% of the 5,760 available minutes. Calculated.
Still missing: crew size, £/hr, contribution per pack.
Planned changeover was not taken off the shift length. Assumed, because the file does not give it apart from the loss. Breaks were not in the file, so they stay in the shift length.
Next: Set Line economics, Start a project on Film break, or Show this as a Pareto.`;

function packingSheets(): ImmediateSheet[] {
  const stops: Cell[][] = PACKING_STOPS.map(s => [s.date, s.shift, s.line, s.sku, s.operator, s.reason, s.mins]);
  const output: Cell[][] = outputRows().map(r => [r.date, r.shift, r.line, 'Salted', r.planned, r.good, r.good, 0, r.run, SHIFT_MINUTES]);
  return [
    { name: 'Stops', columns: col(STOP_HEAD), rows: stops },
    { name: 'Output', columns: col(OUTPUT_HEAD), rows: output },
  ];
}

describe('date headings', () => {
  const now = Date.UTC(2026, 11, 6);
  it('reads a real date, a serial, a short day and a week, and not a measure', () => {
    expect(dateHeading('6 Apr 2026', now)).toEqual({ iso: '2026-04-06', label: '2026-04-06' });
    expect(dateHeading('46118', now)?.iso).toBe('2026-04-06');
    expect(dateHeading('01/12', now)).toEqual({ iso: '2026-12-01', label: '2026-12-01' });
    expect(dateHeading('02/12/2026', now)?.iso).toBe('2026-12-02');
    expect(dateHeading('Mon 3 Dec', now)).toEqual({ iso: '2026-12-03', label: '2026-12-03' });
    expect(dateHeading('Mon 3 Dec 2026', now)?.iso).toBe('2026-12-03');
    expect(dateHeading('wk 49', now)).toEqual({ label: 'wk 49' });
    expect(dateHeading('Film break', now)).toBeNull();
    expect(dateHeading('Planned', now)).toBeNull();
    expect(dateHeading('Shift length', now)).toBeNull();
    expect(dateHeading('Grand Total', now)).toBeNull();
    expect(dateHeading('May', now)).toBeNull();
  });
});

describe('one column per reason', () => {
  const reasons = ['Film break', 'No film', 'Jam', 'Sealer', 'Waiting'];
  const wide = sheet('Stops wide', [
    ...col(['Date', 'Shift', 'Line', 'Product'], 'text').map((c, i) => (i === 0 ? { ...c, type: 'date' } : c)),
    ...col(reasons, 'number'),
    { name: 'Total', type: 'number' },
  ], [
    ['2026-11-02', 'Nights', 'Line 2', 'Salted', 40, 0, 10, '0:15', 5, 70],
    ['2026-11-03', 'Days', 'Line 2', 'Plain', 0, 30, 8, 12, 0, 50],
    ['Grand Total', '', '', '', 40, 30, 18, 27, 5, 120],
  ]);

  it('melts the reason columns, drops blanks, zeros and totals, and says so', () => {
    const shaped = reshapeForLoss([wide]);
    expect(shaped.note).toBe(`Read ${reasons.length} reason columns across the top as stop reasons. Left out “Total”.`);
    expect(shaped.sheets[0]).not.toBe(wide);
    const names = shaped.sheets[0].columns.map(c => c.name);
    expect(names).toEqual(['Date', 'Shift', 'Line', 'Product', 'Stop reason', 'Downtime minutes']);
    const rows = shaped.sheets[0].rows;
    expect(rows).toEqual([
      ['2026-11-02', 'Nights', 'Line 2', 'Salted', 'Film break', 40],
      ['2026-11-02', 'Nights', 'Line 2', 'Salted', 'Jam', 10],
      ['2026-11-02', 'Nights', 'Line 2', 'Salted', 'Sealer', 15],
      ['2026-11-02', 'Nights', 'Line 2', 'Salted', 'Waiting', 5],
      ['2026-11-03', 'Days', 'Line 2', 'Plain', 'No film', 30],
      ['2026-11-03', 'Days', 'Line 2', 'Plain', 'Jam', 8],
      ['2026-11-03', 'Days', 'Line 2', 'Plain', 'Sealer', 12],
    ]);
    expect(rows.some(r => r.includes('Grand Total') || r.includes('Total'))).toBe(false);
    const guessed = guessColumns(shaped.sheets.map(s => ({ name: s.name, columns: s.columns })));
    expect(guessed.picked.find(p => p.role === 'reason')?.column).toBe('Stop reason');
    expect(guessed.picked.find(p => p.role === 'downtime')?.column).toBe('Downtime minutes');
    const text = lossReport({ fileName: 'reasons-across.xlsx', sheets: [wide] }).text;
    expect(text.split('\n')[1]).toBe('Read 5 reason columns across the top as stop reasons. Left out “Total”.');
    expect(text).toContain('120 min lost');
    expect(text).toContain('Film break leads');
    expect(text).toContain('No film, 30 min');
    expect(text).not.toContain('Grand Total');
    expect(text).toContain('All of this is on Line 2.');
  });

  it('needs four reason columns, an identity column, and minutes rather than a series', () => {
    const three = sheet('Short', [
      ...col(['Date', 'Shift', 'Line'], 'text'),
      ...col(['Film break', 'Jam', 'No film'], 'number'),
    ], [
      ['2026-11-02', 'Nights', 'Line 2', 40, 10, 8],
      ['2026-11-03', 'Days', 'Line 2', 12, 6, 4],
    ]);
    const threeSheets = [three];
    const threeShaped = reshapeForLoss(threeSheets);
    expect(threeShaped.note).toBeNull();
    expect(threeShaped.sheets).toBe(threeSheets);

    const bare = sheet('Bare', col(['Film break', 'No film', 'Jam', 'Sealer'], 'number'), [
      [40, 10, 8, 5],
      [12, 6, 4, 3],
    ]);
    expect(reshapeForLoss([bare]).note).toBeNull();
    expect(reshapeForLoss([bare]).sheets[0]).toBe(bare);

    const lines = sheet('By line', [
      { name: 'Date', type: 'date' },
      ...col(['Line 1', 'Line 2', 'Line 3', 'Line 4'], 'number'),
    ], [
      ['2026-11-02', 20, 10, 8, 5],
      ['2026-11-03', 12, 6, 4, 3],
    ]);
    expect(reshapeForLoss([lines]).note).toBeNull();
    expect(RESHAPE.minReasonColumns).toBe(4);
    expect(RESHAPE.seriesShare).toBe(0.75);

    const withChangeover = sheet('Mix', [
      { name: 'Date', type: 'date' },
      ...col(['Film break', 'Jam', 'No film', 'Changeover', 'Planned'], 'number'),
    ], [
      ['2026-11-02', 40, 10, 8, 12, 4800],
      ['2026-11-03', 6, 4, 5, 9, 4800],
    ]);
    const mixed = reshapeForLoss([withChangeover]);
    expect(mixed.note).toBe('Read 4 reason columns across the top as stop reasons.');
    expect(mixed.sheets[0].rows.some(r => r.includes('Changeover'))).toBe(true);
    const plannedAt = mixed.sheets[0].columns.findIndex(c => c.name === 'Planned');
    expect(mixed.sheets[0].rows.map(r => r[plannedAt]).filter(v => v != null)).toEqual([4800, 4800]);

    const outputish = sheet('Both', [
      { name: 'Date', type: 'date' },
      ...col(['Film break', 'Jam', 'No film', 'Sealer', 'Planned', 'Scrap'], 'number'),
    ], [
      ['2026-11-02', 40, 10, 8, 5, 100, 2],
      ['2026-11-03', 6, 4, 5, 9, 80, 1],
    ]);
    const carried = reshapeForLoss([outputish]);
    expect(carried.note).toBe('Read 4 reason columns across the top as stop reasons.');
    const plannedCol = carried.sheets[0].columns.findIndex(c => c.name === 'Planned');
    const scrapAt = carried.sheets[0].columns.findIndex(c => c.name === 'Scrap');
    expect(carried.sheets[0].rows.map(r => r[plannedCol]).filter(v => v != null)).toEqual([100, 80]);
    expect(carried.sheets[0].rows.map(r => r[scrapAt]).filter(v => v != null)).toEqual([2, 1]);

    const faults = sheet('Faults', [
      { name: 'Date', type: 'date' },
      ...col(['Film break', 'Jam', 'No film', 'Failure'], 'number'),
    ], [
      ['2026-11-02', 40, 10, 8, 12],
      ['2026-11-03', 6, 4, 5, 9],
    ]);
    const melted = reshapeForLoss([faults]);
    expect(melted.note).toBe('Read 4 reason columns across the top as stop reasons.');
    expect(melted.sheets[0].rows.some(r => r.includes('Failure'))).toBe(true);
  });
});

describe('dates across the top', () => {
  const wide = sheet('By day', [
    { name: 'Stop reason', type: 'text' },
    { name: '01/12', type: 'number' },
    { name: '02/12/2026', type: 'number' },
    { name: 'Mon 3 Dec 2026', type: 'number' },
    { name: 'wk 49', type: 'number' },
    { name: 'Grand Total', type: 'number' },
  ], [
    ['Film break', 40, 10, 0, 20, 70],
    ['Jam', 8, 0, 12, 0, 20],
    ['No film', 0, 30, 0, 6, 36],
    ['Sealer', 15, 0, 5, 0, 20],
    ['Grand Total', 63, 40, 17, 26, 146],
  ]);

  it('reads each date as a day and leaves the total row and the zero cells out', () => {
    const shaped = reshapeForLoss([wide]);
    expect(shaped.note).toBe(`Read ${RESHAPE.minDateColumns} date columns across the top as stop days. Left out “Grand Total”.`);
    const rows = shaped.sheets[0].rows;
    const film = rows.filter(r => r[0] === 'Film break').map(r => r[2]);
    expect(film).toEqual([40, 10, 20]);
    expect(rows.some(r => r.includes('Grand Total'))).toBe(false);
    expect(rows.some(r => r.includes(0))).toBe(false);
    const text = lossReport({ fileName: 'dates-across.xlsx', sheets: [wide] }).text;
    expect(text).toContain('Read 4 date columns across the top as stop days.');
    expect(text).toContain('146 min lost');
    expect(text).toContain('Film break');
    expect(text).toContain('Left out “Grand Total”.');
    expect(text).not.toMatch(/Grand Total leads|Grand Total,/);
  });
});

describe('a sheet on its side', () => {
  const sideways = sheet('Sideways', col(['Field', '2026-11-02', '2026-11-03']), [
    ['Shift', 'Nights', 'Days'],
    ['Line', 'Line 2', 'Line 2'],
    ['Stop reason', 'Film break', 'Jam'],
    ['Downtime minutes', 40, 10],
    ['Product', 'Salted', 'Plain'],
  ]);

  it('turns field names down the side into columns', () => {
    const shaped = reshapeForLoss([sideways]);
    expect(shaped.note).toBe('Read the sheet sideways, with the field names down the side.');
    expect(shaped.sheets[0].columns.map(c => c.name)).toEqual(['Date', 'Shift', 'Line', 'Stop reason', 'Downtime minutes', 'Product']);
    expect(shaped.sheets[0].rows).toEqual([
      ['2026-11-02', 'Nights', 'Line 2', 'Film break', 40, 'Salted'],
      ['2026-11-03', 'Days', 'Line 2', 'Jam', 10, 'Plain'],
    ]);
    const text = lossReport({ fileName: 'sideways.xlsx', sheets: [sideways] }).text;
    expect(text.split('\n')[1]).toBe('Read the sheet sideways, with the field names down the side.');
    expect(text).toContain('50 min lost');
    expect(text).toContain('Film break leads');
    expect(text).toContain('Jam, 10 min');
  });

  it('leaves a single record, which is a form, as it is', () => {
    const one = sheet('Form', col(['Field', 'Only']), [
      ['Shift', 'Nights'],
      ['Line', 'Line 2'],
      ['Stop reason', 'Film break'],
      ['Downtime minutes', 40],
    ]);
    const sheets = [one];
    const shaped = reshapeForLoss(sheets);
    expect(shaped.note).toBeNull();
    expect(shaped.sheets).toBe(sheets);
  });
});

describe('sheets that must stay as they are', () => {
  it('a vertical stop log is the same object, and the loss report is the same text', () => {
    const sheets = packingSheets();
    const shaped = reshapeForLoss(sheets);
    expect(shaped.note).toBeNull();
    expect(shaped.sheets).toBe(sheets);
    const report = lossReport({ fileName: 'Packing week.xlsx', sheets });
    expect(report.text).toBe(VERTICAL);
    expect(report.suggestions).toEqual(['Set Line economics', 'Start a project on Film break', 'Show this as a Pareto']);
    expect(report.mapping).toBeUndefined();
    const guessed = guessColumns(sheets.map(s => ({ name: s.name, columns: s.columns })));
    expect(guessed.picked.map(p => `${p.sheet}:${p.role}:${p.column}`)).toEqual([
      'Stops:downtime:Downtime (mins)',
      'Stops:date:Date',
      'Stops:reason:Stop reason',
      'Stops:product:SKU',
      'Stops:person:Operator',
      'Stops:line:Line',
      'Stops:shift:Shift',
      'Output:shiftLength:Shift length',
      'Output:run:Run time (mins)',
      'Output:planned:Planned',
      'Output:actual:Packs',
      'Output:good:Good',
      'Output:scrap:Rejects',
      'Output:date:Date',
      'Output:product:Product code',
      'Output:line:Line',
      'Output:shift:Shift',
    ]);
  });

  it('planned, actual, good and scrap stay columns, and so do large unnamed quantities', () => {
    const output = sheet('Output', col(['Date', 'Shift', 'Line', 'Planned', 'Actual', 'Good', 'Scrap', 'Run time', 'Shift length']), [
      ['2026-11-02', 'Days', 'Line 2', 4800, 4500, 4400, 100, 450, 480],
      ['2026-11-03', 'Days', 'Line 2', 4800, 4600, 4500, 100, 460, 480],
    ]);
    const shaped = reshapeForLoss([output]);
    expect(shaped.note).toBeNull();
    expect(shaped.sheets[0]).toBe(output);
    const text = lossReport({ fileName: 'output.xlsx', sheets: [output] }).text;
    expect(text).not.toContain('reason columns');
    expect(text).not.toContain('sideways');
    expect(text).not.toContain('date columns');
    expect(text).toContain('packs short');

    const packs = sheet('Skus', [
      { name: 'Date', type: 'date' },
      { name: 'Shift', type: 'text' },
      { name: 'Line', type: 'text' },
      ...col(['Alpha', 'Beta', 'Gamma', 'Delta'], 'number'),
    ], [
      ['2026-11-02', 'Days', 'Line 2', 4200, 4100, 4300, 4000],
      ['2026-11-03', 'Days', 'Line 2', 3900, 4400, 4100, 4200],
    ]);
    expect(reshapeForLoss([packs]).note).toBeNull();
    expect(reshapeForLoss([packs]).sheets[0]).toBe(packs);
    expect(RESHAPE.productionBlock).toBe(2);
    expect(RESHAPE.minuteCap).toBe(1440);
    expect(RESHAPE.medianCap).toBe(360);
  });
});

describe('the reader’s own column types', () => {
  it('melts a reason-across workbook the reader profiled', async () => {
    const book: Record<string, TinyCell[][]> = {
      Stops: [
        ['Date', 'Shift', 'Line', 'Product', 'Film break', 'No film', 'Jam', 'Sealer'],
        ['2026-11-02', 'Nights', 'Line 2', 'Salted', 40, 0, 10, 5],
        ['2026-11-03', 'Days', 'Line 2', 'Plain', 0, 30, 8, 12],
      ],
    };
    const { p, store } = await readTiny(book, 'profiled.xlsx');
    const sheets: ImmediateSheet[] = [];
    for (const s of p.sheets.filter(x => x.read && !x.form && !x.derived && x.rows > 0)) {
      const columns = s.columns.filter(c => c.type !== 'empty' && !c.hidden);
      const grid = await sheetGrid(store, p, { sheet: s.name, columns: columns.map(c => c.name) });
      sheets.push({
        name: s.name,
        columns: columns.map(c => ({ name: c.name, type: c.type, ...(c.duration ? { duration: true } : {}) })),
        rows: grid.rows,
        rowCount: s.rows,
      });
    }
    expect(sheets[0].columns.find(c => c.name === 'Film break')?.type).toBe('number');
    expect(sheets[0].columns.find(c => c.name === 'Shift')?.type).toBe('text');
    const text = lossReport({ fileName: p.name, sheets }).text;
    expect(text).toContain('Read 4 reason columns across the top as stop reasons.');
    expect(text).toContain('105 min lost');
    expect(text).toContain('Film break leads');
    expect(text).toContain('No film, 30 min');
  });
});

describe('a reason sheet that also holds the shift', () => {
  const wide = sheet('Stops', [
    { name: 'Date', type: 'date' },
    { name: 'Shift', type: 'text' },
    { name: 'Line', type: 'text', distinct: 1, filled: 2, top: [['Line 2', 2]] },
    ...col(['Film break', 'No film', 'Jam', 'Sealer'], 'number'),
    { name: 'Shift length', type: 'number', distinct: 1, filled: 2, min: 480, max: 480 },
    { name: 'Planned', type: 'number' },
    { name: 'Actual', type: 'number' },
    { name: 'Good', type: 'number' },
    { name: 'Scrap', type: 'number' },
    { name: 'Rate', type: 'number', distinct: 1, filled: 2, min: 10, max: 10 },
    { name: 'Yield', type: 'number', percent: true, distinct: 4, filled: 4, min: 15, max: 40 },
    { name: 'Index', type: 'number', seq: true, distinct: 3, filled: 3, min: 20, max: 40 },
    { name: 'Who', type: 'text', distinct: 2, filled: 4, top: [['Ana', 2], ['Ben', 2]] },
    { name: 'Tint', type: 'text', colour: true, distinct: 1, filled: 2, top: [['Blue', 2]] },
  ], [
    ['2026-11-02', 'Nights', 'Line 2', 40, 0, 10, 5, 480, 4800, 4700, 4600, 100, 10, 15, 20, 'Ana', 'Blue'],
    ['2026-11-03', 'Days', 'Line 2', 0, 30, 8, 12, 480, 4800, 4700, 4600, 100, 10, 40, 30, 'Ben', 'Blue'],
  ]);

  it('keeps the shift length on every row and the packs once, and the report still says OEE', () => {
    const shaped = reshapeForLoss([wide]);
    expect(shaped.note).toBe('Read 4 reason columns across the top as stop reasons.');
    const names = shaped.sheets[0].columns.map(c => c.name);
    expect(names).toEqual(['Date', 'Shift', 'Line', 'Shift length', 'Planned', 'Actual', 'Good', 'Scrap', 'Rate', 'Yield', 'Index', 'Who', 'Tint', 'Stop reason', 'Downtime minutes']);
    const at = (name: string) => shaped.sheets[0].columns.findIndex(c => c.name === name);
    const rows = shaped.sheets[0].rows;
    expect(rows.map(r => r[at('Shift length')])).toEqual([480, 480, 480, 480, 480, 480]);
    expect(rows.map(r => r[at('Rate')]).every(v => v === 10)).toBe(true);
    expect(rows.map(r => r[at('Planned')]).filter(v => v != null)).toEqual([4800, 4800]);
    expect(rows.map(r => r[at('Good')]).filter(v => v != null)).toEqual([4600, 4600]);
    expect(rows.map(r => r[at('Scrap')]).filter(v => v != null)).toEqual([100, 100]);
    const line = shaped.sheets[0].columns[at('Line')];
    expect(line).toMatchObject({ distinct: 1, filled: 2, top: [['Line 2', 2]] });
    const yieldCol = shaped.sheets[0].columns[at('Yield')];
    expect(yieldCol.percent).toBe(true);
    expect(valueRole(yieldCol)).toBeNull();
    const index = shaped.sheets[0].columns[at('Index')];
    expect(index.seq).toBe(true);
    expect(valueRole(index)).toBeNull();
    expect(valueRole(shaped.sheets[0].columns[at('Who')])).toMatchObject({ role: 'person' });
    expect(shaped.sheets[0].columns[at('Tint')].colour).toBe(true);
    expect(valueRole(shaped.sheets[0].columns[at('Tint')])).toBeNull();
    expect(shaped.sheets[0].columns[at('Stop reason')].top?.length).toBeGreaterThan(0);
    expect(shaped.sheets[0].columns[at('Downtime minutes')].filled).toBe(rows.length);
    const text = lossReport({ fileName: 'oee-wide.xlsx', sheets: [wide] }).text;
    expect(text).toContain('105 minutes were lost');
    expect(text).toContain('Planned 9,600 packs, made 9,400');
    expect(text).toContain('OEE');
    expect(text).not.toContain('28,800');
  });

  it('keeps a capped sheet’s row count, so the 8,000-row warning still shows', () => {
    const capped = { ...wide, rowCount: 9000 };
    const shaped = reshapeForLoss([capped]);
    expect(shaped.sheets[0].rowCount).toBe(9000);
    expect(shaped.sheets[0].rows.length).toBeLessThan(9000);
    const text = lossReport({ fileName: 'capped.xlsx', sheets: [capped] }).text;
    expect(text.startsWith('Stops: 6 of 9,000 rows read.')).toBe(true);
    expect(text.indexOf('Stops: 6 of 9,000 rows read.')).toBeLessThan(text.indexOf('Immediate loss report'));
  });
});

describe('how many columns a sheet is allowed', () => {
  it('raises the cap when the headings are dates across, and leaves an ordinary list at 24', () => {
    const days = ['Stop reason', ...Array.from({ length: 31 }, (_, i) => `${i + 1} Dec`)];
    expect(columnCapFor(days.map(name => ({ name, type: name === 'Stop reason' ? 'text' : 'number' })))).toBe(WIDE_COLUMN_CAP);
    const ordinary = Array.from({ length: 30 }, (_, i) => ({ name: `Widget ${i + 1}`, type: 'text' }));
    expect(columnCapFor(ordinary)).toBe(NARROW_COLUMN_CAP);
    expect(NARROW_COLUMN_CAP).toBe(24);
    expect(WIDE_COLUMN_CAP).toBe(200);
  });
});
