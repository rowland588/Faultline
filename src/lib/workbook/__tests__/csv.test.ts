/* CSV AND TSV — one sheet through the workbook reader (docs/LUNA-ANALYSIS.md A9). */
import { describe, it, expect } from 'vitest';
import { readWorkbook } from '../read';
import { runQuery, sheetGrid } from '../query';
import { MemoryStore } from '../store';
import { parseTabular, tabularBytesFrom, tabularEncodingNote, tabularToXlsx } from '../csv';
import type { ByteSource } from '../zip';

const src = (text: string): ByteSource => {
  const b = new TextEncoder().encode(text);
  return { size: b.length, read: async (s, e) => b.subarray(s, e) };
};

describe('a comma- or tab-separated table', () => {
  it('parses and becomes the same shape as a one-sheet workbook', async () => {
    const text = 'Reason,Minutes\nJam,40\nJam,10\nFilm,20\n';
    const { rows } = parseTabular(text);
    expect(rows[0]).toEqual(['Reason', 'Minutes']);
    expect(rows.length).toBe(4);
    const xlsx = tabularToXlsx(rows, 'Downtime');
    expect(xlsx.length).toBeGreaterThan(100);
    const store = new MemoryStore();
    const p = await readWorkbook(src(text), store, { id: 'csv1', name: 'downtime.csv' });
    expect(p.status).toBe('ready');
    expect(p.sheets[0].name).toBe('downtime');
    const r = await runQuery(store, p, { sheet: 'downtime', groupBy: ['Reason'], measures: [{ op: 'sum', column: 'Minutes' }] });
    expect(r.groups.map(g => [g.key[0], g.values[0]]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([['Film', 20], ['Jam', 50]]);
    expect(r.totals).toEqual([70]);
  });

  it('reads a decimal comma as a decimal and leaves an ambiguous comma as text', async () => {
    const text = 'Reason;Minutes\nJam;1,5\nFilm;12,5\nReel;1,250\n';
    const store = new MemoryStore();
    const p = await readWorkbook(src(text), store, { id: 'dec', name: 'minutes.csv' });
    const grid = await sheetGrid(store, p, { sheet: p.sheets[0].name, columns: ['Minutes'] });
    expect(grid.rows.map(r => r[0])).toEqual([1.5, 12.5, 1250]);
    const quoted = 'Reason,Minutes,Code\nJam,"1,5",ok\nFilm,"2,5","1,2345"\n';
    const store2 = new MemoryStore();
    const q = await readWorkbook(src(quoted), store2, { id: 'q', name: 'quoted.csv' });
    const quotedGrid = await sheetGrid(store2, q, { sheet: q.sheets[0].name, columns: ['Minutes', 'Code'] });
    expect(quotedGrid.rows.map(r => r[0])).toEqual([1.5, 2.5]);
    expect(quotedGrid.rows[1][1]).toBe('1,2345');
  });

  it('reads a windows-1252 file with a pound sign, and a UTF-16 file by its BOM', async () => {
    const raw = new Uint8Array([
      ...new TextEncoder().encode('Item,Note\nFilm,'),
      0xa3,
      ...new TextEncoder().encode(' lost\n'),
    ]);
    const bytesOf = (b: Uint8Array) => ({ size: b.length, read: async (s: number, e: number) => b.subarray(s, e) });
    const xlsx = await tabularBytesFrom(bytesOf(raw), 'costs.csv');
    expect(tabularEncodingNote(xlsx)).toBe('Read as Windows-1252; the file is not UTF-8.');
    const store = new MemoryStore();
    const p = await readWorkbook(bytesOf(raw), store, { id: 'cp', name: 'costs.csv' });
    const grid = await sheetGrid(store, p, { sheet: p.sheets[0].name, columns: ['Note'] });
    expect(grid.rows[0][0]).toBe('£ lost');
    expect(p.encodingNote).toBe('Read as Windows-1252; the file is not UTF-8.');

    const text = 'Reason,Minutes\nJam,40\nFilm,10\n';
    const utf16 = new Uint8Array(2 + text.length * 2);
    utf16[0] = 0xff;
    utf16[1] = 0xfe;
    for (let i = 0; i < text.length; i += 1) utf16[2 + i * 2] = text.charCodeAt(i);
    const wide = await tabularBytesFrom(bytesOf(utf16), 'wide.csv');
    expect(tabularEncodingNote(wide)).toBeNull();
    const store2 = new MemoryStore();
    const p2 = await readWorkbook(bytesOf(utf16), store2, { id: 'u16', name: 'wide.csv' });
    expect(p2.encodingNote).toBeUndefined();
    const summed = await runQuery(store2, p2, { sheet: p2.sheets[0].name, groupBy: [], measures: [{ op: 'sum', column: 'Minutes' }] });
    expect(summed.totals).toEqual([50]);
  });
});