import { describe, expect, it } from 'vitest';
import { guessColumns } from '../guessColumns';
import { dayOf, lossReport, minutesOf, numberOf, spanMinutes, type Cell, type ImmediateSheet } from '../lossReport';
import { LOSS_MINUTES, OUTPUT_HEAD, PACKING_STOPS, SHIFT_MINUTES, STOP_HEAD, outputRows } from '../fixtures/packingWeek';
import { readTiny, type TinyCell } from '../../workbook/__tests__/tinyBook';
import { sheetGrid } from '../../workbook/query';
import { patternOf, rowsOfTable } from '../../data/pattern';

const col = (names: readonly string[], type?: string): ImmediateSheet['columns'] => names.map(name => ({ name, ...(type ? { type } : {}) }));

function packingSheets(): ImmediateSheet[] {
  const stops: Cell[][] = PACKING_STOPS.map(s => [s.date, s.shift, s.line, s.sku, s.operator, s.reason, s.mins]);
  const output: Cell[][] = outputRows().map(r => [r.date, r.shift, r.line, 'Salted', r.planned, r.good, r.good, 0, r.run, SHIFT_MINUTES]);
  return [
    { name: 'Stops', columns: col(STOP_HEAD), rows: stops },
    { name: 'Output', columns: col(OUTPUT_HEAD), rows: output },
  ];
}

describe('column guessing', () => {
  it('reads a factory export’s headings, ignoring case and punctuation', () => {
    const g = guessColumns([{ name: 'Stops', columns: [
      { name: 'DATE', type: 'date' }, { name: 'Shift', type: 'text' }, { name: 'production line', type: 'text' },
      { name: 'SKU', type: 'text' }, { name: 'Operator', type: 'text' }, { name: 'Stop reason', type: 'text' },
      { name: 'Downtime (mins)', type: 'number' }, { name: 'Crew', type: 'number' },
    ] }]);
    const of = (role: string) => g.picked.find(p => p.role === role)?.column;
    expect(of('date')).toBe('DATE');
    expect(of('shift')).toBe('Shift');
    expect(of('line')).toBe('production line');
    expect(of('product')).toBe('SKU');
    expect(of('person')).toBe('Operator');
    expect(of('reason')).toBe('Stop reason');
    expect(of('downtime')).toBe('Downtime (mins)');
    expect(of('crewSize')).toBe('Crew');
    expect(g.ambiguous).toEqual([]);
  });

  it('leaves two duration columns for the person to choose', () => {
    const g = guessColumns([{ name: 'Log', columns: [
      { name: 'Duration', type: 'number' }, { name: 'Lost time', type: 'number' }, { name: 'Cause', type: 'text' },
    ] }]);
    expect(g.picked.find(p => p.role === 'downtime')).toBeUndefined();
    expect(g.ambiguous.map(a => a.role)).toContain('downtime');
    expect(g.ambiguous[0].columns.sort()).toEqual(['Duration', 'Lost time']);
  });
});

describe('durations', () => {
  it('reads hh:mm and a start and end, and does not treat a blank as zero', () => {
    expect(minutesOf('1:30', 'Downtime (mins)')).toBe(90);
    expect(minutesOf('01:00:30', 'Duration')).toBe(60.5);
    expect(minutesOf(1.5, 'Downtime (hrs)')).toBe(90);
    expect(minutesOf(90, 'Downtime (mins)', true)).toBe(90);
    expect(minutesOf(null, 'Downtime (mins)')).toBeNull();
    expect(minutesOf('', 'Duration')).toBeNull();
    expect(spanMinutes('22:10', '22:30')).toBe(20);
    expect(spanMinutes('22:00', '06:00')).toBe(480);
    expect(dayOf('02/11/2026')).toBe('2026-11-02');
  });
});

