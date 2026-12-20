import { canReviewCustomers } from './ownerReview';
/* WORKBOOKS IN THE CONVERSATION (docs/WORKBOOKS.md). A workbook attached in AI Mode is read on this device (lib/workbook); these let the
 * colleague ask of it without the workbook ever going to the model:
 *   workbook_profile  what it contains and what is wrong with it — sheets, columns and their types, blanks, words in number columns,
 *                     formulas with no saved value, errors, repeated rows, a name written two ways, what could not be read
 *   query_workbook    a question as filters, groups and measures — worked by Faultline's code over every row, with the cells it came from
 *   workbook_rows     the source rows behind a finding, each cell with its reference
 * The model reasons and explains; every figure is the code's. The summary of each workbook is kept on the conversation; its cells are not. */
import { getStudy, patchStudy } from '../db';
import type { ToolStudy } from '../lib/study';
import { workbooks } from '../lib/workbook/client';
import { type Query, type QueryResult, type Filter, type Measure } from '../lib/workbook/query';
import { derivedAt, derivedSaid } from '../lib/workbook/derive';
import { blocksSaid, keptGroups } from '../lib/workbook/groups';
import { readCalcs, readDerive, readLookups, readParts, readHaving, readTop } from '../lib/workbook/question';
import type { WorkbookProfile, SheetProfile, ColumnProfile } from '../lib/workbook/read';
import { workbookPurpose } from '../lib/workbook/purpose';
import { WEEKDAYS } from '../lib/workbook/week';
import { anyone } from './access';
import { conversation } from './draftStore';
import { isConversation } from '../colleague/conversation';
import { customerOfChat, folderIdOf } from '../colleague/lunaFolder';
import { customerKey } from '../lib/customers';
import { sourceOf, type Source } from '../lib/data/sources';
import type { CapCtx, CapResult, Capability, Checked, ColleagueWorkbook } from './types';

const workbooksOf = (s: Pick<ToolStudy, 'facts'>): ColleagueWorkbook[] => { const w = (s.facts as { workbooks?: unknown }).workbooks; return Array.isArray(w) ? w as ColleagueWorkbook[] : []; };

/** The workbook's summary put on the conversation, or changed there (its status as it is read). */
export async function noteWorkbook(ctx: CapCtx, w: ColleagueWorkbook): Promise<void> {
  const c = await conversation(ctx);
  if (!c.ok) return;
  await patchStudy(c.s.id, s => workbookNotes(s,[w]));
}

function workbookNotes(s:ToolStudy, files:readonly ColleagueWorkbook[]) {
  const added = new Map(files.map(w => [w.id,w]));
  const workbooks = [...workbooksOf(s).filter(x => !added.has(x.id)), ...added.values()];
  return {facts:{...s.facts,ownerSource:undefined,workbooks} as ToolStudy['facts']};
}

// Keep the identity and scope that resolveId authorised. A weekly replacement
// may retire the original before the dashboard asks its questions again.
function sourceAccess(s: Source) {
  const f = s.facts;
  return JSON.stringify([s.id,s.lineId,s.projectId,f.fileId,f.kind,f.client,f.conversationId,
    f.folderId,f.projectId,f.status,f.origin]);
}

// Private to one update. Validate the same chat on each staged read and again
// inside the write transaction, including old dashboards embedded in the chat.
export function stageDashboardFiles(id:string, client:string, folderId:string|undefined, files:readonly ColleagueWorkbook[]) {
  const changed = 'Source access changed. Reopen the dashboard and try again.';
  const guards = new Map<string,(row: ToolStudy | undefined) => void>();
  const lineOwners = new Map<string,string>();
  const guardSource = (source:Source, lineClient:string) => {
    // Older registrations can inherit their customer from a factory line.
    if (!source.facts.client?.trim() && source.lineId && !lineOwners.has(source.lineId))
      lineOwners.set(source.lineId,lineClient);
    if (guards.has(source.id)) return;
    const expected = sourceAccess(source);
    guards.set(source.id, row => {
      const current = row && sourceOf(row);
      if (!current || sourceAccess(current) !== expected) throw new Error(changed);
    });
  };
  const attachments = new Map<string,ColleagueWorkbook['status']>();
  const guardAttachment = (file:ColleagueWorkbook) => {
    if (file.status !== 'ready' && file.status !== 'partial') throw new Error(changed);
    if (!attachments.has(file.id)) attachments.set(file.id,file.status);
  };
  const check = (chat:ToolStudy) => {
    const owner = customerOfChat(chat);
    if (!isConversation(chat) || chat.id !== id || folderIdOf(chat) !== folderId || (owner && customerKey(owner) !== customerKey(client)))
      throw new Error('Open the dashboard in its original conversation.');
  };
  return {id, client, folderId, files, check, guards, lineOwners, guardSource, guardAttachment, patch:(chat:ToolStudy) => {
    check(chat);
    const current = workbooksOf(chat);
    for (const [key,status] of attachments) {
      if (!current.some(w => w.id === key && w.status === status)) throw new Error(changed);
    }
    return workbookNotes(chat,files);
  }};
}
export type StagedDashboardFiles = ReturnType<typeof stageDashboardFiles>;
const activeReads = new Map<string, number>();
const checkingReads = new Set<string>();
const readLockName = (id: string) => 'luna-workbook-read:' + id;

