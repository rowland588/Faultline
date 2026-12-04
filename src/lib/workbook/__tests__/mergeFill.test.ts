import { describe, expect, it } from 'vitest';
import { readTiny } from './tinyBook';

describe('a vertical merge fills only its rectangle', () => {
  it('leaves a later blank on the same sheet, and the next table, unfilled', async () => {
    const { p } = await readTiny({
      Shift: [
        ['Line', 'Qty', 'Shift'],
        ['Pack', 1, 'A'],
        [null, 2, 'A'],
        [null, 3, 'A'],
        [null, 9, 'A'],
        ['Wrap', 4, 'B'],
        [null, null, null],
        ['Later'],
        ['Line', 'Qty', 'Shift'],
        ['Bag', 5, 'C'],
        [null, 6, 'C'],
        [null, 7, 'C'],
        [null, 8, 'C'],
        [null, 9, 'C'],
      ],
    }, 'merge.xlsx', { merges: { Shift: ['A2:A4'] } });
    const parent = p.sheets.find(s => s.name === 'Shift');
    const child = p.sheets.find(s => s.partOf === 'Shift');
    expect(parent?.columns.find(c => c.name === 'Line')?.filledDown).toBe(2);
    expect(child?.columns.find(c => c.name === 'Line')?.filledDown).toBeUndefined();
  });
});
