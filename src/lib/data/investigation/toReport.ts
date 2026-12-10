/* THE INVESTIGATION AS A REPORT OF THE KIT (lib/data/outputs ConvReport). The findings model (./model) is poured into the report kit's own
 * sections, in a fixed order — the problem, the impact as headline tiles, the primary target and the top actions; the flow by stage; the
 * findings by stage, each with its severity, what it means and its photos; every number worked; side-by-side tables; cause and effect;
 * "Where we attack" on a page of its own; key points; every photo — and the kit's PDF, HTML and Word builders draw it (lib/data/reportFiles,
 * reportHtml, reportDocx). There is one report pipeline: this file decides WHAT is said and in what order, never how a page looks. Pure. */
import { FIGURE_SOURCE_WORD, type ConvReport, type ReportCalc, type ReportPhoto, type ReportSection } from '../outputs';
import type { Calc, Investigation, Measurement, Photo } from './model';
import { SOURCE_WORD, WASTE_WORD, calcOf, photoNumber, stageOf } from './model';
import { calcLine, fmt, withUnit } from './maths';
import { chainSvg, flowSvg, stripSvg } from './drawings';
import { layoutOfRules, type HouseRule } from './houseRules';

/** The page width the drawings are made at (points of an A4 column; the builders scale them to the page). */
export const DRAWING_W = 702;
export const CONCISE_CHARS = 320;
export const shorten = (s: string, n: number): string => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1) > n * 0.6 ? s.lastIndexOf(' ', n - 1) : n - 1).trimEnd() + '…');
/** A photo's key in the kit: the device's key for a walk's photo, or the photo's own id for a picture handed in (a fixture, a test). */
export const photoKey = (p: Photo): string => p.blobKey ?? 'photo:' + p.id;

/** A worked figure as the kit prints it: the result, the working line, the formula and every input with its source. */
export function reportCalc(c: Calc): ReportCalc {
  return {
    label: c.label, result: fmt(c.result, c.dp), unit: c.unit, worked: calcLine(c), formula: c.formula, source: c.source,
    inputs: c.inputs.map(i => ({ said: i.label + ' ' + withUnit(i.value, i.unit, i.value % 1 ? 2 : 0), source: i.constant ? 'convention' as const : i.source, ...(i.from && !i.calc ? { from: i.from } : {}) })),
    ...(c.note ? { note: c.note } : {}),
  };
}