/** Hold the file lock before publishing "reading", until the final status is durable. */
export async function withWorkbookRead<T>(id: string, read: () => Promise<T>): Promise<T> {
  activeReads.set(id, (activeReads.get(id) ?? 0) + 1);
  try {
    const locks = globalThis.navigator?.locks;
    return await (locks ? locks.request(readLockName(id), read) : read());
  } finally {
    const remaining = (activeReads.get(id) ?? 1) - 1;
    if (remaining) activeReads.set(id, remaining);
    else activeReads.delete(id);
  }
}

/** A closed tab releases its lock. Opening the same chat elsewhere must leave a live read alone. */
export async function settleWorkbooks(ctx: CapCtx, running: ReadonlySet<string>): Promise<void> {
  const c = await conversation(ctx);
  if (!c.ok) return;
  for (const candidate of workbooksOf(c.s)) {
    const { id, at } = candidate;
    if (candidate.status !== 'reading' || running.has(id) || activeReads.has(id)) continue;
    const key = JSON.stringify([c.s.id, id, at]);
    if (checkingReads.has(key)) continue;
    const interrupt = async () => {
      const latest = await getStudy(c.s.id);
      if (!latest || !workbooksOf(latest).some(w => w.id === id && w.at === at && w.status === 'reading')) return;
      await patchStudy(c.s.id, s => ({ facts: { ...s.facts, workbooks: workbooksOf(s).map(w =>
        w.id === id && w.at === at && w.status === 'reading' && !activeReads.has(id) && !running.has(id)
          ? { ...w, status: 'interrupted' as const, why: 'The read stopped when the page was left — attach the workbook again to read it.' }
          : w) } as ToolStudy['facts'] }));
    };
    const locks = globalThis.navigator?.locks;
    checkingReads.add(key);
    try {
      if (locks) await locks.request(readLockName(id), interrupt);
      else await interrupt();
    } finally {
      checkingReads.delete(key);
    }
  }
}

const n = (x: number): string => x.toLocaleString('en-GB', { maximumFractionDigits: 2 });
const plural = (k: number, w: string): string => `${n(k)} ${w}${k === 1 ? '' : 's'}`;

/** Which workbook: the one named (its id, or its register id), else the only one read in this conversation — never the newest of several. */
export async function pick(ctx: CapCtx, id?: string): Promise<{ ok: true; w: ColleagueWorkbook; p: WorkbookProfile; description?: string } | { ok: false; why: string }> {
  const c = await conversation(ctx);
  if (!c.ok) return { ok: false, why: c.why };
  const all = workbooksOf(c.s);
  const d = await import('./data');
  const requested = (id ?? await d.selectedOwnerSource(ctx))?.replace(/^file:/, '');
  const sources = await d.allSources();
  const named = requested ? sources.find(s => s.id === requested || s.facts.fileId === requested) : undefined;
  const want = named?.facts.fileId ?? requested;
  const usable = all.filter(x => x.status === 'ready' || x.status === 'partial');
  if (!want && usable.length > 1) return { ok: false, why: `This conversation has ${usable.length} workbooks — ${usable.map(x => `“${x.name}” [${x.id}]`).join(', ')}. Ask the person which, naming each; never pick one.` };
  let w = want ? all.find(x => x.id === want) : usable[0] ?? all[all.length - 1];
  const attachedId = w?.id;
  const source = w?.conversationOnly ? undefined : named ?? (attachedId ? sources.find(s => s.facts.fileId === attachedId) : undefined);
  if (source) {
    const standing = await d.standingNow(source, ctx);
    if (!standing.in) return { ok: false, why: d.notInHandSaid(source, standing) };
    if (!w && source.facts.kind === 'workbook') {
      if (!(await d.sourcesForChat(ctx)).some(s => s.id === source.id) && !await canReviewCustomers(ctx)) return { ok: false, why: 'This workbook belongs to a different chat.' };
      const f = source.facts;
      w = { id: f.fileId, name: f.name, bytes: f.bytes, at: source.at, status: f.status === 'reading' ? 'interrupted' : f.status };
    }
  }
  if (!w) return { ok: false, why: id ? `No workbook ${id} in this conversation.` : 'No workbook has been attached in this conversation. The person attaches one (.xlsx) with the + button.' };
  if (w.status === 'reading') return { ok: false, why: `“${w.name}” is still being read — wait for it to finish (its progress is shown in the conversation).` };
  if (w.status === 'failed' || w.status === 'interrupted') return { ok: false, why: `“${w.name}” was not read: ${w.why ?? 'it failed'}.` };
  try { return { ok: true, w, description: source?.facts.description, p: w.conversationOnly ? await workbooks().profile(w.id) : await (await import('../lib/workbook/carry')).profileHere(w.id, w.name) }; } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) }; }
}