describe('the first message', () => {
  const report = lossReport({ fileName: 'Packing week.xlsx', sheets: packingSheets() });

  it('says the hand-worked loss, the correlation, the weeks and the gap, with the money named as missing', () => {
    expect(LOSS_MINUTES).toBe(354);
    expect(report.analysable).toBe(true);
    expect(report.mapping).toBeUndefined();
    const text = report.text;
    expect(text.startsWith('Immediate loss report — Packing week.xlsx')).toBe(true);
    expect(text).toContain('354 minutes');
    expect(text).toContain('Film break 220 min');
    expect(text).toContain('No film 66 min');
    expect(text).toContain('Jam 36 min');
    expect(text).not.toContain('Ghost');
    expect(text).toContain('The minutes sit with Film break: 220 of 354.');
    expect(text).toContain('Nights loses 4.5× as many minutes a run as Days.');
    expect(text).toContain('Ana holds 286 of the 354 minutes.');
    expect(text).toContain('Changeovers: 2, 32 minutes.');
    expect(text).toContain('The week of 2 Nov lost 188 minutes; the week of 9 Nov lost 166. Lower.');
    expect(text).toContain('All of this is on Line 2.');
    expect(text).toContain('3,540 packs short');
    expect(text).toContain('OEE 93.9%');
    expect(text).toContain('Availability 93.9%, performance 100%, quality 100%.');
    expect(text).toContain('crew size');
    expect(text).toContain('£/hr');
    expect(text).toContain('contribution per pack');
    expect(text).toContain('Set Line economics');
    expect(text).toContain('Start a project on Film break');
    expect(text).not.toContain('£0.00');
  });

  it('prices idle labour and contribution apart when Line economics is known', () => {
    const priced = lossReport({
      fileName: 'Packing week.xlsx',
      sheets: packingSheets(),
      line: { crew: 6, wagePerHour: 15, burden: 1.3, marginPerPack: 0.4, scrapPerPack: 0.1 },
    });
    expect(priced.text).toContain('Idle labour £690.30');
    expect(priced.text).toContain('Film break £429.00');
    expect(priced.text).toContain('No film £128.70');
    expect(priced.text).toContain('Jam £70.20');
    expect(priced.text).toContain('Lost contribution £1,416.00 — kept apart from labour.');
    expect(priced.text).not.toContain('£2,106.30');
    expect(priced.text).toContain('Film break');
  });

  it('converts a start and end into the Pareto when there is no minutes column', () => {
    const sheet: ImmediateSheet = {
      name: 'Stops',
      columns: col(['Date', 'Shift', 'Stop reason', 'Start time', 'End time']),
      rows: [
        ['2026-11-02', 'Nights', 'Film break', '22:00', '22:40'],
        ['2026-11-03', 'Nights', 'Film break', '22:00', '22:20'],
        ['2026-11-04', 'Days', 'Jam', '06:00', '06:10'],
      ],
    };
    const text = lossReport({ fileName: 'clock.csv', sheets: [sheet] }).text;
    expect(text).toContain('70 min');
    expect(text).toContain('calculated from the start and the end');
    expect(text).toContain('Film break');
  });

  it('speaks the coded Pareto when the file is only a reason table', () => {
    const sheet: ImmediateSheet = {
      name: 'Reasons',
      columns: col(['Cause', 'Lost time']),
      rows: [['Film break', 40], ['Jam', 10], ['Film break', 20]],
    };
    const text = lossReport({ fileName: 'reasons.csv', sheets: [sheet] }).text;
    expect(text).toContain('Film break leads');
    expect(text).toContain('60');
    expect(text).not.toContain('OEE');
  });

  it('does not invent a total when the minutes column is ambiguous', () => {
    const sheet: ImmediateSheet = {
      name: 'Log',
      columns: col(['Cause', 'Duration', 'Lost time']),
      rows: [['Film break', 10, 111], ['Jam', 10, 333]],
    };
    const report = lossReport({ fileName: 'messy.csv', sheets: [sheet] });
    expect(report.mapping?.roleLabel).toBe('downtime minutes');
    expect(report.text).not.toContain('111');
    expect(report.text).not.toContain('333');
    expect(report.text).not.toContain('Nothing here');
    expect(report.text).toContain('Which column should I use for downtime minutes, “Duration” or “Lost time”?');
    const chosen = lossReport({ fileName: 'messy.csv', sheets: [sheet], force: { role: 'downtime minutes', column: 'Duration', sheet: 'Log' } });
    expect(chosen.text).toContain('20 min');
    expect(chosen.text).not.toContain('111');
  });

  it('says what it found when nothing can be added up', () => {
    const report = lossReport({ fileName: 'Orders.xlsx', sheets: [{ name: 'Orders', columns: col(['Order', 'Customer']), rows: [['1', 'Acme'], ['2', 'North']] }] });
    expect(report.analysable).toBe(false);
    expect(report.text).toContain('Orders');
    expect(report.text).toContain('Order');
    expect(report.text).toContain('Nothing here is a downtime reason');
  });
});

describe('the same file through the workbook reader', () => {
  it('reads the xlsx and says the same loss', async () => {
    const out = outputRows();
    const book: Record<string, TinyCell[][]> = {
      Stops: [STOP_HEAD.slice(), ...PACKING_STOPS.map(s => [s.date, s.shift, s.line, s.sku, s.operator, s.reason, s.mins] as TinyCell[])],
      Output: [OUTPUT_HEAD.slice(), ...out.map(r => [r.date, r.shift, r.line, 'Salted', r.planned, r.good, r.good, 0, r.run, SHIFT_MINUTES] as TinyCell[])],
    };
    const { p, store } = await readTiny(book, 'Packing week.xlsx');
    const sheets: ImmediateSheet[] = [];
    for (const s of p.sheets.filter(x => x.read && x.rows > 0)) {
      const columns = s.columns.filter(c => c.type !== 'empty');
      const grid = await sheetGrid(store, p, { sheet: s.name, columns: columns.map(c => c.name) });
      sheets.push({ name: s.name, columns: columns.map(c => ({ name: c.name, type: c.type, ...(c.duration ? { duration: true } : {}) })), rows: grid.rows, rowCount: s.rows });
    }
    const text = lossReport({ fileName: p.name, sheets }).text;
    expect(text).toContain('354 minutes');
    expect(text).toContain('Nights loses 4.5× as many minutes a run as Days.');
    expect(text).toContain('3,540 packs short');
  });
});

