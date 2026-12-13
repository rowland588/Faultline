import { describe, expect, it } from 'vitest';
import { checkReplacementDays, type WorkbookEdition } from '../../../colleague/dashboardEditions';
import type { WorkbookProfile } from '../read';
import { recordedDays } from '../recordedDays';
import { CHUNK, chunkKey, Kind, MemoryStore, packChunk } from '../store';

const first = Date.UTC(2022, 0, 1);
const day = 86_400_000;
const original: WorkbookEdition = {
  sourceId: 'before',
  name: 'Original',
  from: '2022-01-01',
  to: '2022-01-03',
};

function profile(id: string, rows: number) {
  return {
    id,
    name: id + '.xlsx',
    sheets: ['Output', 'Waste'].map((name, index) => ({
      name,
      index,
      rows,
      chunks: Math.ceil(rows / CHUNK),
      read: true,
      columns: [{ name: 'Recorded', type: 'date', slot: 3, counts: { date: rows } }],
    })),
  } as WorkbookProfile;
}

describe('dashboard replacement coverage', () => {
  it('reads unsorted shifts across chunks without clipping years of distinct days to a chart limit', async () => {
    const rows = 500_000;
    const store = new MemoryStore();
    const p = profile('long', rows);
    for (let start = 0; start < rows; start += CHUNK) {
      const n = Math.min(CHUNK, rows - start);
      const dates = Float64Array.from({ length: n }, (_, i) => first + ((start + i) % 1600) * day + 43200000);
      await store.put(chunkKey(0, 3, start / CHUNK), packChunk(new Int8Array(n).fill(Kind.Date), dates, n));
    }
    expect(await recordedDays(store, p, 'Output')).toEqual(
      Array.from({ length: 1600 }, (_, i) => first + i * day),
    );
    await expect(recordedDays(store, p, 'Waste')).rejects.toThrow(/could not check/);
  });

  it('a day present on another sheet cannot conceal an incomplete correction', async () => {
    const days = [first, first + day, first + 2 * day];
    const read = async (id: string, name: string) =>
      id === 'after' && name === 'Waste' ? [days[0], days[2]] : days;
    await expect(
      checkReplacementDays(
        [original],
        profile('after', 3),
        ['Output', 'Waste'],
        async () => profile('before', 3),
        read,
      ),
    ).rejects.toThrow(/2022-01-02.*Waste/);
  });

  it('allows a scheduled gap but refuses to lose the previously dated field', async () => {
    const after = profile('after', 2);
    const check = () =>
      checkReplacementDays(
        [original],
        after,
        ['Output'],
        async () => profile('before', 2),
        async () => [first, first + 2 * day],
      );
    await expect(check()).resolves.toBeUndefined();
    after.sheets[0].columns[0].counts.date = 1;
    await expect(check()).rejects.toThrow(/complete date column/);
  });
});