const colSaid = (c: ColumnProfile, rows: number): string => {
  const bits: string[] = [c.type];
  if (c.counts.blank) bits.push(`${n(c.counts.blank)} blank`);
  if (c.type === 'number' && c.counts.text) bits.push(`${n(c.counts.text)} not numbers`);
  if (c.type === 'mixed') bits.push(`numbers ${n(c.counts.number)}, text ${n(c.counts.text)}, dates ${n(c.counts.date)}`);
  if (c.counts.error) bits.push(`${n(c.counts.error)} errors (${Object.keys(c.errors ?? {}).join(', ')})`);
  if (c.min !== undefined && c.max !== undefined) bits.push(c.type === 'date' ? `${new Date(c.min).toISOString().slice(0, 10)} to ${new Date(c.max).toISOString().slice(0, 10)}` : `${n(c.min)} to ${n(c.max)}`);
  if (c.distinct !== undefined && c.type === 'text') bits.push(`${n(c.distinct)} different${c.distinct <= 12 && c.top ? `: ${c.top.map(t => t[0]).join(', ')}` : ''}`);
  /* how many cells are worked out by a formula — never the formula's text: it is the workbook's working, not its data, and read out it buries the answer */
  if (c.formulas) bits.push(`${n(c.formulas)} worked out by formulas${c.formulasNoValue ? ` (${n(c.formulasNoValue)} read as blank)` : ''}`);
  if (c.variants?.length) bits.push(`written more than one way: ${c.variants.map(v => v.map(x => `“${x[0]}” ×${n(x[1])}`).join(' / ')).join('; ')}`);
  /* how the app read it, where that is not how it was written (14 November, "any workbook") */
  if (c.typed) bits.push(`typed as words${c.typed.unit ? ` with “${c.typed.unit}”` : ''} — read as ${c.typed.as === 'date' ? 'dates' : 'numbers'}${c.typed.left ? ` (${n(c.typed.left)} left as words)` : ''}`);
  if (c.duration) bits.push('kept as a time — read as MINUTES');
  if (c.percent) bits.push('a percentage, held as a fraction (0.85 = 85%) — average it, never add it');
  if (c.filledDown) bits.push(`written once and left blank or merged down its rows — filled down (${n(c.filledDown)} cells)`);
  if (c.seq) bits.push('only numbers the rows — never add it');
  if (c.hidden) bits.push('hidden');
  if (!c.named) bits.push('no header');
  return `${c.letter} “${c.name}” — ${bits.join(', ')}${rows ? '' : ''}`;
};
/** How a sheet was read, where that is not how it was written: a table the app made from a grid or from several tabs, a sheet read
 *  through such a table, one of several tables on a sheet, a form, total rows left out (lib/workbook/shapes). */
export function readSaid(s: SheetProfile): string {
  return [
    s.derived ? `MADE BY THE APP from ${s.derived.from.slice(0, 3).map(x => `“${x}”`).join(', ')}${s.derived.from.length > 3 ? ` and ${s.derived.from.length - 3} more` : ''} (${s.derived.how === 'unpivot' ? 'a grid read as rows' : s.derived.how === 'stack' ? 'tabs of the same layout read as one table' : s.derived.how === 'outline' ? 'an outline read by the rows under its group rows — the group rows carry their totals and are left out' : 'forms of the same layout, a row a form'}) — ASK THIS ONE; its cells point back at the sheet they came from` : '',
    s.readAs ? `as written — its figures are read through “${s.readAs}”; ask that table, not this sheet` : '',
    s.partOf ? `a table of its own on sheet “${s.partOf}”, its headings on row ${s.fromRow}` : '',
    s.form ? 'a FORM — labels with their answers beside them, not a table: column A the label, the next the answer; nothing to add up' : '',
    s.headingsRepeated ? `its headings said again ${s.headingsRepeated} times down the sheet (a printed report) — passed over, one table` : '',
    s.unitsRow ? `row ${s.unitsRow} gives the units, taken into the headings` : '',
    s.totals?.count ? `${plural(s.totals.count, 'row')} of its own totals (${s.totals.examples.slice(0, 2).map(x => `“${x}”`).join(', ')}) left out, so nothing is counted twice` : '',
  ].filter(Boolean).join('; ');
}
/** One sheet in a line, for the map — what it holds, by its own columns, so what it IS can be read from it: a list naming each thing
 *  once (a master), dated rows (a log), months or periods (a plan). */
