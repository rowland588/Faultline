import { comparisonProfile } from './comparisonProfile';
/* THE REPORT KIT'S LOOK FOR WORKED FIGURES, SEVERITY, ACTIONS AND DRAWINGS (lib/data/outputs ReportSectionExtras) — the blocks the paper
 * (lib/data/reportFiles reportPdf) pours them as. Each block measures itself at the page's width (lib/report/blocks), so the flow engine
 * places it and nothing runs over a page. Used by any report that carries these fields; the trusted investigation report
 * (lib/data/investigation/toReport) is the first. Browser only through jsPDF; the drawing itself is pure. */
import type { jsPDF } from 'jspdf';
import type { Block, Frame } from '../report/flow';
import { SIZE, font, lead, rows, text, wrap } from '../report/blocks';
import { INK, INK2, LINE, MUTED, WARN, BRAND, ACCENT, nameFont, san } from '../reportKit';
import { C, SEVERITY_COLOUR, SEVERITY_SOFT } from './investigation/drawings';
import { FIGURE_SOURCE_WORD, SEVERITY_SAID, type ReportAction, type ReportCalc, type ReportCover, type ReportPanel, type ReportSection } from './outputs';

type Doc = jsPDF;
const sourceColour = (s: ReportCalc['source'] | 'convention'): string => (s === 'estimated' ? '#b45309' : s === 'measured' ? ACCENT : MUTED);
const sourceSaid = (s: ReportCalc['source'] | 'convention'): string => (s === 'convention' ? 'Convention' : FIGURE_SOURCE_WORD[s]);
function pill(d: Doc, x: number, y: number, said: string, fill: string, ink: string, size = 6.5): number {
  font(d, size, 'bold', ink);
  const w = d.getTextWidth(said.toUpperCase()) + 9;
  d.setFillColor(fill); d.roundedRect(x, y, w, size + 5, (size + 5) / 2, (size + 5) / 2, 'F');
  d.text(said.toUpperCase(), x + 4.5, y + size + 1.3);
  return w;
}
const pillW = (d: Doc, said: string, size = 6.5) => { font(d, size, 'bold'); return d.getTextWidth(said.toUpperCase()) + 9; };
/* Headings, big numbers and titles are set in the app's name face (Outfit, embedded by lib/savePdf), the body in its own sans — the
   kit's two faces. Both fall back to Helvetica where the files could not be read (a test, an offline device). */
const nameWrap = (d: Doc, said: string, w: number, size: number): string[] => { nameFont(d, size, INK); const t = san(said); return t ? (d.splitTextToSize(t, Math.max(10, w)) as string[]) : []; };

/** A section's head as a card: the severity's colour down its side, the stage above the heading, the severity in a pill. */
export function cardHead(s: Pick<ReportSection, 'heading' | 'severity' | 'stage'>): Block {
  const sev = s.severity;
  const lines = (f: Frame) => nameWrap(f.doc, s.heading, f.w - 30 - (sev ? pillW(f.doc, SEVERITY_SAID[sev]) + 10 : 0), 13);
  const stage = (f: Frame) => (s.stage ? wrap(f.doc, s.stage, f.w - 30, SIZE.label, 'bold').slice(0, 2) : []);
  const h = (f: Frame) => 14 + stage(f).length * 10 + lines(f).length * 15.5 + 8;
  return {
    keepWithNext: true,
    height: f => h(f) + 8,
    after: () => 8,
    draw: (f, y) => {
      const hh = h(f), colour = sev ? SEVERITY_COLOUR[sev] : BRAND;
      f.doc.setFillColor(sev ? SEVERITY_SOFT[sev] : C.soft); f.doc.roundedRect(f.x, y, f.w, hh, 6, 6, 'F');
      f.doc.setFillColor(colour); f.doc.roundedRect(f.x, y, 5, hh, 2.5, 2.5, 'F');
      let top = y + 12;
      for (const l of stage(f)) { font(f.doc, SIZE.label, 'bold', MUTED); f.doc.text(l.toUpperCase(), f.x + 16, top + 5); top += 10; }
      nameFont(f.doc, 13, INK);
      lines(f).forEach((l, i) => f.doc.text(l, f.x + 16, top + 10 + i * 15.5));
      if (sev) pill(f.doc, f.x + f.w - 10 - pillW(f.doc, SEVERITY_SAID[sev]), y + 10, SEVERITY_SAID[sev], colour, '#ffffff');
    },
  };
}

/** "What it means" (or "Still open"), set apart: a tinted panel with its label. */
export function callout(label: string, said: string, tone: 'meaning' | 'open' = 'meaning'): Block {
  const fill = tone === 'open' ? '#f0ebfb' : C.accentSoft, ink = tone === 'open' ? '#7c5cd6' : C.accent;
  const lines = (f: Frame) => wrap(f.doc, said, f.w - 28, SIZE.body);
  const h = (f: Frame) => 22 + lines(f).length * lead(SIZE.body, f.density) + 6;
  return {
    height: f => (said ? h(f) + 8 : 0), after: () => 8,
    draw: (f, y) => {
      f.doc.setFillColor(fill); f.doc.roundedRect(f.x, y, f.w, h(f), 6, 6, 'F');
      font(f.doc, SIZE.label, 'bold', ink); f.doc.text(label.toUpperCase(), f.x + 14, y + 13);
      font(f.doc, SIZE.body, 'normal', INK);
      lines(f).forEach((l, i) => f.doc.text(l, f.x + 14, y + 26 + i * lead(SIZE.body, f.density)));
    },
  };
}

