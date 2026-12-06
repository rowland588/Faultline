import { describe, expect, it } from 'vitest';
import { patternOf, rowsOfTable, weekdayOf, type PatternRow } from '../pattern';

const mondays = ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26'];
const tuesdays = ['2026-01-06', '2026-01-13', '2026-01-20', '2026-01-27'];
const wednesdays = ['2026-01-07', '2026-01-14', '2026-01-21', '2026-01-28'];

function row(p: { line: string; day: string; shift: string; product: string; reason: string; loss: number | null; run: number | null }): PatternRow {
  return {
    dims: { line: p.line, weekday: weekdayOf(p.day), shift: p.shift, product: p.product, reason: p.reason },
    loss: p.loss, exposure: p.run, day: p.day,
  };
}

/** Line 3, Monday nights, Crisps, film breaks — worked by hand before the assertion. */
function book(): PatternRow[] {
  const rows: PatternRow[] = [];
  const film = [20, 20, 40, 40];
  mondays.forEach((day, i) => {
    rows.push(row({ line: 'Line 3', day, shift: 'Nights', product: 'Crisps', reason: 'film breaks', loss: film[i], run: 200 }));
    rows.push(row({ line: 'Line 3', day, shift: 'Days', product: 'Crisps', reason: 'jam', loss: 5, run: 200 }));
    rows.push(row({ line: 'Line 3', day, shift: 'Nights', product: 'Plain', reason: 'jam', loss: 4, run: 200 }));
    rows.push(row({ line: 'Line 2', day, shift: 'Nights', product: 'Crisps', reason: 'jam', loss: 1, run: 200 }));
  });
  tuesdays.forEach(day => rows.push(row({ line: 'Line 3', day, shift: 'Nights', product: 'Crisps', reason: 'jam', loss: 4, run: 200 })));
  wednesdays.forEach(day => {
    rows.push(row({ line: 'Line 3', day, shift: 'Days', product: 'Crisps', reason: 'changeover', loss: 12, run: 100 }));
    rows.push(row({ line: 'Line 3', day, shift: 'Days', product: 'Plain', reason: 'changeover', loss: 3, run: 100 }));
  });
  rows.push(row({ line: 'Line 3', day: mondays[0], shift: 'Nights', product: 'Crisps', reason: 'film breaks', loss: null, run: 500 }));
  return rows;
}

const ask = { conditions: ['line', 'weekday', 'shift', 'product'], reason: 'reason' };

describe('where the loss sits', () => {
  it('reads a calendar day as that weekday', () => {
    expect(weekdayOf('2026-01-05')).toBe('Monday');
    expect(weekdayOf('2026-01-07')).toBe('Wednesday');
    expect(weekdayOf('2026-02-31')).toBeNull();
  });

  it('names the cut, the shift it sits on, the later weeks, and the quieter product on a start', () => {
    const p = patternOf(book(), ask);
    expect(p.totalLoss).toBe(236);
    expect(p.sits).toEqual({ field: 'reason', value: 'film breaks', loss: 120 });
    expect(p.worst?.where.map(w => w.value)).toEqual(['Line 3', 'Monday', 'Nights', 'Crisps']);
    expect(p.worst?.loss).toBe(120);
    expect(p.worst?.exposure).toBe(800);
    expect(p.worst?.per100).toBe(15);
    expect(p.less?.where.map(w => w.value)).toEqual(['Line 2']);
    expect(p.less?.per100).toBe(0.5);
    expect(p.trend).toEqual({ early: 10, late: 20, moved: 'higher' });
    expect(p.startup?.low.value).toBe('Plain');
    expect(p.startup?.low.per100).toBe(3);
    expect(p.startup?.high.value).toBe('Crisps');
    expect(p.startup?.high.per100).toBe(12);
    expect(p.said).toContain('The minutes sit with film breaks: 120 of 236.');
    expect(p.said).toContain('film breaks sits on Nights: 120 of 120 minutes.');
    expect(p.said).toContain('On Days, none of the 80 minutes are film breaks.');
    expect(p.said).toContain('sits on Monday');
    expect(p.said).toContain('Line 3, Monday, Nights, Crisps: 15 minutes in every 100 run');
    expect(p.said).toContain('the later weeks are higher: 10 in every 100, then 20.');
    expect(p.said).toContain('Less lost time on Line 2');
    expect(p.said).toContain('On a start or a changeover, Plain is 3 minutes in every 100 run and Crisps is 12 minutes in every 100 run.');
    expect(p.said).not.toContain('500');
  });

  it('does not invent a product the rows do not hold', () => {
    const rows = book().map(r => ({ ...r, dims: { line: r.dims.line, weekday: r.dims.weekday, shift: r.dims.shift, reason: r.dims.reason } }));
    const p = patternOf(rows, ask);
    expect(p.said).toContain('Product is not on these rows');
    expect(p.worst?.where.some(w => w.field === 'product')).toBe(false);
  });

  it('refuses a pattern from one day', () => {
    const rows = book().filter(r => r.day === mondays[0]);
    const p = patternOf(rows, ask);
    expect(p.said).toContain('Too few days');
    expect(p.worst).toBeNull();
  });

  it('reads a table without turning a blank into zero, and takes the shift from the clock when none was typed', () => {
    const fields = [
      { name: 'line', type: 'text' }, { name: 'day', type: 'date' }, { name: 'shift', type: 'text' }, { name: 'clock shift', type: 'text' },
      { name: 'product', type: 'text' }, { name: 'downtime reason', type: 'text' }, { name: 'downtime minutes', type: 'number' }, { name: 'run minutes', type: 'number' },
    ];
    const cells = [
      ['Line 3', '2026-01-05', null, 'Nights', 'Crisps', 'film breaks', 20, 200],
      ['Line 3', '2026-01-05', null, 'Nights', 'Crisps', 'film breaks', null, 500],
      ['Line 3', '2026-02-02', null, 'Nights', 'Crisps', 'film breaks', 9, 100],
    ];
    const built = rowsOfTable(fields, cells, { from: '2026-01-01', to: '2026-01-31' });
    if ('why' in built) throw new Error(built.why);
    expect(built.lossName).toBe('downtime minutes');
    expect(built.exposureName).toBe('run minutes');
    expect(built.rows).toHaveLength(2);
    expect(built.rows[0].loss).toBe(20);
    expect(built.rows[1].loss).toBeNull();
    expect(built.rows[0].dims.weekday).toBe('Monday');
    expect(built.rows[0].dims.shift).toBe('Nights');
    expect(built.rows[0].dims.reason).toBe('film breaks');
    expect(built.notes.join(' ')).toContain('by the clock');
    expect(built.rows.some(r => r.day === '2026-02-02')).toBe(false);
  });

  it('says a start cannot be compared when none is marked', () => {
    const rows = book().filter(r => r.dims.reason !== 'changeover');
    const p = patternOf(rows, ask);
    expect(p.startup).toBeNull();
    expect(p.said).toContain('No row is marked as a start or a changeover');
  });
});
