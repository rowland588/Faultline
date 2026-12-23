import { editableProcess, leanReading } from './leanReading';
import { comparisonTable } from './guideFigures';
import { comparisonProfile, comparisonScale } from './comparisonProfile';
import { coverArt } from './investigation/drawings';
/* A REPORT AS A WORD FILE (10 December — "export as Word"): the report's own sections, in order — a heading and the words of each, a list as
 * bullets — and a section's photos as real pictures with their caption and what was read from them. Built with fflate, which the app
 * already carries (the same package a photo document uses); no script, no remote file. Pure: the pictures are handed in. */
import { strToU8, zipSync } from 'fflate';
import { FIGURE_SOURCE_WORD, SEVERITY_SAID, type ConvReport, type ReportCalc, type ReportSection, type ReportSeverity } from './outputs';
import { C, SEVERITY_COLOUR, SEVERITY_SOFT } from './investigation/drawings';
import type { PhotoImage } from './reportPhotos';

const xml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EMU = 9525;            /* one pixel at 96 dpi */
const MAX_W = 15 * 360000;   /* 15 cm, in EMU: inside an A4 page's margins */
const MAX_H = 9 * 360000;

const run = (text: string, bold = false, grey = false): string => `<w:r><w:rPr>${bold ? '<w:b/>' : ''}${grey ? '<w:color w:val="526174"/>' : ''}</w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
const para = (text: string, style?: string): string => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${run(text)}</w:p>`;