export function sheetLine(s: SheetProfile): string {
  if (!s.read && !s.rows) return `“${s.name}” — not read: ${s.why ?? ''}`;
  const real = s.columns.filter(c => c.type !== 'empty' && c.name !== 'Shown by the filter');
  const once = real.filter(c => c.unique).map(c => c.name);
  const dates = real.filter(c => c.type === 'date' && c.min !== undefined && c.max !== undefined);
  const span = dates.length ? `${new Date(Math.min(...dates.map(d => d.min ?? 0))).toISOString().slice(0, 10)} to ${new Date(Math.max(...dates.map(d => d.max ?? 0))).toISOString().slice(0, 10)}` : '';
  const shown = real.slice(0, 14).map(c => c.name).join(', ');
  return [
    `“${s.name}”${s.state !== 'visible' ? ` (${s.state === 'veryHidden' ? 'very hidden' : 'hidden'})` : ''}: ${plural(s.rows, 'row')}${s.headerRow ? `, header row ${s.headerRow}` : ', no header found'}`,
    `columns (${real.length}): ${shown}${real.length > 14 ? ` +${real.length - 14} more` : ''}`,
    once.length ? `each value once in: ${once.slice(0, 4).join(', ')}` : '',
    span ? `dates ${span}` : '',
    s.filter ? `a filter on ${s.filter.on.join(', ') || 'it'} hides ${n(s.filter.hiddenRows)} rows` : '',
    readSaid(s),
    !s.read ? `PARTIAL: ${s.why}` : '',
  ].filter(Boolean).join('; ');
}
/** A connection in words — which column on which sheet holds the same values as which on the other, and which is the master. */
export const linkSaid = (l: { a: string; b: string; column: string; bColumn?: string; shared: number; overlap: number; key?: string }): string =>
  `“${l.a}”.${l.column} ↔ “${l.b}”.${l.bColumn ?? l.column} (${n(l.shared)} values shared, ${Math.round(l.overlap * 100)}% of the smaller list${l.key ? `; “${l.key}” lists each once — the master` : ''})`;

/** One sheet as Luna is told it — its rows, header, what is wrong and each column (exported for its test). */
export function sheetSaid(s: SheetProfile, full: boolean): string {
  if (!s.read && !s.rows) return `“${s.name}” (${s.state}) — not read: ${s.why ?? ''}`;
  const head = `“${s.name}”${s.state !== 'visible' ? ` (${s.state === 'veryHidden' ? 'very hidden' : 'hidden'})` : ''} — ${plural(s.rows, 'row')} of data under the header in row ${s.headerRow}${s.above.length ? ` (above it: ${s.above.join(' / ')})` : ''}${s.read ? '' : ` — PARTIAL: ${s.why}`}`;
  const issues = [
    readSaid(s),
    s.filter ? `A filter is on (${s.filter.ref}${s.filter.on.length ? `, on ${s.filter.on.join(', ')}` : ''}): ${s.filter.hiddenRows ? `${n(s.filter.hiddenRows)} of the ${n(s.rows)} rows are hidden by it` : 'it hides no rows'} — every figure counts all rows unless filtered on “Shown by the filter” = yes; ask whether they want only what the filter shows` : '',
    s.duplicateRows ? `${plural(s.duplicateRows, 'row')} repeated exactly${s.duplicatesChecked < s.rows ? ` (in the first ${n(s.duplicatesChecked)} checked)` : ''}` : '',
    s.formulasNoValue ? `${plural(s.formulasNoValue, 'formula')} read as blank (Excel formulas are not recalculated)` : '',
    s.blankRows ? `${plural(s.blankRows, 'blank row')} skipped${s.formulaRows ? ` (${n(s.formulaRows)} of them hold only formulas showing nothing)` : ''}` : '',
    s.merged ? `${plural(s.merged, 'merged range')}` : '',
    s.refersTo.length ? `formulas refer to ${s.refersTo.map(x => `“${x}”`).join(', ')}` : '',
    s.tables.length ? `tables: ${s.tables.join(', ')}` : '',
  ].filter(Boolean);
  const cols = full ? s.columns.map(c => `  ${colSaid(c, s.rows)}`) : [`  columns: ${s.columns.map(c => `${c.name} (${c.type}${c.counts.blank ? `, ${n(c.counts.blank)} blank` : ''})`).join('; ')}`];
  return [head, ...(issues.length ? [`  ${issues.join('; ')}`] : []), ...cols].join('\n');
}

