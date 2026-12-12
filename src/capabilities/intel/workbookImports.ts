import type { ToolStudy } from '../../lib/study';
import { workbooks } from '../../lib/workbook/client';
import type { CapCtx, ColleagueImport, ColleagueWorkbook } from '../types';
import { ambiguousDowntimeColumns, downtimeTable } from './pareto';

/** Read eligible sheets only when downtime evidence is requested. Raw rows stay in workbook storage. */
export async function workbookImports(ctx: CapCtx, study: ToolStudy, wanted?: string) {
  const files = (study.facts as { workbooks?: ColleagueWorkbook[] }).workbooks ?? [];
  const imports: ColleagueImport[] = [];
  const notes: string[] = [];
  for (const file of files) {
    if (wanted && !wanted.startsWith(file.id + '/')) continue;
    if (file.status !== 'ready' && file.status !== 'partial') continue;
    const { resolveId } = await import('../data');
    const source = await resolveId(file.id, ctx);
    if ('why' in source || source.kind !== 'workbook') continue;
    try {
      const backend = workbooks();
      const profile = await backend.profile(source.fileId);
      for (const sheet of profile.sheets) {
        const id = file.id + '/' + sheet.index;
        if (!sheet.read || (wanted && wanted !== id)) continue;
        const names = sheet.columns.map(c => c.name);
        const columns = downtimeTable([names])?.columns;
        if (!columns) continue;
        const name = file.name + ' › ' + sheet.name;
        const ambiguous = ambiguousDowntimeColumns(names);
        if (ambiguous.length) {
          notes.push('For “' + name + '”, clarify which column to use (' + ambiguous.join(', ') + ') before calculating with query_workbook.');
          continue;
        }
        if (sheet.rows > 5000) {
          notes.push('Use query_workbook for the full sheet “' + name + '”.');
          continue;
        }
        const grid = await backend.grid(source.fileId, { sheet: sheet.name, columns: Object.values(columns), limit: 5001 });
        if (grid.capped || grid.rows.length > 5000) {
          notes.push('Use query_workbook for the full sheet “' + name + '”.');
          continue;
        }
        const table = downtimeTable([grid.columns, ...grid.rows]);
        if (table?.rows.length) {
          // The grid contains data entries. Blank lines and title rows can change Excel's sheet row numbers.
          const skipped = table.skipped.map(message => message.replace(/^row (\d+)/, (_, n) => 'data entry ' + (Number(n) - 1)));
          imports.push({ ...table, skipped, id, name, at: file.at, lineId: source.source?.lineId });
        }
      }
    } catch {
      notes.push('Could not read “' + file.name + '” on this device.');
    }
  }
  return { imports, notes };
}

type NamedLine = { id: string; name: string; clientName?: string };

export function importRowsForLines(imp: Pick<ColleagueImport, 'rows' | 'columns' | 'lineId'>, lines: readonly NamedLine[], known: readonly NamedLine[]) {
  let rows = imp.rows;
  if (lines.length && imp.columns.line) {
    const key = (name: string) => name.normalize('NFKC').trim().toLowerCase();
    const selected = new Set(lines.map(w => w.id));
    const customers = new Set(lines.map(w => key(w.clientName ?? '')));
    const candidates = known.filter(w => customers.has(key(w.clientName ?? '')));
    const labels = new Map<string, Set<string>>();
    for (const w of candidates) {
      const full = key(w.name);
      // A floor workbook may use “Line 3” for the site's “Line 3 — bagging”.
      for (const label of [full, full.split(/\s+[—–-]\s+/)[0]]) {
        const ids = labels.get(label) ?? new Set<string>();
        ids.add(w.id);
        labels.set(label, ids);
      }
    }
    rows = rows.filter(r => {
      const ids = labels.get(key(r.line ?? ''));
      return ids && ids.size > 0 && [...ids].every(id => selected.has(id));
    });
    if (!rows.length) return { why: 'No workbook rows could be matched to the selected line. Check the line names in the sheet or ask for the file on its own.' };
  } else if (lines.length && !lines.some(w => w.id === imp.lineId)) {
    return { why: 'This file has no line column or matching saved line. Ask for a whole-file analysis or identify its line first.' };
  }
  return { rows };
}
