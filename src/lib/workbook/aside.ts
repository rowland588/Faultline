/* What a workbook holds that is not a table of numbers (docs/WORKBOOKS.md). Pivot layouts, charts, comments, and macros are named so a
 * question can say what is in the file. None of them is a second set of figures: a pivot is answered from its source rows, a chart is
 * redrawn only from cells this read already took, a comment is never added up, and a macro is never run. */
import { cellRef, tagsOf, unescapeXml } from './xml';

/** A sheet this read has already taken, far enough to know whether a chart's formula points at those cells. */
export interface ReadSpan { name: string; read: boolean; partial: boolean; lastRow: number }

export function spanOf(s: { name: string; read: boolean; why?: string; dimension?: string; headerRow: number; rows: number }): ReadSpan {
  const end = s.dimension?.split(':').pop()?.replace(/\$/g, '') ?? '';
  const dimRow = end ? cellRef(end).row : 0;
  const spanned = s.headerRow > 0 ? s.headerRow + s.rows : s.rows;
  return { name: s.name, read: s.read && !s.why, partial: !s.read || !!s.why, lastRow: Math.max(dimRow, spanned) };
}

/** Excel chart parts prefix every tag (`c:f`). The rest of the workbook does not. Local names let one reader see both. */
function localXml(xml: string): string {
  return xml.replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1');
}

const textOf = (inner: string): string => unescapeXml(inner.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

export interface PivotLayout { name: string; rows: string[]; columns: string[]; filters: string[]; values: string[] }

/** Row, column, and filter fields by their names on the cache. The layout's own totals are not read. */
export function pivotLayout(pivotXml: string, cacheXml: string | undefined): PivotLayout {
  const def = tagsOf(pivotXml, 'pivotTableDefinition')[0];
  const name = def?.attrs('name')?.trim() || 'a pivot table';
  const fields = cacheXml ? tagsOf(cacheXml, 'cacheField').map(f => (f.attrs('name') ?? '').trim()).filter(Boolean) : [];
  const named = (i: number): string | undefined => (Number.isInteger(i) && i >= 0 && i < fields.length ? fields[i] : undefined);
  const axis = (block: string, tag: string, attr: string): string[] => {
    const inner = tagsOf(pivotXml, block)[0]?.inner ?? '';
    const out: string[] = [];
    for (const f of tagsOf(inner, tag)) {
      const n = named(Number(f.attrs(attr)));
      if (n && !out.includes(n)) out.push(n);
    }
    return out;
  };
  const values = tagsOf(pivotXml, 'dataField').map(d => (d.attrs('name') ?? '').trim() || named(Number(d.attrs('fld'))) || '').filter(Boolean);
  return { name, rows: axis('rowFields', 'field', 'x'), columns: axis('colFields', 'field', 'x'), filters: axis('pageFields', 'pageField', 'fld'), values };
}

export function pivotDetail(layout: PivotLayout): string {
  const bit = (label: string, xs: string[]): string => (xs.length ? `${label}: ${xs.join(', ')}` : '');
  const fields = [bit('Rows', layout.rows), bit('Columns', layout.columns), bit('Filters', layout.filters), bit('Values', layout.values)].filter(Boolean);
  const named = fields.length ? `${fields.join('. ')}. ` : 'Its row, column and filter fields are not named in the file. ';
  return `“${layout.name}” — ${named}The layout is not a second set of numbers; ask the same question of the source rows.`;
}

/** One plotted formula is the cells already read when every range sits on a sheet this read finished, inside the rows it took. */
export function seriesFromReadCells(formula: string, sheets: readonly ReadSpan[]): boolean {
  const parts = formula.split(',').map(s => s.trim()).filter(Boolean);
  if (!parts.length) return false;
  return parts.every(part => {
    if (part.includes('[')) return false;
    const m = /^(?:'((?:[^']|'')*)'|([^!]+))!\$?[A-Z]{1,3}\$?(\d+)?(?::\$?[A-Z]{1,3}\$?(\d+)?)?$/.exec(part);
    if (!m) return false;
    const sheetName = (m[1] ? m[1].replace(/''/g, "'") : m[2]).trim();
    const sheet = sheets.find(s => s.name.toLowerCase() === sheetName.toLowerCase());
    if (!sheet?.read) return false;
    const from = m[3] ? Number(m[3]) : undefined;
    const to = m[4] ? Number(m[4]) : from;
    if (from === undefined || to === undefined) return !sheet.partial && sheet.lastRow > 0;
    if (from < 1 || to < from) return false;
    if (sheet.lastRow > 0 && to > sheet.lastRow) return false;
    if (sheet.lastRow === 0) return false;
    return true;
  });
}

