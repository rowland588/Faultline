/* THE REPORT KIT'S LOOK FOR WORKED FIGURES, SEVERITY, ACTIONS AND DRAWINGS (lib/data/outputs ReportSectionExtras) — the blocks the paper
 * (lib/data/reportFiles reportPdf) pours them as. Each block measures itself at the page's width (lib/report/blocks), so the flow engine
 * places it and nothing runs over a page. Used by any report that carries these fields; the trusted investigation report
 * (lib/data/investigation/toReport) is the first. Browser only through jsPDF; the drawing itself is pure. */
import type { jsPDF } from 'jspdf';
import type { Block, Frame } from '../report/flow';
import { SIZE, font, lead, text, wrap } from '../report/blocks';
import { INK, INK2, LINE, MUTED, WARN, BRAND, ACCENT } from '../reportKit';
import { C, SEVERITY_COLOUR, SEVERITY_SOFT } from './investigation/drawings';
import { FIGURE_SOURCE_WORD, SEVERITY_SAID, type ReportAction, type ReportCalc, type ReportCover, type ReportSection } from './outputs';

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

/** A section's head as a card: the severity's colour down its side, the stage above the heading, the severity in a pill. */
export function cardHead(s: Pick<ReportSection, 'heading' | 'severity' | 'stage'>): Block {
  const sev = s.severity;
  const lines = (f: Frame) => wrap(f.doc, s.heading, f.w - 30 - (sev ? pillW(f.doc, SEVERITY_SAID[sev]) + 10 : 0), 12.5, 'bold');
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
      font(f.doc, 12.5, 'bold', INK);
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
export function calcTiles(calcs: readonly ReportCalc[]): Block[] {
  const rowsOf: ReportCalc[][] = [];
  for (let i = 0; i < calcs.length; i += 3) rowsOf.push(calcs.slice(i, i + 3));
  return rowsOf.map((row, r) => {
    const H = 92;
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
          font(f.doc, 19, 'bold', hero ? '#ffffff' : INK); f.doc.text(c.result, x + 10, y + 38);
          const rw = f.doc.getTextWidth(c.result);
          font(f.doc, 8, 'normal', hero ? C.highlight : INK2);
          const unit = wrap(f.doc, c.unit, w - 24 - rw, 8)[0] ?? '';
          f.doc.text(unit, x + 14 + rw, y + 38);
          font(f.doc, 8, 'normal', hero ? '#dbe8f3' : INK2);
          wrap(f.doc, c.label, w - 20, 8).slice(0, 2).forEach((l, k) => f.doc.text(l, x + 10, y + 52 + k * 10));
          font(f.doc, 6.3, 'normal', hero ? C.highlight : MUTED);
          wrap(f.doc, c.worked, w - 20, 6.3).slice(0, 2).forEach((l, k) => f.doc.text(l, x + 10, y + 77 + k * 7.5));
        });
        f.doc.setLineWidth(0.5);
      },
    };
  });
}

