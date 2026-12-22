/* A WORKBOOK ATTACHED TO A CONVERSATION (docs/WORKBOOKS.md) — read on this device in a background worker (never uploaded, never sent to
 * the model), noted on the conversation, put in the register with where it came from, the file kept for the person's other devices,
 * and acknowledged once in chat. The analysis remains available on request.
 *
 * One place for it (20 November, docs/CONNECTED-LUNA.md X4): AI Mode's attach control and Connect to Microsoft (screens/AiModeScreen)
 * and the workbook exam (colleague/exam/workbook) both read a file through here, so the exam attaches a workbook exactly as a person
 * does — the same reader, the same register, the same first look. */
import { getStudy, patchStudy } from '../db';
import { workbookReceipt } from './workbookReceipt';
import { immediateFromWorkbook } from './immediateAttach';
import { columnChoice, columnQuestion, type LineMoney } from '../lib/immediate/lossReport';
import { makerAskFor, lineMoney as lineMoneyOf } from './makerRateFlow';
import { uid } from '../lib/ids';
import { noteWorkbook, withWorkbookRead } from '../capabilities/workbook';
import { workbooks, workbookId, type Progress } from '../lib/workbook/client';
import type { CapCtx, ColleagueWorkbook } from '../capabilities/types';
import { registerFile } from '../capabilities/data';
import { keepWorkbookFile } from '../lib/workbook/carry';
import { liveEntries, readNotebooks } from './notebook';
import { getWorkspace } from '../db/workspaces';
import { activeClientNow } from '../lib/activeClient';
import { WHO, appendAction, appendTurn, factsOfConversation, turnsOfConversation } from './conversation';
import type { FileOrigin } from '../lib/data/sources';
import type { WorkbookProfile } from '../lib/workbook/read';
import { readXlsx } from '../lib/xlsxRead';
import { fromBlob, zipIndex } from '../lib/workbook/zip';
import { csvRows, downtimeTable } from '../capabilities/intel/pareto';
import { keepImport } from '../capabilities/intel/caps';

export interface Attached { id: string; name: string; status: ColleagueWorkbook['status']; said: string; sourceId?: string }
type Opts = { origin?: FileOrigin; lineId?: string; projectId?: string; /** The customer it is for, when the person was asked. */ client?: string; conversationOnly?: boolean; onProgress?: (p: Progress) => void };
/** A workbook read into the conversation, its first look not said yet. */
interface Read extends Attached { description?: string; conversationOnly?: boolean; p: WorkbookProfile; lineId?: string; client?: string; localOnly: boolean }

/** Read `file` into conversation `c.conversationId` and acknowledge the file when ready. Throws if the workbook cannot be read. */
export async function attachWorkbook(c: CapCtx & { conversationId: string }, file: File, o: Opts = {}): Promise<Attached> {
  const r = await readInto(c, file, o);
  await prepareLook(c, r);
  if (o.origin) await speakReady(c, [r]);
  else await sayReceipt(c.conversationId, [r], undefined, c.now);
  return strip(r);
}

/** SEVERAL WORKBOOKS AT ONCE (20 November, docs/CONNECTED-LUNA.md — a manager has a file a month): every one read first, then their
 *  analyses prepared in the order of their OWN dates (the earliest date on each one's largest sheet; the name when none is dated) —
 *  so each can be compared with the one before (lib/workbook/sinceLast), like with like. One that cannot be read is said and
 *  the rest go on. `onFile` says which is being read. */
export async function attachWorkbooks(c: CapCtx & { conversationId: string }, files: readonly (File | { file: File; origin?: FileOrigin })[], o: Opts & { onFile?: (i: number, of: number, name: string) => void } = {}): Promise<{ read: Attached[]; failed: { name: string; why: string }[] }> {
  const read: Read[] = [], failed: { name: string; why: string }[] = [];
  /* each with where it came from when it came from SharePoint or OneDrive (Connect to Microsoft's ticks) */
  const given = files.map(x => (x instanceof File ? { file: x } : x));
  for (const [i, { file: f, origin }] of given.entries()) {
    o.onFile?.(i, given.length, f.name);
    try { read.push(await readInto(c, f, { ...o, ...(origin ? { origin } : {}) })); } catch (e) { failed.push({ name: f.name, why: e instanceof Error ? e.message : String(e) }); }
  }
  const ordered = inDateOrder(read);
  for (const r of ordered) await prepareLook(c, r);
  if (given.length === 1 && ordered.length === 1 && (o.origin || given[0].origin)) await speakReady(c, ordered, failed);
  else await sayReceipt(c.conversationId, ordered, failed, c.now);
  return { read: ordered.map(strip), failed };
}

