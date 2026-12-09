/* A wide sheet is not cut at 24 columns. An ordinary list still is. */
import { afterEach, describe, expect, it } from 'vitest';
import { immediateFromWorkbook } from '../immediateAttach';
import { setWorkbookBackend, type WorkbookBackend } from '../../lib/workbook/client';
import type { ColumnProfile, ColumnType, WorkbookProfile } from '../../lib/workbook/read';

afterEach(() => { setWorkbookBackend(null); });

function column(name: string, type: ColumnType, slot: number): ColumnProfile {
  return {
    slot, letter: 'A', name, named: true, type,
    counts: { number: type === 'number' ? 1 : 0, text: type === 'text' ? 1 : 0, date: 0, bool: 0, error: 0, blank: 0 },
    formulas: 0, formulasNoValue: 0, hidden: false,
  };
}

function profile(columns: ColumnProfile[], rows = 1): WorkbookProfile {
  return {
    v: 1, id: 'w', name: 'days.xlsx', bytes: 1, at: 0, seconds: 0,
    status: 'ready', date1904: false, strings: 0, stringChunks: 0,
    sheets: [{
      index: 0, name: 'By day', state: 'visible', headerRow: 1, above: [], rows, blankRows: 0, chunks: 1,
      columns, hiddenColumns: [], merged: 0, formulas: 0, formulasNoValue: 0, errors: 0,
      duplicateRows: 0, duplicatesChecked: 0, refersTo: [], tables: [], read: true,
    }],
    names: [], tables: [], links: [], notRead: [],
  };
}

describe('how many columns the loss report reads', () => {
  it('reads every day of a 31-column dates-across sheet', async () => {
    const names = ['Stop reason', ...Array.from({ length: 31 }, (_, i) => `${i + 1} Dec`)];
    const columns = names.map((name, i) => column(name, i === 0 ? 'text' : 'number', i));
    let asked: string[] = [];
    setWorkbookBackend({
      grid: async (_id, q) => {
        asked = q.columns ?? [];
        const row = (q.columns ?? []).map((_name, i) => (i === 0 ? 'Film break' : 8));
        return { sheet: q.sheet ?? 'By day', matched: 1, capped: false, columns: q.columns ?? [], rows: [row] };
      },
    } as WorkbookBackend);
    const result = await immediateFromWorkbook('w', profile(columns));
    expect(asked).toHaveLength(32);
    expect(result.input.sheets[0].columnCount).toBe(32);
    expect(result.input.sheets[0].columnsRead).toBe(32);
    expect(result.input.sheets[0].columns).toHaveLength(32);
    expect(result.text).toContain('Read 31 date columns across the top as stop days.');
    expect(result.text).toContain('248 min');
  });

  it('still reads 24 columns of an ordinary list', async () => {
    const columns = Array.from({ length: 30 }, (_, i) => column(`Widget ${i + 1}`, 'text', i));
    let asked: string[] = [];
    setWorkbookBackend({
      grid: async (_id, q) => {
        asked = q.columns ?? [];
        return { sheet: 'By day', matched: 1, capped: false, columns: asked, rows: [asked.map(() => 'x')] };
      },
    } as WorkbookBackend);
    const result = await immediateFromWorkbook('w', profile(columns));
    expect(asked).toHaveLength(24);
    expect(result.input.sheets[0].columnCount).toBe(30);
    expect(result.input.sheets[0].columnsRead).toBe(24);
    expect(result.input.sheets[0].columns).toHaveLength(24);
    expect(result.text.startsWith('By day: 24 of 30 columns read.')).toBe(true);
  });

  it('says a Windows-1252 note from the profile above the headline', async () => {
    const columns = [column('Cause', 'text', 0), column('Lost time', 'number', 1)];
    setWorkbookBackend({
      grid: async () => ({ sheet: 'By day', matched: 1, capped: false, columns: ['Cause', 'Lost time'], rows: [['Jam', 10]] }),
    } as unknown as WorkbookBackend);
    const result = await immediateFromWorkbook('w', { ...profile(columns), encodingNote: 'Read as Windows-1252; the file is not UTF-8.' });
    expect(result.input.encodingNote).toBe('Read as Windows-1252; the file is not UTF-8.');
    expect(result.text.startsWith('Read as Windows-1252; the file is not UTF-8.\nImmediate loss report')).toBe(true);
  });
});