/** The chart's title and the cells it plots. A saved picture inside the chart (`numCache`) is never a figure. */
export function chartDetail(fallback: string, xml: string, sheets: readonly ReadSpan[]): string {
  const plain = localXml(xml);
  const title = tagsOf(tagsOf(plain, 'title')[0]?.inner ?? '', 't').map(t => textOf(t.inner)).find(Boolean);
  const label = (title || fallback).slice(0, 80);
  const refs = [...new Set(tagsOf(plain, 'f').map(f => textOf(f.inner)).filter(Boolean))];
  if (!refs.length) return `“${label}” — in the file and not redrawn. It does not name the cells it plots.`;
  const missed = refs.filter(f => !seriesFromReadCells(f, sheets));
  if (missed.length) return `“${label}” — in the file and not redrawn. Its plotted cells were not all read (${missed.slice(0, 4).join(', ')}).`;
  return `“${label}” — its series is the cells already read (${refs.slice(0, 6).join(', ')}). Drawn from those cells, not from the chart’s saved picture.`;
}

export function commentLines(xml: string): { cell: string; text: string }[] {
  const plain = localXml(xml);
  const out: { cell: string; text: string }[] = [];
  for (const c of [...tagsOf(plain, 'comment'), ...tagsOf(plain, 'threadedComment')]) {
    const cell = c.attrs('ref');
    if (!cell) continue;
    const fromRuns = tagsOf(c.inner, 't').map(t => textOf(t.inner)).filter(Boolean).join(' ');
    const fromText = textOf(tagsOf(c.inner, 'text')[0]?.inner ?? '');
    out.push({ cell, text: (fromRuns || fromText).slice(0, 80) });
    if (out.length >= 40) break;
  }
  return out;
}

export function commentsDetail(rows: readonly { cell: string; text: string }[], more = 0): string {
  const shown = rows.slice(0, 12);
  const rest = rows.length - shown.length + more;
  const list = shown.map(r => (r.text ? `${r.cell} “${r.text}”` : r.cell)).join(', ');
  return `${list || 'none listed'}. Not measures, and not added up.${rest > 0 ? ` And ${rest} more, not listed and not added up.` : ''}`;
}

/** Names written into the macro project as text. The project is not loaded and not run. */
export function macroNames(bin: Uint8Array): string[] {
  const ascii = new TextDecoder('latin1').decode(bin.subarray(0, Math.min(bin.length, 2_000_000)));
  const names: string[] = [];
  const add = (n: string): void => { if (n && !names.includes(n) && names.length < 24) names.push(n); };
  for (const m of ascii.matchAll(/(?:^|[\r\n\0])(?:Module|Class|BaseClass|Document)=([A-Za-z_][A-Za-z0-9_]*)/g)) add(m[1]);
  for (const m of ascii.matchAll(/Attribute VB_Name = "([A-Za-z_][A-Za-z0-9_]*)"/g)) add(m[1]);
  return names;
}

export function macroDetail(names: readonly string[]): string {
  if (!names.length) return 'A macro project is in the file. Its names were not read. It was not run.';
  return `Named, never run: ${names.join(', ')}.`;
}
