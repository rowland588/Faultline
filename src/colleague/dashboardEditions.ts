import { coverageFields, reportingDate, type DayCoverage } from '../lib/workbook/recordedDays';
import type { SheetProfile, WorkbookProfile } from '../lib/workbook/read';

import type { DataResult } from '../lib/data/outputs';

// The dashboard can read several sheets from one workbook, or two workbooks with the same name.
export function workbookLabels(queries: Pick<DataResult,'source'|'query'|'title'>[]) {
  const files = new Map<string,{name:string;sheets:Set<string>;titles:Set<string>}>();
  for (const {source,query,title} of queries) {
    if (source.kind !== 'workbook') continue;
    const id = source.sourceId ?? source.id;
    const file = files.get(id) ?? {name:source.name,sheets:new Set<string>(),titles:new Set<string>()};
    const sheet = String(query.sheet ?? source.sheet ?? '');
    if (sheet) file.sheets.add(sheet);
    if (title) file.titles.add(title);
    files.set(id,file);
  }
  const labels = new Map<string,string>();
  const all = [...files.values()];
  for (const [id,file] of files) {
    const group = all.filter(f=>f.name.trim().toLowerCase()===file.name.trim().toLowerCase());
    const sheets = [...file.sheets].join(', ');
    const sameSheets = group.some(f=>f!==file && [...f.sheets].join(', ')===sheets);
    const detail = [sheets,sameSheets || !sheets ? [...file.titles].join(', ') : ''].filter(Boolean).join(' · ');
    const prefix = (group.indexOf(file)+1)+' of '+group.length+' · ';
    labels.set(id,group.length===1 ? file.name : prefix+file.name+(detail?' · '+detail:''));
  }
  return labels;
}

export interface WorkbookEdition { sourceId: string; name: string; hash?: string; from?: string; to?: string }
export type UpdateKind = 'append' | 'correct' | 'replace';
export interface DateChoice { sheet:string; heading:string }
export interface ManualSource { reporting?: DateChoice[]; active: WorkbookEdition[]; retired: WorkbookEdition[] }

export interface DateQuestion { binding:string; sheet:string; headings:string[] }

export class ChooseReportingDate extends Error {
  constructor(readonly questions:DateQuestion[]) {
    super('Choose the reporting date for each sheet below, then update again. The dashboard is unchanged.');
  }
}

// Only the saved source defines the available dates. A replacement must
// still supply the selected heading, even if its columns have been reordered.
export function chooseDates(binding:string, profile:WorkbookProfile, names:string[], choices:DateChoice[]) {
  const selected:DateChoice[] = [];
  const missing:DateQuestion[] = [];
  for (const sheet of profile.sheets.filter(s => names.includes(s.name))) {
    const dates = sheet.columns.filter(c => c.type === 'date');
    if (dates.length < 2) continue;
    const headings = dates.filter(c => reportingDate(sheet,c.name)).map(c => c.name);
    if (!headings.length) throw new Error('I need a complete, uniquely named reporting date on “' + sheet.name + '”. The dashboard is unchanged.');
    const choice = choices.find(c => c.sheet === sheet.name && headings.includes(c.heading));
    if (!choice) missing.push({binding,sheet:sheet.name,headings});
    else selected.push(choice);
  }
  if (missing.length) throw new ChooseReportingDate(missing);
  return selected;
}

export function editionDates(profile: WorkbookProfile, names: readonly string[], reporting:DateChoice[] = []) {
  let from = '', to = '';
  for (const name of names) {
    const sheet = profile.sheets.find(s => s.name === name);
    const date = sheet && reportingDate(sheet, reporting.find(c => c.sheet === name)?.heading);
    if (!sheet || !date || date.min == null || date.max == null) return {};
    const start = new Date(date.min).toISOString().slice(0,10);
    const end = new Date(date.max).toISOString().slice(0,10);
    if (!from || start < from) from = start;
    if (!to || end > to) to = end;
  }
  return from && to ? {from,to} : {};
}

export function applyEdition(source: ManualSource, incoming: WorkbookEdition, mode: UpdateKind): ManualSource {
  if (source.active.some(e => e.sourceId === incoming.sourceId || (e.hash && e.hash === incoming.hash))) return source;
  if (source.retired.some(e => e.hash && e.hash === incoming.hash)) throw new Error('This is an older, superseded file. The current edition is still shown.');
  const known = !!incoming.from && !!incoming.to && source.active.every(e => e.from && e.to);
  const overlaps = source.active.filter(e => known && (e.from ?? '') <= (incoming.to ?? '') && (e.to ?? '') >= (incoming.from ?? ''));
  let retire: WorkbookEdition[] = [];
  if (mode === 'replace') {
    if (known && source.active.some(e => (e.from ?? '') < (incoming.from ?? '') || (e.to ?? '') > (incoming.to ?? ''))) throw new Error('This file does not cover the existing history. Choose a corrected week or add a new period.');
    retire = source.active;
  } else {
    if (!known) throw new Error('The reporting dates are unclear. Check the reporting date in each file. The dashboard is unchanged.');
    if (mode === 'correct') {
      if (overlaps.length !== 1 || overlaps[0].from !== incoming.from || overlaps[0].to !== incoming.to) throw new Error('A correction must cover the same dates as one saved delivery.');
      retire = overlaps;
    } else if (overlaps.length) throw new Error('These dates overlap a saved delivery. Choose a correction or a cumulative replacement.');
  }
  return {...source,active:[...source.active.filter(e => !retire.includes(e)), incoming].sort((a,b) => (a.from ?? '').localeCompare(b.from ?? '')),
    retired:[...source.retired,...retire]};
}

