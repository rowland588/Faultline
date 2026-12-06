/* The coded Immediate Loss Report, read from a workbook already on this device. No model. */
import { workbooks } from '../lib/workbook/client';
import type { WorkbookProfile } from '../lib/workbook/read';
import { lossReport, type ImmediateReport, type ImmediateSheet, type LineMoney } from '../lib/immediate/lossReport';

export async function immediateFromWorkbook(id: string, profile: WorkbookProfile, o: { line?: LineMoney; force?: { role: string; column: string; sheet: string } } = {}): Promise<ImmediateReport> {
  const sheets: ImmediateSheet[] = [];
  for (const s of profile.sheets) {
    if (!s.read || s.form || s.derived || s.rows <= 0) continue;
    const columns = s.columns.filter(c => c.type !== 'empty' && !c.hidden).slice(0, 24);
    if (!columns.length) continue;
    const grid = await workbooks().grid(id, { sheet: s.name, columns: columns.map(c => c.name), limit: 8000 });
    sheets.push({
      name: s.name,
      rowCount: s.rows,
      columns: columns.map(c => ({ name: c.name, type: c.type, ...(c.duration ? { duration: true } : {}) })),
      rows: grid.rows,
    });
  }
  return lossReport({ fileName: profile.name, sheets, ...(o.line ? { line: o.line } : {}), ...(o.force ? { force: o.force } : {}) });
}
