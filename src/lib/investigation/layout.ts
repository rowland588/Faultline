/* THE PAGES, PLANNED BY CODE (lib/investigation/model). A4 at 96 dpi: every page is a fixed box; nothing flows from one page into the next.
 * The planner measures what each block needs (text by a conservative width per character, photos at a fixed size) and gives each its
 * page; what cannot fit on its page is named in the overflow, which the checks (lib/investigation/checks) refuse to hide. The browser
 * measures the real pages too (lib/investigation/pdf) — this is the plan, and the plan is tested. Pure. */
import type { Calc, Comparison, Finding, Investigation, Photo } from './model';

export const PAGE = { w: 794, h: 1123, pad: 46, padBottom: 30, foot: 28, head: 74 } as const;
/** The poster's band ("Where we attack"), over the full width at the top of its page. */
export const POSTER_TOP = 172;
export const BODY_W = PAGE.w - 2 * PAGE.pad;
/** The height under the page heading and above the footer. */
export const BODY_H = PAGE.h - PAGE.pad - PAGE.padBottom - PAGE.foot - PAGE.head - 1;
/** A photo in the 2-up grid: a column wide, this tall (object-fit: contain) — a phone photo of a screen reads at this size. */
export const PHOTO_H = 400;
export const PHOTO_H_LARGE = 600;
/** Photos drawn with a finding; any more go to the appendix. */
export const PHOTOS_PER_FINDING = 2;
export const APPENDIX_PER_PAGE = 4;
/** How far a page's estimated height may run past its box before the plan calls it a spill (about a line). */
export const ESTIMATE_SLACK = 24;

/** A conservative height for text: an average character of 0.53 em, so the plan errs on the side of a new page. */
export function textHeight(text: string, width: number, font = 13, lineHeight = 1.45): number {
  if (!text) return 0;
  const perLine = Math.max(8, Math.floor(width / (font * 0.53)));
  const lines = text.split(/\n/).reduce((n, p) => n + Math.max(1, Math.ceil(p.length / perLine)), 0);
  return Math.ceil(lines * font * lineHeight);
}

export interface LayoutOptions { photosLarge?: boolean; concise?: boolean }
/** A photo row's height: each photo at its column's width, no taller than the box — a landscape screen does not leave a tall empty frame. */
export const COL_W = (BODY_W - 12) / 2 - 2;
export function photoRowHeight(photos: readonly Pick<Photo, 'aspect'>[], large: boolean): number {
  const max = large ? PHOTO_H_LARGE : PHOTO_H;
  const w = large ? BODY_W - 2 : COL_W;
  const hs = photos.map(p => (p.aspect && p.aspect > 0 ? Math.min(max, w * p.aspect) : max));
  return hs.length ? Math.max(...hs) : 0;
}
export const CONCISE_CHARS = 320;
export const shorten = (s: string, n: number): string => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1) > n * 0.6 ? s.lastIndexOf(' ', n - 1) : n - 1).trimEnd() + '…');
export const observationText = (f: Finding, o: LayoutOptions): string => (o.concise ? shorten(f.observation, CONCISE_CHARS) : f.observation);

/** What one finding needs on the page, its stage heading included when it opens a stage. */
export function findingHeight(f: Finding, o: LayoutOptions = {}, opensStage = false, photoList: readonly Photo[] = []): number {
  const shown = f.photos.slice(0, PHOTOS_PER_FINDING).map(id => photoList.find(p => p.id === id) ?? { id, caption: '' });
  const rowsH = !shown.length ? 0 : o.photosLarge ? shown.reduce((n, p) => n + photoRowHeight([p], true) + 40, 0) : photoRowHeight(shown, false) + 40;
  return (opensStage ? 56 : 0) + 62 /* the card's head band */ + textHeight(observationText(f, o), BODY_W - 40) + (f.meaning ? 44 + textHeight(f.meaning, BODY_W - 90) : 0)
    + (f.quotes.length ? 8 + f.quotes.reduce((n, q) => n + textHeight('“' + q + '”', BODY_W - 40, 13), 0) : 0)
    + (f.open ? 44 + textHeight(f.open, BODY_W - 90, 12.5) : 0) + (f.measurements.length ? 10 + Math.ceil(Math.min(6, f.measurements.length) * 205 / (BODY_W - 32)) * 27 : 0)
    + rowsH + 34 /* padding and margin */;
}

