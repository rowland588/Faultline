/* OLD EXCEL, READ ON THE DEVICE (6 December 2026). .xls (BIFF8) and .xlsb are not the zip of XML the workbook reader walks.
 * SheetJS Community Edition 0.20.3 turns them into an .xlsx the same reader already understands. The reader runs in the workbook
 * worker, so this library stays out of the first app bundle. Apache-2.0. 0.20.3 is past the prototype-pollution fix (0.19.3, CVE-2023-30533)
 * and the regular-expression fix (0.20.2, CVE-2024-22363). The copy on npm stops at 0.18.5, which still has both, so this pins the
 * SheetJS CDN tarball.
 *
 * A factory export named .xls is often an HTML table or a CSV. Those are sniffed and read as tables, not sent to the BIFF reader. */
import * as XLSX from 'xlsx';
import { ZipError } from './zip';
import { parseTabular, tabularToXlsx } from './csv';

export type LegacyKind = 'biff' | 'xlsb' | 'html' | 'csv';

const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

export function isOle(head: Uint8Array): boolean {
  return OLE.every((b, i) => head[i] === b);
}

function textHead(head: Uint8Array): string {
  if (head.length >= 2 && head[0] === 0xff && head[1] === 0xfe) return new TextDecoder('utf-16le').decode(head);
  const start = head.length >= 3 && head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0;
  return new TextDecoder().decode(head.subarray(start)).replace(/^\uFEFF/, '');
}

function looksHtml(head: Uint8Array): boolean {
  const t = textHead(head).trimStart().slice(0, 800).toLowerCase();
  return t.startsWith('<') && (t.includes('<table') || t.includes('<html') || t.includes('urn:schemas-microsoft-com:office'));
}

function looksDelimited(head: Uint8Array): boolean {
  if (head.includes(0)) return false;
  const line = textHead(head).split(/\r?\n/).find(l => l.trim()) ?? '';
  if (!line || line.length > 2000 || /<[^>]+>/.test(line)) return false;
  return line.split(/[,;\t]/).length >= 2;
}

/** What an attached .xls or .xlsb actually is. Null when the ordinary xlsx reader should take it. */
export function classifyLegacy(name: string, head: Uint8Array, isZip: boolean): LegacyKind | null {
  if (isOle(head)) return 'biff';
  if (isZip && /\.xlsb$/i.test(name)) return 'xlsb';
  if (/\.xlsb?$/i.test(name) && looksHtml(head)) return 'html';
  if (/\.xlsb?$/i.test(name) && !isZip && looksDelimited(head)) return 'csv';
  return null;
}

function decodeText(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  return new TextDecoder().decode(bytes).replace(/^\uFEFF/, '');
}

function decodeEntities(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every HTML table, in order. Cell text only — a layout tag is not a figure. */
export function htmlTables(html: string): string[][][] {
  const tables = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)];
  return tables.map(table => {
    const rows = [...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    return rows.map(row => [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell => decodeEntities(cell[1]))).filter(r => r.some(c => c));
  }).filter(t => t.length);
}

function sheetJsToXlsx(bytes: Uint8Array): Uint8Array {
  let book;
  try {
    book = XLSX.read(bytes, { type: 'array', cellDates: false });
  } catch (e) {
    throw new ZipError(`This workbook could not be read. ${e instanceof Error ? e.message : ''}`.trim());
  }
  if (!book.SheetNames.length) throw new ZipError('This workbook has no sheets.');
  const out = XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true });
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

function tablesToXlsx(tables: string[][][]): Uint8Array {
  if (tables.length === 1) return tabularToXlsx(tables[0], 'Data');
  /* More than one table: SheetJS writes the workbook the reader already walks. */
  return sheetJsTables(tables);
}

function sheetJsTables(tables: string[][][]): Uint8Array {
  const book = XLSX.utils.book_new();
  tables.forEach((rows, i) => {
    const name = (`Table ${i + 1}`).slice(0, 31);
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  });
  const out = XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true });
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

/** The file as .xlsx bytes when it is an old workbook or a table wearing an .xls name. Null when it is already the reader's own format. */
export async function asModernWorkbook(src: { size: number; read(start: number, end: number): Promise<Uint8Array> }, name: string, head: Uint8Array, isZip: boolean): Promise<Uint8Array | null> {
  const kind = classifyLegacy(name, head, isZip);
  if (!kind) return null;
  const all = await src.read(0, src.size);
  if (kind === 'csv') return tabularToXlsx(parseTabular(decodeText(all)).rows, 'Data');
  if (kind === 'html') {
    const tables = htmlTables(decodeText(all));
    if (!tables.length) throw new ZipError('This .xls is an HTML page with no table.');
    return tablesToXlsx(tables);
  }
  return sheetJsToXlsx(all);
}
