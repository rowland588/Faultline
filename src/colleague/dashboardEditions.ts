import type { WorkbookProfile } from '../lib/workbook/read';

export interface WorkbookEdition { sourceId: string; name: string; hash?: string; from?: string; to?: string }
export type UpdateKind = 'append' | 'correct' | 'replace';
export interface ManualSource { active: WorkbookEdition[]; retired: WorkbookEdition[] }

export function editionDates(profile: WorkbookProfile, names: readonly string[]) {
  let from = '', to = '';
  for (const name of names) {
    const sheet = profile.sheets.find(s => s.name === name);
    const dates = sheet?.columns.filter(c => c.type === 'date');
    const date = dates?.length === 1 ? dates[0] : undefined;
    if (!sheet || !date || date.min == null || date.max == null || date.counts.date !== sheet.rows) return {};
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
    if (!known) throw new Error('The reporting dates are unclear. Use a complete replacement workbook or provide a dated export.');
    if (mode === 'correct') {
      if (overlaps.length !== 1 || overlaps[0].from !== incoming.from || overlaps[0].to !== incoming.to) throw new Error('A correction must cover the same dates as one saved delivery.');
      retire = overlaps;
    } else if (overlaps.length) throw new Error('These dates overlap a saved delivery. Choose a correction or a cumulative replacement.');
  }
  return {active:[...source.active.filter(e => !retire.includes(e)), incoming].sort((a,b) => (a.from ?? '').localeCompare(b.from ?? '')),
    retired:[...source.retired,...retire]};
}
