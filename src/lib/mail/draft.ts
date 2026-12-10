/* WHAT “THIS” IS ON AN EMAIL (24 November 2026, docs/LUNA-MAIL.md) — the latest chart in the conversation, else the latest report.
 * A document saved in the last few minutes is the thing just made, and it is attached whole before the card is shown.
 * The body is those artifacts’ own words and figures, already in the app. Pure: no send, no AI. */
import { zipSync, strToU8 } from 'fflate';
import { chartNow, processSteps, seriesOf, type Chart, type ConvReport, type DataResult } from '../data/outputs';
import { chartSvg as drawChart } from '../data/chartSvg';
import { reportHtmlDocument } from '../data/reportHtml';
import type { PhotoImage } from '../data/reportPhotos';

export interface MailFile {
  name: string;
  contentType: string;
  bytes: string;
}

export interface MailThis {
  kind: 'chart' | 'report';
  id: string;
  title: string;
  /** The artifact’s own words — figures already worked by the app. */
  body: string;
  file?: MailFile;
  files?: MailFile[];
}

export interface MailOutputs { results: DataResult[]; charts: Chart[]; reports: ConvReport[] }

/** Decoded bytes below this are not a document. A real chart SVG and a real HTML file are far larger. */
export const MIN_ATTACHMENT_BYTES = 32;
const ATTACHMENT_CHARS = 2_000_000;
/** A report saved inside this window, and not older than the latest chart, is the document just made. */
const FRESH_MS = 3 * 60 * 1000;

export const EMPTY_DOCUMENT = 'The document has no content yet, so nothing was sent. Finish writing it, then ask to send it again.';
export const EMPTY_ATTACHMENT = 'The attachment is empty, so nothing was sent.';

const resultMap = (o: MailOutputs) => new Map(o.results.map(r => [r.id, r]));

const fileName = (title: string, ext: string): string => {
  const base = title.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 48) || 'attachment';
  return `${base}.${ext}`;
};

/** Base64 of raw bytes. The same bytes come back from decodeBytes. */
export function encodeBytes(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  if (typeof btoa === 'function') return btoa(bin);
  return Buffer.from(bytes).toString('base64');
}

/** The bytes a base64 attachment will carry, or null when the text is not that encoding. */
export function decodeBytes(b64: string): Uint8Array | null {
  if (typeof b64 !== 'string' || b64.length === 0 || b64.length > ATTACHMENT_CHARS || b64.length % 4 !== 0) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  try {
    const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('latin1');
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 255;
    if (encodeBytes(out) !== b64) return null;
    return out;
  } catch {
    return null;
  }
}

export function solidBytes(raw: Uint8Array): number {
  let n = 0;
  for (const b of raw) if (b !== 9 && b !== 10 && b !== 13 && b !== 32) n++;
  return n;
}

/** Null when every file decodes to a real document. The reason otherwise — nothing should be sent. */
export function filesSendable(files: readonly MailFile[]): string | null {
  if (!files.length) return EMPTY_ATTACHMENT;
  for (const f of files) {
    if (!f || typeof f.name !== 'string' || typeof f.bytes !== 'string') return EMPTY_ATTACHMENT;
    if (f.bytes.length > ATTACHMENT_CHARS) return `“${f.name}” is too large to attach, so nothing was sent.`;
    const raw = decodeBytes(f.bytes);
    if (!raw || solidBytes(raw) < MIN_ATTACHMENT_BYTES) return `“${f.name}” is empty, so nothing was sent.`;
  }
  return null;
}

export function attachmentSize(bytes: string): string {
  const n = decodeBytes(bytes)?.length ?? 0;
  if (n < 1024) return `${n} bytes`;
  const kb = n / 1024;
  return kb < 10 ? `${(Math.round(kb * 10) / 10).toFixed(1)} KB` : `${Math.round(kb)} KB`;
}

const b64 = (s: string): string => encodeBytes(new TextEncoder().encode(s));

function pack(primary: MailFile, extra: MailFile[]): { file: MailFile; files: MailFile[] } | { why: string } {
  if (filesSendable([primary])) return { why: filesSendable([primary]) ?? EMPTY_ATTACHMENT };
  const files = [primary, ...extra.filter(f => filesSendable([f]) === null)];
  return { file: primary, files };
}