/** The rules the workbook's own report formulas sum under — a column held to a constant by three formulas or more (lib/workbook/criteria). */
function rulesSaid(p: WorkbookProfile): string[] {
  const by = new Map<string, { sheet: string; column: string; op: string; value: string | number; formulas: number; on: Set<string> }>();
  for (const x of p.sheets) for (const h of x.holds ?? []) {
    const k = `${h.sheet}\u0000${h.column}\u0000${h.op}\u0000${h.value}`;
    const was = by.get(k) ?? { sheet: h.sheet, column: h.column, op: h.op, value: h.value, formulas: 0, on: new Set<string>() };
    was.formulas += h.formulas; was.on.add(x.name); by.set(k, was);
  }
  const rules = [...by.values()].filter(r => r.formulas >= 3).sort((a, b) => b.formulas - a.formulas).slice(0, 4);
  return rules.length ? [`RULES written into its own reports: ${rules.map(r => `${plural(r.formulas, 'formula')} on ${[...r.on].slice(0, 3).map(x => `“${x}”`).join(', ')} take only the rows of “${r.sheet}” where “${r.column}” is ${r.op === 'ne' ? 'not ' : ''}${r.value}`).join('; ')}. The first look reads on that basis and says so; to match the workbook’s own reports, filter a question the same way — and say which basis a figure is on. Every row only when the person asks.`] : [];
}

const workbookProfile: Capability = {
  name: 'workbook_profile', title: 'What the workbook holds', kind: 'read',
  validate: raw => {
    const o = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    if (o.workbookId !== undefined && typeof o.workbookId !== 'string') return { ok: false, why: 'workbookId is the workbook’s id' } as Checked;
    if (o.sheet !== undefined && typeof o.sheet !== 'string') return { ok: false, why: 'sheet is a sheet’s name' } as Checked;
    return { ok: true, input: { ...(o.workbookId ? { workbookId: o.workbookId } : {}), ...(o.sheet ? { sheet: o.sheet } : {}) } } as Checked;
  },
  allowed: anyone,
  async run(ctx, input: { workbookId?: string; sheet?: string }): Promise<CapResult> {
    const k = await pick(ctx, input.workbookId);
    if (!k.ok) return { ok: false, why: k.why };
    const { w, p } = k;
    const want = input.sheet?.toLowerCase();
    const sheets = want ? p.sheets.filter(s => s.name.toLowerCase() === want) : p.sheets;
    if (input.sheet && !sheets.length) return { ok: false, why: `No sheet “${input.sheet}” — the sheets are ${p.sheets.map(s => `“${s.name}”`).join(', ')}.` };
    const purpose = !want ? workbookPurpose(p, k.description) : undefined;
    const physicalSheets = p.sheets.filter(s => !s.derived && !s.partOf).length;
    const lines = [
      ...(purpose ? [purpose.summary] : []),
      `“${p.name}” [${w.id}] — ${(p.bytes / 1e6).toFixed(1)} MB, read on this device in ${n(p.seconds)} s${p.status === 'partial' ? ' — PARTIAL: not every sheet was read in full; say so before any figure' : ''}. Dates: ${p.date1904 ? '1904 system' : '1900 system'}.`,
      ...(input.sheet ? sheets.map(s => sheetSaid(s, true)) : [`THE MAP — ${plural(physicalSheets, 'worksheet')}${p.sheets.length > physicalSheets ? ' and ' + plural(p.sheets.length - physicalSheets, 'additional analysis table') : ''}, each in a line (ask for one by name for every column):`, ...sheets.map(s => `- ${sheetLine(s)}`)]),
      ...(p.links.length ? [`CONNECTIONS found from the values (not from formulas): ${p.links.map(linkSaid).join('; ')}.`] : ['CONNECTIONS: no relationship was established from shared column values. Inspect sheet references and formulas when relevant.']),
      ...(p.names.length ? [`Defined names: ${p.names.slice(0, 12).map(x => `${x.name} = ${x.ref}`).join('; ')}.`] : []),
      ...(p.week ? [`WEEKS: the workbook’s own week ends on a ${WEEKDAYS[p.week.ends]} (read from ${p.week.from.slice(0, 2).map(f => `“${f.column}” on “${f.sheet}”`).join(' and ')})${p.week.names ? ', and it names its weeks itself' : ''} — a question grouped by week follows it.`] : []),
      ...rulesSaid(p),
      ...(p.sheets.some(x => x.derived) ? [`HOW IT WAS READ: ${p.sheets.filter(x => x.derived).slice(0, 4).map(x => (x.derived as { said: string }).said).join(' ')} Say this reading when you give a figure from it, so the person can put it right.`] : []),
      ...(p.notRead.length ? [`In the file but NOT read: ${p.notRead.map(x => `${x.what} — ${x.detail}`).join(' · ')}`] : []),
      'Every figure comes from query_workbook. The header row and each column’s meaning are the app’s reading — inspect relevant sheets before asking for a definition that changes the answer.',
    ];
    let says = lines.join('\n');
    if (says.length > 3900) says = `${says.slice(0, 3800)}\n… (more — ask workbook_profile for one sheet by name; every sheet is in the data below)`;
    const data = { id: w.id, name: p.name, status: p.status, ...(purpose ? {purpose: purpose.opening, purposeIdentified: purpose.identified} : {}), sheets: sheets.map(s => ({ name: s.name, state: s.state, rows: s.rows, headerRow: s.headerRow, read: s.read, columns: s.columns.map(c => ({ name: c.name, letter: c.letter, type: c.type, blank: c.counts.blank, ...(c.unique ? { eachOnce: true } : {}) })), ...(s.derived ? { madeFrom: s.derived.from, how: s.derived.how } : {}), ...(s.readAs ? { readAs: s.readAs } : {}), ...(s.form ? { form: true } : {}), ...(s.partOf ? { onSheet: s.partOf, headingsOnRow: s.fromRow } : {}) })), links: p.links };
    /* the data carries every sheet's columns — trimmed to names, then to the first 40 a sheet, never a sheet left out */
    const names = { id: w.id, name: p.name, status: p.status, ...(purpose ? {purpose: purpose.opening, purposeIdentified: purpose.identified} : {}), sheets: data.sheets.map(s => ({ name: s.name, rows: s.rows, columns: s.columns.map(c => c.name) })), links: p.links };
    const short = { ...names, sheets: names.sheets.map(s => ({ ...s, columns: s.columns.slice(0, 40), ...(s.columns.length > 40 ? { more: s.columns.length - 40 } : {}) })) };
    return { ok: true, says, data: JSON.stringify(data).length < 11_000 ? data : JSON.stringify(names).length < 11_000 ? names : short, refs: [] };
  },
};