/** Headline figures as tiles, three to a row: the number large, what it is, the working in small print under it. An estimate is amber. */
export function calcTiles(calcs: readonly ReportCalc[], big = false): Block[] {
  const rowsOf: ReportCalc[][] = [];
  for (let i = 0; i < calcs.length; i += 3) rowsOf.push(calcs.slice(i, i + 3));
  return rowsOf.map((row, r) => {
    const H = big ? 102 : 92, NUM = big ? 24 : 19;
    return {
      height: () => H + 8, after: () => 8,
      draw: (f, y) => {
        const gapX = 8, w = (f.w - gapX * 2) / 3;
        row.forEach((c, j) => {
          const x = f.x + j * (w + gapX), hero = r === 0 && j === 0 && c.source !== 'estimated', est = c.source === 'estimated';
          f.doc.setFillColor(hero ? C.ink : est ? C.amberSoft : '#ffffff');
          f.doc.setDrawColor(est ? C.amber : LINE); f.doc.setLineWidth(est ? 1 : 0.6);
          f.doc.roundedRect(x, y, w, H, 7, 7, hero ? 'F' : 'FD');
          const tag = sourceSaid(c.source);
          pill(f.doc, x + w - 8 - pillW(f.doc, tag, 5.8), y + 7, tag, est ? C.amber : hero ? '#2b4670' : C.accentSoft, est ? '#ffffff' : hero ? '#ffffff' : sourceColour(c.source), 5.8);
          nameFont(f.doc, NUM, hero ? '#ffffff' : INK); f.doc.text(c.result, x + 10, y + (big ? 44 : 38));
          const rw = f.doc.getTextWidth(c.result);
          /* wrap() sets the font (and ink) it measures in: measure first, then set the colour and draw */
          const unit = wrap(f.doc, c.unit, w - 24 - rw, 8)[0] ?? '';
          font(f.doc, 8, 'normal', hero ? C.highlight : INK2);
          f.doc.text(unit, x + 14 + rw, y + (big ? 44 : 38));
          const label = wrap(f.doc, c.label, w - 20, big ? 9 : 8).slice(0, 2);
          font(f.doc, big ? 9 : 8, 'normal', hero ? '#dbe8f3' : INK2);
          label.forEach((l, k) => f.doc.text(l, x + 10, y + (big ? 59 : 52) + k * (big ? 11 : 10)));
          const worked = wrap(f.doc, c.worked, w - 20, 6.3).slice(0, 2);
          font(f.doc, 6.3, 'normal', hero ? C.highlight : MUTED);
          worked.forEach((l, k) => f.doc.text(l, x + 10, y + (big ? 90 : 77) + k * 7.5));
        });
        f.doc.setLineWidth(0.5);
      },
    };
  });
}

/** Every figure worked in full: the result and what it is on the left; the working, the formula and each input with its source on the right. */
export function calcRow(c: ReportCalc): Block {
  const L = 124;
  const parts = (f: Frame) => {
    const w = f.w - L - 22;
    f.doc.setFont('courier', 'normal'); f.doc.setFontSize(7.6);
    const worked = f.doc.splitTextToSize(c.worked.replace(/[−]/g, '-').replace(/[×]/g, 'x').replace(/[÷]/g, '/').replace(/[≈]/g, '~'), w) as string[];
    const formula = wrap(f.doc, '(' + c.formula + ')', w, 7.4);
    const inputs = wrap(f.doc, c.inputs.map(i => i.said + ' [' + sourceSaid(i.source) + ']' + (i.from ? ' ' + i.from : '')).join(' · '), w, 7.4);
    const note = c.note ? wrap(f.doc, c.note, w, 7.4) : [];
    const label = wrap(f.doc, c.label, L - 10, 7.6);
    return { worked, formula, inputs, note, label };
  };
  const h = (f: Frame) => { const p = parts(f); return Math.max(28 + p.label.length * 9 + 8, 8 + p.worked.length * 9 + (p.formula.length + p.inputs.length + p.note.length) * 8.4 + 5); };
  return {
    height: f => h(f) + 4, after: () => 4,
    draw: (f, y) => {
      const p = parts(f), hh = h(f), est = c.source === 'estimated';
      f.doc.setFillColor(est ? C.amberSoft : '#ffffff'); f.doc.setDrawColor(est ? C.amber : LINE); f.doc.setLineWidth(0.6);
      f.doc.roundedRect(f.x, y, f.w, hh, 5, 5, 'FD');
      if (est) { f.doc.setFillColor(C.amber); f.doc.roundedRect(f.x, y, 3.5, hh, 1.7, 1.7, 'F'); }
      nameFont(f.doc, 13, INK); f.doc.text(c.result, f.x + 10, y + 17);
      const rw = f.doc.getTextWidth(c.result);
      font(f.doc, 7.6, 'normal', INK2); f.doc.text(wrap(f.doc, c.unit, L - 16 - rw, 7.6)[0] ?? '', f.x + 13 + rw, y + 17);
      font(f.doc, 7.6, 'normal', INK2); p.label.forEach((l, i) => f.doc.text(l, f.x + 10, y + 28 + i * 9));
      pill(f.doc, f.x + 10, y + 29 + p.label.length * 9, sourceSaid(c.source), est ? C.amber : C.accentSoft, est ? '#ffffff' : sourceColour(c.source), 5.6);
      let top = y + 12; const x = f.x + L;
      f.doc.setFont('courier', 'bold'); f.doc.setFontSize(7.6); f.doc.setTextColor(INK);
      p.worked.forEach(l => { f.doc.text(l, x, top); top += 9; });
      font(f.doc, 7.4, 'normal', MUTED); p.formula.forEach(l => { f.doc.text(l, x, top); top += 8.4; });
      font(f.doc, 7.4, 'normal', INK2); p.inputs.forEach(l => { f.doc.text(l, x, top); top += 8.4; });
      font(f.doc, 7.4, 'normal', MUTED); p.note.forEach(l => { f.doc.text(l, x, top); top += 8.4; });
    },
  };
}

