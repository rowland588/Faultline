/* A Word file from the same sections, with fflate which is already in the app.
 * Tables are real Word tables. There is no script. */

import { strToU8, zipSync } from 'fflate';
import type { PhotoDocument } from './shape';

const xml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function para(text: string, style?: string): string {
  const pPr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : '';
  return `<w:p>${pPr}<w:r><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
}

function cell(text: string, header = false): string {
  const shd = header ? '<w:shd w:val="clear" w:color="auto" w:fill="F2F7FB"/>' : '';
  return `<w:tc><w:tcPr>${shd}</w:tcPr>${para(text)}</w:tc>`;
}

function table(columns: readonly string[], rows: readonly string[][]): string {
  const head = `<w:tr>${columns.map(c => cell(c, true)).join('')}</w:tr>`;
  const body = rows.map(row => `<w:tr>${columns.map((_, i) => cell(row[i] ?? '')).join('')}</w:tr>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>${head}${body}</w:tbl>`;
}

function documentXml(doc: PhotoDocument): string {
  const blocks = [para(doc.title, 'Title'), para('Each section says where it came from. A figure is only here when it was on the photo, in your words, or in an earlier document.')];
  for (const s of doc.sections) {
    blocks.push(para(s.heading, 'Heading1'));
    if (s.kind === 'list') for (const item of s.items) blocks.push(para(`• ${item}`));
    else if (s.kind === 'table') blocks.push(table(s.columns, s.rows));
    else blocks.push(para(s.text));
    if (s.kind !== 'prose') blocks.push(para(s.text));
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${blocks.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

const WORD_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;

export function photoDocx(doc: PhotoDocument): Uint8Array {
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(CONTENT_TYPES),
    '_rels/.rels': strToU8(RELS),
    'word/document.xml': strToU8(documentXml(doc)),
    'word/_rels/document.xml.rels': strToU8(WORD_RELS),
    'word/styles.xml': strToU8(STYLES),
  };
  return zipSync(files);
}

export function photoDocxBlob(doc: PhotoDocument): Blob {
  const bytes = photoDocx(doc);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return new Blob([copy], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/** The Word file of a saved photo document. A normal artifact has no board document behind it. */
export async function downloadBoardDocx(conversationId: string, artifactId: string, title: string): Promise<boolean> {
  const { documentByArtifact, loadPhotoSet } = await import('./store');
  const { deliverBlob } = await import('../../lib/savePdf');
  const doc = documentByArtifact(await loadPhotoSet(conversationId), artifactId);
  if (!doc) return false;
  await deliverBlob(photoDocxBlob(doc), `${title.replace(/[\\/:*?"<>|]/g, ' ')}.docx`, { keep: false });
  return true;
}
