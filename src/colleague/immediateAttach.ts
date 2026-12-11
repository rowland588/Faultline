/* The coded Immediate Loss Report, read from a workbook already on this device. No model.
 * A column the person has confirmed for this layout is remembered here, and applied next time. */
import { workbooks } from '../lib/workbook/client';
import type { WorkbookProfile, ColumnProfile } from '../lib/workbook/read';
import { forgetColumns, recallColumns, rememberColumns } from '../lib/immediate/columnMap';
import { roleOfLabel } from '../lib/immediate/guessColumns';
import { lossReport, type ImmediateInput, type ImmediateReport, type ImmediateSheet, type LineMoney } from '../lib/immediate/lossReport';
import { dateHeading } from '../lib/workbook/dateHeading';
import { columnCapFor } from '../lib/workbook/reshape';

function filled(c: ColumnProfile): number {
  return c.counts.number + c.counts.text + c.counts.date + c.counts.bool;
}

export async function immediateFromWorkbook(id: string, profile: WorkbookProfile, o: { line?: LineMoney; force?: { role: string; column: string; sheet: string }; customer?: string; /** Clear the saved map for this layout, then read it again. */ forget?: boolean } = {}): Promise<ImmediateReport & { input: ImmediateInput }> {
  const sheets: ImmediateSheet[] = [];
  for (const s of profile.sheets) {
    if (!s.read || s.form || s.derived || s.rows <= 0) continue;
    const visible = s.columns.filter(c => c.type !== 'empty' && !c.hidden);
    const columns = visible.slice(0, columnCapFor(visible));
    if (!columns.length) continue;
    const grid = await workbooks().grid(id, { sheet: s.name, columns: columns.map(c => c.name), limit: 8000 });
    sheets.push({
      name: s.name,
      rowCount: s.rows,
      columnCount: visible.length,
      columnsRead: columns.length,
      columns: columns.map(c => ({
        name: c.name,
        type: c.type,
        ...(c.duration ? { duration: true } : {}),
        ...(c.min != null ? { min: c.min } : {}),
        ...(c.max != null ? { max: c.max } : {}),
        ...(c.distinct != null ? { distinct: c.distinct } : {}),
        ...(c.top?.length ? { top: c.top.slice(0, 8) } : {}),
        filled: filled(c),
        ...(c.percent ? { percent: true } : {}),
        ...(c.seq ? { seq: true } : {}),
        ...(c.colour ? { colour: true } : {}),
      })),
      rows: grid.rows,
    });
  }
  const layout = sheets.map(s => ({ name: s.name, columns: s.columns.map(c => ({ name: c.name })) }));
  if (o.forget) await forgetColumns(layout, o.customer);
  else if (o.force) {
    const role = roleOfLabel(o.force.role);
    if (role && !dateHeading(o.force.column)) await rememberColumns(layout, [{ role, column: o.force.column, sheet: o.force.sheet }], o.customer);
  }
  const remembered = o.forget ? [] : await recallColumns(layout, o.customer);
  const input: ImmediateInput = {
    fileName: profile.name,
    sheets,
    ...(o.line ? { line: o.line } : {}),
    ...(o.force ? { force: o.force } : {}),
    ...(remembered.length ? { remembered } : {}),
    ...(profile.encodingNote ? { encodingNote: profile.encodingNote } : {}),
  };
  return { ...lossReport(input), input };
}