describe('the pattern crosses a person', () => {
  it('keeps the operator on the row and in the crossing', () => {
    const fields = [
      { name: 'line', type: 'text' }, { name: 'day', type: 'date' }, { name: 'shift', type: 'text' },
      { name: 'Operator', type: 'text' }, { name: 'downtime reason', type: 'text' }, { name: 'downtime minutes', type: 'number' },
    ];
    const cells = [
      ['Line 2', '2026-11-02', 'Nights', 'Ana', 'Film break', 40],
      ['Line 2', '2026-11-03', 'Nights', 'Ana', 'Film break', 40],
      ['Line 2', '2026-11-04', 'Nights', 'Ana', 'Film break', 30],
      ['Line 2', '2026-11-02', 'Days', 'Ben', 'Jam', 10],
      ['Line 2', '2026-11-03', 'Days', 'Ben', 'Jam', 8],
      ['Line 2', '2026-11-04', 'Days', 'Ben', 'Jam', 8],
    ];
    const built = rowsOfTable(fields, cells, {});
    if ('why' in built) throw new Error(built.why);
    expect(built.ask.conditions).toContain('person');
    expect(built.rows[0].dims.person).toBe('Ana');
    const pattern = patternOf(built.rows, built.ask);
    expect(pattern.totalLoss).toBe(136);
    expect(pattern.said).toContain('Ana');
  });
});

