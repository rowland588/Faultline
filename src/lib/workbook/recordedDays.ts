import { lineAxis, siteAxis } from '../data/operationsReview';
import type { SheetProfile, WorkbookProfile } from './read';
import { chunkKey, Kind, unpackChunk, type WorkbookStore } from './store';

const DAY = 86_400_000;

const key = (text:string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

export function reportingDate(sheet: SheetProfile, heading?: string) {
  if (heading !== undefined) {
    const matches = sheet.columns.filter(c => key(c.name) === key(heading));
    const column = matches[0];
    return matches.length === 1 && column.type === 'date' && column.counts.date === sheet.rows && sheet.rows > 0 ? column : undefined;
  }
  const dates = sheet.columns.filter((column) => column.type === 'date');
  return dates.length === 1 && dates[0].counts.date === sheet.rows && sheet.rows > 0 ? dates[0] : undefined;
}

// Compare complete, unambiguous production keys only. A shift may legitimately
// have multiple postings, so coverage depends on distinct combinations, not counts.
export type DayCoverage = Map<number, Set<string>>;

export function coverageFields(sheet: SheetProfile): string[] {
  const axes = [['site', siteAxis], ['line', lineAxis], ['shift', /^shift(?:\s+(?:code|id|name|number))?$/i]] as const;
  return axes.flatMap(([name, axis]) => {
    // Each complete line heading is a separate key. A product can move from
    // one production line to several packing lines on the same day.
    const literal = sheet.columns.filter(c => c.name.trim().toLowerCase() === name);
    // Shift and roster identifiers can vary independently. Check every
    // complete pairing without choosing a shift definition for analysis.
    const matches = name === 'site' && literal.length ? literal : sheet.columns.filter(c => axis.test(c.name.trim()));
    if (name === 'site' && matches.length !== 1) return [];
    const headings = matches.map(c => c.name.trim().toLowerCase());
    return headings.filter((heading, i) => {
      if (headings.indexOf(heading) !== headings.lastIndexOf(heading)) return false;
      const { counts } = matches[i];
      return (counts.text ?? 0) + (counts.number ?? 0) === sheet.rows;
    });
  });
}

// Read in chunks without the group limit applied to charts. String IDs belong
// to one workbook only. Compare decoded labels even if their order has changed.
export async function recordedDays(
  store: WorkbookStore,
  profile: WorkbookProfile,
  name: string,
  fields: string[] = [],
  heading?: string,
): Promise<DayCoverage> {
  const sheet = profile.sheets.find(s => s.name === name);
  const date = sheet && reportingDate(sheet, heading);
  const unavailable = () => new Error(
    'I could not check all the dates and production groups on “' + name + '” in ' +
    profile.name + '. The dashboard is unchanged.',
  );
  if (!sheet || !date) throw unavailable();
  const columns = fields.map(field => {
    const matches = sheet.columns.filter(c => c.name.trim().toLowerCase() === field);
    if (matches.length !== 1) throw unavailable();
    return matches[0];
  });
  const strings = columns.length ? await (await import('./query')).stringsOf(store, profile) : [];
  const days: DayCoverage = new Map();
  let read = 0;
  for (let ch = 0; ch < sheet.chunks; ch++) {
    const load = async (slot: number) => {
      const bytes = await store.get(chunkKey(sheet.index, slot, ch));
      if (!bytes) throw unavailable();
      return unpackChunk(bytes);
    };
    const { kinds, vals, n } = await load(date.slot);
    const parts = await Promise.all(columns.map(c => load(c.slot)));
    if (parts.some(part => part.n !== n)) throw unavailable();
    for (let i = 0; i < n; i++) {
      if (kinds[i] !== Kind.Date || !Number.isFinite(vals[i])) throw unavailable();
      const day = Math.floor(vals[i] / DAY) * DAY;
      let groups = days.get(day);
      if (!groups) days.set(day, groups = new Set());
      if (parts.length) {
        const labels = parts.map(part => {
          const value = part.vals[i];
          if (part.kinds[i] === Kind.Num && Number.isFinite(value)) return String(value);
          if (part.kinds[i] === Kind.Str && strings[value]?.trim()) return strings[value].trim();
          throw unavailable();
        });
        groups.add(JSON.stringify(labels));
      }
    }
    read += n;
  }
  if (read !== sheet.rows) throw unavailable();
  return days;
}
