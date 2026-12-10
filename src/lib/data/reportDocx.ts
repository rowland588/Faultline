/* A REPORT AS A WORD FILE (10 December — "export as Word"): the report's own sections, in order — a heading and the words of each, a list as
 * bullets — and a section's photos as real pictures with their caption and what was read from them. Built with fflate, which the app
 * already carries (the same package a photo document uses); no script, no remote file. Pure: the pictures are handed in. */
import { strToU8, zipSync } from 'fflate';
import { FIGURE_SOURCE_WORD, SEVERITY_SAID, type ConvReport, type ReportCalc } from './outputs';
import type { PhotoImage } from './reportPhotos';

const xml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EMU = 9525;            /* one pixel at 96 dpi */
const MAX_W = 15 * 360000;   /* 15 cm, in EMU: inside an A4 page's margins */
const MAX_H = 9 * 360000;

const run = (text: string, bold = false, grey = false): string => `<w:r><w:rPr>${bold ? '<w:b/>' : ''}${grey ? '<w:color w:val="526174"/>' : ''}</w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
const para = (text: string, style?: string): string => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${run(text)}</w:p>`;

function picture(n: number, rid: string, img: PhotoImage, name: string): string {
  const k = Math.min(1, MAX_W / (img.width * EMU), MAX_H / (img.height * EMU));
  const cx = Math.round(img.width * EMU * k); const cy = Math.round(img.height * EMU * k);
  return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="${xml(name)}" descr="${xml(name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${xml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

const bytesOf = (dataUrl: string): Uint8Array => {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;

/** The Word file's bytes: the same report, the same pictures. */
export function reportDocx(report: ConvReport, images: ReadonlyMap<string, PhotoImage>, printed: string): Uint8Array {
  const blocks: string[] = [para(report.title, 'Title')];
  blocks.push(`<w:p>${run(`Made ${printed}`, false, true)}</w:p>`);
  if (report.sourceNote) blocks.push(`<w:p>${run(report.sourceNote, false, true)}</w:p>`);
  const media: Record<string, Uint8Array> = {};
  const rels: string[] = [`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`];
  let n = 0;
  for (const s of report.sections) {
    blocks.push(para(s.heading, 'Heading1'));
    /* a section's extras (lib/data/outputs ReportSectionExtras): plainer than the paper, the same facts */
    const src = (c: ReportCalc['source'] | 'convention') => (c === 'convention' ? 'Convention' : FIGURE_SOURCE_WORD[c]);
    if (s.stage || s.severity) blocks.push(`<w:p>${run([s.stage, s.severity ? 'Severity: ' + SEVERITY_SAID[s.severity] : ''].filter(Boolean).join(' · '), true, true)}</w:p>`);
    const extras = () => {
      if (s.meaning) blocks.push(`<w:p>${run('What it means: ', true)}${run(s.meaning)}</w:p>`);
      if (s.open) blocks.push(`<w:p>${run('Still open: ', true)}${run(s.open)}</w:p>`);
      for (const p of s.panels ?? []) { blocks.push(`<w:p>${run(p.label + ':', true)}</w:p>`); for (const it of p.items) blocks.push(para('• ' + it)); }
      for (const c of s.calcs ?? []) {
        blocks.push(`<w:p>${run(c.result + ' ' + c.unit + ' — ' + c.label + ' ', true)}${run('[' + src(c.source) + ']', false, true)}</w:p>`);
        blocks.push(`<w:p>${run(c.worked + '  (' + c.formula + ')', false, true)}</w:p>`);
        if (!s.tiles) blocks.push(`<w:p>${run(c.inputs.map(x => x.said + ' [' + src(x.source) + ']' + (x.from ? ' ' + x.from : '')).join(' · ') + (c.note ? ' ' + c.note : ''), false, true)}</w:p>`);
      }
      (s.actions ?? []).forEach((a, k) => blocks.push(para(`${k + 1}. ${a.text}${a.stage ? ' (' + a.stage + ')' : ''} — owner: ${a.owner?.trim() || 'to assign'}, by: ${a.due?.trim() || 'to assign'}`)));
    };
    if (s.photos?.length && report.look) for (const line of (s.text ?? '').split('\n')) { if (line.trim()) blocks.push(para(line.trim().replace(/^[-*•]\s+/, '• '))); }
    if (s.photos?.length) extras();
    if (s.photos?.length) {
      s.photos.forEach((p, i) => {
        const img = images.get(p.blobKey);
        const time = new Date(p.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        if (img) {
          n += 1; const rid = `rId${n + 1}`; const file = `photo${n}.jpg`;
          media['word/media/' + file] = bytesOf(img.dataUrl);
          rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${file}"/>`);
          blocks.push(picture(n, rid, img, `Photo ${i + 1}`));
        } else blocks.push(`<w:p>${run('The picture is not on this device.', false, true)}</w:p>`);
        blocks.push(`<w:p>${run(`Photo ${p.n ?? i + 1}${p.enlarged ? ', enlarged' : ''} · ${time}${p.caption ? ' — ' + p.caption : ''}`, true)}</w:p>`);
        if (p.read) blocks.push(`<w:p>${run('Read from it: ' + p.read, false, true)}</w:p>`);
      });
      continue;
    }
    for (const line of (s.text ?? '').split('\n')) {
      const item = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line);
      if (item) blocks.push(para('• ' + item[1]));
      else if (line.trim()) blocks.push(para(line.trim()));
    }
    extras();
  }
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${blocks.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zipSync({
    '[Content_Types].xml': strToU8(CONTENT_TYPES),
    '_rels/.rels': strToU8(RELS),
    'word/document.xml': strToU8(document),
    'word/_rels/document.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`),
    'word/styles.xml': strToU8(STYLES),
    ...media,
  });
}

export function reportDocxBlob(report: ConvReport, images: ReadonlyMap<string, PhotoImage>, printed: string): Blob {
  const bytes = reportDocx(report, images, printed);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
