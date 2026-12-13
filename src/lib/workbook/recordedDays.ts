import type { SheetProfile, WorkbookProfile } from './read';
import { chunkKey, Kind, unpackChunk, type WorkbookStore } from './store';

const DAY = 86_400_000;

export function reportingDate(sheet: SheetProfile) {
  const dates = sheet.columns.filter((column) => column.type === 'date');
  return dates.length === 1 && dates[0].counts.date === sheet.rows && sheet.rows > 0 ? dates[0] : undefined;
}

// Read only the date column, in chunks. A chart or a grouped query may have
// truncated its results long before the last recorded day of a long engagement.
export async function recordedDays(
  store: WorkbookStore,
  profile: WorkbookProfile,
  name: string,
): Promise<number[]> {
  const sheet = profile.sheets.find((s) => s.name === name);
  const date = sheet && reportingDate(sheet);
  const unavailable = () =>
    new Error(
      'I could not check all the dates on “' +
        name +
        '” in ' +
        profile.name +
        '. The dashboard is unchanged.',
    );
  if (!sheet || !date) throw unavailable();
  const days = new Set<number>();
  let read = 0;
  for (let ch = 0; ch < sheet.chunks; ch++) {
    const bytes = await store.get(chunkKey(sheet.index, date.slot, ch));
    if (!bytes) throw unavailable();
    const { kinds, vals, n } = unpackChunk(bytes);
    for (let i = 0; i < n; i++) {
      if (kinds[i] !== Kind.Date || !Number.isFinite(vals[i])) throw unavailable();
      days.add(Math.floor(vals[i] / DAY) * DAY);
    }
    read += n;
  }
  if (read !== sheet.rows) throw unavailable();
  return [...days].sort((a, b) => a - b);
}