export type PageKind = 'cover' | 'summary' | 'flow' | 'findings' | 'impact' | 'compare' | 'chain' | 'attack' | 'points' | 'appendix';
export interface PagePlan { kind: PageKind; title: string; findings?: Finding[]; calcs?: Calc[]; photos?: Photo[]; tables?: Comparison[]; continued?: boolean; need: number }
export interface Plan { pages: PagePlan[]; overflow: string[] }

/** Findings in stage order, as many to a page as fit; a finding too tall for any page is named. */
export function planFindingPages(inv: Pick<Investigation, 'stages' | 'findings'> & { photos?: Photo[] }, o: LayoutOptions = {}): { pages: { findings: Finding[]; need: number }[]; overflow: string[] } {
  const order = new Map(inv.stages.map((s, i) => [s.id, i]));
  const sorted = [...inv.findings].sort((a, b) => (order.get(a.stage) ?? 99) - (order.get(b.stage) ?? 99));
  const pages: { findings: Finding[]; need: number }[] = [];
  const overflow: string[] = [];
  let cur: { findings: Finding[]; need: number } | undefined;
  let lastStage = '';
  for (const f of sorted) {
    const opens = f.stage !== lastStage;
    let h = findingHeight(f, o, opens, inv.photos);
    if (!cur || cur.need + h > BODY_H) {
      if (cur) pages.push(cur);
      h = findingHeight(f, o, true, inv.photos);   /* a new page always says the stage */
      cur = { findings: [], need: 0 };
    }
    if (h > BODY_H) overflow.push('The finding “' + f.title + '” is too long for one page (' + Math.round(h) + ' of ' + BODY_H + ' px) — shorten what is said or move a photo to the appendix.');
    cur.findings.push(f); cur.need += h; lastStage = f.stage;
  }
  if (cur?.findings.length) pages.push(cur);
  return { pages, overflow };
}

export const calcHeight = (c: Calc): number => Math.max(textHeight(c.label, 180, 11.5) + 46, textHeight(c.worked + ' = ' + c.result + ' ' + c.unit + ' (' + c.formula + ')', BODY_W - 224, 13) + textHeight(c.inputs.map(i => i.label + ' ' + i.value + ' ' + i.unit + ' MEASURED ' + (i.from ?? '')).join(' · '), BODY_W - 224, 12.2, 1.65) + (c.note ? textHeight(c.note, BODY_W - 224, 11.5) : 0) + 4) + 16;