describe('an honest loss report', () => {
  const col = (names: readonly string[]): ImmediateSheet['columns'] => names.map(name => ({ name }));

  it('does not pool rows that have no date, shift or line, and does not call an impossible OEE calculated', () => {
    const rows: Cell[][] = Array.from({ length: 20 }, () => [480, 500]);
    const text = lossReport({
      fileName: 'shifts.csv',
      sheets: [{ name: 'Output', columns: col(['Shift length', 'Good']), rows }],
      line: { packsPerMin: 10 },
    }).text;
    expect(text).toContain('each row is counted on its own');
    expect(text).toContain('They were not pooled.');
    expect(text).toContain('OEE 10.4%');
    expect(text).toContain('Calculated.');
    expect(text).not.toMatch(/OEE [2-9]\d\d/);
  });

  it('withholds OEE and performance above 100%', () => {
    const text = lossReport({
      fileName: 'high.csv',
      sheets: [{
        name: 'Output',
        columns: col(['Date', 'Shift length', 'Good', 'Scrap', 'Run time (mins)']),
        rows: [['2026-11-02', 480, 10000, 0, 400]],
      }],
      line: { packsPerMin: 10 },
    }).text;
    expect(text).toContain('OEE and performance came out above 100%, so the ideal rate looks too low or rows are double counted.');
    expect(text).not.toMatch(/OEE \d.*Calculated/);
    expect(text).not.toMatch(/performance \d.*Calculated/);
  });

  it('works out good as actual minus scrap, and does not call quality 100% when scrap is missing', () => {
    const known = lossReport({
      fileName: 'yield.csv',
      sheets: [{
        name: 'Output',
        columns: col(['Date', 'Shift length', 'Actual', 'Scrap', 'Run time (mins)']),
        rows: [['2026-11-02', 480, 1000, 100, 400]],
      }],
      line: { packsPerMin: 10 },
    }).text;
    expect(known).toContain('quality 90%');
    expect(known).not.toContain("Quality wasn't measured.");

    const unknown = lossReport({
      fileName: 'actual.csv',
      sheets: [{
        name: 'Output',
        columns: col(['Date', 'Shift length', 'Actual']),
        rows: [['2026-11-02', 480, 1000]],
      }],
      line: { packsPerMin: 10 },
    }).text;
    expect(unknown).toContain("Quality wasn't measured.");
    expect(unknown).not.toContain('quality 100%');
    expect(unknown).not.toMatch(/OEE \d.*Calculated/);
  });

  it('treats scrap as known only when most rows have a scrap value', () => {
    const rows: Cell[][] = [
      ...Array.from({ length: 3 }, () => ['2026-11-02', 480, 100, 5]),
      ...Array.from({ length: 7 }, () => ['2026-11-03', 480, 100, null]),
    ];
    const sparse = lossReport({
      fileName: 'sparse.csv',
      sheets: [{ name: 'Output', columns: col(['Date', 'Shift length', 'Good', 'Scrap']), rows }],
    }).text;
    expect(sparse).toContain("Quality wasn't measured.");
    expect(sparse).not.toContain('Rejects were 0');

    const mostly = lossReport({
      fileName: 'mostly.csv',
      sheets: [{
        name: 'Output',
        columns: col(['Date', 'Shift length', 'Good', 'Rejects']),
        rows: [
          ...Array.from({ length: 8 }, () => ['2026-11-02', 480, 100, 0]),
          ...Array.from({ length: 2 }, () => ['2026-11-03', 480, 100, null]),
        ],
      }],
    }).text;
    expect(mostly).toContain('Rejects were 0. Measured.');
    expect(mostly).not.toContain("Quality wasn't measured.");
  });

  it('names a mixed rate column and does not let a maker rate replace it', () => {
    const text = lossReport({
      fileName: 'rates.csv',
      sheets: [{
        name: 'Output',
        columns: col(['Date', 'Shift length', 'Planned', 'Good', 'Rate']),
        rows: [
          ['2026-11-02', 480, 4800, 4000, 8],
          ['2026-11-03', 480, 4800, 4000, 12],
        ],
      }],
      line: { packsPerMin: 50, rateBasis: 'maker', makerTitle: 'Delta 200 specifications' },
    }).text;
    expect(text).toContain('The rate column “Rate” has mixed values (8 and 12).');
    expect(text).toContain('The rate used is 10 packs a minute, from planned packs divided by the shift minutes.');
    expect(text).not.toContain("maker's published rate");
    expect(text).not.toContain('Delta 200');
  });

  it('compares a short week by the minutes a day', () => {
    const text = lossReport({
      fileName: 'weeks.csv',
      sheets: [{
        name: 'Stops',
        columns: col(['Date', 'Shift', 'Stop reason', 'Downtime (mins)']),
        rows: [
          ['2026-11-02', 'Days', 'Jam', 10],
          ['2026-11-03', 'Days', 'Jam', 10],
          ['2026-11-09', 'Days', 'Jam', 10],
          ['2026-11-10', 'Days', 'Jam', 10],
          ['2026-11-11', 'Days', 'Jam', 10],
          ['2026-11-12', 'Days', 'Jam', 10],
          ['2026-11-13', 'Days', 'Jam', 10],
        ],
      }],
    }).text;
    expect(text).toContain('covered 2 days and lost 10 minutes a day');
    expect(text).toContain('covered 5 days and lost 10 minutes a day');
    expect(text).toContain('A short week is not compared as a full week.');
    expect(text).not.toContain('lost 20 minutes; the week of 9 Nov lost 50. Higher.');
  });

  it('picks the standout by minutes a run, not by the raw total', () => {
    const rows: Cell[][] = [
      ...Array.from({ length: 3 }, (_, i) => [`2026-11-0${2 + i}`, 'Days', 'Line 2', 'Jam', 10]),
      ...Array.from({ length: 9 }, (_, i) => [`2026-11-${String(9 + i).padStart(2, '0')}`, 'Nights', 'Line 2', 'Jam', 20]),
    ];
    const text = lossReport({
      fileName: 'runs.csv',
      sheets: [{ name: 'Stops', columns: col(['Date', 'Shift', 'Line', 'Stop reason', 'Downtime (mins)']), rows }],
    }).text;
    expect(text).toContain('Nights loses 2× as many minutes a run as Days.');
    expect(text).not.toContain('6×');
  });

  it('puts a cut warning and a Windows-1252 note above the headline, and leaves an ambiguous comma unread', () => {
    expect(numberOf('1,2345')).toBeNull();
    expect(numberOf('1,250')).toBe(1250);
    expect(minutesOf('1,2345', 'Minutes')).toBeNull();
    expect(minutesOf('1,250', 'Minutes')).toBe(1250);
    const text = lossReport({
      fileName: 'cut.csv',
      encodingNote: 'Read as Windows-1252; the file is not UTF-8.',
      sheets: [{
        name: 'Stops',
        columns: col(['Cause', 'Lost time']),
        rows: [['Jam', '1,2345'], ['Film', 10]],
        rowCount: 12000,
        columnCount: 30,
        columnsRead: 24,
      }],
    }).text;
    expect(text.startsWith('Stops: 2 of 12,000 rows read. 24 of 30 columns read.\nRead as Windows-1252; the file is not UTF-8.\nImmediate loss report')).toBe(true);
    expect(text).toContain('Values not read: 1 value was not read.');
    expect(text).toContain('10');
    expect(text).not.toContain('12,345');
    expect(text).not.toContain('12345');
  });
});