// Swapping production for dispatch dates changes what the figures mean
// even when every date and line is still present.
const columnHeading = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

type WorkbookBinding = Pick<DataResult, 'source' | 'query'>;

// Same precedence as columnOf in workbook/query. Calculated fields may
// have no physical column. Their validation stays with the query engine.
function physicalColumn(sheet: SheetProfile, name: string) {
  const key = columnHeading(name);
  return sheet.columns.find(c => c.name === name)
    ?? sheet.columns.find(c => columnHeading(c.name) === key)
    ?? sheet.columns.find(c => c.letter === name.toUpperCase());
}

// Keep a correction from silently adding fractions to unit counts or dropping
// part of a numeric total. Counts and unrelated columns can legitimately be text.
function checkSums(sheet: SheetProfile, next: SheetProfile, file: string, bindings: readonly WorkbookBinding[], mode: UpdateKind) {
  for (const { query, source } of bindings) {
    if (String(query.sheet ?? source.sheet ?? '') !== sheet.name || !Array.isArray(query.measures)) continue;
    for (const measure of query.measures) {
      if (measure?.op !== 'sum' || typeof measure.column !== 'string') continue;
      const old = physicalColumn(sheet, measure.column);
      const current = physicalColumn(next, measure.column);
      if (!old?.counts.number || !current) continue;
      const changedPercent = !!old.percent !== !!current.percent || (!old.mixedPercent && current.mixedPercent);
      // A zero is a posting. Losing it leaves the sum unchanged but silently
      // drops coverage. Only infer required entries from a complete prior week.
      const missing = mode === 'correct' && old.counts.number === sheet.rows && current.counts.blank > 0;
      const problem = current.counts.error > old.counts.error ? 'Excel errors'
        : current.formulasNoValue > old.formulasNoValue ? 'formulas without saved results'
        : missing ? 'blank cells where numbers were expected'
        : !old.counts.text && current.counts.text ? 'text instead of numbers'
        : current.counts.number && changedPercent ? 'a different percentage format' : '';
      if (problem) {
        throw new Error(file + ' has ' + problem + ' in “' + current.name + '” on “' + sheet.name + '”. Check the export. The dashboard is unchanged.');
      }
    }
  }
}

// Check the specific sheets being updated, independent of dashboard filters.
// An event-free Sunday is fine. Removing a day that previously held data is not.
export async function checkReplacementDays(
  prior: WorkbookEdition[], incoming: WorkbookProfile, names: string[],
  profileFor: (edition: WorkbookEdition) => Promise<WorkbookProfile>,
  daysFor: (fileId: string, sheet: string, fields: string[], heading?: string) => Promise<DayCoverage>,
  mode: UpdateKind = 'replace',
  bindings: readonly WorkbookBinding[] = [],
  reporting: DateChoice[] = [],
) {
  const checked = new Map<string, DayCoverage>();
  for (const edition of prior) {
    const previous = await profileFor(edition);
    for (const name of names) {
      const sheet = previous.sheets.find(s => s.name === name);
      const before = sheet && reportingDate(sheet, reporting.find(c => c.sheet === name)?.heading);
      if (!sheet || !sheet.read || (edition.from && !before)) {
        throw new Error('I could not verify the original dates in ' + edition.name + '. The dashboard is unchanged.');
      }
      const next = incoming.sheets.find(s => s.name === name);
      if (next) checkSums(sheet, next, incoming.name, bindings, mode);
      const heading = reporting.find(c => c.sheet === name)?.heading;
      if (!before) {
        if (heading || sheet.columns.some(c => c.type === 'date' || c.counts.date > 0)) {
          throw new Error('Check the original reporting date on “' + name + '” in ' + edition.name + '. The dashboard is unchanged.');
        }
        continue; // An undated source can still be explicitly replaced.
      }
      const after = next && reportingDate(next, heading);
      if (!next || !after) {
        throw new Error('I need one complete date column on “' + name + '” in ' + incoming.name + '. The dashboard is unchanged.');
      }
      if (columnHeading(before.name) !== columnHeading(after.name)) {
        throw new Error(incoming.name + ' uses “' + after.name + '” on “' + name + '”. Choose the export that uses “' + before.name + '”. The dashboard is unchanged.');
      }
      if (mode === 'append') continue; // New weeks need not repeat the previous days.
      const fields = coverageFields(sheet);
      const available = coverageFields(next);
      const lost = fields.find(field => !available.includes(field));
      if (lost) throw new Error(incoming.name + ' is missing a complete ' + lost + ' column on “' + name + '”. The dashboard is unchanged.');
      const key = JSON.stringify([name, ...fields]);
      const supplied = checked.get(key) ?? await daysFor(incoming.id, name, fields, heading);
      checked.set(key, supplied);
      const previousDays = await daysFor(previous.id, name, fields, heading);
      for (const [day, groups] of previousDays) {
        const present = supplied.get(day);
        if (present && !groups.size) continue;
        const absent = present && [...groups].find(group => !present.has(group));
        if (present && !absent) continue;
        const date = new Date(day).toISOString().slice(0, 10);
        const labels: string[] = absent ? JSON.parse(absent) : [];
        const detail = labels.length ? labels.map((label, i) => fields[i] + ' ' + label).join(', ') + ' on ' : '';
        throw new Error(incoming.name + ' is missing ' + detail + date + ' on “' + name + '”. Check the export filters and try again. The dashboard is unchanged.');
      }
    }
  }
}
