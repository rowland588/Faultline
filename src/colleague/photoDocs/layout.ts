/* The document as the app's own HTML report. Tables are tables. No script is added.
 * The content security policy is the one reportHtml already writes. */

import { uid } from '../../lib/ids';
import { reportHtml } from '../../lib/data/reportHtml';
import type { ConvReport, DataResult, ReportSection } from '../../lib/data/outputs';
import type { QueryResult } from '../../lib/workbook/query';
import type { PhotoDocument } from './shape';

function tableResult(id: string, title: string, columns: readonly string[], rows: readonly string[][], at: number): DataResult {
  const head = columns[0] ?? 'Item';
  const measures = columns.slice(1);
  const result: QueryResult = {
    sheet: title,
    rowsScanned: rows.length,
    rowsMatched: rows.length,
    groups: rows.map(row => ({ key: [row[0] ?? ''], values: measures.map((_, i) => row[i + 1] ?? 'Not on the board'), rows: 1, refs: [] })),
    groupsTotal: rows.length,
    totals: measures.map(() => null),
    measures: [...measures],
    groupBy: [head],
    skipped: [],
    notes: ['Each cell is from the photo, your words, or an earlier document in this set. A cell that was not there says Not on the board.'],
  };
  return { id, title, source: { kind: 'dataset', id: 'photo-doc', name: 'The confirmed reading' }, query: { from: 'photo-doc' }, result, at };
}

export function documentReport(doc: PhotoDocument, at = Date.now()): { report: ConvReport; results: DataResult[] } {
  const results: DataResult[] = [];
  const sections: ReportSection[] = doc.sections.map(s => {
    if (s.kind === 'table' && s.columns.length) {
      const resultId = uid();
      results.push(tableResult(resultId, s.heading, s.columns, s.rows, at));
      return { id: uid(), kind: 'table', heading: s.heading, text: s.text, resultId };
    }
    const list = s.kind === 'list' && s.items.length ? `${s.items.map(i => `- ${i}`).join('\n')}\n\n${s.text}` : s.text;
    return { id: uid(), kind: 'text', heading: s.heading, text: list };
  });
  return {
    report: {
      id: doc.reportId ?? uid(),
      title: doc.title,
      form: 'report',
      sourceNote: 'Built from the confirmed reading. A figure is here only when it was on the photo, in your words, or in an earlier document in this set.',
      sections,
      at,
      updated: at,
      version: 1,
    },
    results,
  };
}

/** HTML for Artifacts. The marker is how a later download finds a photo document. It is not a script. */
export async function documentHtml(doc: PhotoDocument, printed: string, at = Date.now()): Promise<{ html: string; report: ConvReport; results: DataResult[] }> {
  const built = documentReport(doc, at);
  const blob = reportHtml({ report: built.report, results: new Map(built.results.map(r => [r.id, r])), charts: new Map(), printed });
  const html = (await blob.text()).replace('<body ', '<body data-photo-doc="1" ');
  return { html, ...built };
}

/** A saved document, ready for a later email. Nothing is sent from here. */
export function photoDocForMail(doc: PhotoDocument, html: string): { title: string; html: string; artifactId: string } | undefined {
  if (doc.status !== 'saved' || !doc.artifactId) return undefined;
  return { title: doc.title, html, artifactId: doc.artifactId };
}