/** Every figure worked in full: the result and what it is on the left; the working, the formula and each input with its source on the right. */
export function calcRow(c: ReportCalc): Block {
  const L = 132;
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
  const h = (f: Frame) => { const p = parts(f); return Math.max(30 + p.label.length * 9.5 + 10, 10 + p.worked.length * 9.5 + (p.formula.length + p.inputs.length + p.note.length) * 9 + 6); };
  return {
    height: f => h(f) + 5, after: () => 5,
    draw: (f, y) => {
      const p = parts(f), hh = h(f), est = c.source === 'estimated';
      f.doc.setFillColor(est ? C.amberSoft : '#ffffff'); f.doc.setDrawColor(est ? C.amber : LINE); f.doc.setLineWidth(0.6);
      f.doc.roundedRect(f.x, y, f.w, hh, 5, 5, 'FD');
      if (est) { f.doc.setFillColor(C.amber); f.doc.roundedRect(f.x, y, 3.5, hh, 1.7, 1.7, 'F'); }
      font(f.doc, 12.5, 'bold', INK); f.doc.text(c.result, f.x + 10, y + 17);
      const rw = f.doc.getTextWidth(c.result);
      font(f.doc, 7.6, 'normal', INK2); f.doc.text(wrap(f.doc, c.unit, L - 16 - rw, 7.6)[0] ?? '', f.x + 13 + rw, y + 17);
      font(f.doc, 7.6, 'normal', INK2); p.label.forEach((l, i) => f.doc.text(l, f.x + 10, y + 29 + i * 9.5));
      pill(f.doc, f.x + 10, y + 30 + p.label.length * 9.5, sourceSaid(c.source), est ? C.amber : C.accentSoft, est ? '#ffffff' : sourceColour(c.source), 5.6);
      let top = y + 13; const x = f.x + L;
      f.doc.setFont('courier', 'bold'); f.doc.setFontSize(7.6); f.doc.setTextColor(INK);
      p.worked.forEach(l => { f.doc.text(l, x, top); top += 9.5; });
      font(f.doc, 7.4, 'normal', MUTED); p.formula.forEach(l => { f.doc.text(l, x, top); top += 9; });
      font(f.doc, 7.4, 'normal', INK2); p.inputs.forEach(l => { f.doc.text(l, x, top); top += 9; });
      font(f.doc, 7.4, 'normal', MUTED); p.note.forEach(l => { f.doc.text(l, x, top); top += 9; });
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
export function photoGrid(photos: readonly { img?: { dataUrl: string; width: number; height: number }; said: string; read?: string }[], columns: 1 | 2): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < photos.length; i += columns) {
    const row = photos.slice(i, i + columns);
    const colW = (f: Frame) => (f.w - (columns - 1) * 10) / columns;
    const fit = (f: Frame, p: (typeof row)[number]) => { if (!p.img) return { w: 0, h: 36 }; const k = Math.min(colW(f) / p.img.width, (columns === 1 ? 420 : 300) / p.img.height); return { w: p.img.width * k, h: p.img.height * k }; };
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
  return said.split(/\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const item = /^(?:[-*•]|(\d+)[.)])\s+(.+)$/.exec(l);
    return item ? text({ text: item[2], size: SIZE.body, indent: 14, bullet: item[1] ? item[1] + '.' : '•', after: 4 }) : text({ text: l, size: SIZE.body, after: 7 });
  });
}

/** The cover of a report with a look: LUNA's dawn-navy band over the top of the page, its globe drawn in, the title large, then the
 *  flow walked. Drawn from the page's own edge (the band is full width), so it is the first thing on the first page. */
export function coverBlock(o: { title: string; cover: ReportCover; mark: string; printed: string; art?: { dataUrl: string; width: number; height: number }; strip?: { dataUrl: string; width: number; height: number }; page: { w: number; top: number } }): Block {
  const BAND = 340;
  return {
    height: () => BAND + 150, after: () => 0,
    draw: (f, y) => {
      const d = f.doc, top = y - o.page.top;
      d.setFillColor(C.ink); d.rect(0, top, o.page.w, BAND, 'F');
      d.setFillColor(C.action); d.triangle(0, top + BAND, o.page.w, top + BAND * 0.35, o.page.w, top + BAND, 'F');
      if (o.art) { try { d.addImage(o.art.dataUrl, 'PNG', 0, top, o.page.w, BAND, undefined, 'FAST'); } catch { /* the band still prints */ } }
      d.setFillColor(C.sky); d.circle(f.x + 6, top + 44, 6, 'F');
      font(d, 11, 'bold', '#ffffff'); d.text(o.mark.split('').join(' '), f.x + 18, top + 48);
      font(d, 8.5, 'bold', C.highlight); d.text(o.cover.kicker.split('').join(' ').replace(/ {3}/g, '  '), f.x, top + 200);
      font(d, 28, 'bold', '#ffffff');
      const t = wrap(d, o.title, f.w - 40, 28, 'bold').slice(0, 3); font(d, 28, 'bold', '#ffffff');
      t.forEach((l, i) => d.text(l, f.x, top + 232 + i * 32));
      let x = f.x; const py = top + 232 + t.length * 32 - 6;
      for (const m of o.cover.meta) { font(d, 8.5, 'normal', '#ffffff'); const w = d.getTextWidth(m) + 16; d.setDrawColor('#5d7ba3'); d.setLineWidth(0.6); d.roundedRect(x, py, w, 16, 8, 8, 'S'); d.text(m, x + 8, py + 11); x += w + 6; }
      font(d, SIZE.label, 'bold', ACCENT); d.text('THE FLOW WALKED', f.x, top + BAND + 30);
      if (o.strip) { const k = f.w / o.strip.width; try { d.addImage(o.strip.dataUrl, 'PNG', f.x, top + BAND + 38, f.w, o.strip.height * k, undefined, 'FAST'); } catch { /* the words still print */ } }
      font(d, 8, 'normal', MUTED); d.text('Printed ' + o.printed + '.', f.x, top + BAND + 140);
    },
  };
}