/** The stage the primary target names, for the drawings. */
export const targetStageOf = (inv: Pick<Investigation, 'stages' | 'target'>): string | undefined => inv.target.stage ?? inv.stages.find(s => inv.target.title.toLowerCase().includes(s.name.toLowerCase().split(/[ (]/)[0]))?.id;
const iconNamed = (inv: Investigation) => (name: string) => {
  const n = name.toLowerCase();
  return inv.stages.find(s => n.includes(s.name.toLowerCase().split(/[ (]/)[0]) || s.name.toLowerCase().includes(n.split(/[ (]/)[0]))?.icon ?? 'generic';
};
const table = (head: string[], rows: string[][]) => ['| ' + head.join(' | ') + ' |', '| ' + head.map(() => '---').join(' | ') + ' |', ...rows.map(r => '| ' + r.map(c => c.replace(/\|/g, '/')).join(' | ') + ' |')].join('\n');

export function investigationReport(inv: Investigation, now: number, version = 1, rules: readonly Pick<HouseRule, 'id'>[] = []): ConvReport {
  const o = layoutOfRules(rules);
  const s: ReportSection[] = [];
  const add = (x: Omit<ReportSection, 'id'>) => s.push({ id: inv.id + '-' + s.length, ...x });
  const kitPhoto = (p: Photo): ReportPhoto => ({ blobKey: photoKey(p), at: p.at ?? now, caption: p.caption, n: photoNumber(inv, p), ...(p.of ? { enlarged: true } : {}), ...(p.read ? { read: p.read } : {}) });
  const target = targetStageOf(inv);
  const heads = inv.headline.map(id => calcOf(inv, id)).filter((c): c is Calc => !!c).slice(0, 6);

  const problem = { kind: 'summary' as const, heading: 'The problem', text: o.concise ? shorten(inv.problem, 420) : inv.problem };
  const impact = heads.length ? { kind: 'summary' as const, heading: 'The impact', calcs: heads.map(reportCalc), tiles: true, ...(inv.moneyNote ? { text: inv.moneyNote } : {}) } : undefined;
  for (const x of o.moneyFirst ? [impact, problem] : [problem, impact]) if (x) add(x);
  add({ kind: 'summary', heading: inv.target.title, stage: 'Primary target', text: inv.target.why });
  if (inv.actions.length) add({ kind: 'text', heading: 'Top three actions', actions: inv.actions.slice(0, 3).map(a => ({ text: a.text, owner: a.owner, due: a.due })) });
  add({ kind: 'text', heading: 'The flow, and where the problems are', text: 'Each card is a problem, at the stage where it was seen; its colour is the severity.', drawing: { svg: flowSvg(inv, DRAWING_W, 860, target), caption: inv.flowLine }, ownPage: true });

  inv.findings.forEach(f => {
    const st = stageOf(inv, f.stage);
    const k = st ? inv.stages.indexOf(st) + 1 : 0;
    const ms = f.measurements.map(id => inv.measurements.find(m => m.id === id)).filter((m): m is Measurement => !!m).map(m => '- ' + m.label + ': ' + withUnit(m.value, m.unit, m.value % 1 ? 2 : 0) + ' (' + SOURCE_WORD[m.source] + ')');
    const photos = f.photos.map(id => inv.photos.find(p => p.id === id)).filter((p): p is Photo => !!p).slice(0, 2).map(kitPhoto);
    const said = [f.line ? 'Line ' + f.line : '', ...f.waste.map(w => WASTE_WORD[w])].filter(Boolean).join(' · ');
    add({
      kind: 'finding', heading: f.title, severity: f.severity, stage: (st ? 'Stage ' + k + ' · ' + st.name + (st.floor ? ' · ' + st.floor : '') : f.stage) + (said ? ' — ' + said : ''),
      text: [o.concise ? shorten(f.observation, CONCISE_CHARS) : f.observation, ...f.quotes.map(q => '“' + q + '”'), ms.join('\n')].filter(Boolean).join('\n\n'),
      ...(f.meaning ? { meaning: o.concise ? shorten(f.meaning, 220) : f.meaning } : {}), ...(f.open ? { open: f.open } : {}),
      ...(photos.length ? { photos } : {}), ...(o.photosLarge ? { photoColumns: 1 as const } : {}),
    });
  });
  /* every figure on one light table — the figure, its result, its source tag and its working line; the full working (each input with its
     source) is under Workings, for the headline figures */
  if (inv.calcs.length) add({ kind: 'text', heading: 'Impact — every number worked', ownPage: true, text: table(['Figure', 'Result', 'Source', 'Working'], inv.calcs.map(reportCalc).map(c => [c.label, c.result + ' ' + c.unit, FIGURE_SOURCE_WORD[c.source], c.worked.replace(/\s=\s[^=]*$/, '')])), meaning: 'Worked by the app’s code, never by the AI. An ESTIMATE rests on an input that was not measured — check it. The headline figures are worked input by input under Workings.' });
  inv.comparisons.forEach(t => add({ kind: 'text', heading: t.title, text: table(['Measure', ...t.columns], t.rows.map(r => [r.label, ...r.cells])), ...(t.note ? { meaning: t.note } : {}) }));
  if (inv.chain.length) add({ kind: 'text', heading: 'Cause and effect', text: 'What goes wrong early is carried down the line, even where the later settings look right.', drawing: { svg: chainSvg(inv.chain, DRAWING_W, inv.chainResult, iconNamed(inv)) }, ownPage: true,
    /* the page closes with real figures: the headline numbers, and where the chain begins — nothing written here that the chain or the calcs do not hold */
    ...(heads.length ? { calcs: heads.slice(0, 3).map(reportCalc), tiles: true } : {}),
    band: { label: 'Where it starts', said: [inv.chain[0].stage + ': ' + inv.chain[0].cause, inv.chainResult ? 'It ends as: ' + inv.chainResult : ''].filter(Boolean).join('. ').replace(/\.\./g, '.') } });
  const expected = inv.target.expected.map(id => calcOf(inv, id)).filter((c): c is Calc => !!c);
  add({
    kind: 'text', heading: 'Where we attack', ownPage: true, poster: true, stage: 'One-page handout · ' + inv.area + ' · ' + inv.date,
    text: [inv.target.title, inv.target.why, ...(inv.target.expectedText ?? [])].join('\n\n'),
    ...(expected.length ? { calcs: expected.map(reportCalc), tiles: true } : {}),
    drawing: { svg: stripSvg(inv.stages, DRAWING_W, target) },
    actions: inv.actions.map(a => ({ text: a.text, owner: a.owner, due: a.due, ...(a.stage ? { stage: stageOf(inv, a.stage)?.name ?? a.stage } : {}) })),
  });
  const panels = [...(inv.openItems.length ? [{ label: 'To find out', items: inv.openItems, tone: 'open' as const }] : []), ...(inv.assumptions.length ? [{ label: 'Assumed', items: inv.assumptions }] : [])];
  /* key points and what is open share one page (the paper draws it as a page of its own) */
  if (inv.keyPoints.length) add({ kind: 'text', heading: 'Key points', ownPage: true, poster: 'points', text: (o.concise ? inv.keyPoints.slice(0, 5) : inv.keyPoints).map((k, j) => (j + 1) + '. ' + k).join('\n'), ...(panels.length ? { panels } : {}) });
  else if (panels.length) add({ kind: 'text', heading: inv.openItems.length ? 'Still open, and what we assumed' : 'Assumptions', severity: inv.openItems.length ? 'open' : undefined, panels: [...(inv.openItems.length ? [{ label: 'To find out', items: inv.openItems, tone: 'open' as const }] : []), ...(inv.assumptions.length ? [{ label: 'Assumed', items: inv.assumptions }] : [])] });
  if (s[0]) s[0].ownPage = true;
  const full = inv.calcs.filter(c => inv.headline.includes(c.id));
  if (full.length) add({ kind: 'text', heading: 'Appendix — workings of the headline figures', text: 'The result, the working, the formula and every input with its source. Every other figure has its working line and source tag in the Impact table.', calcs: full.map(reportCalc), ownPage: true });
  const originals = inv.photos.filter(p => !p.of);
  if (originals.length) add({ kind: 'text', heading: 'Appendix — the photos', photos: originals.map(kitPhoto), photoColumns: 3 });
  return {
    id: inv.id, title: inv.title, form: 'report', sections: s, at: now, updated: now, version, look: 'investigation',
    cover: { kicker: 'INVESTIGATION REPORT', meta: [inv.area, inv.date, ...(inv.preparedFor ? ['For ' + inv.preparedFor] : []), ...(inv.preparedBy ? ['By ' + inv.preparedBy] : [])], drawing: { svg: stripSvg(inv.stages, DRAWING_W, target), caption: inv.flowLine }, figures: heads.slice(0, 3).map(reportCalc) },
    sourceNote: 'Laid out and worked by the app from what was said and photographed on the walk. Every figure shows its source: Measured (read from a screen, scale or count), Stated on the walk, or ESTIMATE (not measured — check it).',
  };
}
