import { describe, expect, it } from 'vitest';
import { checkReplacementDays, type WorkbookEdition } from '../../../colleague/dashboardEditions';
import type { WorkbookProfile } from '../read';
import { recordedDays } from '../recordedDays';
import { CHUNK, chunkKey, Kind, MemoryStore, packChunk } from '../store';

const datesOnly = (days: number[]) => new Map(days.map(d => [d, new Set<string>()]));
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
    expect([...(await recordedDays(store, p, 'Output')).keys()].sort((a,b) => a-b)).toEqual(
      Array.from({ length: 1600 }, (_, i) => first + i * day),
    );
    await expect(recordedDays(store, p, 'Waste')).rejects.toThrow(/could not check/);
  });

  it('a day present on another sheet cannot conceal an incomplete correction', async () => {
    const days = [first, first + day, first + 2 * day];
    const read = async (id: string, name: string) =>
      datesOnly(id === 'after' && name === 'Waste' ? [days[0], days[2]] : days);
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
        async () => datesOnly([first, first + 2 * day]),
      );
    await expect(check()).resolves.toBeUndefined();
    after.sheets[0].columns[0].counts.date = 1;
    await expect(check()).rejects.toThrow(/complete date column/);
  });
});

describe('production keys within one day', () => {
  async function delivery(id: string, rows: [string, number, string][]) {
    const store = new MemoryStore();
    const p = profile(id, rows.length);
    const sheet = p.sheets[0];
    const strings = [...new Set(rows.flatMap(([site,,shift]) => [site,shift]))];
    p.stringChunks = 1;
    await store.put('strings/0', new TextEncoder().encode(JSON.stringify(strings)));
    const put = (slot: number, kind: number, values: number[]) =>
      store.put(chunkKey(0,slot,0), packChunk(new Int8Array(rows.length).fill(kind), Float64Array.from(values), rows.length));
    await put(3,Kind.Date,rows.map(()=>first));
    for (const [slot,name] of ['Site','Line','Shift'].entries()) {
      const numeric = slot === 1;
      sheet.columns.push({...sheet.columns[0], name, slot, type:numeric ? 'number':'text',
        counts:{ ...sheet.columns[0].counts, date:0, text:numeric ? 0:rows.length, number:numeric ? rows.length:0 }});
      await put(slot,numeric ? Kind.Num : Kind.Str,rows.map(row => {
        const label = row[slot];
        return typeof label === 'string' ? strings.indexOf(label) : label;
      }));
    }
    return {store,p};
  }

  it('protects the combination even when each site, line and shift still appears', async () => {
    const before = await delivery('before',[['North',1,'Late'],['South',1,'Early']]);
    const run = async (after: typeof before) => checkReplacementDays(
      [original],after.p,['Output'],async()=>before.p,
      async (id,name,fields)=>{
        const {store,p}=id==='before'?before:after;
        return recordedDays(store,p,name,fields);
      },
    );
    const changed = await delivery('changed',[['North',1,'Early'],['South',1,'Late']]);
    await expect(run(changed)).rejects.toThrow(/site North, line 1, shift Late on 2022-01-01/);
    const split = await delivery('split',[['South',1,'Early'],['North',1,'Late'],['North',1,'Late']]);
    split.p.sheets[0].columns.reverse();
    await expect(run(split)).resolves.toBeUndefined();
    split.p.sheets[0].columns[0].counts.text--;
    await expect(run(split)).rejects.toThrow(/complete shift column/);
  });
});
