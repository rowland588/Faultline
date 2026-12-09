import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { readWorkbook } from '../read';
import { sheetGrid } from '../query';
import { MemoryStore } from '../store';
import { classifyLegacy, htmlTables } from '../legacyBook';
import { lossReport, type ImmediateSheet } from '../../immediate/lossReport';
import { LOSS_MINUTES, OUTPUT_HEAD, PACKING_STOPS, SHIFT_MINUTES, STOP_HEAD, outputRows } from '../../immediate/fixtures/packingWeek';

function aoa(head: readonly string[], rows: (string | number | null)[][]): (string | number)[][] {
  return [head.slice(), ...rows.map(r => r.map(c => (c == null ? '' : c)))];
}

function packingBook(kind: 'biff8' | 'xlsb' | 'xlsx'): Uint8Array {
  const stops = aoa(STOP_HEAD, PACKING_STOPS.map(s => [s.date, s.shift, s.line, s.sku, s.operator, s.reason, s.mins]));
  const out = aoa(OUTPUT_HEAD, outputRows().map(r => [r.date, r.shift, r.line, 'Salted', r.planned, r.good, r.good, 0, r.run, SHIFT_MINUTES]));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(stops), 'Stops');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(out), 'Output');
  const bytes = XLSX.write(book, { type: 'array', bookType: kind, compression: true });
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

async function reportOf(bytes: Uint8Array, name: string): Promise<string> {
  const src = { size: bytes.length, read: async (s: number, e: number) => bytes.subarray(s, e) };
  const store = new MemoryStore();
  const p = await readWorkbook(src, store, { id: name, name });
  const sheets: ImmediateSheet[] = [];
  for (const s of p.sheets.filter(x => x.read && x.rows > 0)) {
    const columns = s.columns.filter(c => c.type !== 'empty');
    const grid = await sheetGrid(store, p, { sheet: s.name, columns: columns.map(c => c.name) });
    sheets.push({ name: s.name, rowCount: s.rows, columns: columns.map(c => ({ name: c.name, type: c.type, ...(c.duration ? { duration: true } : {}) })), rows: grid.rows });
  }
  return lossReport({ fileName: name, sheets }).text;
}

const body = (text: string) => text.split('\n').slice(1).join('\n');

describe('old Excel is the same report', () => {
  it('an .xls and an .xlsb say what the .xlsx fixture says', async () => {
    expect(LOSS_MINUTES).toBe(354);
    const xlsx = await reportOf(packingBook('xlsx'), 'Packing week.xlsx');
    const xls = await reportOf(packingBook('biff8'), 'Packing week.xls');
    const xlsb = await reportOf(packingBook('xlsb'), 'Packing week.xlsb');
    expect(xls.startsWith('Immediate loss report — Packing week.xls')).toBe(true);
    expect(body(xls)).toBe(body(xlsx));
    expect(body(xlsb)).toBe(body(xlsx));
    expect(xls).toContain('354 minutes');
    expect(xls).toContain('Nights loses 4.5× as many minutes a run as Days.');
    expect(xls).toContain('3,540 packs short');
  });

  it('sniffs an HTML table and a CSV wearing an .xls name', async () => {
    const head = new TextEncoder().encode('<html><table><tr><td>Cause</td><td>Lost time</td></tr>');
    expect(classifyLegacy('export.xls', head, false)).toBe('html');
    expect(classifyLegacy('export.xls', new TextEncoder().encode('Cause,Lost time\nFilm,40\n'), false)).toBe('csv');
    expect(classifyLegacy('book.xlsx', new Uint8Array([0x50, 0x4b, 3, 4]), true)).toBeNull();
    const html = `<html><body><table>
      <tr><th>Date</th><th>Shift</th><th>Line</th><th>SKU</th><th>Operator</th><th>Stop reason</th><th>Downtime (mins)</th></tr>
      ${PACKING_STOPS.map(s => `<tr><td>${s.date}</td><td>${s.shift}</td><td>${s.line}</td><td>${s.sku}</td><td>${s.operator}</td><td>${s.reason}</td><td>${s.mins ?? ''}</td></tr>`).join('')}
    </table></body></html>`;
    expect(htmlTables(html)).toHaveLength(1);
    const text = await reportOf(new TextEncoder().encode(html), 'stops.xls');
    expect(text).toContain('354 min');
    expect(text).toContain('Film break leads');
    const csv = ['Date,Shift,Line,SKU,Operator,Stop reason,Downtime (mins)', ...PACKING_STOPS.map(s => [s.date, s.shift, s.line, s.sku, s.operator, s.reason, s.mins ?? ''].join(','))].join('\n');
    const csvText = await reportOf(new TextEncoder().encode(csv), 'stops.xls');
    expect(csvText).toContain('354 minutes');
    expect(csvText).toContain('Film break leads');
  });

  it('keeps a BIFF date as a date', async () => {
    const epoch = Date.UTC(1899, 11, 30);
    const serial = (Date.UTC(2026, 3, 6) - epoch) / 86_400_000;
    const ws = XLSX.utils.aoa_to_sheet([['Date', 'Line', 'Downtime (mins)'], [serial, 'Line 2', 40]]);
    ws['A2'] = { t: 'n', v: serial, z: 'dd/mm/yyyy' };
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, ws, 'Stops');
    const bytes = XLSX.write(book, { type: 'array', bookType: 'biff8' });
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const src = { size: u8.length, read: async (s: number, e: number) => u8.subarray(s, e) };
    const store = new MemoryStore();
    const p = await readWorkbook(src, store, { id: 'biff-date', name: 'dates.xls' });
    expect(p.sheets[0].columns.find(c => c.name === 'Date')?.type).toBe('date');
    const grid = await sheetGrid(store, p, { sheet: p.sheets[0].name, columns: ['Date', 'Line'] });
    expect(grid.rows[0][0]).toBe('2026-04-06');
    expect(grid.rows[0][1]).toBe('Line 2');
  });
});