function chartBody(c: Chart, results: ReadonlyMap<string, DataResult>): MailThis | { why: string } {
  const spec = chartNow(c);
  const s = seriesOf(spec, results);
  if ('why' in s) return { why: s.why };
  const unit = s.unit === '%' ? '%' : s.unit ? ` ${s.unit}` : '';
  const rows = s.labels.map((l, i) => `${l}: ${s.values[i] === null ? 'not recorded' : `${s.values[i]}${unit}`}`).join('\n');
  const finding = s.finding ? `${s.finding}\n\n` : '';
  const svg = drawChart(spec, s);
  const primary: MailFile = { name: fileName(spec.title, 'svg'), contentType: 'image/svg+xml', bytes: b64(svg) };
  const packed = pack(primary, []);
  if ('why' in packed) return packed;
  return {
    kind: 'chart', id: c.id, title: spec.title,
    body: `${spec.title}\n\n${finding}${rows}${s.notes.length ? `\n\n${s.notes.join(' ')}` : ''}`,
    ...packed,
  };
}

/** A heading alone is not a document. A section needs its words, a chart with a value, or a table. */
export function reportSendable(r: ConvReport, o: MailOutputs): boolean {
  const results = resultMap(o);
  const charts = new Map(o.charts.map(c => [c.id, c]));
  for (const s of r.sections) {
    if ((s.text ?? '').replace(/\s+/g, ' ').trim().length >= 12) return true;
    if (s.kind === 'process' && processSteps(s.text ?? '').length > 0) return true;
    if (s.kind === 'table' && s.resultId && results.has(s.resultId)) return true;
    if (s.kind === 'chart' && s.chartId) {
      const c = charts.get(s.chartId);
      if (!c) continue;
      const ser = seriesOf(chartNow(c), results);
      if (!('why' in ser) && ser.values.some(v => v !== null)) return true;
    }
  }
  return false;
}

function justSaved(report: ConvReport, chart: Chart | undefined, now: number | undefined): boolean {
  if (now === undefined) return false;
  const at = report.updated || report.at;
  if (!Number.isFinite(at) || now - at > FRESH_MS || at > now + 5_000) return false;
  if (chart && chart.at > at) return false;
  return true;
}

function companions(title: string, text: string): MailFile[] {
  const out: MailFile[] = [];
  const add = (ext: string, contentType: string, bytes: Uint8Array) => {
    const file: MailFile = { name: fileName(title, ext), contentType, bytes: encodeBytes(bytes) };
    if (filesSendable([file]) === null) out.push(file);
  };
  try { add('pdf', 'application/pdf', textPdf(title, text)); } catch { /* the HTML file still goes */ }
  try { add('docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', textDocx(title, text)); } catch { /* the HTML file still goes */ }
  return out;
}