/* ---- query_workbook: checked by hand — its shape is nested */
const OPS = ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'blank', 'notblank'];
const MEAS = ['sum', 'avg', 'min', 'max', 'count', 'distinct', 'median', 'p10', 'p25', 'p75', 'p90', 'stdev'];
const scalar = (v: unknown): v is string | number => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
function readFilters(v: unknown): Filter[] | string {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 8) return 'filters is a list of at most eight';
  const out: Filter[] = [];
  for (const f of v) {
    const o = f && typeof f === 'object' ? f as Record<string, unknown> : null;
    if (!o || typeof o.column !== 'string' || !OPS.includes(String(o.op))) return `each filter needs a column and an op (${OPS.join(', ')})`;
    const x: Filter = { column: o.column, op: o.op as Filter['op'] };
    if (scalar(o.value)) x.value = o.value;
    if (Array.isArray(o.values)) { if (!o.values.every(scalar) || o.values.length > 50) return 'values is a list of words or numbers'; x.values = o.values as (string | number)[]; }
    if (scalar(o.from)) x.from = o.from;
    if (scalar(o.to)) x.to = o.to;
    if (['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains'].includes(x.op) && x.value === undefined) return `the filter on “${x.column}” needs a value`;
    if (x.op === 'in' && !x.values?.length) return `the filter on “${x.column}” needs values`;
    if (x.op === 'between' && (x.from === undefined || x.to === undefined)) return `the filter on “${x.column}” needs from and to`;
    out.push(x);
  }
  return out;
}
type QIn = Query & { workbookId?: string };
function readQuery(raw: unknown): { ok: true; input: QIn } | { ok: false; why: string } {
  const o = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  if (typeof o.sheet !== 'string' || !o.sheet) return { ok: false, why: 'sheet is needed — its name' };
  const filters = readFilters(o.filters);
  if (typeof filters === 'string') return { ok: false, why: filters };
  const lookups = readLookups(o.lookups);
  if (typeof lookups === 'string') return { ok: false, why: lookups };
  const calcs = readCalcs(o.calcs);
  if (typeof calcs === 'string') return { ok: false, why: calcs };
  const groupBy = o.groupBy === undefined ? [] : o.groupBy;
  if (!Array.isArray(groupBy) || groupBy.length > 3 || !groupBy.every(g => typeof g === 'string')) return { ok: false, why: 'groupBy is up to three column names' };
  const ms = Array.isArray(o.measures) ? o.measures : [];
  if (!ms.length || ms.length > 6) return { ok: false, why: 'measures is one to six of sum, avg, min, max, count, distinct, median, p10, p25, p75, p90, stdev — each with a column (count may have none)' };
  const measures: Measure[] = [];
  for (const m of ms) {
    const x = m && typeof m === 'object' ? m as Record<string, unknown> : {};
    if (!MEAS.includes(String(x.op))) return { ok: false, why: `a measure’s op is one of ${MEAS.join(', ')}` };
    if (x.op !== 'count' && typeof x.column !== 'string') return { ok: false, why: `${String(x.op)} needs a column` };
    measures.push(x.op === 'count' ? { op: 'count', ...(typeof x.column === 'string' ? { column: x.column } : {}) } : { op: x.op as Measure['op'], column: x.column as string } as Measure);
  }
  let time: Query['time'];
  if (o.time !== undefined) {
    const t = o.time as Record<string, unknown>;
    if (!t || typeof t.column !== 'string' || !['day', 'week', 'month', 'year'].includes(String(t.by))) return { ok: false, why: 'time is { column, by: day | week | month | year }' };
    time = { column: t.column, by: t.by as 'month' };
  }
  const derive = readDerive(o.derive);
  if (typeof derive === 'string') return { ok: false, why: derive };
  const parts = readParts(o.parts);
  if (typeof parts === 'string') return { ok: false, why: parts };
  /* which groups are shown: a condition on a figure, the top few within each group (lib/workbook/groups) */
  const having = readHaving(o.having);
  if (typeof having === 'string') return { ok: false, why: having };
  const top = readTop(o.top);
  if (typeof top === 'string') return { ok: false, why: top };
  let order: Query['order'];
  if (o.order !== undefined) {
    const r = o.order as Record<string, unknown>;
    if (!r || !(r.by === 'group' || (typeof r.by === 'number' && Number.isInteger(r.by) && r.by >= 0 && r.by < measures.length + derive.length))) return { ok: false, why: 'order.by is "group" or the position of a measure or a derived figure (0 for the first measure; the derived figures follow the measures)' };
    order = { by: r.by as 'group', ...(typeof r.desc === 'boolean' ? { desc: r.desc } : {}) };
  }
  const limit = o.limit === undefined ? 25 : Number(o.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return { ok: false, why: 'limit is 1 to 50' };
  return { ok: true, input: { sheet: o.sheet, ...(parts.length ? { parts } : {}), ...(lookups.length ? { lookups } : {}), ...(calcs.length ? { calcs } : {}), filters, groupBy: groupBy as string[], ...(time ? { time } : {}), measures, ...(derive.length ? { derive } : {}), ...(having.length ? { having } : {}), ...(top ? { top } : {}), ...(order ? { order } : {}), limit, ...(typeof o.workbookId === 'string' ? { workbookId: o.workbookId } : {}) } };
}

const fmt = (v: number | string | null): string => (v === null ? '—' : typeof v === 'number' ? n(v) : v);
export function querySaid(r: QueryResult, partial: boolean): string {
  const head = `${r.sheet}: ${n(r.rowsMatched)} of ${n(r.rowsScanned)} rows matched${r.groupBy.length ? `, in ${n(r.groupsTotal)} group${r.groupsTotal === 1 ? '' : 's'} of ${r.groupBy.join(' and ')}` : ''}. Worked by the app over every row${partial ? ' — but the workbook was only PARTLY read' : ''}.`;
  const countedRecords = r.measures.some(measure => measure === 'rows' || measure.startsWith('count of '));
  const countNote = countedRecords ? ['Counts refer to worksheet rows or filled cells. Name the event count only when the sheet establishes one row per event.'] : [];
  const cols = [...r.groupBy, ...r.measures];
  /* a derived figure is said as what it is — a share as a percentage, a rate with enough figures to quote (lib/workbook/derive) */
  const val = (v: number | string | null, i: number): string => derivedSaid(v, derivedAt(r, i)) ?? fmt(v);
  /* asked with `top` (lib/workbook/groups — A6): block by block, each value of the first column with its top few and its others on
     one line (a source cell for each block), so every block is read — never a table cut after the first few */
  const blocked = r.top && r.groupBy.length ? blocksSaid(r.groups, val, 3200) : undefined;
  const table = blocked
    ? [`${r.groupBy[0]} — ${r.groupBy.slice(1).join(' · ')}: ${r.measures.join(', ')}`, ...blocked.text.split(' | ').map(line => { const first = line.split(' — ')[0]; return `${line}   (e.g. ${r.groups.find(g => g.key[0] === first)?.refs[0] ?? ''})`; })]
    : r.groupBy.length ? [cols.join(' | '), ...r.groups.map(g => [...g.key, ...g.values.map(val)].join(' | ') + `   (e.g. ${g.refs[0] ?? ''})`)] : [];
  const tot = `All ${r.groupBy.length ? 'matched rows' : ''}: ${r.measures.map((m, i) => `${m} ${val(r.totals[i] ?? null, i)}`).join('; ')}.`;
  const saidGroups = blocked ? blocked.shown : r.groups.length;
  const more = r.groupsTotal > saidGroups ? [`(${n(r.groupsTotal - saidGroups)} more groups not shown.)`] : [];
  const skipped = r.skipped.map(s => `${s.measure}: ${plural(s.count, 'cell')} not used — not a number (e.g. ${s.refs.join(', ')}).`);
  return [head, ...countNote, ...r.notes, ...table, ...more, tot, ...skipped].join('\n');
}

const queryWorkbook: Capability = {
  name: 'query_workbook', title: 'Ask the workbook', kind: 'read',
  validate: raw => readQuery(raw) as Checked,
  allowed: anyone,
  async run(ctx, input: QIn): Promise<CapResult> {
    const k = await pick(ctx, input.workbookId);
    if (!k.ok) return { ok: false, why: k.why };
    const { workbookId: _w, ...q } = input;
    try {
      const r = await workbooks().query(k.w.id, q);
      let says = querySaid(r, k.p.status === 'partial');
      if (says.length > 3900) says = `${says.slice(0, 3800)}\n… (shortened — ask with a smaller limit)`;
      /* (with how many groups there are in all — the figure check lends no share of a result that shows fewer than it has — and
         what each derived figure is) */
      /* (a result asked with `top` is cut by whole blocks, never part of one — lib/workbook/groups) */
      const data = { sheet: r.sheet, rowsScanned: r.rowsScanned, rowsMatched: r.rowsMatched, groupBy: r.groupBy, measures: r.measures, groups: keptGroups(r.groups, 50, !!r.top), groupsTotal: r.groupsTotal, totals: r.totals, skipped: r.skipped, notes: r.notes, ...(r.derived ? { derived: r.derived } : {}), ...(r.top ? { top: r.top } : {}) };
      while (JSON.stringify(data).length > 11_000 && data.groups.length > 5) { const fewer = keptGroups(data.groups, Math.floor(data.groups.length / 2), !!r.top); if (fewer.length >= data.groups.length) break; data.groups = fewer; }
      /* a series over time is kept as a result of the conversation (12 November): a trend is a picture, and a chart is drawn only from
         a kept result — so the app can draw the line itself when the colleague does not (colleague/autoChart) */
      if ((q.time || q.groupBy?.length) && r.groups.length >= 3 && ctx.conversationId) {
        const title = `${r.measures[0] ?? 'Count'} by ${[...(q.groupBy ?? []), ...(q.time ? [q.time.by] : [])].join(', ')}${q.filters?.length ? ` — ${q.filters.map(f => `${f.column} ${f.op === 'eq' ? '' : `${f.op} `}${f.value ?? (f.values ?? []).join(', ')}`.trim()).join('; ')}` : ''}`.slice(0, 118);
        /* loaded when needed: importing ./data at the top changes the order the capabilities are made in (it broke the figure check) */
        const { keepResult } = await import('./data');
        const kept = await keepResult(ctx, { title, source: { kind: 'workbook', id: k.w.id, name: k.w.name, sheet: r.sheet }, query: { ...q }, result: r });
        if (!('why' in kept)) return { ok: true, says: `${says}\n[result ${kept.id}] — kept; the app draws it with this answer when a picture is what was asked (a trend, a pattern, a ranking) and offers it otherwise — do not call make_chart for it yourself unless a different chart is wanted.`, data: { ...data, resultId: kept.id }, refs: [{ kind: 'result', id: kept.id, label: title, href: '' }] };
      }
      return { ok: true, says, data, refs: [] };
    } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) }; }
  },
};