/** Actions, numbered, each with its owner and date — a blank one printed "to assign", in amber, never left out. */
export function actionRows(actions: readonly ReportAction[], accent: string = BRAND): Block[] {
  return actions.map((a, n) => {
    const said = (v?: string) => (v && v.trim() ? v.trim() : 'to assign');
    const lines = (f: Frame) => wrap(f.doc, a.text, f.w - 160, SIZE.body);
    const h = (f: Frame) => Math.max(30, 12 + (a.stage ? 9 : 0) + lines(f).length * lead(SIZE.body, f.density) + 6);
    return {
      height: f => h(f) + 5, after: () => 5,
      draw: (f, y) => {
        const hh = h(f);
        f.doc.setDrawColor(LINE); f.doc.setLineWidth(0.6); f.doc.setFillColor('#ffffff'); f.doc.roundedRect(f.x, y, f.w, hh, 6, 6, 'FD');
        f.doc.setFillColor(accent); f.doc.circle(f.x + 15, y + hh / 2, 8, 'F');
        font(f.doc, 9, 'bold', '#ffffff'); f.doc.text(String(n + 1), f.x + 15, y + hh / 2 + 3.2, { align: 'center' });
        let top = y + 12;
        if (a.stage) { font(f.doc, 6.5, 'bold', MUTED); f.doc.text(a.stage.toUpperCase(), f.x + 32, top + 1); top += 9; }
        font(f.doc, SIZE.body, 'normal', INK); lines(f).forEach((l, i) => f.doc.text(l, f.x + 32, top + 7 + i * lead(SIZE.body, f.density)));
        [['Owner', a.owner], ['By', a.due]].forEach(([k, v], j) => {
          const blank = !(v && v.trim());
          font(f.doc, 7.2, blank ? 'normal' : 'bold', blank ? WARN : INK);
          f.doc.text(k + ': ' + said(v), f.x + f.w - 118, y + hh / 2 - 2 + j * 10);
        });
      },
    };
  });
}

/** A drawing made by the app's code, already a picture, at the column's width (no taller than the room a page has). */
export function drawingBlock(png: { dataUrl: string; width: number; height: number }, maxH = 640): Block {
  const size = (f: Frame) => { const k = Math.min(f.w / png.width, maxH / png.height); return { w: png.width * k, h: png.height * k }; };
  return { height: f => size(f).h + 10, after: () => 10, draw: (f, y) => { const s = size(f); try { f.doc.addImage(png.dataUrl, 'PNG', f.x + (f.w - s.w) / 2, y, s.w, s.h, undefined, 'FAST'); } catch { /* the words around it still print */ } } };
}

/** Photos two to a row (or one), each at its column's width, the caption and what was read from it under it. */
export function photoGrid(photos: readonly { img?: { dataUrl: string; width: number; height: number }; said: string; read?: string }[], columns: 1 | 2 | 3, oneMaxH = 420): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < photos.length; i += columns) {
    const row = photos.slice(i, i + columns);
    const colW = (f: Frame) => (f.w - (columns - 1) * 10) / columns;
    const fit = (f: Frame, p: (typeof row)[number]) => { if (!p.img) return { w: 0, h: 36 }; const k = Math.min(colW(f) / p.img.width, (columns === 1 ? oneMaxH : columns === 2 ? 114 : 108) / p.img.height); return { w: p.img.width * k, h: p.img.height * k }; };
    const capLines = (f: Frame, p: (typeof row)[number]) => wrap(f.doc, p.said + (p.read ? ' — Read from it: ' + p.read : ''), colW(f), 7.4).slice(0, 4);
    const h = (f: Frame) => Math.max(...row.map(p => fit(f, p).h + 6 + capLines(f, p).length * 9));
    out.push({
      height: f => h(f) + 10, after: () => 10,
      draw: (f, y) => {
        const imgH = Math.max(...row.map(p => fit(f, p).h));
        row.forEach((p, j) => {
          const x = f.x + j * (colW(f) + 10), s = fit(f, p);
          f.doc.setFillColor(C.canvas); f.doc.roundedRect(x, y, colW(f), imgH, 5, 5, 'F');
          if (p.img) { try { f.doc.addImage(p.img.dataUrl, 'JPEG', x + (colW(f) - s.w) / 2, y + (imgH - s.h) / 2, s.w, s.h, undefined, 'FAST'); } catch { /* the caption still prints */ } }
          else { font(f.doc, 8, 'normal', WARN); f.doc.text('The picture is not on this device.', x + 8, y + 20); }
          font(f.doc, 7.4, 'normal', INK2);
          capLines(f, p).forEach((l, k) => f.doc.text(l, x, y + imgH + 11 + k * 9));
        });
      },
    });
  }
  return out;
}