function reportBody(r: ConvReport, o: MailOutputs, images?: ReadonlyMap<string, PhotoImage>): MailThis | { why: string } {
  if (!reportSendable(r, o)) return { why: EMPTY_DOCUMENT };
  const parts = r.sections.map(s => {
    const head = s.heading;
    const text = (s.text ?? '').trim();
    const flag = s.unbacked?.length ? `\n(Check this: ${s.unbacked.join(', ')} — not in its results.)` : '';
    return text ? `${head}\n${text}${flag}` : `${head}${flag}`;
  }).filter(Boolean);
  const plain = [`${r.title}`, ...parts].join('\n\n');
  const printed = new Date(r.updated || r.at || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const html = reportHtmlDocument({
    report: r,
    results: resultMap(o),
    charts: new Map(o.charts.map(c => [c.id, c])),
    printed,
    ...(images ? { images } : {}),
  });
  const primary: MailFile = { name: fileName(r.title, 'html'), contentType: 'text/html', bytes: b64(html) };
  const packed = pack(primary, companions(r.title, plain));
  if ('why' in packed) return packed;
  return { kind: 'report', id: r.id, title: r.title, body: plain, ...packed };
}

/** The thing “this” means: a named chart or report, else a document just saved, else the latest chart, else the latest report. */
export function thisOf(o: MailOutputs, want: { chartId?: string; reportId?: string; now?: number; /** The pictures of a report's photos, to go in its file (lib/data/reportPhotos). */ images?: ReadonlyMap<string, PhotoImage> } = {}): MailThis | { why: string } {
  const results = resultMap(o);
  if (want.chartId) {
    const c = o.charts.find(x => x.id === want.chartId);
    if (!c) return { why: `There is no chart ${want.chartId} in this conversation.` };
    return chartBody(c, results);
  }
  if (want.reportId) {
    const r = o.reports.find(x => x.id === want.reportId);
    if (!r) return { why: `There is no report ${want.reportId} in this conversation.` };
    return reportBody(r, o, want.images);
  }
  const chart = o.charts[o.charts.length - 1];
  const report = o.reports[o.reports.length - 1];
  if (report && justSaved(report, chart, want.now)) return reportBody(report, o, want.images);
  if (chart) return chartBody(chart, results);
  if (report) return reportBody(report, o, want.images);
  return { why: 'There is nothing in this conversation to send — make a chart or a report first.' };
}

/** The email as it will be sent: a covering line (no figures of its own) then the artifact. */
export function emailBody(artifact: MailThis, note?: string): string {
  const cover = (note ?? '').trim();
  const summary = artifact.kind === 'report' ? shortSummary(artifact.body) : artifact.body;
  return cover ? `${cover}\n\n${summary}` : summary;
}

/** The message carries a short summary. The file carries the document. */
function shortSummary(body: string): string {
  const clean = body.replace(/[ \t]+\n/g, '\n').trim();
  if (clean.length <= 600) return clean;
  const cut = clean.slice(0, 600).replace(/\s+\S*$/, '');
  return `${cut}…`;
}

export function emailSubject(artifact: MailThis, subject?: string): string {
  const s = (subject ?? '').trim();
  return s || artifact.title;
}

const keepAscii = (c: number): boolean => c === 9 || c === 10 || c === 13 || (c >= 32 && c <= 126);
const ascii = (s: string): string => [...s].map(ch => keepAscii(ch.charCodeAt(0)) ? ch : ' ').join('').replace(/[\\()]/g, ch => `\\${ch}`);

function wrapPdf(s: string): string[] {
  const words = ascii(s).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (line && line.length + 1 + w.length > 88) { lines.push(line); line = w; }
    else line = line ? `${line} ${w}` : w;
  }
  if (line) lines.push(line);
  return lines;
}

/** A PDF of the document’s own words, so the email can carry one beside the HTML. */
export function textPdf(title: string, body: string): Uint8Array {
  const lines = [...wrapPdf(title), '', ...wrapPdf(body)].slice(0, 240);
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += 40) pages.push(lines.slice(i, i + 40));
  if (!pages.length) pages.push([ascii(title) || 'Document']);
  const objects: string[] = [];
  const pageIds: number[] = [];
  const contentIds: number[] = [];
  let next = 4;
  for (let i = 0; i < pages.length; i++) { pageIds.push(next); contentIds.push(next + 1); next += 2; }
  const kids = pageIds.map(n => `${n} 0 R`).join(' ');
  objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`;
  objects[3] = '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';
  pages.forEach((page, i) => {
    const cmds = ['BT', '/F1 11 Tf', '72 740 Td', '14 TL'];
    for (const line of page) cmds.push(`(${line}) Tj`, 'T*');
    cmds.push('ET');
    const stream = cmds.join('\n');
    objects[contentIds[i]] = `${contentIds[i]} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
    objects[pageIds[i]] = `${pageIds[i]} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>\nendobj\n`;
  });
  const count = next - 1;
  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let n = 1; n <= count; n++) {
    offsets[n] = out.length;
    out += objects[n];
  }
  const xref = out.length;
  let table = `xref\n0 ${count + 1}\n0000000000 65535 f \n`;
  for (let n = 1; n <= count; n++) table += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  out += `${table}trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

const xmlChar = (c: number): boolean => c === 9 || c === 10 || c === 13 || (c >= 32 && c <= 0xd7ff) || (c >= 0xe000 && c <= 0xfffd);
const xml = (s: string): string => [...s].filter(ch => xmlChar(ch.codePointAt(0) ?? 0)).join('').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A Word file of the document’s own words. */
export function textDocx(title: string, body: string): Uint8Array {
  const para = (text: string, bold = false) => `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
  const paras = body.split(/\n\s*\n/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${para(title, true)}${paras.map(p => para(p)).join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>`;
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zipSync({
    '[Content_Types].xml': strToU8(types),
    '_rels/.rels': strToU8(rels),
    'word/document.xml': strToU8(document),
  });
}