function picture(n: number, rid: string, cx: number, cy: number, name: string): string {
  return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="${xml(name)}" descr="${xml(name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${xml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

const bytesOf = (dataUrl: string): Uint8Array => {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:color w:val="13294B"/><w:sz w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;

/* A REPORT WITH A LOOK, AS WORD (the trusted investigation report): the paper's own design in Word's terms — a navy cover with the key numbers as
   tiles, headings as cards with the severity's colour down the side, tables with the ink header and zebra rows, callouts, two-up photos, the
   flow and chain drawings as pictures when the caller has made them. Every colour is the kit's (lib/data/investigation/drawings C). */
const hex = (c: string): string => c.replace('#', '').toUpperCase();
const K = { ink: hex(C.ink), action: hex(C.action), accent: hex(C.accent), accentSoft: hex(C.accentSoft), highlight: hex(C.highlight), canvas: hex(C.canvas), sky: hex(C.sky), soft: hex(C.soft), line: hex(C.line), target: 'E8590C', amber: 'F59E0B', amberSoft: 'FEF3C7', grey: '526174', purple: '7C5CD6', purpleSoft: 'F0EBFB', white: 'FFFFFF' };
const W = 9638;   /* the text's width in twentieths of a point: A4 less its margins */
interface Fmt { bold?: boolean; colour?: string; size?: number; font?: string; caps?: boolean; italic?: boolean }
const runF = (text: string, f: Fmt = {}): string => '<w:r><w:rPr>' + (f.font ? '<w:rFonts w:ascii="' + f.font + '" w:hAnsi="' + f.font + '"/>' : '') + (f.bold ? '<w:b/>' : '') + (f.italic ? '<w:i/>' : '') + (f.caps ? '<w:caps/>' : '') + (f.colour ? '<w:color w:val="' + f.colour + '"/>' : '') + (f.size ? '<w:sz w:val="' + f.size + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xml(text) + '</w:t></w:r>';
interface Pf { fill?: string; left?: string; before?: number; after?: number; indent?: number; hanging?: number; jc?: 'center' | 'right'; keepNext?: boolean; pageBreak?: boolean; style?: string; box?: string }
const paraF = (runs: string, p: Pf = {}): string => '<w:p><w:pPr>' + (p.style ? '<w:pStyle w:val="' + p.style + '"/>' : '') + (p.keepNext ? '<w:keepNext/>' : '') + (p.pageBreak ? '<w:pageBreakBefore/>' : '')
  + (p.left || p.box ? '<w:pBdr>' + (p.box ? ['top', 'left', 'bottom', 'right'].map(s => '<w:' + s + ' w:val="single" w:sz="4" w:space="4" w:color="' + p.box + '"/>').join('') : '<w:left w:val="single" w:sz="36" w:space="8" w:color="' + p.left + '"/>') + '</w:pBdr>' : '')
  + (p.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + p.fill + '"/>' : '') + '<w:spacing w:before="' + (p.before ?? 0) + '" w:after="' + (p.after ?? 100) + '"/>'
  + (p.indent !== undefined || p.hanging ? '<w:ind w:left="' + (p.indent ?? 0) + '"' + (p.hanging ? ' w:hanging="' + p.hanging + '"' : '') + '/>' : '') + (p.jc ? '<w:jc w:val="' + p.jc + '"/>' : '') + '</w:pPr>' + runs + '</w:p>';
interface Cell { w: number; xml: string; fill?: string; box?: string; top?: string }
const cellF = (c: Cell): string => '<w:tc><w:tcPr><w:tcW w:w="' + c.w + '" w:type="dxa"/>' + (c.box || c.top ? '<w:tcBorders>' + (c.top ? '<w:top w:val="single" w:sz="24" w:color="' + c.top + '"/>' : '') + (c.box ? ['top', 'left', 'bottom', 'right'].filter(s => !(s === 'top' && c.top)).map(s => '<w:' + s + ' w:val="single" w:sz="4" w:color="' + c.box + '"/>').join('') : '') + '</w:tcBorders>' : '') + (c.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + c.fill + '"/>' : '') + '<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tcMar></w:tcPr>' + (c.xml || '<w:p/>') + '</w:tc>';
const tableF = (widths: number[], rows: { cells: Cell[]; header?: boolean }[]): string => '<w:tbl><w:tblPr><w:tblW w:w="' + widths.reduce((a, b) => a + b, 0) + '" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellSpacing w:w="0" w:type="dxa"/></w:tblPr><w:tblGrid>' + widths.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>'
  + rows.map(r => '<w:tr><w:trPr><w:cantSplit/>' + (r.header ? '<w:tblHeader/>' : '') + '</w:trPr>' + r.cells.map(cellF).join('') + '</w:tr>').join('') + '</w:tbl>' + paraF('', { after: 120 });
const SOURCE_COLOUR: Record<string, string> = { Measured: K.accent, ESTIMATE: 'B45309', 'Stated on the walk': K.grey, Convention: K.grey };
const sevHex = (s?: ReportSeverity): string => (s ? hex(SEVERITY_COLOUR[s]) : K.action);
const gap = (): string => paraF('', { after: 60 });

function pipeTable(said: string): { headings: string[]; rows: string[][] } | undefined {
  const lines = said.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 3 || !lines.every(l => l.startsWith('|') && l.endsWith('|'))) return undefined;
  const cut = (l: string) => l.slice(1, -1).split('|').map(c => c.trim());
  if (!cut(lines[1]).every(c => /^:?-{2,}:?$/.test(c))) return undefined;
  return { headings: cut(lines[0]), rows: lines.slice(2).map(cut) };
}
/** Editable zero-based data bars. All lanes in a row use the same physical width. */
function wordBar(width: number, ratio: number): string {
  const filled = Math.round(width * ratio);
  const spans = [[filled, K.accent], [width - filled, K.soft]].filter(([w]) => Number(w) > 0);
  return '<w:tbl><w:tblPr><w:tblW w:w="' + width + '" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' +
    spans.map(([w]) => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid><w:tr><w:trPr><w:trHeight w:val="55" w:hRule="exact"/></w:trPr>' +
    spans.map(([w, colour]) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/><w:shd w:fill="' + colour + '"/></w:tcPr><w:p/></w:tc>').join('') +
    '</w:tr></w:tbl><w:p><w:pPr><w:spacing w:after="0" w:line="15" w:lineRule="exact"/></w:pPr></w:p>';
}
function comparisonCardsWord(table: { headings: string[]; rows: string[][] }): string {
  const w = Math.floor(W / (table.headings.length - 1));
  const scale = comparisonScale(table);
  const legend = scale ? paraF(runF(scale, {size: 17, colour: K.grey}), {after: 60, keepNext: true}) : '';
  return legend + table.rows.map(row => {
    const profile = comparisonProfile(table.headings, row, table.rows);
    const cells = row.slice(1).map((value, i) => {
      const ratio = profile?.[i + 1];
      return {w, fill: K.canvas, xml: paraF(runF(table.headings[i + 1], {bold: true, colour: K.grey, size: 16}), {after: 40}) +
        paraF(runF(value, {colour: K.ink, size: ratio != null ? 28 : 19}), {after: 40}) +
        (ratio != null ? wordBar(w - 260, ratio) : '')};
    });
    return paraF(runF(row[0], {bold: true, colour: K.ink, size: 21}), {left: K.accent, before: 80, after: 50, keepNext: true}) +
      tableF(cells.map(c => c.w), [{cells}]);
  }).join('');
}
function themedTable(table: { headings: string[]; rows: string[][] }): string {
  const weight = table.headings.map((h, c) => Math.min(40, Math.max(12, h.length, ...table.rows.map(r => (SOURCE_COLOUR[r[c]] ? 14 : (r[c] ?? '').length)))));
  const sum = weight.reduce((a, b) => a + b, 0), widths = weight.map(w => Math.round((w / sum) * W));
  const cells = (row: string[], head: boolean, zebra: boolean): Cell[] => table.headings.map((_, k) => {
    const v = row[k] ?? '', src = !head && SOURCE_COLOUR[v];
    return { w: widths[k], fill: head ? K.ink : zebra ? K.canvas : undefined, xml: paraF(runF(v, { bold: head || k === 0 || !!src, colour: head ? K.white : src || K.ink, size: 18, caps: !!src && v === 'ESTIMATE' }), { after: 0 }) };
  });
  return tableF(widths, [{ cells: cells(table.headings, true, false), header: true }, ...table.rows.map((r, n) => ({ cells: cells(r, false, n % 2 === 1) }))]);
}
function tiles(calcs: readonly ReportCalc[], src: (s: ReportCalc['source'] | 'convention') => string): string {
  const per = Math.min(3, calcs.length), w = Math.floor(W / per), out: string[] = [];
  for (let i = 0; i < calcs.length; i += per) {
    const row = calcs.slice(i, i + per);
    out.push(tableF(Array(per).fill(w), [{ cells: Array.from({ length: per }, (_, k): Cell => {
      const c = row[k]; if (!c) return { w, xml: '' };
      const hero = i + k === 0, est = c.source === 'estimated', ink = hero ? K.white : K.ink, tag = SOURCE_COLOUR[src(c.source)] ?? K.grey;
      return { w, fill: hero ? K.ink : est ? K.amberSoft : K.white, box: hero ? K.ink : est ? K.amber : K.line, top: est ? K.amber : hero ? K.sky : K.action,
        xml: paraF(runF(src(c.source), { bold: true, size: 14, caps: true, colour: hero ? K.highlight : tag }), { after: 20 }) + paraF(runF(c.result, { bold: true, size: 44, colour: ink, font: 'Arial' }) + runF(' ' + c.unit, { size: 18, colour: hero ? K.highlight : K.grey }), { after: 20 }) + paraF(runF(c.label, { size: 18, colour: ink }), { after: 20 }) + paraF(runF(c.worked, { size: 14, colour: hero ? 'C7D6E6' : K.grey }), { after: 0 }) };
    }) }]));
  }
  return out.join('');
}

/** The Word file's bytes: the same report, the same pictures. `drawings` holds the report's own drawings (the flow, the chain, the strip) already
 *  as pictures, keyed by their SVG — the browser makes them; without them a drawing is simply left out of the Word file. */
export function reportDocx(report: ConvReport, images: ReadonlyMap<string, PhotoImage>, printed: string, drawings: ReadonlyMap<string, PhotoImage> = new Map()): Uint8Array {
  const look = report.look === 'investigation';
  const blocks: string[] = [];
  const media: Record<string, Uint8Array> = {};
  const rels: string[] = [`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`, `<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>`];
  let n = 0;
  const src = (c: ReportCalc['source'] | 'convention') => (c === 'convention' ? 'Convention' : FIGURE_SOURCE_WORD[c]);
  /** A picture as a paragraph, no bigger than maxW × maxH EMU. */
  const pic = (img: PhotoImage, name: string, maxW: number, maxH: number, after = 100, fillFrame = false): string => {
    n += 1; const rid = 'rId' + (n + 2), ext = img.dataUrl.startsWith('data:image/png') ? 'png' : 'jpg', file = 'photo' + n + '.' + ext;
    media['word/media/' + file] = bytesOf(img.dataUrl);
    rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${file}"/>`);
    const k = Math.min(fillFrame ? Infinity : 1, maxW / (img.width * EMU), maxH / (img.height * EMU)), cx = Math.round(img.width * EMU * k), cy = Math.round(img.height * EMU * k);
    return picture(n, rid, cx, cy, name).replace('<w:p>', '<w:p><w:pPr><w:spacing w:before="0" w:after="' + after + '"/></w:pPr>');
  };
  if (look) {
    const artwork = drawings.get(coverArt());
    if (artwork) {
      // Anchor to page one, behind the editable cover paragraphs, at the A4 page dimensions.
      const plate = pic(artwork, 'Luna cover artwork', 7560000, 10692000, 0, true);
      blocks.push(plate.replace(/<wp:inline[^>]*>/, '<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>').replace('<wp:docPr', '<wp:wrapNone/><wp:docPr').replace('</wp:inline>', '</wp:anchor>'));
    }
    const c = report.cover;
    const navy = (runs: string, o: Pf = {}) => paraF(runs, { fill: artwork ? undefined : K.ink, indent: 200, after: 0, ...o });
    blocks.push(navy(runF('LUNA', { bold: true, colour: K.highlight, size: 20 }), { before: 0, after: artwork ? 1680 : 900 }));
    if (c) blocks.push(navy(runF(c.kicker, { bold: true, colour: K.highlight, size: 18, caps: true }), { after: 120 }));
    blocks.push(navy(runF(report.title, { bold: true, colour: K.white, size: 62, font: 'Arial' }), { after: 200 }));
    if (c?.meta.length) blocks.push(navy(runF(c.meta.join('   ·   '), { colour: 'DBE8F3', size: 20 }), { after: 700 }));
    blocks.push(gap());
    if (c?.drawing) { const d = drawings.get(c.drawing.svg); if (d) { blocks.push(paraF(runF('The flow walked', { bold: true, colour: artwork ? K.highlight : K.accent, size: 16, caps: true }), { before: 200, after: 60 })); blocks.push(pic(d, 'The flow', MAX_W, 3 * 360000)); } }
    if (c?.figures?.length) { blocks.push(paraF(runF('The key numbers', { bold: true, colour: artwork ? K.highlight : K.accent, size: 16, caps: true }), { before: 160, after: 80, keepNext: true })); blocks.push(tiles(c.figures, src)); }
    const target = report.sections.find(section => section.stage === 'Primary target');
    if (target) blocks.push(paraF(runF('Primary target', {bold: true, colour: K.highlight, caps: true, size: 16}) + runF('   ' + target.heading, {bold: true, colour: K.white, size: 23}), {fill: K.ink, indent: 160, before: 100, after: 120}));
    if (report.sourceNote) blocks.push(paraF(runF('How to read this report  ', { bold: true, colour: K.accent, size: 16, caps: true }) + runF(report.sourceNote, { size: 18, colour: K.ink }), { fill: K.canvas, box: K.line, indent: 120, before: 120, after: 120 }));
    blocks.push(paraF(runF('Printed ' + printed, { colour: artwork ? 'D7E8EB' : K.grey, size: 16 }), { jc: 'right' }));
  } else {
    blocks.push(para(report.title, 'Title'));
    const edition = report.sections.some(s => editableProcess(report,s)) ? 'Version ' + report.version + ' · ' : '';
    blocks.push(`<w:p>${run(edition + `Made ${printed}`, false, true)}</w:p>`);
    if (report.sourceNote) blocks.push(`<w:p>${run(report.sourceNote, false, true)}</w:p>`);
  }
  const photosOf = (s: ReportSection): void => {
    const cols = look ? (s.photoColumns ?? 2) : 1, usable = look ? Math.floor(W / cols) : W;
    const one = (p: NonNullable<ReportSection['photos']>[number], i: number): string => {
      const img = images.get(p.blobKey), time = new Date(p.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const said = `Photo ${p.n ?? i + 1}${p.enlarged ? ', enlarged' : ''} · ${time}${p.caption ? ' — ' + p.caption : ''}`;
      if (!look) return (img ? pic(img, 'Photo ' + (i + 1), MAX_W, MAX_H) : `<w:p>${run('The picture is not on this device.', false, true)}</w:p>`) + `<w:p>${run(said, true)}</w:p>` + (p.read ? `<w:p>${run('Read from it: ' + p.read, false, true)}</w:p>` : '');
      const cw = (usable - 280) * 635;   /* the cell's inner width, in EMU */
      return (img ? pic(img, 'Photo ' + (i + 1), cw, cols === 3 ? 1900000 : 2500000, 60) : paraF(runF('The picture is not on this device.', { colour: K.grey, size: 16 }))) + paraF(runF(said, { size: 15, colour: K.grey }), { after: 0 }) + (p.read ? paraF(runF('Read from it: ' + p.read, { size: 15, colour: K.grey }), { after: 0 }) : '');
    };
    const ps = s.photos ?? [];
    if (!look) { ps.forEach((p, i) => blocks.push(one(p, i))); return; }
    for (let i = 0; i < ps.length; i += cols) {
      const row = ps.slice(i, i + cols);
      blocks.push(tableF(Array(cols).fill(usable), [{ cells: Array.from({ length: cols }, (_, k): Cell => row[k] ? { w: usable, fill: K.canvas, xml: one(row[k], i + k) } : { w: usable, xml: '' }) }]));
    }
  };
  report.sections.forEach(s => {
    const sev = s.severity;
    if (look) blocks.push(paraF(runF(s.heading, { bold: true, colour: K.ink, size: 30 }), { fill: s.kind === 'finding' && sev ? hex(SEVERITY_SOFT[sev]) : K.canvas, left: sevHex(sev), indent: 160, before: 280, after: 100, keepNext: true, pageBreak: !!s.ownPage }));
    else if(leanReading(report,s))blocks.push(paraF(runF(s.heading,{bold:true,colour:K.ink,size:26}),{style:'Heading1',fill:K.canvas,left:K.accent,before:180,after:90,keepNext:true}));
    else blocks.push(para(s.heading, 'Heading1'));
    /* a section's extras (lib/data/outputs ReportSectionExtras): plainer than the paper, the same facts */
    if (s.stage || s.severity) {
      const said = [s.stage, s.severity ? 'Severity: ' + SEVERITY_SAID[s.severity] : ''].filter(Boolean).join(' · ');
      blocks.push(look ? paraF(runF(said, { bold: true, size: 15, caps: true, colour: sev ? sevHex(sev) : K.grey }), { indent: 160, after: 100 }) : `<w:p>${run(said, true, true)}</w:p>`);
    }
    const callout = (label: string, said: string, open = false) => blocks.push(look ? paraF(runF(label + '  ', { bold: true, size: 15, caps: true, colour: open ? K.purple : K.accent }) + runF(said, { size: 19, colour: K.ink }), { fill: open ? K.purpleSoft : K.accentSoft, indent: 160, before: 60, after: 120 }) : `<w:p>${run(label + ': ', true)}${run(said)}</w:p>`);
    const panels = () => {
      if (!s.panels?.length) return;
      if (!look) { for (const p of s.panels) { blocks.push(`<w:p>${run(p.label + ':', true)}</w:p>`); for (const it of p.items) blocks.push(para('• ' + it)); } return; }
      const w = Math.floor(W / s.panels.length);
      blocks.push(tableF(Array(s.panels.length).fill(w), [{ cells: s.panels.map((p): Cell => ({ w, fill: p.tone === 'open' ? K.purpleSoft : K.accentSoft, top: p.tone === 'open' ? K.purple : K.accent,
        xml: paraF(runF(p.label, { bold: true, size: 15, caps: true, colour: p.tone === 'open' ? K.purple : K.accent }), { after: 80 }) + p.items.map(it => paraF(runF('• ', { colour: p.tone === 'open' ? K.purple : K.accent, bold: true }) + runF(it, { size: 18 }), { indent: 200, hanging: 200, after: 60 })).join('') })) }]));
    };
    const calcs = () => {
      if (!s.calcs?.length) return;
      if (look && s.tiles) { blocks.push(tiles(s.calcs, src)); return; }
      for (const c of s.calcs) {
        if (!look) {
          blocks.push(`<w:p>${run(c.result + ' ' + c.unit + ' — ' + c.label + ' ', true)}${run('[' + src(c.source) + ']', false, true)}</w:p>`);
          blocks.push(`<w:p>${run(c.worked + '  (' + c.formula + ')', false, true)}</w:p>`);
          if (!s.tiles) blocks.push(`<w:p>${run(c.inputs.map(x => x.said + ' [' + src(x.source) + ']' + (x.from ? ' ' + x.from : '')).join(' · ') + (c.note ? ' ' + c.note : ''), false, true)}</w:p>`);
          continue;
        }
        const est = c.source === 'estimated', tag = SOURCE_COLOUR[src(c.source)] ?? K.grey;
        blocks.push(tableF([2900, W - 2900], [{ cells: [
          { w: 2900, fill: est ? K.amberSoft : K.canvas, top: est ? K.amber : K.action, xml: paraF(runF(c.result, { bold: true, size: 36, colour: K.ink }) + runF(' ' + c.unit, { size: 17, colour: K.grey }), { after: 20 }) + paraF(runF(c.label, { size: 17 }), { after: 20 }) + paraF(runF(src(c.source), { bold: true, size: 14, caps: true, colour: tag }), { after: 0 }) },
          { w: W - 2900, fill: est ? K.amberSoft : K.canvas, top: est ? K.amber : K.action, xml: paraF(runF(c.worked, { bold: true, size: 17, font: 'Consolas' }), { after: 20 }) + paraF(runF('(' + c.formula + ')', { size: 15, colour: K.grey }), { after: 20 }) + paraF(runF(c.inputs.map(x => x.said + ' [' + src(x.source) + ']' + (x.from ? ' ' + x.from : '')).join(' · ') + (c.note ? ' ' + c.note : ''), { size: 15, colour: K.grey }), { after: 0 }) },
        ] }]));
      }
    };
    const actions = () => {
      if (!s.actions?.length) return;
      if (!look) { s.actions.forEach((a, k) => blocks.push(para(`${k + 1}. ${a.text}${a.stage ? ' (' + a.stage + ')' : ''} — owner: ${a.owner?.trim() || 'to assign'}, by: ${a.due?.trim() || 'to assign'}`))); return; }
      const stageOf = (k: number): string => s.actions?.[k]?.stage ?? '';
      const ws = [520, W - 520 - 1900 - 1700, 1900, 1700], mk = (cells: string[], head: boolean, zebra: boolean, k: number): Cell[] => ws.map((w, j): Cell => {
        const blank = !head && j >= 2 && !cells[j].trim(), v = blank ? 'to assign' : cells[j];
        return { w, fill: head ? K.ink : zebra ? K.canvas : undefined, xml: paraF(runF(v, { bold: head || j === 0 || (j > 1 && !blank), size: 18, colour: head ? K.white : blank ? K.target : j === 0 ? K.target : K.ink }), { after: 0 }) + (!head && j === 1 && stageOf(k) ? paraF(runF(stageOf(k), { size: 14, caps: true, bold: true, colour: K.grey }), { after: 0 }) : '') };
      });
      blocks.push(tableF(ws, [{ cells: mk(['#', 'Action', 'Owner', 'By'], true, false, 0), header: true }, ...s.actions.map((a, k) => ({ cells: mk([String(k + 1), a.text, a.owner ?? '', a.due ?? ''], false, k % 2 === 1, k) }))]));
    };
    const drawing = () => { if (!s.drawing) return; const d = drawings.get(s.drawing.svg); if (d) blocks.push(pic(d, s.heading, MAX_W, 21 * 360000)); if (s.drawing.caption && look) blocks.push(paraF(runF(s.drawing.caption, { italic: true, size: 17, colour: K.grey }), { after: 120 })); };
    const words = () => {
      const said = s.text ?? '';
      const sequence = editableProcess(report,s);
      if (sequence) {
        // Native Word cells remain editable; the ordinal is layout, not a measured figure.
        // Each complete step is one row so a page break cannot separate its number from its wording.
        const numberWidth = 850, stepWidth = W - numberWidth;
        blocks.push(tableF([numberWidth,stepWidth],sequence.map((step,index)=>({cells:[
          {w:numberWidth,fill:K.accentSoft,box:K.line,xml:paraF(runF(String(index+1),{bold:true,colour:K.accent,size:24}),{jc:'center',after:0})},
          {w:stepWidth,fill:index%2?K.white:K.canvas,box:K.line,xml:paraF(runF(step,{colour:K.ink,size:22}),{after:0})},
        ]}))));
        return;
      }
      if (look && s.poster === 'points') {
        const items = said.split('\n').map(l => l.replace(/^\s*\d+[.)]\s+/, '').trim()).filter(Boolean);
        blocks.push(tableF([760, W - 760], items.map((it, k) => ({ cells: [{ w: 760, fill: k === 0 ? K.target : K.accent, xml: paraF(runF(String(k + 1), { bold: true, size: 30, colour: K.white }), { jc: 'center', after: 0 }) }, { w: W - 760, fill: k === 0 ? K.ink : k % 2 ? K.white : K.canvas, box: K.line, xml: paraF(runF(it, { size: 21, colour: k === 0 ? K.white : K.ink }), { after: 0 }) }] }))));
        return;
      }
      const table = look ? pipeTable(said) : comparisonTable(said);
      if (table) { blocks.push(table.headings[0] === 'Measure' && table.rows.every(r => r.every(c => c.length < 240)) ? comparisonCardsWord(table) : themedTable(table)); return; }
      const reading=leanReading(report,s);
      if(reading)blocks.push(paraF(runF(reading.first,{bold:true,colour:K.ink,size:23}),{after:80,keepNext:!!reading.detail}));
      for (const line of (reading?.detail??said).split('\n')) {
        const item = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line);
        if (!look) { if (item) blocks.push(para('• ' + item[1])); else if (line.trim()) blocks.push(para(line.trim())); continue; }
        if (item) blocks.push(paraF(runF('• ', { bold: true, colour: K.accent }) + runF(item[1], { size: 19 }), { indent: 360, hanging: 220, after: 40 }));
        else if (line.trim()) blocks.push(paraF(runF(line.trim().replace(/^[-*•]\s+/, '• '), { size: 20 }), { after: 100 }));
      }
    };
    if (!look) {
      if (s.photos?.length) { words(); calcs(); if (s.meaning) callout('What it means', s.meaning); if (s.open) callout('Still open', s.open, true); panels(); actions(); photosOf(s); return; }
      words(); if (s.meaning) callout('What it means', s.meaning); if (s.open) callout('Still open', s.open, true); panels(); calcs(); actions(); return;
    }
    if (s.tiles && !s.drawing) calcs();
    words();
    if (s.meaning) callout(pipeTable(s.text ?? '') ? 'What it says' : 'What it means', s.meaning);
    if (s.open) callout('Still open', s.open, true);
    panels();
    if (!s.tiles) calcs();
    drawing();
    if (s.tiles && s.drawing) calcs();
    if (s.band) callout(s.band.label, s.band.said);
    actions();
    if (s.photos?.length) photosOf(s);
  });
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${blocks.join('')}<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>${look && report.cover ? '<w:titlePg/>' : ''}</w:sectPr></w:body></w:document>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${runF(`${report.title} — made with Luna · printed ${printed} · page `, { colour: K.grey, size: 15 })}<w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:color w:val="${K.grey}"/><w:sz w:val="15"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`;
  return zipSync({
    '[Content_Types].xml': strToU8(CONTENT_TYPES),
    '_rels/.rels': strToU8(RELS),
    'word/document.xml': strToU8(document),
    'word/footer1.xml': strToU8(footer),
    'word/_rels/document.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`),
    'word/styles.xml': strToU8(look ? STYLES.replace(/Calibri/g, 'Arial') : STYLES),
    ...media,
  });
}

export function reportDocxBlob(report: ConvReport, images: ReadonlyMap<string, PhotoImage>, printed: string, drawings?: ReadonlyMap<string, PhotoImage>): Blob {
  const bytes = reportDocx(report, images, printed, drawings);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