/** Plain words for a section with a look: one paragraph per line, a "- " or "1. " line as a bullet. */
export function lineBlocks(said: string): Block[] {
  const lines = said.split(/\n/).map(l => l.trim()).filter(Boolean), out: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const item = /^(?:[-*•]|(\d+)[.)])\s+(.+)$/.exec(lines[i]);
    if (!item) { out.push(text({ text: lines[i], size: SIZE.body, after: 7 })); continue; }
    /* a run of four or more short "- " lines (a finding's measurements) is set in two columns, read down the left and then the right */
    let j = i; const run: string[] = [];
    while (j < lines.length) { const m = /^[-*•]\s+(.+)$/.exec(lines[j]); if (!m) break; run.push(m[1]); j++; }
    if (item[1] && lines.length >= 3 && lines.every(l => /^\d+[.)]\s+/.test(l))) { out.push(...numberedCards(lines.map(l => l.replace(/^\d+[.)]\s+/, '')))); break; }
    if (!item[1] && run.length >= 4 && run.every(r => r.length <= 56)) { out.push(twoColumns(run)); i = j - 1; continue; }
    out.push(text({ text: item[2], size: SIZE.body, indent: 14, bullet: item[1] ? item[1] + '.' : '•', after: 4 }));
  }
  return out;
}
function twoColumns(items: readonly string[]): Block {
  const half = Math.ceil(items.length / 2), size = SIZE.small;
  const h = (f: Frame) => half * lead(size, f.density) + 8;
  return {
    height: f => h(f) + 3, after: () => 3,
    draw: (f, y) => {
      const lh = lead(size, f.density), cw = f.w / 2;
      items.forEach((it, k) => {
        const col = k < half ? 0 : 1, row = k < half ? k : k - half;
        const one = wrap(f.doc, it, cw - 22, size)[0] ?? '';
        font(f.doc, size, 'normal', INK2); f.doc.text('•', f.x + col * cw, y + size * 0.92 + row * lh);
        f.doc.text(one, f.x + col * cw + 9, y + size * 0.92 + row * lh);
      });
    },
  };
}

type Png = { dataUrl: string; width: number; height: number };
const SOURCE_PILLS: Record<string, [string, string]> = { Measured: [C.accentSoft, C.accent], 'Stated on the walk': ['#e8eef5', '#354d68'], Convention: ['#e8eef5', '#354d68'], ESTIMATE: [C.amber, '#ffffff'] };

/** The cover of a report with a look: LUNA's dawn-navy band over the top of the page, its globe drawn in, the title large (in the name
 *  face), the flow walked, the key numbers as big tiles, and how to read the report — the whole page, so the report's first section
 *  starts on the next. Drawn from the page's own edge (the band is full width). */
export function coverBlock(o: { title: string; cover: ReportCover; mark: string; printed: string; note?: string; target?: string; art?: Png; strip?: Png; page: { w: number; h: number; top: number } }): Block {
  const BAND = 340;
  return {
    height: f => f.bottom - f.top - 1, after: () => 0,
    draw: (f, y) => {
      const d = f.doc, top = y - o.page.top;
      d.setFillColor(C.ink); d.rect(0, top, o.page.w, o.page.h, 'F');
      d.setFillColor(C.action); d.triangle(0, top + BAND, o.page.w, top + BAND * 0.35, o.page.w, top + BAND, 'F');
      if (o.art) { try { d.addImage(o.art.dataUrl, 'PNG', 0, top, o.page.w, o.page.h, undefined, 'FAST'); } catch { /* the band still prints */ } }
      d.setFillColor(C.sky); d.circle(f.x + 6, top + 44, 6, 'F');
      nameFont(d, 12, '#ffffff'); d.text(o.mark.split('').join(' '), f.x + 18, top + 48);
      font(d, 8.5, 'bold', C.highlight); d.text(o.cover.kicker.split('').join(' ').replace(/ {3}/g, '  '), f.x, top + 196);
      let size = 31;
      while (size > 16 && nameWrap(d, o.title, f.w - 12, size).length * size * 1.14 > 102) size--;
      const titleLines = nameWrap(d, o.title, f.w - 12, size);
      nameFont(d, size, '#ffffff');
      titleLines.forEach((line, k) => d.text(line, f.x, top + 230 + k * size * 1.14));
      const metaTop = top + 230 + (titleLines.length - 1) * size * 1.14 + 23;
      const meta = wrap(d, o.cover.meta.join('   /   '), f.w, 10);
      font(d, 10, 'normal', '#CEE8EA');
      meta.forEach((line, k) => d.text(line, f.x, metaTop + k * 13));
      let yy = Math.max(top + BAND, metaTop + meta.length * 13) + 24;
      if (o.strip) { font(d, SIZE.label, 'bold', '#AEF2DA'); d.text('THE FLOW WALKED', f.x, yy); }
      yy += 8;
      if (o.strip) { const k = f.w / o.strip.width, h = o.strip.height * k; try { d.addImage(o.strip.dataUrl, 'PNG', f.x, yy, f.w, h, undefined, 'FAST'); } catch { /* the words still print */ } yy += h + 24; }
      const figs = o.cover.figures ?? [];
      if (figs.length) {
        font(d, SIZE.label, 'bold', '#AEF2DA'); d.text('THE KEY NUMBERS', f.x, yy);
        const tiles = calcTiles(figs.slice(0, 3), true)[0];
        tiles.draw(f, yy + 8); yy += tiles.height(f) + 18;
      }
      /* how to read it, and what the tags mean — at the foot of the page */
      const note = o.note ? wrap(d, o.note, f.w - 28, 8.5) : [];
      const ph = 34 + note.length * 11 + 28, py2 = f.bottom - ph - 4;
      if (o.target) {
        const lines = wrap(d, o.target, f.w, 14, 'bold');
        if (yy + 22 + lines.length * 16 < py2) {
          font(d, SIZE.label, 'bold', '#AEF2DA'); d.text('PRIMARY TARGET', f.x, yy + 8);
          font(d, 14, 'bold', '#FFFFFF'); lines.forEach((line, i) => d.text(line, f.x, yy + 28 + i * 16));
        }
      }
      d.setDrawColor('#62A8AE'); d.setLineWidth(0.6); d.line(f.x, py2, f.x + f.w, py2);
      font(d, SIZE.label, 'bold', '#AEF2DA'); d.text('HOW TO READ THIS REPORT', f.x + 14, py2 + 16);
      font(d, 8.5, 'normal', '#EDF5F5'); note.forEach((l, k) => d.text(l, f.x + 14, py2 + 30 + k * 11));
      let px = f.x + 14; const pyy = py2 + 34 + note.length * 11;
      for (const [said, [bg, ink]] of Object.entries(SOURCE_PILLS)) { if (said === 'Convention') continue; px += pill(d, px, pyy, said, bg, ink, 6.5) + 6; }
      font(d, 8, 'normal', '#C7DFE5'); d.text('Printed ' + o.printed + '.', f.x + f.w - 14 - d.getTextWidth('Printed ' + o.printed + '.'), pyy + 8);
    },
  };
}