/** The whole report, page by page — the fixed skeleton. */
export function planPages(inv: Investigation, o: LayoutOptions = {}): Plan {
  const overflow: string[] = [];
  const pages: PagePlan[] = [];
  /* the plan's heights are estimates, a line either way; the page as laid out is measured too (lib/investigation/pdf spills) */
  const push = (p: PagePlan, max = BODY_H) => { if (p.need > max + ESTIMATE_SLACK) overflow.push('The ' + p.title + ' page needs ' + Math.round(p.need) + ' px of ' + max + '.'); pages.push(p); };
  push({ kind: 'cover', title: 'Cover', need: 0 });
  const topActions = inv.actions.slice(0, 3);
  const summaryNeed = 4 * 24 /* labels */ + textHeight(o.concise ? shorten(inv.problem, 420) : inv.problem, BODY_W - 40, 14, 1.5) + 28 + (inv.headline.length ? 172 : 0) + (inv.headline.length > 2 ? 124 : 0) + (inv.moneyNote ? textHeight(inv.moneyNote, BODY_W, 12) + 12 : 0)
    + textHeight(inv.target.title, BODY_W - 110, 19) + textHeight(inv.target.why, BODY_W - 110, 13) + 40 + topActions.reduce((n, a) => n + 30 + textHeight(a.text, BODY_W - 260, 13), 0);
  push({ kind: 'summary', title: 'Executive summary', need: summaryNeed });
  push({ kind: 'flow', title: 'The flow, and where the problems are', need: 0 });
  const fp = planFindingPages(inv, o);
  overflow.push(...fp.overflow);
  fp.pages.forEach((p, i) => pages.push({ kind: 'findings', title: 'Findings by stage', findings: p.findings, continued: i > 0, need: p.need }));
  /* the impact: calc cards, as many to a page as fit */
  const heroes = inv.headline.length ? 196 : 0;
  let cur: Calc[] = []; let need = 70 + heroes; let first = true;
  for (const c of inv.calcs) {
    const h = calcHeight(c);
    if (cur.length && need + h > BODY_H) { pages.push({ kind: 'impact', title: 'Impact — every number worked', calcs: cur, continued: !first, need }); first = false; cur = []; need = 40; }
    cur.push(c); need += h;
  }
  if (cur.length) push({ kind: 'impact', title: 'Impact — every number worked', calcs: cur, continued: !first, need });
  /* side-by-side tables, as many to a page as fit */
  const tableH = (t: Comparison) => 50 + t.rows.reduce((n, r) => n + 14 + Math.max(...[r.label, ...r.cells].map(c => textHeight(c, (BODY_W - 16 * (t.columns.length + 1)) / (t.columns.length + 1), 12.5))), 20) + (t.note ? textHeight(t.note, BODY_W - 20, 12.5) + 18 : 0) + 12;
  let tabs: Comparison[] = []; let tneed = 0;
  for (const t of inv.comparisons) {
    const h = tableH(t);
    if (tabs.length && tneed + h > BODY_H) { pages.push({ kind: 'compare', title: 'Side by side', tables: tabs, continued: pages.some(x => x.kind === 'compare'), need: tneed }); tabs = []; tneed = 0; }
    tabs.push(t); tneed += h;
  }
  if (tabs.length) push({ kind: 'compare', title: 'Side by side', tables: tabs, continued: pages.some(x => x.kind === 'compare'), need: tneed });
  if (inv.chain.length) push({ kind: 'chain', title: 'Cause and effect', need: 60 + inv.chain.length * 128 + (inv.chainResult ? 80 : 0) });
  push({ kind: 'attack', title: 'Where we attack', need: 250 + textHeight(inv.target.why, BODY_W - 120, 13.5) + Math.ceil((inv.target.expected.length + (inv.target.expectedText?.length ? 1 : 0)) / 3) * 94 + inv.actions.reduce((n, a) => n + 26 + textHeight(a.text, BODY_W - 280, 12.5), 40) }, PAGE.h - POSTER_TOP - 22 - PAGE.foot - PAGE.padBottom);
  push({ kind: 'points', title: 'Key points', need: (o.concise ? inv.keyPoints.slice(0, 5) : inv.keyPoints).reduce((n, k) => n + 14 + textHeight(k, BODY_W - 30, 14), 30) + inv.openItems.reduce((n, k) => n + 8 + textHeight(k, BODY_W - 30), 50) + inv.assumptions.reduce((n, k) => n + 6 + textHeight(k, BODY_W - 30, 12), 50) });
  const originals = inv.photos.filter(ph => !ph.of);
  for (let i = 0; i < originals.length; i += APPENDIX_PER_PAGE) push({ kind: 'appendix', title: 'Appendix — the photos', photos: originals.slice(i, i + APPENDIX_PER_PAGE), continued: i > 0, need: [0, 2].reduce((n, j) => n + (originals.slice(i + j, i + j + 2).length ? photoRowHeight(originals.slice(i + j, i + j + 2), false) + 46 : 0), 0) });
  return { pages, overflow };
}