const workbookRows: Capability = {
  name: 'workbook_rows', title: 'The rows behind it', kind: 'read',
  validate: raw => {
    const o = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    if (typeof o.sheet !== 'string' || !o.sheet) return { ok: false, why: 'sheet is needed — its name' } as Checked;
    const filters = readFilters(o.filters);
    if (typeof filters === 'string') return { ok: false, why: filters } as Checked;
    if (o.columns !== undefined && (!Array.isArray(o.columns) || o.columns.length > 12 || !o.columns.every(c => typeof c === 'string'))) return { ok: false, why: 'columns is up to twelve column names' } as Checked;
    const limit = o.limit === undefined ? 10 : Number(o.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) return { ok: false, why: 'limit is 1 to 20' } as Checked;
    return { ok: true, input: { sheet: o.sheet, filters, ...(o.columns ? { columns: o.columns } : {}), limit, ...(typeof o.workbookId === 'string' ? { workbookId: o.workbookId } : {}) } } as Checked;
  },
  allowed: anyone,
  async run(ctx, input: { workbookId?: string; sheet: string; filters: Filter[]; columns?: string[]; limit: number }): Promise<CapResult> {
    const k = await pick(ctx, input.workbookId);
    if (!k.ok) return { ok: false, why: k.why };
    const { workbookId: _w, ...q } = input;
    try {
      const r = await workbooks().rows(k.w.id, q);
      const lines = r.rows.map(x => `row ${x.row}: ${r.columns.map(c => `${c} ${fmt(x.cells[c]?.value === undefined || typeof x.cells[c]?.value === 'boolean' ? String(x.cells[c]?.value ?? '') : (x.cells[c]?.value as number | string | null))}`).join(' · ')}`);
      const says = [`${r.sheet}: ${n(r.matched)} matching rows; the first ${r.rows.length}, each with its row (cells are ${r.sheet}!<column><row>):`, ...lines].join('\n').slice(0, 3900);
      return { ok: true, says, data: r, refs: [] };
    } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) }; }
  },
};

export const WORKBOOK = [workbookProfile, queryWorkbook, workbookRows];