/** Set each measure beside its alternatives. Each card keeps its own headings when the page breaks. */
export function comparisonCards(table: { headings: string[]; rows: string[][] }): Block {
  return rows({rows: table.rows.map(row => {
    const profile = comparisonProfile(table.headings, row, table.rows);
    const layout = (f: Frame) => {
      const width = (f.w - 24) / (table.headings.length - 1);
      const title = wrap(f.doc, row[0], f.w - 28, 10, 'bold');
      const cols = row.slice(1).map((value, i) => ({
        label: wrap(f.doc, table.headings[i + 1], width - 12, 8, 'bold'),
        value: wrap(f.doc, value, width - 12, profile?.[i + 1] != null ? 14 : 10),
        scaled: profile?.[i + 1],
      }));
      const top = 8 + title.length * 12;
      const labelHeight = Math.max(...cols.map(c => c.label.length)) * 10;
      const bodyHeight = Math.max(...cols.map(c => c.value.length * (c.scaled != null ? 17 : 12) + (c.scaled != null ? 7 : 0)));
      return {width, title, cols, top, labelHeight, height: top + labelHeight + bodyHeight + 17};
    };
    return {h: (f: Frame) => layout(f).height + 5, draw(f: Frame, y: number) {
      const d = f.doc, l = layout(f);
      d.setFillColor('#F0F5F6'); d.roundedRect(f.x, y, f.w, l.height, 5, 5, 'F');
      font(d, 10, 'bold', INK); l.title.forEach((line, j) => d.text(line, f.x + 12, y + 14 + j * 12));
      l.cols.forEach((col, i) => {
        const x = f.x + 12 + i * l.width, top = y + l.top + 10;
        font(d, 8, 'bold', MUTED); col.label.forEach((line, j) => d.text(line, x, top + j * 10));
        const numeric = col.scaled != null, baseline = top + l.labelHeight + (numeric ? 5 : 2);
        font(d, numeric ? 14 : 10, 'normal', INK);
        col.value.forEach((line, j) => d.text(line, x, baseline + j * (numeric ? 17 : 12)));
        if (typeof col.scaled === 'number') {
          const lane = l.width - 16, by = y + l.height - 7;
          d.setFillColor('#D1DEE2'); d.rect(x, by, lane, 3, 'F');
          if (col.scaled > 0) { d.setFillColor(C.accent); d.rect(x, by, lane * col.scaled, 3, 'F'); }
        }
      });
    }};
  }), after: 's'});
}

/** A themed table for a report with a look: the ink header, soft zebra rows, the first column in bold, a source tag drawn as a pill, and
 *  — when it has one — the note under it as the table's last row, so it can never be left alone on a page of its own. */
export function themedTable(table: { headings: string[]; rows: string[][] }, note?: string): Block {

  const weight = table.headings.map((h, c) => Math.min(40, Math.max(12, h.length, ...table.rows.map(r => (SOURCE_PILLS[r[c]] ? 21 : (r[c] ?? '').length)))));
  const widths = (f: Frame) => { const sum = weight.reduce((a, b) => a + b, 0); return weight.map(w => (w / sum) * f.w); };
  const cell = (f: Frame, c: string, w: number, bold: boolean) => wrap(f.doc, c, w - 12, 8.5, bold ? 'bold' : 'normal');
  const rowOf = (cells: string[], header: boolean, zebra: boolean) => {
    const h = (f: Frame) => 7 + Math.max(1, ...cells.map((c, k) => (SOURCE_PILLS[c] ? 1 : cell(f, c, widths(f)[k], header || k === 0).length))) * 10.5;
    return {
      h,
      draw: (f: Frame, y: number) => {
        const hh = h(f), ws = widths(f); let x = f.x;
        if (header) { f.doc.setFillColor(C.ink); f.doc.rect(f.x, y, f.w, hh, 'F'); }
        else if (zebra) { f.doc.setFillColor(C.soft); f.doc.rect(f.x, y, f.w, hh, 'F'); }
        cells.forEach((c, k) => {
          const bold = header || k === 0, pillIs = !header && SOURCE_PILLS[c];
          if (pillIs) pill(f.doc, x + 6, y + 2.5, c, pillIs[0], pillIs[1], 6.3);
          else { const lines = cell(f, c, ws[k], bold); font(f.doc, 8.5, bold ? 'bold' : 'normal', header ? '#ffffff' : INK); f.doc.text(lines, x + 6, y + 10.5); }
          x += ws[k];
        });
        if (!header) { f.doc.setDrawColor(C.line); f.doc.setLineWidth(0.4); f.doc.line(f.x, y + hh, f.x + f.w, y + hh); }
      },
    };
  };
  const noteRow = note ? [{
    h: (f: Frame) => 10 + 22 + wrap(f.doc, note, f.w - 28, SIZE.body).length * lead(SIZE.body, f.density) + 6,
    draw: (f: Frame, y: number) => {
      const lines = wrap(f.doc, note, f.w - 28, SIZE.body), hh = 22 + lines.length * lead(SIZE.body, f.density) + 6;
      f.doc.setFillColor(C.accentSoft); f.doc.roundedRect(f.x, y + 10, f.w, hh, 6, 6, 'F');
      font(f.doc, SIZE.label, 'bold', C.accent); f.doc.text('WHAT IT SAYS', f.x + 14, y + 23);
      font(f.doc, SIZE.body, 'normal', INK); lines.forEach((l, k) => f.doc.text(l, f.x + 14, y + 36 + k * lead(SIZE.body, f.density)));
    },
  }] : [];

  return rows({ header: rowOf(table.headings, true, false), rows: [...table.rows.map((r, k) => rowOf(r, false, k % 2 === 1)), ...noteRow], after: 'm' });
}