export async function sayReceipt(conversationId: string, files: readonly (Parameters<typeof workbookReceipt>[0][number] & {id:string})[], failed?: Parameters<typeof workbookReceipt>[1], started?: number): Promise<void> {
  await appendTurn(patchStudy, conversationId, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: workbookReceipt(files, failed), byCode: true, workbookReceipt: true,
    ...(started !== undefined && !failed?.length && files.length && files.every(f=>f.status==='ready')
      ? {uploadReceipt:{started,fileIds:files.map(f=>f.id)}} : {}) });
}

/** The shared line money. A line's own packs a minute wins over a saved snapshot. */
async function lineMoney(lineId?: string): Promise<LineMoney | undefined> {
  if (!lineId) return undefined;
  const line = await getWorkspace(lineId);
  if (!line) return undefined;
  const money = lineMoneyOf(line);
  if (money.crew == null && money.wagePerHour == null && money.packsPerMin == null && money.marginPerPack == null && money.scrapPerPack == null && money.rateBasis == null) return undefined;
  return money;
}

/** A maker card, including when no line is on the turn. Nothing is written here. */
function makerCard(input: Parameters<typeof makerAskFor>[0], lineId: string | undefined, fileId: string, customer?: string) {
  const named = customer?.trim();
  return makerAskFor(input, lineId, fileId, undefined, named ? { customer: named } : undefined);
}

