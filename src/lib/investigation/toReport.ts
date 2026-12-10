/* THE SAME INVESTIGATION AS A WORD FILE. The Word file is the existing report path (lib/data/reportDocx): the investigation is poured
 * into its sections in the same fixed order as the PDF — summary, findings by stage with their photos, the impact with every formula,
 * side-by-side tables, cause and effect, where we attack, key points — so Word and PDF say the same thing. Pure. */
import type { ConvReport, ReportPhoto, ReportSection } from '../data/outputs';
import type { Calc, Measurement, Photo } from './model';
import { SEVERITY_WORD, SOURCE_WORD, WASTE_WORD, calcOf, stageOf, type Investigation } from './model';
import { calcLine, withUnit } from './maths';

export function investigationReport(inv: Investigation, now: number, version = 1): ConvReport {
  const s: ReportSection[] = [];
  const add = (heading: string, text: string, kind: ReportSection['kind'] = 'text', photos?: ReportPhoto[]) => s.push({ id: inv.id + '-' + s.length, kind, heading, text, ...(photos?.length ? { photos } : {}) });
  const heads = inv.headline.map(id => calcOf(inv, id)).filter((c): c is Calc => !!c);
  add('Executive summary', [inv.problem, '', ...heads.map(c => '- ' + c.label + ': ' + withUnit(c.result, c.unit, c.dp) + ' (' + SOURCE_WORD[c.source] + ')'), inv.moneyNote ?? '', '', 'Primary target: ' + inv.target.title + '. ' + inv.target.why].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n'), 'summary');
  for (const f of inv.findings) {
    const st = stageOf(inv, f.stage);
    const photos = f.photos.map(id => inv.photos.find(p => p.id === id)).filter((p): p is Photo & { blobKey: string } => !!p?.blobKey).map(p => ({ blobKey: p.blobKey, at: p.at ?? now, caption: p.caption, ...(p.read ? { read: p.read } : {}) }));
    const ms = f.measurements.map(id => inv.measurements.find(m => m.id === id)).filter((m): m is Measurement => !!m).map(m => '- ' + m.label + ': ' + withUnit(m.value, m.unit, m.value % 1 ? 2 : 0) + ' (' + SOURCE_WORD[m.source] + ')');
    add((st?.name ?? f.stage) + ' — ' + f.title, [
      'Severity: ' + SEVERITY_WORD[f.severity] + (f.line ? ' · Line ' + f.line : '') + (f.waste.length ? ' · ' + f.waste.map(w => WASTE_WORD[w]).join(', ') : ''),
      f.observation, ...(f.meaning ? ['What it means: ' + f.meaning] : []), ...f.quotes.map(q => '“' + q + '”'), ...ms, ...(f.open ? ['Open: ' + f.open] : []),
    ].join('\n'), 'finding', photos);
  }
  if (inv.calcs.length) add('Impact — every number worked', inv.calcs.map(c => '- ' + c.label + ': ' + calcLine(c) + ' — ' + SOURCE_WORD[c.source] + (c.assumptions.length ? '. ' + c.assumptions.join(' ') : '')).join('\n'));
  for (const t of inv.comparisons) add(t.title, [t.columns.join(' | '), ...t.rows.map(r => '- ' + r.label + ': ' + r.cells.join(' | ')), ...(t.note ? [t.note] : [])].join('\n'), 'table');
  if (inv.chain.length) add('Cause and effect', inv.chain.map(c => c.stage + ': ' + c.cause + ' → ' + c.effect).concat(inv.chainResult ? [inv.chainResult] : []).join('\n'), 'process');
  add('Where we attack', ['Primary target: ' + inv.target.title, inv.target.why, '', ...inv.actions.map((a, i) => (i + 1) + '. ' + a.text + ' — owner: ' + (a.owner?.trim() || 'to assign') + ', by: ' + (a.due?.trim() || 'to assign'))].join('\n'), 'recommendation');
  if (inv.keyPoints.length) add('Key points', inv.keyPoints.map(k => '- ' + k).join('\n'));
  if (inv.openItems.length) add('Still open', inv.openItems.map(k => '- ' + k).join('\n'));
  if (inv.assumptions.length) add('Assumptions', inv.assumptions.map(k => '- ' + k).join('\n'));
  return { id: inv.id, title: inv.title, form: 'report', sections: s, at: now, updated: now, version, sourceNote: 'Laid out and worked by the app from what was said and photographed. Every figure shows its source; estimates are marked.' };
}