/** WHERE WE ATTACK AS A POSTER (a fixed page, lib/report/blocks fixedPage): the target large on a navy band, the headline numbers as big
 *  tiles, the flow strip with the target marked, and every action as a numbered card with its owner and date, spread to fill the page.
 *  Returns false — drawing nothing — when it will not all fit on the one page (draw = false measures only); the caller then pours the
 *  section as ordinary blocks, so nothing is ever cut or run over. A blank owner or date prints "to assign". */
export function posterPage(d: Doc, o: { kicker: string; title: string; why: string[]; calcs: readonly ReportCalc[]; strip?: Png; actions: readonly ReportAction[]; mark: string }, g: { w: number; h: number }, draw: boolean): boolean {
  const m = 42, cw = g.w - 2 * m, bottom = g.h - 42;
  const frame: Frame = { doc: d, x: m, w: cw, top: m, bottom, density: 'comfortable', dry: false };
  const title = nameWrap(d, o.title, cw - 8, 24);
  const why = o.why.flatMap(p => wrap(d, p, cw - 8, 10));
  if (title.length > 3 || why.length > 7) return false;
  const hb = 108 + title.length * 27 + 4 + why.length * 13 + 12;
  let y = hb + 18;
  const tiles = (n: number) => calcTiles(o.calcs.slice(0, n), true);
  let shown = tiles(o.calcs.length);
  const stripH = o.strip ? (cw / o.strip.width) * o.strip.height : 0;
  const act = o.actions.map(a => { const lines = wrap(d, a.text, cw - 190, 10); return { a, lines, need: 20 + (a.stage ? 9 : 0) + lines.length * 13 }; });
  const GAP = 8;
  const fixed = (t: Block[]) => y + t.reduce((s, b) => s + b.height(frame), 0) + (o.strip ? stripH + 26 : 0) + 22 + act.reduce((s, c) => s + c.need + GAP, 0);
  if (fixed(shown) > bottom) { shown = tiles(3); if (fixed(shown) > bottom) return false; }
  if (!draw) return true;
  d.setFillColor(C.ink); d.rect(0, 0, g.w, hb, 'F');
  d.setFillColor(C.action); d.triangle(g.w * 0.45, hb, g.w, hb - 70, g.w, hb, 'F');
  d.setFillColor(C.target); d.roundedRect(m, 40, 104, 17, 8.5, 8.5, 'F');
  font(d, 7, 'bold', '#ffffff'); d.text('PRIMARY TARGET', m + 12, 51.5);
  d.setFillColor(C.sky); d.circle(g.w - m - 58, 48, 5, 'F'); nameFont(d, 11, '#ffffff'); d.text(o.mark.split('').join(' '), g.w - m - 48, 52);
  font(d, 8.5, 'bold', C.highlight); d.text(o.kicker.toUpperCase(), m, 82);
  nameFont(d, 24, '#ffffff'); title.forEach((l, k) => d.text(l, m, 108 + k * 27));
  font(d, 10, 'normal', '#dbe8f3'); why.forEach((l, k) => d.text(l, m, 108 + title.length * 27 + 4 + k * 13));
  for (const b of shown) { b.draw(frame, y); y += b.height(frame); }
  if (o.strip) { font(d, SIZE.label, 'bold', ACCENT); d.text('WHERE IT SITS ON THE FLOW', m, y + 8); try { d.addImage(o.strip.dataUrl, 'PNG', m, y + 14, cw, stripH, undefined, 'FAST'); } catch { /* the actions still print */ } y += stripH + 26; }
  font(d, SIZE.label, 'bold', ACCENT); d.text('WHAT WE DO, AND WHO', m, y + 8); y += 18;
  const room = bottom - y - GAP * act.length, extra = act.length ? Math.min(30, Math.max(0, (room - act.reduce((s, c) => s + c.need, 0)) / act.length)) : 0;
  act.forEach((c, n) => {
    const hh = c.need + extra;
    d.setDrawColor(LINE); d.setLineWidth(0.6); d.setFillColor('#ffffff'); d.roundedRect(m, y, cw, hh, 7, 7, 'FD');
    d.setFillColor(C.target); d.circle(m + 20, y + hh / 2, 11, 'F');
    nameFont(d, 12, '#ffffff'); d.text(String(n + 1), m + 20, y + hh / 2 + 4.2, { align: 'center' });
    let ty = y + (hh - (c.need - 14)) / 2 + 5;
    if (c.a.stage) { font(d, 6.8, 'bold', MUTED); d.text(c.a.stage.toUpperCase(), m + 40, ty + 3); ty += 10; }
    font(d, 10, 'normal', INK); c.lines.forEach((l, k) => d.text(l, m + 40, ty + 9 + k * 13));
    ([['OWNER', c.a.owner], ['BY', c.a.due]] as [string, string | undefined][]).forEach(([k, v], j) => {
      const blank = !(v && v.trim());
      font(d, 6.5, 'bold', MUTED); d.text(k, m + cw - 130, y + hh / 2 - 6 + j * 17);
      font(d, 8.5, blank ? 'normal' : 'bold', blank ? WARN : INK); d.text(blank ? 'to assign' : (v ?? '').trim(), m + cw - 100, y + hh / 2 - 6 + j * 17);
    });
    y += hh + GAP;
  });
  return true;
}