// Match complete answers only. A question about a column must never select it.
function spokenColumn(text: string, ask: MappingCard) {
  if (text.trim().endsWith('?')) return undefined;
  const normal = (s: string) => s.toLowerCase().replace(/[“”"'’]/g, '').replace(/[.,!?]+$/g, '').trim().replace(/\s+/g, ' ');
  const reply = normal(text).replace(/^(?:please )?(?:use |its |it is |go with )/, '').replace(/,? please$/, '').trim();
  const named = ask.options.filter(option => normal(option.column) === reply);
  if (named.length === 1) return named[0];
  const ordinal = /^(?:the )?(first|second|third|1st|2nd|3rd)(?: one| column| option)?$/.exec(reply);
  if (ordinal) {
    const position: Record<string, number> = { first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2 };
    return ask.options[position[ordinal[1]]];
  }
  return undefined;
}

/** Resolve the answer against the question actually in the conversation. */
export async function speakColumn(c: CapCtx & { conversationId: string }, text: string, onReply?: (words: string) => void, current?: ReturnType<typeof turnsOfConversation>): Promise<boolean> {
  if (/^choose the columns again\.?$/i.test(text.trim())) return forgetColumnsAgain(c, onReply);
  const choice = columnChoice(text);
  let turns = current;
  if (!turns) {
    const study = await getStudy(c.conversationId);
    if (!study) return false;
    turns = turnsOfConversation(factsOfConversation(study));
  }
  const replies = [...turns].reverse().filter(t => t.kind === 'reply' && !t.struck);
  const latest = replies[0];
  const ask = choice ? replies.map(t => t.mappingAsk).find(a =>
    a && a.roleLabel === choice.roleLabel && a.options.some(o => o.column === choice.column && o.sheet === choice.sheet))
    : latest?.mappingAsk;
  if (!ask) return false;
  const yes = /^(?:yes|yes please|that.s right|correct)[.!]?$/i.test(text.trim());
  const selected = choice ?? (yes && ask.options.length === 1 && !latest.makerRateAsk ? ask.options[0] : spokenColumn(text, ask));
  if (!selected) {
    const declined = ask.options.length === 1 && /^(?:no|no thanks|no thank you)[.!]?$/i.test(text.trim());
    if (latest.makerRateAsk || (!declined && !/^(?:neither(?: of (?:those|them))?|skip (?:it|that|this)|i don.t know)[.!]?$/i.test(text.trim()))) return false;
    const words = 'Okay. I’ll leave ' + ask.roleLabel + ' out of this calculation.';
    await appendTurn(patchStudy, c.conversationId, { id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: words, byCode: true, workbookReceipt: true });
    onReply?.(words);
    return true;
  }
  const profile = await workbooks().profile(ask.fileId);
  const line = await lineMoney(ask.lineId);
  const report = await immediateFromWorkbook(ask.fileId, profile, {
    ...(line ? { line } : {}),
    ...(ask.customer ? { customer: ask.customer } : {}),
    force: { role: ask.role, column: selected.column, sheet: selected.sheet },
  });
  const held = { fileId: ask.fileId, ...(ask.lineId ? { lineId: ask.lineId } : {}), ...(ask.customer ? { customer: ask.customer } : {}) };
  const makerRateAsk = await makerCard(report.input, ask.lineId, ask.fileId, ask.customer);
  await appendTurn(patchStudy, c.conversationId, {
    id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: report.text, byCode: true, workbookReceipt: true,
    ...(report.suggestions.length ? { suggestions: report.suggestions } : {}),
    ...(report.mapping ? { mappingAsk: { ...report.mapping, ...held } } : {}),
    ...(report.usedMemory ? { columnMemory: held } : {}),
    ...(makerRateAsk ? { makerRateAsk } : {}),
  });
  onReply?.(report.text);
  return true;
}

/** Clear the saved column map for the file just read, and say the report without it. */
async function forgetColumnsAgain(c: CapCtx & { conversationId: string }, onReply?: (words: string) => void): Promise<boolean> {
  const study = await getStudy(c.conversationId);
  if (!study) return false;
  const held = [...turnsOfConversation(factsOfConversation(study))].reverse().find(t => t.columnMemory)?.columnMemory;
  if (!held) return false;
  const profile = await workbooks().profile(held.fileId);
  const line = await lineMoney(held.lineId);
  const report = await immediateFromWorkbook(held.fileId, profile, {
    ...(line ? { line } : {}),
    ...(held.customer ? { customer: held.customer } : {}),
    forget: true,
  });
  const makerRateAsk = await makerCard(report.input, held.lineId, held.fileId, held.customer);
  await appendTurn(patchStudy, c.conversationId, {
    id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: report.text, byCode: true, workbookReceipt: true,
    ...(report.suggestions.length ? { suggestions: report.suggestions } : {}),
    ...(report.mapping ? { mappingAsk: { ...report.mapping, fileId: held.fileId, ...(held.lineId ? { lineId: held.lineId } : {}), ...(held.customer ? { customer: held.customer } : {}) } } : {}),
    ...(makerRateAsk ? { makerRateAsk } : {}),
  });
  onReply?.(report.text);
  return true;
}

type MappingCard = { role: string; roleLabel: string; fileId: string; lineId?: string; customer?: string; options: { column: string; sheet: string }[] };
type MemoryCard = { fileId: string; lineId?: string; customer?: string };
type ReadyPiece = {
  text: string;
  suggestions?: string[];
  mappingAsk?: MappingCard;
  columnMemory?: MemoryCard;
  makerRateAsk?: Awaited<ReturnType<typeof makerAskFor>>;
};

/** A later file would lose its column card, its saved map, or its maker-rate card on one shared turn. */
function asksCollide(pieces: readonly ReadyPiece[]): boolean {
  let map = false, memory = false, maker = false;
  for (const p of pieces) {
    if (p.mappingAsk && map) return true;
    if (p.columnMemory && memory) return true;
    if (p.makerRateAsk && maker) return true;
    if (p.mappingAsk) map = true;
    if (p.columnMemory) memory = true;
    if (p.makerRateAsk) maker = true;
  }
  return false;
}

/** The first chat line after a workbook is read: the coded loss report, or the receipt when nothing can be added up.
 *  One file, or several with nothing to ask, stays one turn. When a later file has its own column, map or maker-rate
 *  card, each file is its own turn so that file’s “I am not sure which column” words have that file’s chips. */
export async function speakReady(c: CapCtx & { conversationId: string }, files: readonly { id: string; name: string; status: Read['status']; localOnly?: boolean; lineId?: string; client?: string }[], failed: readonly { name: string; why: string }[] = []): Promise<string> {
  const parts: string[] = [];
  const pieces: ReadyPiece[] = [];
  let suggestions: string[] | undefined;
  let mappingAsk: MappingCard | undefined;
  let columnMemory: MemoryCard | undefined;
  let makerRateAsk: ReadyPiece['makerRateAsk'];
  let any = false;
  for (const f of files) {
    try {
      const profile = await workbooks().profile(f.id);
      const line = await lineMoney(f.lineId);
      const named = f.client?.trim();
      const fromLine = !named && f.lineId ? (await getWorkspace(f.lineId))?.clientName?.trim() : '';
      const customer = named || fromLine || undefined;
      const report = await immediateFromWorkbook(f.id, profile, { ...(line ? { line } : {}), ...(customer ? { customer } : {}) });
      const held = { fileId: f.id, ...(f.lineId ? { lineId: f.lineId } : {}), ...(customer ? { customer } : {}) };
      let fileMaker: ReadyPiece['makerRateAsk'];
      const ask = await makerCard(report.input, f.lineId, f.id, customer);
      if (ask) { fileMaker = ask; if (!makerRateAsk) makerRateAsk = ask; }
      const piece: ReadyPiece = { text: '' };
      if (fileMaker) piece.makerRateAsk = fileMaker;
      if (report.analysable || report.mapping) {
        any = true;
        const device = f.localOnly ? `${f.name} is ready on this device.` : '';
        const text = [device, report.text].filter(Boolean).join('\n');
        parts.push(text);
        piece.text = text;
        piece.suggestions = report.suggestions;
        if (!suggestions?.length) suggestions = report.suggestions;
        if (report.mapping) {
          piece.mappingAsk = { ...report.mapping, ...held };
          if (!mappingAsk) mappingAsk = piece.mappingAsk;
        }
        if (report.usedMemory) {
          piece.columnMemory = held;
          if (!columnMemory) columnMemory = held;
        }
      } else {
        parts.push(report.text);
        piece.text = report.text;
      }
      pieces.push(piece);
    } catch (e) {
      const text = `${f.name} could not be added up. ${e instanceof Error ? e.message : ''}`.trim();
      parts.push(text);
      pieces.push({ text });
    }
  }
  for (const fail of failed) {
    const text = `Couldn’t open ${fail.name}. ${fail.why}`;
    parts.push(text);
    pieces.push({ text });
  }
  if (asksCollide(pieces)) {
    for (const p of pieces) {
      await appendTurn(patchStudy, c.conversationId, {
        id: uid(), at: Date.now(), who: WHO, kind: 'reply', text: p.text, byCode: true, workbookReceipt: true,
        ...(p.suggestions?.length ? { suggestions: p.suggestions } : {}),
        ...(p.mappingAsk ? { mappingAsk: p.mappingAsk } : {}),
        ...(p.columnMemory ? { columnMemory: p.columnMemory } : {}),
        ...(p.makerRateAsk ? { makerRateAsk: p.makerRateAsk } : {}),
      });
    }
    const last = pieces[pieces.length - 1];
    return last.mappingAsk ? columnQuestion(last.mappingAsk) : last.text;
  }
  const text = any ? parts.join('\n\n') : [workbookReceipt(files, failed), parts.join(' ')].filter(Boolean).join(' ');
  await appendTurn(patchStudy, c.conversationId, {
    id: uid(), at: Date.now(), who: WHO, kind: 'reply', text, byCode: true, workbookReceipt: true,
    ...(suggestions?.length ? { suggestions } : {}),
    ...(mappingAsk ? { mappingAsk } : {}),
    ...(columnMemory ? { columnMemory } : {}),
    ...(makerRateAsk ? { makerRateAsk } : {}),
  });
  return mappingAsk ? columnQuestion(mappingAsk) : text;
}

const strip = (r: Read): Attached => ({ id: r.id, name: r.name, status: r.status, said: r.said, ...(r.sourceId ? { sourceId: r.sourceId } : {}) });
/** The earliest date a workbook's largest sheet holds — what it is "of". */
export function earliestOf(p: WorkbookProfile): number | undefined {
  const lead = [...p.sheets].filter(x => x.read).sort((a, b) => b.rows - a.rows)[0];
  const ds = (lead?.columns ?? []).filter(cl => cl.type === 'date' && typeof cl.min === 'number').map(cl => cl.min as number);
  return ds.length ? Math.min(...ds) : undefined;
}
/** Oldest first by their own dates; those with none after, by name. */
export function inDateOrder<T extends { name: string; p: WorkbookProfile }>(rs: readonly T[]): T[] {
  return [...rs].sort((a, b) => {
    const da = earliestOf(a.p), db = earliestOf(b.p);
    if (da !== undefined && db !== undefined && da !== db) return da - db;
    if (da !== undefined && db === undefined) return -1;
    if (da === undefined && db !== undefined) return 1;
    return a.name.localeCompare(b.name, 'en-GB', { numeric: true });
  });
}

/** Read on the device, noted, registered, kept for the other devices and its reading said as a step — the first look comes after. */
async function readInto(c: CapCtx & { conversationId: string }, file: File, o: Opts): Promise<Read> {
  const id = workbookId(file);
  return withWorkbookRead(id, () => readLocked(c, file, o, id));
}

async function readLocked(c: CapCtx & { conversationId: string }, file: File, o: Opts, id: string): Promise<Read> {
  const cid = c.conversationId;
  const base: ColleagueWorkbook = { ...(o.conversationOnly ? { conversationOnly: true } : {}), id, name: file.name, bytes: file.size, at: Date.now(), status: 'reading' };
  await noteWorkbook(c, base);
  try {
    const p = await workbooks().read(id, file.name, file, prog => o.onProgress?.(prog));
    const sheets = p.sheets.map(x => ({ name: x.name, state: x.state, rows: x.rows, columns: x.columns.length }));
    /* the receipt: every sheet when there are a few; a workbook of thirty names its largest and counts the rest (12 November — the
       receipt of a 30-sheet workbook filled the screen and said nothing) */
    const big = [...sheets].sort((a, b) => b.rows - a.rows).slice(0, 3);
    const held = sheets.length <= 4 ? sheets.map(x => `${x.name} ${x.rows.toLocaleString('en-GB')} rows`).join(', ') : `${sheets.length} sheets — the largest ${big.map(x => `${x.name} ${x.rows.toLocaleString('en-GB')} rows`).join(', ')}, and ${sheets.length - big.length} more`;
    /* THE FILE KEPT FOR THE PERSON'S OTHER DEVICES (16 November — Rowland: "upload on laptop must be viable to phone user and other
       way round"): with its record in the register, by the rules every photo and document travels by (lib/workbook/carry) */
    const whereSaid = (kept: 'kept' | 'too-big' | undefined): string => kept === 'kept' ? 'It is kept for your other devices too — ask about it here or on your phone.'
      : kept === 'too-big' ? `At ${(file.size / 1e6).toFixed(0)} MB it is over the cloud's 50 MB, so it stays on this device; ask about it here.`
      : 'It stays on this device; ask about it.';
    const readSaid = `Read “${file.name}” on this device in ${p.seconds.toLocaleString('en-GB')} s: ${held}${p.status === 'partial' ? ' — only PART of it was read' : ''}.`;
    await noteWorkbook(c, { ...base, status: p.status, sheets, seconds: p.seconds, ...(p.status === 'partial' ? { why: p.sheets.filter(x => x.why).map(x => `${x.name}: ${x.why}`).join(' ') } : {}) });
    /* THE REGISTER (docs/CONVERSATIONAL-DATA.md): the file kept as a record of its own — its identity, its original name, what it holds —
       so it can be named, described and asked for by name in any later conversation; its cells stay on this device */
    /* The workbook is already read. A register failure must not mark that read failed or throw the attach away. */
    let src: Awaited<ReturnType<typeof registerFile>>;
    let unregistered = '';
    try {
      src = o.conversationOnly ? undefined : await registerFile(c, { ...(o.origin ? { origin: o.origin } : {}), ...(o.client ? { client: o.client } : {}), fileId: id, fileName: file.name, kind: 'workbook', bytes: file.size, status: p.status, sheets: p.sheets.filter(x => x.read).map(x => ({ name: x.name, rows: x.rows, columns: x.columns.map(cl => ({ name: cl.name, type: cl.type })) })), notRead: p.notRead.map(x => x.what), ...(o.lineId ? { lineId: o.lineId } : {}), ...(o.projectId ? { projectId: o.projectId } : {}) });
    } catch (e) {
      src = undefined;
      const detail = (e instanceof Error ? e.message : String(e)).trim().replace(/\s+/g, ' ').slice(0, 300);
      const sentence = detail ? (/[.!?]$/.test(detail) ? detail : `${detail}.`) : '';
      const led = sentence ? sentence.charAt(0).toUpperCase() + sentence.slice(1) : '';
      unregistered = led ? ` It isn’t in the register. ${led}` : ' It isn’t in the register.';
    }
    const kept = src ? await keepWorkbookFile(src.id, id, file).catch(() => undefined) : undefined;
    const said = `${readSaid} ${whereSaid(kept)}`;
    const named = src ? ` It is in the register as “${src.facts.name}” — name it as you like.` : unregistered;
    await appendAction(patchStudy, cid, { callId: uid(), name: 'workbook_read', title: 'Read a workbook', status: 'done', says: said + named, refs: [], at: Date.now() });
    return { description: src?.facts.description, conversationOnly: o.conversationOnly, id, name: file.name, status: p.status, said: said + named, p, localOnly: kept !== 'kept', client: o.client, ...(src ? { sourceId: src.id } : {}), ...(o.lineId ? { lineId: o.lineId } : {}) };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    await noteWorkbook(c, { ...base, status: 'failed', why });
    throw e instanceof Error ? e : new Error(why);
  }
}

/** Keep the analysis available for questions, comparisons and report packs. The chat receives one receipt. */
let lookAt = 0;
async function prepareLook(c: CapCtx & { conversationId: string }, r: Read): Promise<void> {
  try {
    const { workLook } = await import('../capabilities/look');
    const line = r.lineId ? await getWorkspace(r.lineId) : undefined;
    const client = r.conversationOnly ? '' : r.client || line?.clientName?.trim() || (await activeClientNow()).client;
    const nb = r.conversationOnly ? {} as Awaited<ReturnType<typeof readNotebooks>> : await readNotebooks(client).catch(() => ({} as Awaited<ReturnType<typeof readNotebooks>>));
    const told = [...liveEntries(nb.client), ...liveEntries(nb.own)].flatMap(e => [e.term, e.means]);
    lookAt = Math.max(Date.now(), lookAt + 1);
    await workLook({ ...c, now: lookAt }, { id: r.id, name: r.name, conversationOnly: r.conversationOnly }, r.p, { client, told });
  } catch (e) { console.warn('Workbook analysis could not be prepared', e); }
}

/** A DOWNTIME FILE (10 November, docs/AI-TOOL-INTELLIGENCE.md): a CSV or Excel sheet with a reason column and minutes or counts is read
 *  here, in code, and kept on the conversation as IMPORTED evidence — never written into the line's timed stops, never sent to a model
 *  to read. The conversation is made (`conversation()`) only when the file is such a table. `took: false` — not a downtime table. */
export { attachLossShift } from './lossPipeline';

export async function importDowntime(ctx: Omit<CapCtx, 'conversationId'>, conversation: () => Promise<string>, file: File, o: { lineId?: string; client?: string } = {}): Promise<{ took: false } | { took: true; ok: boolean; says: string }> {
  if (!/\.(csv|xlsx|xlsm|tsv|txt)$/i.test(file.name)) return { took: false };
  const excel = /\.xls[xm]$/i.test(file.name);
  if (excel) {
    // The complete workbook is already processed in a worker. The optional Pareto
    // shortcut uses a DOM and must fit its memory budget after decompression.
    const entries = await zipIndex(fromBlob(file));
    if (entries.reduce((bytes, entry) => bytes + entry.size, 0) > 8 * 1024 * 1024) return { took: false };
  }
  const sheets = excel ? readXlsx(await file.arrayBuffer()).map(x => x.rows) : [csvRows(await file.text())];
  const table = sheets.map(rows => downtimeTable(rows)).find(t => t && t.rows.length);
  if (!table) return { took: false };
  const cid = await conversation();
  const c = { ...ctx, conversationId: cid };
  const k = await keepImport(c, { name: file.name, ...(o.lineId ? { lineId: o.lineId } : {}), ...table });
  if (!k.ok) return { took: true, ok: false, says: k.why };
  /* ONE IDENTITY A FILE: an Excel file is in the register as its workbook (attachWorkbook); only a CSV or text table is registered here */
  if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) await registerFile(c, { ...(o.client ? { client: o.client } : {}), fileId: k.id, fileName: file.name, kind: 'table', bytes: file.size, status: 'ready', sheets: [{ name: file.name, rows: table.rows.length, columns: [{ name: 'reason', type: 'text' }, { name: 'minutes', type: 'number' }, { name: 'events', type: 'number' }, { name: 'line', type: 'text' }, { name: 'date', type: 'date' }] }], ...(o.lineId ? { lineId: o.lineId } : {}) });
  await appendAction(patchStudy, cid, { callId: uid(), name: 'import_table', title: 'Read a downtime file', status: 'done', says: k.says, refs: [], at: Date.now() });
  return { took: true, ok: true, says: k.says };
}
