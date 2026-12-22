import { describe, expect, it } from 'vitest';
import { chooseDates, ChooseReportingDate, applyEdition, checkReplacementDays, editionDates, type WorkbookEdition } from '../../../colleague/dashboardEditions';
import { runQuery } from '../query';
import { readTiny } from './tinyBook';
import type { WorkbookProfile } from '../read';
import { coverageFields, recordedDays } from '../recordedDays';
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
  it('holds full history for competing dates, then checks the selected day after columns change order', async () => {
    const make = (missing = false, reorder = false) => readTiny({Output:[
      reorder ? ['Dispatch date','Line','Production date'] : ['Production date','Line','Dispatch date'],
      ...[0,1,2].map(n => {
        const run = {at:first + day * (missing && n === 1 ? 0 : n)};
        const delivery = {at:first + 4 * day};
        return reorder ? [delivery,'A',run] : [run,'A',delivery];
      }),
    ]}, 'Annealing.xlsx');
    const before = await make(), gap = await make(true,true), full = await make(false,true);
    const names = ['Output'];
    const original = {sourceId:'old',name:'Annealing.xlsx'};
    const choice = [{sheet:'Output',heading:'Production date'}];
    expect(() => chooseDates('old',before.p,names,[])).toThrow(ChooseReportingDate);
    expect(() => chooseDates('old',before.p,names,[{sheet:'Other',heading:'Production date'}])).toThrow(ChooseReportingDate);
    expect(chooseDates('old',before.p,names,choice)).toEqual(choice);
    const check = (file: typeof before, chosen = choice) => checkReplacementDays(
      [original], file.p, names, async () => before.p,
      (id,name,fields,heading) => {
        const {store,p} = id === before.p.id ? before : file;
        return recordedDays(store,p,name,fields,heading);
      }, 'replace', [], chosen);
    before.p.id = 'original';
    expect(editionDates(before.p,names)).toEqual({});
    expect(editionDates(gap.p,names,choice)).toEqual({from:'2022-01-01',to:'2022-01-03'});
    await expect(check(gap,[])).rejects.toThrow(/original reporting date.*unchanged/);
    await expect(check(gap)).rejects.toThrow(/missing.*2022-01-02.*unchanged/);
    await expect(check(full)).resolves.toBeUndefined();
    full.p.sheets[0].columns[2].name = 'Posting date';
    await expect(check(full)).rejects.toThrow(/complete date column.*unchanged/);
  });
  it('distinguishes an explicit zero from an unrecorded posting at the same total', async () => {
    const make = (second: number | null) => readTiny({Output:[
      ['Day','Line','Units'], [{at:first},'A',12], [{at:first},'B',second],
    ]},'Run.xlsx');
    const zero = await make(0), missing = await make(null);
    for (const [book, recorded] of [[zero,2],[missing,1]] as const) {
      const result = await runQuery(book.store,book.p,{sheet:'Output',measures:[
        {op:'sum',column:'Units'},{op:'count',column:'Units'},
      ]});
      expect(result.totals).toEqual([12,recorded]);
    }
    const check = (prior:typeof zero, next:typeof zero, op='sum') => checkReplacementDays(
      [original], next.p, ['Output'], async () => prior.p, async () => datesOnly([first]), 'correct',
      [{source:{kind:'workbook', id:'a', name:'Run.xlsx', sheet:'Output'},query:{measures:[{op,column:'Units'}]}}],
    );
    await expect(check(zero,missing)).rejects.toThrow(/blank.*Units.*unchanged/i);
    await expect(check(zero,zero)).resolves.toBeUndefined();
    await expect(check(missing,missing)).resolves.toBeUndefined();
    await expect(check(zero,missing,'count')).resolves.toBeUndefined();
  });

  it('checks summed fields even without dates and leaves counts and other sheets alone', async () => {
    const old = await readTiny({ Output: [['Good units', 'Line'], [12, 'A'], [14, 'B']] }, 'Prior.xlsx');
    const incoming = structuredClone(old.p);
    const units = incoming.sheets[0].columns[0];
    expect(units.name).toBe('Good units');
    expect(units.counts.number).toBe(2);
    const check = (op = 'sum', sheet = 'Output', column = 'Good units') => checkReplacementDays(
      [{sourceId:'a', name:'Prior.xlsx'}], incoming, ['Output'], async () => old.p, async () => datesOnly([]),
      'replace', [{source:{kind:'workbook', id:'a', name:'Prior.xlsx', sheet}, query:{measures:[{op,column}]}}],
    );
    await expect(check()).resolves.toBeUndefined();
    units.percent = true;
    await expect(check()).rejects.toThrow(/percentage.*Good units.*unchanged/);
    await expect(check('sum','Output','A')).rejects.toThrow(/percentage.*Good units/);
    await expect(check('sum','Output','Line')).resolves.toBeUndefined();
    await expect(check('count')).resolves.toBeUndefined();
    await expect(check('sum','Waste')).resolves.toBeUndefined();
    units.percent = false;
    units.mixedPercent = true;
    await expect(check()).rejects.toThrow(/percentage/);
    units.mixedPercent = false;
    units.counts.number = 1;
    units.counts.error = 1;
    await expect(check()).rejects.toThrow(/Excel errors.*Good units.*Output.*unchanged/);
    await expect(check('count')).resolves.toBeUndefined();
    await expect(check('sum','Waste')).resolves.toBeUndefined();
    units.counts.error = 0;
    units.counts.blank = 1;
    units.formulas = 1;
    units.formulasNoValue = 1;
    await expect(check('sum','Output','A')).rejects.toThrow(/formulas without saved results.*Good units.*unchanged/);
    await expect(check('sum','Output','Line')).resolves.toBeUndefined();
    units.formulasNoValue = 0;
    units.counts.blank = 0;
    units.counts.number = 2;
    await expect(check()).resolves.toBeUndefined();
    units.counts.text = 1;
    units.counts.number = 1;
    await expect(check()).rejects.toThrow(/text.*Good units.*unchanged/);
  });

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

  it('corrects output without revising a separate waste review or hiding a zero shift behind waste records', async () => {
    const monday = { at: Date.UTC(2026, 5, 15) };
    const tuesday = { at: monday.at + day };
    const books = new Map<string, Awaited<ReturnType<typeof readTiny>>>();
    async function delivery(id: string, units: number, waste: number, omitZero = false) {
      const book = await readTiny({
        Output: [
          ['Date', 'Shift', 'Units'], [monday, 'Early', 43], [monday, 'Late', units],
          [tuesday, 'Early', 27], ...(omitZero ? [] : [[tuesday, 'Late', 0]]),
        ],
        Waste: [
          ['Date', 'Shift', 'Kg'], [monday, 'Early', 2.5], [monday, 'Late', waste],
          [tuesday, 'Early', 1], [tuesday, 'Late', 0.5],
        ],
      }, 'Press.xlsx');
      book.p.id = id;
      books.set(id, book);
      return {sourceId:id, name:book.p.name, ...editionDates(book.p, ['Output'])};
    }

    // Both reviews started from the same export. Only the output review gets a correction.
    const issued = {active:[await delivery('issued', 18, 3)], retired:[]};
    const incomplete = await delivery('missing', 24, 13, true);
    const corrected = await delivery('corrected', 24, 13);
    const check = async (edition: WorkbookEdition) => {
      const next = applyEdition(issued, edition, 'correct');
      await checkReplacementDays(next.retired, books.get(edition.sourceId)!.p, ['Output'],
        async old => books.get(old.sourceId)!.p,
        (id, sheet, fields) => {
          const {store, p} = books.get(id)!;
          return recordedDays(store, p, sheet, fields);
        });
      return next;
    };
    const total = async (edition: WorkbookEdition, sheet: string, column: string) => {
      const {store, p} = books.get(edition.sourceId)!;
      return (await runQuery(store, p, {sheet, measures:[{op:'sum', column}]})).totals[0];
    };

    // Both revisions total 43 + 24 + 27 = 94. Waste still records Tuesday Late in both.
    expect(await total(incomplete, 'Output', 'Units')).toBe(94);
    await expect(check(incomplete)).rejects.toThrow(/shift Late on 2026-06-16.*Output/);
    const output = await check(corrected);
    expect(output.retired.map(e => e.sourceId)).toEqual(['issued']);
    expect(output.active).toEqual([corrected]);
    expect(await total(output.active[0], 'Output', 'Units')).toBe(94);
    expect(await total(output.active[0], 'Waste', 'Kg')).toBe(17);
    expect(await total(issued.active[0], 'Output', 'Units')).toBe(88);
    expect(await total(issued.active[0], 'Waste', 'Kg')).toBe(7);
    expect(issued.retired).toEqual([]);
  });

  it('checks the meaning of the date on the bound sheet even after a reorder', async () => {
    const before = profile('before', 2);
    const next = profile('after', 2);
    before.sheets[0].columns[0].name = 'Production date';
    next.sheets.reverse();
    const date = next.sheets[1].columns[0];
    date.name = 'Dispatch date';
    const check = (mode: 'append' | 'correct' | 'replace') => checkReplacementDays(
      [original], next, ['Output'], async () => before,
      async id => datesOnly([id === 'after' && mode === 'append' ? first + 7*day : first]), mode,
    );
    for (const mode of ['append','correct','replace'] as const)
      await expect(check(mode)).rejects.toThrow(/Dispatch date.*Output.*Production date.*unchanged/);
    date.name = ' PRODUCTION   Date ';
    await expect(check('correct')).resolves.toBeUndefined();
    await expect(check('append')).resolves.toBeUndefined();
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

  it('protects each line and shift pairing even if both codes and lines remain', async () => {
    const before = await delivery('before', [['North',1,'D'],['North',1,'N'],['North',2,'N']]);
    const after = await delivery('after', [['North',1,'D'],['North',1,'D'],['North',2,'N']]);
    const check = () => checkReplacementDays([original],after.p,['Output'],async()=>before.p,
      (id,name,fields)=>{
        const {store,p}=id==='before'?before:after;
        return recordedDays(store,p,name,fields);
      },'correct');
    const sheet=after.p.sheets[0];
    for(const name of ['Shift ID','Shift Number','Shift Name','Shift Code']){
      before.p.sheets[0].columns[3].name=sheet.columns[3].name=name;
      await expect(check()).rejects.toThrow('line 1, '+name.toLowerCase()+' N on 2022-01-01');
    }
    sheet.columns[3].name='Shift minutes';
    expect(coverageFields(sheet)).toEqual(['site','line']);
    await expect(check()).rejects.toThrow(/complete shift code/);
    sheet.columns[3].name='Shift Code';
    sheet.columns.push({...sheet.columns[3],name:'Shift Name'});
    expect(coverageFields(sheet)).toEqual(['site','line','shift code','shift name']);
    sheet.columns.push({...sheet.columns[3],name:'Shift Code'});
    expect(coverageFields(sheet)).toEqual(['site','line','shift name']);
  });

  it.each(['Shift Code','Shift'])('checks %s and ID pairs when both columns still contain all labels', async heading => {
    const date = {at:first};
    const before = await readTiny({Output:[
      ['Date',heading,'Shift ID','Units'],[date,'D',1,12],[date,'N',2,0],
    ]},'Before.xlsx');
    before.p.id='before';
    const next = (swap:boolean) => readTiny({Output:[
      ['Date','Shift ID',heading,'Units'],[date,swap?1:2,'N',0],[date,swap?2:1,'D',12],
    ]},'After.xlsx');
    const check = (after:typeof before) => checkReplacementDays([original],after.p,['Output'],async()=>before.p,
      (id,name,fields)=>{
        const {store,p}=id==='before'?before:after;
        return recordedDays(store,p,name,fields);
      },'correct');
    await expect(check(await next(true))).rejects.toThrow(new RegExp(heading+' D, shift id 1 on 2022-01-01.*unchanged','i'));
    const reordered=await next(false);
    await expect(check(reordered)).resolves.toBeUndefined();
    reordered.p.sheets[0].columns.splice(1,1);
    await expect(check(reordered)).rejects.toThrow(/missing a complete shift id column/i);
  });

  it('checks the same plant and production line even with the same dates and shifts', async () => {
    const before = await delivery('before', [['North',1,'Late'], ['North',2,'Late'], ['South',2,'Late']]);
    const filtered = await delivery('filtered', [['North',1,'Late'], ['South',2,'Late']]);
    const full = await delivery('full', [['South',2,'Late'], ['North',2,'Late'], ['North',1,'Late']]);
    for (const {p} of [before, filtered, full]) {
      const columns = p.sheets[0].columns;
      columns[1].name = 'Plant';
      columns[2].name = 'Production Line';
    }
    const check = (after: typeof before) => checkReplacementDays(
      [original], after.p, ['Output'], async () => before.p,
      (id, name, fields) => {
        const {store, p} = id === 'before' ? before : after;
        return recordedDays(store, p, name, fields);
      },
    );
    await expect(check(filtered)).rejects.toThrow(/plant North, production line 2, shift Late on 2022-01-01/);
    await expect(check(full)).resolves.toBeUndefined();
  });

  it('protects production and packing pairs even when each line remains', async () => {
    const before = await delivery('before', [['North',1,'A'], ['North',1,'B'], ['North',2,'B']]);
    const filtered = await delivery('filtered', [['North',1,'A'], ['North',2,'B']]);
    const full = await delivery('full', [['North',2,'B'], ['North',1,'B'], ['North',1,'A']]);
    for (const {p} of [before, filtered, full]) {
      const columns = p.sheets[0].columns;
      columns[2].name = 'Production Line';
      columns[3].name = 'Packing Line';
    }
    const check = (after: typeof before) => checkReplacementDays(
      [original], after.p, ['Output'], async () => before.p,
      (id, name, fields) => {
        const {store, p} = id === 'before' ? before : after;
        return recordedDays(store, p, name, fields);
      },
    );
    await expect(check(filtered)).rejects.toThrow(/production line 1, packing line B on 2022-01-01/);
    full.p.sheets[0].columns.reverse();
    await expect(check(full)).resolves.toBeUndefined();
    full.p.sheets[0].columns[0].counts.text = 0;
    await expect(check(full)).rejects.toThrow(/missing a complete packing line column/);
  });

  it('keeps distinct keys but ignores duplicate headings and unrelated columns', async () => {
    const {p} = await delivery('keys', [['North',1,'Late']]);
    const sheet = p.sheets[0];
    const line = sheet.columns[2];
    sheet.columns.push({...line, name:'Line speed'}, {...line, name:'Packing Line'});
    expect(coverageFields(sheet)).toEqual(['site','line','packing line','shift']);
    line.name = 'Line ID';
    expect(coverageFields(sheet)).toEqual(['site','line id','packing line','shift']);
    sheet.columns.push({...line, name:' PACKING LINE '});
    expect(coverageFields(sheet)).toEqual(['site','line id','shift']);
    sheet.columns.pop();
    sheet.columns.pop();
    expect(coverageFields(sheet)).toEqual(['site','line id','shift']);
    line.counts.number = 0;
    expect(coverageFields(sheet)).toEqual(['site','shift']);
  });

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