/** Numbered points as cards: the number large in the name face, the point beside it on a white card with an accent band. One block each, so a
 *  long list can run on to the next page between cards. */
export function numberedCards(items: readonly string[]): Block[] {
  return items.map((it, n) => {
    const lines = (f: Frame) => wrap(f.doc, it, f.w - 66, 10);
    const h = (f: Frame) => Math.max(34, 16 + lines(f).length * 13);
    return {
      height: f => h(f) + 6, after: () => 6,
      draw: (f, y) => {
        const hh = h(f), ls = lines(f);
        f.doc.setFillColor(n % 2 ? '#ffffff' : C.soft); f.doc.setDrawColor(LINE); f.doc.setLineWidth(0.6); f.doc.roundedRect(f.x, y, f.w, hh, 7, 7, 'FD');
        f.doc.setFillColor(BRAND); f.doc.roundedRect(f.x, y, 4.5, hh, 2.2, 2.2, 'F');
        nameFont(f.doc, 17, ACCENT); f.doc.text(String(n + 1).padStart(2, '0'), f.x + 16, y + hh / 2 + 6);
        font(f.doc, 10, 'normal', INK); ls.forEach((l, k) => f.doc.text(l, f.x + 50, y + (hh - ls.length * 13) / 2 + 10 + k * 13));
      },
    };
  });
}

/** Lists side by side in tinted panels — still open (purple) and what was assumed. One block: a short list that stays together. */
export function panelsBlock(panels: readonly ReportPanel[]): Block {
  const gap = 10, size = 8.8;
  const colW = (f: Frame) => (f.w - gap * (panels.length - 1)) / panels.length;
  const items = (f: Frame, p: ReportPanel) => p.items.map(it => wrap(f.doc, it, colW(f) - 34, size));
  const h = (f: Frame) => Math.max(...panels.map(p => 34 + items(f, p).reduce((a, l) => a + l.length * 11.4 + 4, 0)));
  return {
    height: f => h(f) + 8, after: () => 8,
    draw: (f, y) => {
      const hh = h(f);
      panels.forEach((p, k) => {
        const x = f.x + k * (colW(f) + gap), open = p.tone === 'open', ink = open ? '#7c5cd6' : C.accent;
        const lines = items(f, p);
        f.doc.setFillColor(open ? '#f0ebfb' : C.accentSoft); f.doc.roundedRect(x, y, colW(f), hh, 8, 8, 'F');
        f.doc.setFillColor(ink); f.doc.roundedRect(x, y, colW(f), 4, 2, 2, 'F');
        font(f.doc, SIZE.label, 'bold', ink); f.doc.text(p.label.toUpperCase(), x + 14, y + 21);
        let ty = y + 36;
        lines.forEach(ls => { font(f.doc, size, 'normal', INK); f.doc.setFillColor(ink); f.doc.circle(x + 17, ty - 2.6, 1.6, 'F'); ls.forEach((l, j) => f.doc.text(l, x + 25, ty + j * 11.4)); ty += ls.length * 11.4 + 4; });
      });
    },
  };
}

/** Two findings with no photo, side by side as cards: the severity's colour across the top, the stage, the heading in the name face, what
 *  was seen, and its "what it means" panel inside the card — so a run of short findings takes half the page, not all of it. */
