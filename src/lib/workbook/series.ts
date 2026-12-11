import { type WorkbookProfile, type ColumnProfile, type SheetProfile } from './read';
import { runQuery, sheetOf, stringsOf, type Query, type LookupSides } from './query';
import { Kind, chunkKey, rowsKey, packChunk, unpackChunk, type WorkbookStore } from './store';

export interface SeriesPart { profile: WorkbookProfile; store: WorkbookStore }

/** Run the ordinary query once across physical chunks from all active editions.
 * Grouping, distinct counts and ratios therefore see all underlying observations. */
export async function querySeries(parts: SeriesPart[], query: Query, sides?: LookupSides) {
  const first = parts[0];
  if (parts.length === 1) return runQuery(first.store, first.profile, query, sides);
  if (query.lookups?.some(l => !l.source)) throw new Error('This calculation uses another sheet inside each weekly file. Use a cumulative workbook for this dashboard.');
  const base = sheetOf(first.profile, query.sheet);
  const texts: string[] = [];
  const strings = new Map<string, number>();
  const chunks: {part:SeriesPart; sheet:SheetProfile; columns:Map<number,ColumnProfile>; dictionary:number[]; ch:number}[] = [];
  const formulaCounts = base.columns.map(() => ({formulas:0, formulasNoValue:0}));
  let hiddenRows = 0;
  for (const part of parts) {
    const sheet = sheetOf(part.profile, query.sheet);
    if (sheet.derived || sheet.partOf || sheet.dataFrom !== base.dataFrom || JSON.stringify(part.profile.week) !== JSON.stringify(first.profile.week))
      throw new Error('These sheets use different reporting calendars, derived tables or header settings. Use a cumulative export for this calculation.');
    const columns = new Map<number,ColumnProfile>();
    for (const [i,column] of base.columns.entries()) {
      const matches = sheet.columns.filter(c => c.name === column.name);
      const found = matches[0];
      if (matches.length !== 1 || found.type !== column.type || !!found.percent !== !!column.percent || !!found.duration !== !!column.duration || found.typed?.unit !== column.typed?.unit)
        continue;
      formulaCounts[i].formulas += found.formulas;
      formulaCounts[i].formulasNoValue += found.formulasNoValue;
      columns.set(column.slot,found);
    }
    const dictionary = (await stringsOf(part.store, part.profile)).map(text => {
      const existing = strings.get(text);
      if (existing !== undefined) return existing;
      strings.set(text, texts.length);
      texts.push(text);
      return texts.length - 1;
    });
    hiddenRows += sheet.filter?.hiddenRows ?? 0;
    for (let ch = 0; ch < sheet.chunks; ch++) chunks.push({part, sheet, columns, dictionary, ch});
  }
  const readOnly = async () => { throw new Error('Weekly workbook views are read-only.'); };
  const virtual: WorkbookStore = { put:readOnly, remove:readOnly, async get(key) {
    if (key.startsWith('strings/')) {
      const start = Number(key.slice(8)) * 4096;
      return new TextEncoder().encode(JSON.stringify(texts.slice(start,start + 4096)));
    }
    const match = /^s\d+\/(rows|c(-?\d+))\/(\d+)$/.exec(key);
    if (!match) return undefined;
    const chunk = chunks[Number(match[3])];
    if (match[1] === 'rows') return chunk.part.store.get(rowsKey(chunk.sheet.index,chunk.ch));
    const physical = chunk.columns.get(Number(match[2]));
    if (!physical) {
      const expected=base.columns.find(c=>c.slot===Number(match[2]));
      if (expected) throw new Error('The headings or units changed for “' + expected.name + '” in ' + chunk.part.profile.name + '. The previous dashboard is still available.');
      return undefined;
    }
    const bytes = await chunk.part.store.get(chunkKey(chunk.sheet.index, physical.slot, chunk.ch));
    if (!bytes) return undefined;
    const {n,kinds,vals} = unpackChunk(bytes);
    const mapped = new Float64Array(vals);
    for (let i = 0; i < n; i++) if (kinds[i] === Kind.Str || kinds[i] === Kind.Err) mapped[i] = chunk.dictionary[vals[i]];
    return packChunk(kinds, mapped, n);
  }};
  const sheet = {...base, chunks:chunks.length, columns:base.columns.map((c,i) => ({...c,...formulaCounts[i]})),
    filter:hiddenRows ? {ref:'',on:[],hiddenRows} : undefined};
  return runQuery(virtual, {...first.profile, sheets:[sheet], stringChunks:Math.ceil(texts.length/4096)}, query, sides, (ch,slot,row) => {
    const chunk = chunks[ch];
    return chunk.part.profile.name + ' › ' + chunk.sheet.name + '!' + (chunk.columns.get(slot)?.letter ?? 'A') + row;
  });
}
