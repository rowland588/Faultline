/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { tinyBook } from '../workbook/__tests__/tinyBook';
import { readXlsx } from '../xlsxRead';

describe('a workbook Excel writes with a default namespace', () => {
  it('returns the sheet and its cells', () => {
    const bytes = tinyBook({ Data: [['Line', 'Minutes'], ['Pack', 12]] });
    const sheets = readXlsx(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(sheets.map(s => s.name)).toEqual(['Data']);
    expect(sheets[0]?.rows[0]).toEqual(['Line', 'Minutes']);
    expect(sheets[0]?.rows[1]).toEqual(['Pack', 12]);
  });
});