export function findingPair(secs: readonly ReportSection[]): Block {
  const gap = 10;
  const colW = (f: Frame) => (f.w - gap * (secs.length - 1)) / secs.length;
  const lay = (f: Frame, s: ReportSection) => {
    const w = colW(f) - 24;
    const stage = s.stage ? wrap(f.doc, s.stage.toUpperCase(), w, 6.4, 'bold').slice(0, 3) : [];
    const head = nameWrap(f.doc, s.heading, w, 11);
    /* a bullet is a dot drawn beside its words (the font's own bullet prints glued to them), so its lines are measured one indent narrower */
    const body: { t: string; dot?: boolean }[] = [];
    for (const raw of (s.text ?? '').split('\n').map(l => l.trim()).filter(Boolean)) {
      const b = /^[-*•]\s+(.+)$/.exec(raw);
      wrap(f.doc, b ? b[1] : raw, b ? w - 10 : w, 8.8).forEach((t, j) => body.push({ t, dot: !!b && j === 0 }));
      body.push({ t: '' });
    }
    if (body.length && body[body.length - 1].t === '') body.pop();
    const meaning = s.meaning ? wrap(f.doc, s.meaning, w - 14, 8.5) : [];
    const open = s.open ? wrap(f.doc, s.open, w - 14, 8.5) : [];
    const h = 14 + stage.length * 8 + 16 + head.length * 13 + 6 + body.length * 11.4 + (meaning.length ? 14 + 20 + meaning.length * 10.8 : 0) + (open.length ? 8 + 20 + open.length * 10.8 : 0) + 12;
    return { stage, head, body, meaning, open, h };
  };
  const h = (f: Frame) => Math.max(...secs.map(s => lay(f, s).h));
  return {
    height: f => h(f) + 10, after: () => 10,
    draw: (f, y) => {
      const hh = h(f);
      secs.forEach((s, k) => {
        const l = lay(f, s), x = f.x + k * (colW(f) + gap), w = colW(f), sev = s.severity, col = sev ? SEVERITY_COLOUR[sev] : BRAND;
        f.doc.setFillColor('#ffffff'); f.doc.setDrawColor(LINE); f.doc.setLineWidth(0.6); f.doc.roundedRect(x, y, w, hh, 8, 8, 'FD');
        f.doc.setFillColor(col); f.doc.roundedRect(x, y, w, 5, 2.5, 2.5, 'F');
        let ty = y + 20;
        font(f.doc, 6.4, 'bold', MUTED); l.stage.forEach(ln => { f.doc.text(ln, x + 12, ty); ty += 8; });
        if (sev) pill(f.doc, x + 12, ty - 2, SEVERITY_SAID[sev], col, '#ffffff', 6);
        ty += 20;
        nameFont(f.doc, 11, INK); l.head.forEach(ln => { f.doc.text(ln, x + 12, ty); ty += 13; });
        ty += 6;
        font(f.doc, 8.8, 'normal', INK);
        const bulleted = (k: number) => { for (let j = k; j >= 0 && l.body[j].t !== ''; j--) if (l.body[j].dot) return true; return false; };
        l.body.forEach((ln, k) => {
          const inset = bulleted(k) ? 10 : 0;
          if (ln.dot) { f.doc.setFillColor(C.accent); f.doc.circle(x + 15, ty - 2.6, 1.4, 'F'); }
          if (ln.t) f.doc.text(ln.t, x + 12 + inset, ty);
          ty += 11.4;
        });
        const box = (label: string, lines: string[], fill: string, ink: string) => {
          ty += 8; const bh = 20 + lines.length * 10.8;
          f.doc.setFillColor(fill); f.doc.roundedRect(x + 8, ty - 8, w - 16, bh, 5, 5, 'F');
          font(f.doc, 6.3, 'bold', ink); f.doc.text(label, x + 14, ty + 2);
          font(f.doc, 8.5, 'normal', INK); lines.forEach((ln, j) => f.doc.text(ln, x + 14, ty + 13 + j * 10.8));
          ty += bh - 8;
        };
        if (l.meaning.length) box('WHAT IT MEANS', l.meaning, C.accentSoft, C.accent);
        if (l.open.length) box('STILL OPEN', l.open, '#f0ebfb', '#7c5cd6');
      });
    },
  };
}

/** KEY POINTS AS A PAGE OF THEIR OWN (a fixed page, like the poster): a navy band with the title large, the first point as a navy card — the
 *  headline — the rest as white cards with a numbered disc, spread to fill the page, and what is still open and assumed as two panels at the
 *  foot. Returns false — drawing nothing — when it will not all fit one page; the caller then pours the section as ordinary blocks. */
export function keyPointsPage(d: Doc, o: { kicker: string; title: string; sub: string; points: readonly string[]; panels: readonly ReportPanel[]; mark: string }, g: { w: number; h: number }, draw: boolean): boolean {
  const m = 42, cw = g.w - 2 * m, bottom = g.h - 46, hb = 128, GAP = 9;
  const frame: Frame = { doc: d, x: m, w: cw, top: m, bottom, density: 'comfortable', dry: false };
  const pan = o.panels.length ? panelsBlock(o.panels) : undefined;
  const panH = pan ? pan.height(frame) : 0;
  /* the largest type that lets every point and both panels sit on the one page */
  const SIZES = [11.5, 11, 10.5, 10];
  const lay = (sz: number) => { const cards = o.points.map(p => { const lines = wrap(d, p, cw - 84, sz); return { lines, need: Math.max(46, 20 + lines.length * (sz + 4.5)) }; }); return { cards, base: hb + 22 + cards.reduce((s, c) => s + c.need + GAP, 0) + (pan ? panH + 12 : 0) }; };
  const sz = SIZES.find(s => lay(s).base <= bottom);
  if (!sz) return false;
  const { cards, base } = lay(sz), LH = sz + 4.5;
  if (!draw) return true;
  d.setFillColor(C.ink); d.rect(0, 0, g.w, hb, 'F');
  d.setFillColor(C.action); d.triangle(g.w * 0.5, hb, g.w, hb - 56, g.w, hb, 'F');
  d.setFillColor(C.sky); d.circle(g.w - m - 58, 48, 5, 'F'); nameFont(d, 11, '#ffffff'); d.text(o.mark.split('').join(' '), g.w - m - 48, 52);
  font(d, 8.5, 'bold', C.highlight); d.text(o.kicker.toUpperCase(), m, 56);
  nameFont(d, 30, '#ffffff'); d.text(o.title, m, 92);
  font(d, 10, 'normal', '#dbe8f3'); d.text(o.sub, m, 112);
  const extra = cards.length ? Math.min(30, Math.max(0, (bottom - base) / (cards.length + 1))) : 0;
  let y = hb + 22;
  cards.forEach((c, n) => {
    const hh = c.need + extra, lead1 = n === 0;
    d.setDrawColor(LINE); d.setLineWidth(0.6); d.setFillColor(lead1 ? C.ink : '#ffffff'); d.roundedRect(m, y, cw, hh, 8, 8, lead1 ? 'F' : 'FD');
    d.setFillColor(lead1 ? C.target : C.accent); d.circle(m + 30, y + hh / 2, 16, 'F');
    nameFont(d, 15, '#ffffff'); d.text(String(n + 1), m + 30, y + hh / 2 + 5.4, { align: 'center' });
    font(d, sz, 'normal', lead1 ? '#ffffff' : INK);
    c.lines.forEach((l, k) => d.text(l, m + 58, y + (hh - c.lines.length * LH) / 2 + sz + 0.8 + k * LH));
    y += hh + GAP;
  });
  if (pan) pan.draw(frame, y + 3);
  return true;
}
