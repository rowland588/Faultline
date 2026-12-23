import { evidenceInstructions, experimentInstructions, experimentModules } from '../lib/data/programmeExperiment';
import { reorderedModules } from '../lib/data/programmeSequence';
import { programmeSource, programmeScope } from './programmeSource';
import { readProgramme, programmeInstructions } from '../lib/data/programme';
import { strategySource } from './strategySource';
import { reviseStrategy, strategyInstructions, strategySections } from '../lib/data/strategy';
import { recallHistory } from './recallScope';
import { alignEvidence, retainDecks } from '../lib/data/earlierDecks';
import { makeEdition } from '../lib/data/mediaEdition';
/* CONVERSATIONAL DATA — one layer for every source (10 November, docs/CONVERSATIONAL-DATA.md — Rowland: "I should be able to talk to Luna
 * about a factory, a production problem, a test, an experiment or a set of figures … ask questions, explore the information, challenge
 * the results, request graphs, build reports and change direction naturally").
 *
 *   list_sources    read   the files this chat can use (its uploads, and a Luna project's library) and Faultline's own tables on a line or project, each with the id to ask it by
 *   resolve_source  read   which file the words mean — one, or the ones to ask between (never the newest picked silently)
 *   name_source     write  a card: a file's name (the person's or Luna's suggestion, said so), its description and what it is about
 *   source_fields   read   what a source holds — every field with its type, how many rows record it, what it cannot hold
 *   query_data      read   a question of any source, worked by Faultline's code over every row (lib/workbook/query for a file,
 *                          lib/data/table for the records), kept on the conversation as a RESULT; a field the source does not hold is
 *                          answered "cannot be said", with what it holds and what would be needed — never a guess
 *   make_chart      local  a chart drawn from results only, kept on the conversation
 *   refine_chart    local  a new version of a chart — type, percentages, left out, only, top n, target, compare, labels, another
 *                          result — or back to the previous or the original
 *   build_report    local  a report or presentation built section by section on the conversation; a finding names its results and a
 *                          figure none holds is marked Check this; the person downloads the PDF or the slides from its card
 *   outputs_state   read   the results, charts and reports in this conversation, newest first — what "that" can mean
 *   list_artifacts  read   independent HTML dashboards and reports in Artifacts for the customer in hand
 *   open_artifact   local  open one in the work pane — by id or title; dashboards regenerate from data Luna already has
 * Every figure is the code's. Nothing here changes a record but the register's own (by card). */
import { getStudy, listAllStudies, patchStudy, putStudy } from '../db';
import { getWorkspace, listWorkspaces } from '../db/workspaces';
import { listObservations } from '../db/observations';
import { listAllAssets, listAllTests } from '../db/testing';
import { listAllPrograms } from '../db/programs';
import { listAllSnags } from '../db/walk';
import { workbooks } from '../lib/workbook/client';
import type { StagedDashboardFiles } from './workbook';
import type { Query, QueryResult } from '../lib/workbook/query';
import { derivedAt, derivedSaid } from '../lib/workbook/derive';
import { DEFAULT_QUERY_GROUPS, LIMIT_MAX, blocksSaid, keptGroups } from '../lib/workbook/groups';
import { canReviewCustomers } from './ownerReview';
import { handScope, readOutOfHand, type HandSnapshot } from './hand';
import type { ToolStudy } from '../lib/study';
import { sourceChecks } from '../lib/data/sourceAccess';
import { uid } from '../lib/ids';
import { isoDay } from '../lib/weeks';
import { fieldCoverage, missingFields, runTable, TableError, type Dataset, type Field, type LookupSides } from '../lib/data/table';
import { lookupSideKey } from '../lib/data/lookup';
import { readCalcs, readDataLookups, readDerive, readParts, readHaving, readTop } from '../lib/workbook/question';
import type { Lookup } from '../lib/workbook/query';
import { problemsDataset, productionDataset, readingsDataset, stopsDataset, testsDataset } from '../lib/data/datasets';
import { listConnections, listProduction } from '../db/production';
import { earlierReadings, matchSources, originKey, resolveSource, sourceSaid, sourcesOf, registeredSource, suggestName, type Source, type SourceFacts, type SourceSheet } from '../lib/data/sources';
import { applyReportOp, chartNow, checkSection, fitChart, seriesOf, seriesSaid, specChange, type Chart, type ChartSpec, type ConvReport, type DataResult, type ReportOp, type ReportSection } from '../lib/data/outputs';
import { resolveReportSection, resultBehindSection } from '../lib/data/reportPoint';
import { factsOfConversation, setSectionUpdating, setSessionFocus } from '../colleague/conversation';
import { isLunaFolder, customerOfFolder, folderTitle, type LunaFolderFacts, fileInScope, filesInScope, folderIdOf, scopeOfChat, type ChatScope } from '../colleague/lunaFolder';
import { activeClientNow } from '../lib/activeClient';
import { archivedKeys, customerKey } from '../lib/customers';
import { getStandingArtifact, standingArtifacts, type StandingArtifact } from '../colleague/htmlArtifacts';
import { anyone, mayEdit } from './access';
import { conversation } from './draftStore';
import { checkObject, ID } from './check';
import { lineRef, plural } from './util';
import type { CapCtx, CapRef, CapResult, Capability, Checked, ColleagueImport, ColleagueWorkbook } from './types';

/* ------------------------------------------------------------------ the conversation's outputs */
export interface DataFacts { results?: DataResult[]; charts?: Chart[]; reports?: ConvReport[] }
const RESULTS_KEPT = 60, GROUPS_KEPT = 60;
/** The groups a question is asked for when it does not say — a question that asks for fewer asked for its top few on purpose. */
const outputsOf = (s: Pick<ToolStudy, 'facts'>): Required<DataFacts> => {
  const f = s.facts as DataFacts;
  return { results: Array.isArray(f.results) ? f.results : [], charts: Array.isArray(f.charts) ? f.charts : [], reports: Array.isArray(f.reports) ? f.reports : [] };
};
const resultMap = (o: Required<DataFacts>) => new Map(o.results.map(r => [r.id, r]));
const chartMap = (o: Required<DataFacts>) => new Map(o.charts.map(c => [c.id, c]));
async function writeOutputs(id: string, change: (o: Required<DataFacts>) => Partial<DataFacts>): Promise<void> {
  await patchStudy(id, cur => {
    const before = outputsOf(cur);
    const changes = change(before);
    const history = retainDecks(cur.facts, before.reports, changes.reports, before, changes);
    if (changes.reports) changes.reports = changes.reports.map(report => before.reports.some(
      r => r.id === report.id && r.version < report.version
    ) ? alignEvidence(report, changes.charts ?? before.charts) : report);
    return { facts: { ...cur.facts, ...changes, ...history } as ToolStudy['facts'] };
  });
}

/* ------------------------------------------------------------------ the register */
const lineNames = async () => { const ws = await listWorkspaces(); return (id?: string) => (id ? ws.find(w => w.id === id)?.name : undefined); };
export async function allSources(): Promise<Source[]> { return sourcesOf(await listAllStudies()); }

/* ------------------------------------------------------------------ whose file it is, and whether it is in hand
 * A FILE BELONGS TO A CUSTOMER, AS A LINE DOES (21 November — Rowland: "links and data for Luna also need to be included in the current
 * customer … Branston currently live. But if I archive it then Luna will not pull information from that, because the customer is
 * archived … if the customer is restarted then it pulls all information").
 *   whose      the customer it was connected under (kept on it), else its line's; a file that names none is the ONLY customer's when
 *              there is only one — so the files of a consultant's one customer go away with it, and come back with it;
 *   in hand    with a customer chosen: that customer's files, and those that are truly no one's; with all clients shown: every customer
 *              in use; NEVER an archived customer's — kept exactly as they were, put away with the customer, back when it is continued.
 * Every reader Luna has goes through this (what she is told each turn, list_sources, resolve_source, a file asked for by its id, the
 * workbook capabilities) and so does the list beside her (colleague/LunaFiles). Nothing is deleted or rewritten by archiving.
 * IN A CHAT (24 November): only that chat's files, and when the chat is in a Luna work folder, that folder's library — never
 * another chat's, never another project's (colleague/lunaFolder). The customer guard still holds first. */
export interface HandNow { personal?:boolean; /** the customer chosen ('' = all shown, or only one named) */ client: string; /** archived customers, by key */ archived: Set<string>; /** customers in use, by name */ clients: string[] }
export type SourceStanding = { in: true; customer: string } | { in: false; why: 'archived' | 'other'; customer: string };

/** Whose a file is, as said: its own customer, else its line's, else the only customer there is. */
export function customerOfSource(s: Source, ac: HandNow, lineClient: (id?: string) => string = () => ''): string {
  const own = (s.facts.client ?? '').trim() || lineClient(s.lineId).trim();
  if (own) return own;
  return ac.clients.length + ac.archived.size === 1 ? (ac.clients[0] ?? [...ac.archived][0]) : '';
}
export function standingOf(s: Source, ac: HandNow, lineClient: (id?: string) => string = () => ''): SourceStanding {
  const customer = customerOfSource(s, ac, lineClient);
  if (!customer) return { in: true, customer: '' };
  if (ac.archived.has(customerKey(customer))) return { in: false, why: 'archived', customer };
  if (ac.personal) return { in: false, why: 'other', customer };
  if (ac.client && customerKey(customer) !== customerKey(ac.client)) return { in: false, why: 'other', customer };
  return { in: true, customer };
}
const handNow = async (): Promise<{ ac: HandNow; lineClient: (id?: string) => string }> => {
  const [ac, ws] = await Promise.all([activeClientNow(), listWorkspaces()]);
  const by = new Map(ws.map(w => [w.id, w.clientName?.trim() ?? '']));
  return { ac, lineClient: id => (id ? by.get(id) ?? '' : '') };
};
/** Whose a file about to be connected will be — or the customers to ask between, when it cannot be known (several in use, none in
 *  hand, the conversation on no line). '' only where no customer is named at all. */
export async function ownerFor(lineId?: string, conversationCustomer?: string): Promise<{ owner: string } | { ask: string[] }> {
  const line = lineId ? await getWorkspace(lineId) : undefined;
  if (line?.clientName?.trim()) return { owner: line.clientName.trim() };
  if (conversationCustomer?.trim()) return { owner: conversationCustomer.trim() };
  const ac = await activeClientNow();
  if (ac.personal) return { owner: '' };
  if (ac.client) return { owner: ac.client };
  if (ac.clients.length > 1) return { ask: ac.clients };
  return { owner: ac.clients[0] ?? '' };
}
/** The files in hand — every reader's list. */
export async function sourcesInHand(): Promise<Source[]> {
  const [all, h] = await Promise.all([allSources(), handNow()]);
  return all.filter(s => standingOf(s, h.ac, h.lineClient).in);
}
/** This chat's files (and its Luna project's library). Without a conversation, the customer in hand's — keep-up, tests. */
export async function sourcesForChat(ctx: CapCtx, snapshot?: HandSnapshot): Promise<Source[]> {
  // With no candidate files, membership or an archive exception cannot
  // add a result. Recheck both for every nonempty source list.
  const candidates = snapshot && sourcesOf(snapshot.studies);
  if (candidates?.length === 0) return [];
  const [all, h, scope] = await Promise.all([
    candidates ?? allSources(),
    snapshot ? {
      ac: snapshot.active,
      lineClient: snapshot.scope.lineClient,
    } : handNow(),
    chatScopeOf(ctx),
  ]);
  if (!scope) return all.filter(s => standingOf(s, h.ac, h.lineClient).in);
  const attached = filesInScope(all, scope);
  const visible = attached.filter(s => standingOf(s, h.ac, h.lineClient).in);
  if (!ctx.userId) return visible;
  const selected = await selectedOwnerSource(ctx);
  if (visible.length === attached.length && !selected) return visible;
  if (!await canReviewCustomers(ctx)) return visible;
  return all.filter(s => s.id === selected || fileInScope(s, scope));
}
/** A deliberate selection belongs to one owner's chat. Store only the source reference. */
export async function selectedOwnerSource(ctx: CapCtx): Promise<string | undefined> {
  if (!ctx.userId || !ctx.conversationId) return undefined;
  const study = await getStudy(ctx.conversationId);
  const selected = (study?.facts as { ownerSource?: { userId: string; id: string } } | undefined)?.ownerSource;
  return selected?.userId === ctx.userId && await canReviewCustomers(ctx) ? selected.id : undefined;
}

export async function candidatesForRequest(ctx: CapCtx, opts: { words?: string; client?: string }): Promise<Source[]> {
  const chat = await sourcesForChat(ctx);
  if (!opts.words && !opts.client) return chat;
  const [all, h] = await Promise.all([allSources(), handNow()]);
  const norm = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const phrase = ' ' + norm(opts.words ?? '') + ' ';
  const mentions = (v: string) => !!norm(v) && phrase.includes(' ' + norm(v) + ' ');
  const whose = (s: Source) => customerOfSource(s, h.ac, h.lineClient);
  const customers = [...new Set(all.map(whose).filter(Boolean))];
  const named = opts.client ? [opts.client] : customers.filter(mentions);
  const forClient = (s: Source) => named.some(c => customerKey(c) === customerKey(whose(s)));
  const candidates = named.length ? all.filter(forClient) : all.filter(s => mentions(s.facts.fileName) || mentions(s.facts.name) || mentions(s.id));
  const local = named.length ? chat.filter(forClient) : chat;
  if (!candidates.some(s => !local.some(c => c.id === s.id)) || !await canReviewCustomers(ctx)) return local;
  return named.length ? candidates : [...local, ...candidates.filter(s => !local.some(c => c.id === s.id))];
}

export async function rememberOwnerSource(ctx: CapCtx, source: Source): Promise<boolean> {
  if (!await canReviewCustomers(ctx)) return false;
  const conv = await conversation(ctx);
  if (!conv.ok || conv.s.deletedAt) return false;
  await patchStudy(conv.s.id, current => ({ facts: { ...current.facts, ownerSource: { id: source.id, userId: ctx.userId } } as ToolStudy['facts'] }));
  return true;
}

async function chatScopeOf(ctx: CapCtx): Promise<ChatScope | undefined> {
  if (!ctx.conversationId) return undefined;
  const s = await getStudy(ctx.conversationId);
  return s ? scopeOfChat(s) : { conversationId: ctx.conversationId };
}
export const notInChatSaid = (name: string, scope: ChatScope): string =>
  scope.folderId
    ? `“${name}” is not in this chat or this project’s library — nothing is read from another chat or another project.`
    : `“${name}” is not in this chat — nothing is read from another chat.`;
/** One file's standing now. */
export async function standingNow(s: Source, ctx?: CapCtx, staged?: StagedDashboardFiles): Promise<SourceStanding> {
  const h = await handNow();
  staged?.guardSource(s,h.lineClient(s.lineId));
  const standing = standingOf(s, h.ac, h.lineClient);
  return !standing.in && await canReviewCustomers(ctx) ? { in: true, customer: standing.customer } : standing;
}
/** Why a file is not used, in words — never a figure from it. */
export const notInHandSaid = (s: Pick<Source, 'facts'>, st: Extract<SourceStanding, { in: false }>): string => (st.why === 'archived'
  ? `“${s.facts.name}” belongs to ${st.customer}, which is archived — nothing is read from an archived customer. It is kept as it was: continue ${st.customer} (Set up › Customers) to use it again.`
  : `“${s.facts.name}” belongs to ${st.customer}, not the customer in hand — switch to ${st.customer} in the top bar to use it.`);

/** A file read in the conversation put in the register — found by its contents' id and brought up to date, else made, named by its
 *  file (the person names it, or keeps a suggestion, through name_source). Placed on the line or project the conversation is on. */
export async function registerFile(ctx: CapCtx, f: { fileId: string; fileName: string; kind: SourceFacts['kind']; bytes: number; status: SourceFacts['status']; sheets?: SourceSheet[]; notRead?: string[]; lineId?: string; projectId?: string; origin?: SourceFacts['origin']; /** The customer it is for, when the person was asked (colleague/WhoseSheet). */ client?: string; /** A Luna work folder's library (colleague/lunaFolder). */ folderId?: string; /** The record this is a NEWER VERSION of, when the reader knows it (colleague/keepUp — the file it looked at again). */ versionOf?: string; expected?: {source:Source; lineClient:string} }): Promise<Source | undefined> {
  const had = (await allSources()).find(s => s.facts.fileId === f.fileId);
  const checks = sourceChecks();
  if (f.expected) {
    const {source,lineClient} = f.expected;
    // This file arrived asynchronously. Its original placement must still
    // match when the new record commits, even after the workbook is parsed.
    if (had || (f.versionOf && f.versionOf !== source.id)) throw new Error('Source access changed. Reopen the workbook.');
    checks.guardSource(source,lineClient);
  }
  const line = f.lineId ? await getWorkspace(f.lineId) : undefined;
  /* WHOSE IT IS — a file always has a customer where there is one: the customer the person said it is for; else its line's; else the
     customer in hand; else the only customer in use. (Several in use, none in hand, no line: the person is asked before it is read —
     ownerFor, colleague/WhoseSheet.) So it is put away and brought back with its customer. */
  const ac = await activeClientNow();
  const owner = f.client?.trim() || line?.clientName?.trim() || ac.client;
  if (had) {
    /* a file already in the register keeps the customer it was connected under — reading it again (another device, a read carried on)
       never moves it to whichever customer happens to be in hand */
    await patchStudy(had.id, cur => {
      const sf = (cur.facts as { source: SourceFacts }).source;
      return { facts: { ...cur.facts, source: { ...sf, status: f.status, ...(f.sheets ? { sheets: f.sheets } : {}), ...(f.notRead ? { notRead: f.notRead } : {}), ...(f.origin ? { origin: f.origin } : {}) } } as ToolStudy['facts'] };
    });
    return (await allSources()).find(s => s.id === had.id);
  }
  /* A NEWER VERSION OF A FILE ALREADY LINKED (21 November, docs/LUNA-AGENT.md G2b): the same link or SharePoint file, read again
     because it changed. It is the same file to the person — so it keeps the name they gave it and what they said it is, the line or
     project it was placed on and whose it is; the version read before stays in the register as it was read. */
  /* …of the SAME customer: the same link connected with another customer in hand is that customer's own file (X1c), never a newer
     version of the first one's. WHOSE the earlier record is, is read BY RULE (its own customer, else its line's, else the only
     customer there is — customerOfSource), never from the bare field: a link connected on a line, or before files carried a customer,
     has none written, and its newer version used to be taken for another file — its name and what it was said to be lost, both
     versions said (22 November, the review). A reader that knows the record it looked at again hands it in (versionOf). */
  const h = await handNow();
  const whoseIs = (x: Source) => customerOfSource(x, h.ac, h.lineClient).trim().toLowerCase();
  const sameLink = f.origin ? (await allSources()).filter(x => x.facts.origin && originKey(x.facts.origin) === originKey(f.origin as NonNullable<SourceFacts['origin']>)) : [];
  const before = f.versionOf ? sameLink.find(x => x.id === f.versionOf) : sameLink.filter(x => whoseIs(x) === owner.trim().toLowerCase()).sort((a, b) => b.at - a.at)[0];
  if (f.versionOf && !before) throw new Error('Source access changed. Reopen the workbook.');
  const named = before && before.facts.named !== 'file' ? { name: before.facts.name, named: before.facts.named } : { name: suggestName(f.fileName, f.sheets), named: 'file' as const };
  /* …and it sits exactly where its file sits: the line and project of the version before, not of whatever conversation read it */
  const lineId = before ? before.lineId : f.lineId, projectId = before ? before.projectId : f.projectId;
  /* a newer version is written with the customer EXACTLY as the version before has it — so the two are one file wherever they are
     listed (lib/data/sources fileKey), and a file that was no one's does not silently become the customer in hand's */
  const whose = before ? (before.facts.client ?? '').trim() : owner;
  const conversationId = ctx.conversationId || before?.facts.conversationId;
  const folderId = f.folderId?.trim() || (ctx.conversationId ? folderIdOf((await getStudy(ctx.conversationId)) ?? { facts: {} }) : before?.facts.folderId);
  const t = Date.now();
  // The stated parent may be older than another reading of the same file.
  // Use the newest peer for ordering only, retaining the parent's placement.
  const peer = sameLink.find(x => x.at === t && (x.facts.client ?? '').trim().toLowerCase() === whose.toLowerCase());
  const facts: SourceFacts = {
    ...(peer ? { readingOrder: (peer.facts.readingOrder ?? 0) + 1 } : {}),
    ...named, fileName: f.fileName, kind: f.kind, bytes: f.bytes, at: t, fileId: f.fileId, status: f.status,
    ...(before?.facts.description ? { description: before.facts.description, ...(before.facts.describedBy ? { describedBy: before.facts.describedBy } : {}) } : {}),
    ...(f.sheets ? { sheets: f.sheets } : {}), ...(f.notRead?.length ? { notRead: f.notRead } : {}), ...(whose ? { client: whose } : {}),
    ...(before?.facts.departmentId ? { departmentId: before.facts.departmentId } : {}), ...(before?.facts.machine ? { machine: before.facts.machine } : {}),
    ...(conversationId ? { conversationId } : {}),
    ...(folderId ? { folderId, projectId: folderId } : {}),
    ...(f.origin ? { origin: f.origin } : {}),
  };
  const s: ToolStudy = { id: uid(), tool: 'source', name: facts.name, ...(lineId ? { workspaceId: lineId } : {}), ...(projectId ? { projectId } : {}), facts: { source: facts } as unknown as ToolStudy['facts'], uses: [], startedAt: t, createdAt: t, updatedAt: t };
  await putStudy(s, undefined, checks);
  return (await allSources()).find(x => x.id === s.id);
}

/* ------------------------------------------------------------------ a source, by its id */
type Resolved =
  | { kind: 'workbook'; source?: Source; fileId: string; name: string }
  | { kind: 'dataset'; dataset: Dataset; source?: Source };

async function datasetFor(id: string, ctx: CapCtx): Promise<Dataset | { why: string }> {
  const [kind, ref] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  if (kind === 'stops' || kind === 'tests' || (kind === 'problems' && ref !== 'all')) {
    const w = await getWorkspace(ref);
    if (!w) return { why: 'There is no line with that id on this device — find it first.' };
    if (kind === 'stops') return stopsDataset(w, await listObservations(w.id));
    if (kind === 'tests') {
      const [tests, programs, assets] = await Promise.all([listAllTests(), listAllPrograms(), listAllAssets()]);
      return testsDataset(w, tests, programs, assets, p => (p.workspaceId ?? p.lineId) === w.id);
    }
    return problemsDataset(w, (await listAllSnags()).filter(s => s.workspaceId === w.id), [w], ctx.now);
  }
  /* what a business's own system sent through a data connection (docs/DATA-CONNECTIONS.md): one line's, or every line's on this device */
  if (kind === 'production') {
    const lines = await listWorkspaces();
    const w = ref === 'all' ? undefined : lines.find(l => l.id === ref);
    if (ref !== 'all' && !w) return { why: 'There is no line with that id on this device — find it first.' };
    const rows = await listProduction(w?.id);
    const hand = w ? undefined : await handScope();
    return productionDataset(w ?? { id: 'all', name: 'Every line' }, hand ? rows.filter(r => hand.line(r.workspaceId)) : rows, lines, await listConnections());
  }
  if (kind === 'problems') {
    const hand = await handScope();
    return problemsDataset({ id: 'all', name: 'Every line' }, (await listAllSnags()).filter(s => hand.record(s)), await listWorkspaces(), ctx.now);
  }
  if (kind === 'readings') {
    const s = await getStudy(ref);
    if (!s || s.deletedAt) return { why: 'There is no study with that id on this device.' };
    return readingsDataset(s);
  }
  if (kind === 'import') {
    const c = await conversation(ctx);
    const imp = c.ok ? ((c.s.facts as { imports?: ColleagueImport[] }).imports ?? []).find(x => x.id === ref) : undefined;
    if (!imp) return { why: 'That imported file is not in this conversation.' };
    const fields: Field[] = [
      { name: 'reason', type: 'text', means: `the reason column of the file (“${imp.columns.reason}”)` },
      { name: 'minutes', type: 'number', unit: 'min', means: imp.columns.minutes ? `the file’s “${imp.columns.minutes}”` : 'not in the file' },
      { name: 'events', type: 'number', means: imp.columns.count ? `the file’s “${imp.columns.count}”` : 'not in the file' },
      { name: 'line', type: 'text', means: imp.columns.line ? `the file’s “${imp.columns.line}”` : 'not in the file' },
      { name: 'date', type: 'date', means: imp.columns.date ? `the file’s “${imp.columns.date}”` : 'not in the file' },
    ];
    return {
      id, name: imp.name, kind: 'stops', fields,
      rows: imp.rows.map(r => [r.category, r.mins ?? null, r.events ?? null, r.line ?? null, r.at ? isoDay(r.at) : null]),
      refs: imp.rows.map((_r, i) => `${imp.name} row ${i + 2}`),
      limits: [`Imported from ${imp.name} — what the file says, not measured in the app.${imp.skipped.length ? ` ${imp.skipped.length} rows could not be read.` : ''}`],
    };
  }
  return { why: `“${id}” is not a source id — use list_sources or resolve_source for one.` };
}

export async function resolveId(id: string, ctx: CapCtx, staged?: StagedDashboardFiles): Promise<Resolved | { why: string }> {
  if (id.startsWith('file:') || id.startsWith('wb-') || !id.includes(':')) {
    const key = id.startsWith('file:') ? id.slice(5) : id;
    const all = await allSources();
    const s = all.find(x => x.id === key || x.facts.fileId === key);
    if (s) {
      const st = await standingNow(s, ctx, staged);
      if (!st.in) return { why: notInHandSaid(s, st) };
      const scope = await chatScopeOf(ctx);
      if (scope && !fileInScope(s, scope) && !await canReviewCustomers(ctx)) return { why: notInChatSaid(s.facts.name, scope) };
      if (s.facts.kind === 'workbook') {
        if (s.facts.status !== 'ready' && s.facts.status !== 'partial') return { why: `“${s.facts.name}” was not read (${s.facts.status}) — attach it again to read it.` };
        return { kind: 'workbook', source: s, fileId: s.facts.fileId, name: s.facts.name };
      }
      const originalChat = s.facts.conversationId;
      const reader = originalChat && originalChat !== ctx.conversationId && await canReviewCustomers(ctx)
        ? { ...ctx, conversationId: originalChat } : ctx;
      const d = await datasetFor(`import:${s.facts.fileId}`, reader);
      return 'why' in d ? d : { kind: 'dataset', dataset: { ...d, name: s.facts.name }, source: s };
    }
    // A saved chat may still name an old attachment. Do not re-open a
    // removed workbook through the pre-register fallback.
    if ((await listAllStudies()).some(row=>{
      const source=registeredSource(row);
      return source?.facts.inBinAt && (source.id===key || source.facts.fileId===key);
    })) return {why:'This source is unavailable. Check the workbook bin in the client workspace.'};
    const c = await conversation(ctx);
    const pending = staged?.files.find(w => w.id === key);
    if (pending && staged && c.ok) {
      staged.check(c.s);
      return {kind:'workbook',fileId:pending.id,name:pending.name};
    }
    const wb = c.ok ? ((c.s.facts as { workbooks?: ColleagueWorkbook[] }).workbooks ?? []).find(w => w.id === key) : undefined;
    if (wb) {
      staged?.guardAttachment(wb);
      return { kind: 'workbook', fileId: wb.id, name: wb.name };
    }
    return { why: `There is no file “${id}” in the register — list_sources or resolve_source finds it.` };
  }
  const d = await datasetFor(id, ctx);
  return 'why' in d ? d : { kind: 'dataset', dataset: d };
}

/** Every lookup’s other side, resolved with the customer guard (docs/LUNA-ANALYSIS.md A4, rule 6). */
async function resolveLookupSides(ctx: CapCtx, lookups: readonly Lookup[] | undefined, staged?: StagedDashboardFiles): Promise<LookupSides | { why: string }> {
  const sides: LookupSides = new Map();
  for (const l of lookups ?? []) {
    const key = lookupSideKey(l);
    if (sides.has(key) || (l.source && sides.has(l.source))) continue;
    if (l.source) {
      const guard = await readOutOfHand({ source: l.source }, ctx);
      if (guard) return { why: guard };
      const r = await resolveId(l.source, ctx, staged);
      if ('why' in r) return { why: r.why };
      if (r.kind === 'dataset') { sides.set(key, r.dataset); if (l.source) sides.set(l.source, r.dataset); continue; }
      let p;
      try { p = await (await import('../lib/workbook/carry')).profileHere(r.fileId, r.name); } catch (e) { return { why: e instanceof Error ? e.message : `“${r.name}” could not be read on this device.` }; }
      const sheetName = l.sheet;
      const sh = sheetName
        ? p.sheets.find(x => x.name.toLowerCase() === sheetName.toLowerCase())
        : p.sheets.filter(x => x.read).length === 1 ? p.sheets.find(x => x.read) : undefined;
      if (!sh) return { why: l.sheet ? `“${r.name}” has no sheet “${l.sheet}”.` : `“${r.name}” has ${p.sheets.length} sheets — say which in the lookup’s sheet.` };
      const rows = await workbooks().rows(r.fileId, { sheet: sh.name, limit: 5000 });
      const fields: Field[] = rows.columns.map(n => ({ name: n, type: 'text' as const, means: '' }));
      const cells = rows.rows.map(row => rows.columns.map(c => row.cells[c]?.value ?? null));
      const ds: Dataset = { id: l.source, name: `${r.name} › ${sh.name}`, kind: 'stops', fields, rows: cells, refs: rows.rows.map(row => row.cells[rows.columns[0]]?.ref ?? `row ${row.row}`), limits: [] };
      sides.set(key, ds); sides.set(l.source, ds);
      continue;
    }
    if (l.sheet) continue; /* another sheet of the same workbook: resolved in runQuery */
  }
  return sides;
}

/* ------------------------------------------------------------------ a question of any source, for the other capabilities (dig.ts) */
export interface SourceField { name: string; type: string; distinct?: number; unique?: boolean }
export type Asked = { ok: true; result: QueryResult; name: string; sheet?: string; kind: 'workbook' | 'dataset'; id: string; sourceId?: string; workspaceId?: string; limits: string[] } | { ok: false; why: string; cannot?: CapResult };

/** What a source holds, field by field (its type, how many values) — the sheet's when it is a workbook. */
export async function fieldsOfSource(ctx: CapCtx, source: string, sheet?: string): Promise<{ ok: true; fields: SourceField[]; sheet?: string; name: string } | { ok: false; why: string }> {
  const r = await resolveId(source, ctx);
  if ('why' in r) return { ok: false, why: r.why };
  if (r.kind === 'workbook') {
    let p;
    try { p = await (await import('../lib/workbook/carry')).profileHere(r.fileId, r.name); } catch (e) { return { ok: false, why: e instanceof Error ? e.message : `“${r.name}” could not be read on this device.` }; }
    const sh = sheet ? p.sheets.find(x => x.name.toLowerCase() === sheet.toLowerCase()) : p.sheets.filter(x => x.read).length === 1 ? p.sheets.find(x => x.read) : undefined;
    if (!sh) return { ok: false, why: sheet ? `“${r.name}” has no sheet “${sheet}” — it has ${p.sheets.map(x => x.name).join(', ')}.` : `“${r.name}” has ${p.sheets.length} sheets (${p.sheets.map(x => x.name).join(', ')}) — say which.` };
    return { ok: true, name: r.name, sheet: sh.name, fields: sh.columns.map(c => ({ name: c.name, type: c.type, ...(c.distinct !== undefined ? { distinct: c.distinct } : {}), ...(c.unique ? { unique: true } : {}) })) };
  }
  const cov = fieldCoverage(r.dataset);
  return { ok: true, name: r.dataset.name, fields: cov.map(c => ({ name: c.name, type: c.type, distinct: c.type === 'text' || c.type === 'yes/no' ? new Set(r.dataset.rows.map(row => row[r.dataset.fields.findIndex(f => f.name === c.name)]).filter(v => v !== null && v !== '')).size : undefined })) };
}

/** One question of a source, worked by its own code — the result, or why it cannot be (a field it does not hold: `cannot`). */
export async function askSource(ctx: CapCtx, source: string, sheet: string | undefined, q: Omit<Query, 'sheet'>, weekSources?: string[], staged?: StagedDashboardFiles): Promise<Asked> {
  /* asked by the app's own code (a result asked again for a report, a join's side asked in full) — so the two things a capability's
     own check does are done HERE: only a plain question can be asked (a kept variance or change holds no measures, and used to
     throw), and one customer's records are never read while another is in hand, or once it is archived (capabilities/hand) */
  if (!Array.isArray((q as Partial<Query>).measures)) return { ok: false, why: 'it is not a plain question of a source, so it cannot be asked again as it stands' };
  if (source.startsWith('dashboard:')) return (await import('../colleague/dashboardTracking')).askDashboardSource(ctx,source,sheet,q);
  const out = await readOutOfHand({ source }, ctx);
  if (out) return { ok: false, why: out };
  const r = await resolveId(source, ctx, staged);
  if ('why' in r) return { ok: false, why: r.why };
  if (r.kind === 'workbook') {
    let p;
    try { p = await (await import('../lib/workbook/carry')).profileHere(r.fileId, r.name); } catch (e) { return { ok: false, why: e instanceof Error ? e.message : `“${r.name}” could not be read on this device.` }; }
    const sh = sheet ? p.sheets.find(x => x.name.toLowerCase() === sheet.toLowerCase()) : p.sheets.filter(x => x.read).length === 1 ? p.sheets.find(x => x.read) : undefined;
    if (!sh) return { ok: false, why: sheet ? `“${r.name}” has no sheet “${sheet}” — it has ${p.sheets.map(x => x.name).join(', ')}.` : `“${r.name}” has ${p.sheets.length} sheets (${p.sheets.map(x => x.name).join(', ')}) — say which.` };
    const miss = missingFields({ fields: sh.columns.map(cl => ({ name: cl.name, type: 'text' as const, means: '' })) }, q);
    if (miss.length) return { ok: false, why: 'cannot', cannot: cannot(r.name, miss, sh.columns.map(cl => cl.name), []) };
    const sides = await resolveLookupSides(ctx, q.lookups, staged);
    if ('why' in sides) return { ok: false, why: sides.why };
    const weeks: string[] = [];
    for (const sourceId of weekSources ?? []) {
      const denied = await readOutOfHand({source:sourceId}, ctx);
      if (denied) return {ok:false, why:denied};
      const member = await resolveId(sourceId, ctx, staged);
      if ('why' in member || member.kind !== 'workbook') return {ok:false, why:'A weekly workbook is no longer available.'};
      if (member.fileId === r.fileId || weeks.includes(member.fileId)) return {ok:false, why:'The same weekly workbook was included twice.'};
      try { await (await import('../lib/workbook/carry')).profileHere(member.fileId, member.name); }
      catch { return {ok:false, why:member.name + ' is unavailable on this device.'}; }
      weeks.push(member.fileId);
    }
    try { return { ok: true, result: await workbooks().query(r.fileId, { ...q, sheet: sh.name }, sides, weeks.length ? weeks : undefined), name: r.name, sheet: sh.name, kind: 'workbook', id: r.fileId, ...(r.source ? { sourceId: r.source.id, workspaceId:r.source.lineId } : {}), limits: [] }; } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) }; }
  }
  const sides = await resolveLookupSides(ctx, q.lookups, staged);
  if ('why' in sides) return { ok: false, why: sides.why };
  const miss = missingFields(r.dataset, q);
  if (miss.length) return { ok: false, why: 'cannot', cannot: cannot(r.dataset.name, miss, r.dataset.fields.map(f => f.name), r.dataset.limits) };
  try { return { ok: true, result: runTable(r.dataset, q, sides), name: r.dataset.name, kind: 'dataset', id: r.dataset.id, ...(r.source ? { sourceId: r.source.id, workspaceId:r.source.lineId } : {}), limits: r.dataset.limits }; } catch (e) { return { ok: false, why: e instanceof TableError ? e.message : String(e) }; }
}

/** A RESULT IN FULL (22 November, docs/LUNA-ANALYSIS.md A5). A result is kept with its first sixty groups and was asked for fifty
 *  at most: joined on that list, every label past the cut was said to be "only in" the other result. So a side that shows fewer
 *  groups than it has is asked again of its source for every group — the same question, the engines' own limit. One that cannot be
 *  asked again as it stands is handed back as it is (the join then SAYS it shows fewer than it has): itself a join, a change or a
 *  variance; a condition or a top that takes groups out on purpose; a question that asked for its top few (fewer than the usual
 *  twenty-five) — "the top ten against the top ten" stays ten; and another customer's or an archived customer's records. */
export async function wholeResult(ctx: CapCtx, r: DataResult): Promise<DataResult> {
  const q = r.query as Record<string, unknown>;
  if (r.result.groupsTotal <= r.result.groups.length || q.join || q.explain || q.having || r.result.top || !Array.isArray(q.measures)) return r;
  if (typeof q.limit === 'number' && q.limit < DEFAULT_QUERY_GROUPS) return r;
  const { sheet, ...qq } = q as Omit<Query, 'sheet'> & { sheet?: string };
  try {
    const again = await askSource(ctx, r.source.kind === 'workbook' ? r.source.sourceId ?? r.source.id : r.source.id, sheet ?? r.source.sheet, { ...(qq as Omit<Query, 'sheet'>), limit: LIMIT_MAX });
    return again.ok ? { ...r, result: again.result } : r;
  } catch { return r; }
}

/** A result kept on the conversation (a question asked by another capability — a change, a join), with its id. */
export async function keepResult(ctx: CapCtx, r: Omit<DataResult, 'id' | 'at'>): Promise<DataResult | { why: string }> {
  const c = await conversation(ctx);
  if (!c.ok) return { why: c.why };
  const kept: DataResult = { ...r, id: `R${uid().slice(0, 6)}`, at: ctx.now, result: { ...r.result, groups: keptGroups(r.result.groups, GROUPS_KEPT, !!r.result.top) } };
  await writeOutputs(c.s.id, o => ({ results: [...o.results, kept].slice(-RESULTS_KEPT) }));
  return kept;
}
/** A pack made in code (lib/workbook/lookPack): its results, charts and report kept on the conversation as any others are. */
export async function keepPack(ctx: CapCtx, pack: { results: DataResult[]; charts: Chart[]; report: ConvReport }): Promise<{ ok: true } | { ok: false; why: string }> {
  const c = await conversation(ctx);
  if (!c.ok) return { ok: false, why: c.why };
  await writeOutputs(c.s.id, o => ({ results: [...o.results, ...pack.results].slice(-RESULTS_KEPT), charts: [...o.charts, ...pack.charts].slice(-40), reports: [...o.reports.filter(r => r.id !== pack.report.id), pack.report] }));
  return { ok: true };
}
export const resultsOfConversation = async (ctx: CapCtx): Promise<Map<string, DataResult>> => {
  const c = await conversation(ctx);
  return c.ok ? resultMap(outputsOf(c.s)) : new Map();
};

/* ── list_sources ── */
export const listSources: Capability = {
  name: 'list_sources', title: 'What there is to look at', kind: 'read',
  validate: raw => checkObject(raw ?? {}, { lineId: ID('the line'), projectId: ID('the project'), client: { kind: 'string', label: 'the client', max: 120 } }),
  allowed: anyone,
  async run(ctx, input: { lineId?: string; projectId?: string; client?: string }): Promise<CapResult> {
    const name = await lineNames();
    const line = input.lineId ? await getWorkspace(input.lineId) : undefined;
    const client = input.client?.trim() || line?.clientName?.trim();
    const hand = await candidatesForRequest(ctx, { client });
    /* FILES, never readings (22 November): a linked file read again each time it changed is ONE file — its earlier readings are
       kept in the register and counted in a clause, not listed as twelve files of one name */
    const older = earlierReadings(hand);
    const files = hand.filter(s => !older.has(s.id));
    const native: { id: string; name: string; rows: number; limits: string[] }[] = [];
    if (line) {
      for (const k of ['stops', 'tests', 'problems', 'production'] as const) { const d = await datasetFor(`${k}:${line.id}`, ctx); if (!('why' in d) && (k !== 'production' || d.rows.length)) native.push({ id: d.id, name: d.name, rows: d.rows.length, limits: d.limits }); }
      for (const s of (await listAllStudies()).filter(x => x.workspaceId === line.id && !x.deletedAt && Array.isArray(x.facts?.readings) && (x.facts.readings as unknown[]).length)) native.push({ id: `readings:${s.id}`, name: `${s.name} — readings`, rows: (s.facts.readings as { struck?: boolean }[]).filter(r => !r.struck).length, limits: [] });
    }
    const says = [
      files.length ? `${plural(files.length, 'file')} in the register${client ? ` for ${client} (or none named)` : ''}: ${files.slice(0, 12).map(s => sourceSaid(s, name)).join('; ')}${files.length > 12 ? `; … and ${plural(files.length - 12, 'older file')} not listed here (resolve_source finds one by its name)` : ''}.${older.size ? ` (${plural(older.size, 'earlier reading')} of linked files kept as read — resolve_source with a date finds one.)` : ''}` : `No file in the register${client ? ` for ${client}` : ''}.`,
      line ? `${line.name}’s own records: ${native.map(n => `${n.name} — ${plural(n.rows, 'row')} [${n.id}]`).join('; ') || 'none'}.` : 'Give a line to list its own records (stops, program trials, problems, study readings).',
    ].join(' ');
    return { ok: true, says, refs: line ? [lineRef(line)] : [], data: { files: files.map(s => ({ id: s.id, name: s.facts.name, fileName: s.facts.fileName, at: s.at, status: s.facts.status, description: s.facts.description ?? null, line: name(s.lineId) ?? null, sheets: (s.facts.sheets ?? []).map(x => x.name) })), records: native } };
  },
};

/* ── resolve_source ── */
export const resolveSourceCap: Capability = {
  name: 'resolve_source', title: 'Which file', kind: 'read',
  validate: raw => checkObject(raw, { words: { kind: 'string', label: 'what the person called it', required: true, max: 200 } }),
  allowed: anyone,
  async run(ctx, input: { words: string }): Promise<CapResult> {
    const name = await lineNames();
    let all = await candidatesForRequest(ctx, { words: input.words });
    const h = await handNow();
    all = all.map(s => ({ ...s, facts: { ...s.facts, client: customerOfSource(s, h.ac, h.lineClient) } }));
    const generic = new Set(['the', 'use', 'open', 'show', 'me', 'an', 'a', 'for', 'at', 'from', 'archived', 'customer', 's', 'excel', 'workbook', 'spreadsheet', 'file']);
    const tokens = (v: string): string[] => v.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const customers = new Set(all.map(s => s.facts.client || '').filter(Boolean));
    const onlyCustomer = customers.size === 1 && [...customers].every(c => {
      const terms = new Set(tokens(c));
      const said = tokens(input.words);
      return [...terms].every(t => said.includes(t)) && said.every(t => terms.has(t) || generic.has(t));
    });
    const older = earlierReadings(all);
    const latest = onlyCustomer ? all.filter(s => !older.has(s.id)) : [];
    const r = latest.length > 1 ? { ask: latest.slice(0, 6) } : resolveSource(all, input.words, ctx.now, name);
    /* the files there are — a linked file once, whatever number of times it has been read again */
    const files = all.filter(s => !older.has(s.id));
    if ('none' in r) return { ok: true, says: `No file in the register matches “${input.words}”${files.length ? ` — there ${files.length === 1 ? 'is' : 'are'} ${plural(files.length, 'file')}: ${files.slice(0, 8).map(s => `“${s.facts.name}”`).join(', ')}` : ''}. Say so; never pick one.`, refs: [], data: { match: 'none' } };
    if ('ask' in r) return { ok: true, says: `More than one file could be meant by “${input.words}”: ${r.ask.map(s => sourceSaid(s, name)).join('; ')}. Ask which, naming each — never pick one.`, refs: [], data: { match: 'ask', candidates: r.ask.map(s => ({ id: s.id, name: s.facts.name, fileName: s.facts.fileName, at: s.at })) } };
    if (ctx.userId && ctx.conversationId) {
      const scope = await chatScopeOf(ctx);
      const ordinary = standingOf(r.one, h.ac, h.lineClient).in && (!scope || fileInScope(r.one, scope));
      const conv = await conversation(ctx);
      if (conv.ok && (!ordinary || (conv.s.facts as { ownerSource?: unknown }).ownerSource)) await rememberOwnerSource(ctx, r.one);
    }
    const why = matchSources(all, input.words, ctx.now, name)[0]?.why ?? [];
    return { ok: true, says: `“${input.words}” is ${sourceSaid(r.one, name)} (matched by ${why.join(', ') || 'its name'}).`, refs: [], data: { match: 'one', id: r.one.id } };
  },
};

/* ── name_source ── */
interface NameIn { sourceId: string; name?: string; suggested?: boolean; description?: string; lineId?: string; projectId?: string; client?: string; machine?: string }
export const nameSource: Capability = {
  name: 'name_source', title: 'Name the file', kind: 'write',
  validate: raw => {
    const c = checkObject(raw, {
      sourceId: ID('the file', true), name: { kind: 'string', label: 'its name', max: 120 }, suggested: { kind: 'bool', label: 'whether Luna suggested the name' },
      description: { kind: 'string', label: 'what it holds', max: 400 }, lineId: ID('the line'), projectId: ID('the project'),
      client: { kind: 'string', label: 'the client', max: 120 }, machine: { kind: 'string', label: 'the machine', max: 120 },
    });
    if (c.ok && !['name', 'description', 'lineId', 'projectId', 'client', 'machine'].some(k => (c.input as Record<string, unknown>)[k])) return { ok: false, why: 'Say what to set — a name, a description, or what it is about.' };
    return c;
  },
  allowed: (ctx: CapCtx, input: NameIn) => mayEdit(ctx, input.projectId),
  async preview(_ctx, input: NameIn) {
    const s = (await allSources()).find(x => x.id === input.sourceId);
    const line = input.lineId ? await getWorkspace(input.lineId) : undefined;
    const bits = [input.name ? `call it “${input.name.trim()}”${input.suggested ? ' (Luna’s suggestion)' : ''}` : '', input.description ? `describe it as “${input.description.trim()}”` : '', line ? `put it on ${line.name}` : '', input.client ? `for ${input.client}` : '', input.machine ? `about the ${input.machine}` : ''].filter(Boolean);
    return `For ${s ? `“${s.facts.name}” (${s.facts.fileName})` : 'the file'}: ${bits.join(', ')}. Its contents are not changed.`;
  },
  async run(ctx, input: NameIn): Promise<CapResult> {
    const s = (await allSources()).find(x => x.id === input.sourceId);
    if (!s) return { ok: false, why: 'There is no such file in the register.' };
    const st = await standingNow(s, ctx);
    if (!st.in) return { ok: false, why: notInHandSaid(s, st) };
    const clash = input.name ? (await allSources()).find(x => x.id !== s.id && x.facts.name.trim().toLowerCase() === input.name?.trim().toLowerCase()) : undefined;
    if (clash) return { ok: false, why: `Another file is already called “${clash.facts.name}” (${clash.facts.fileName}) — pick a name that tells them apart.` };
    if (input.lineId && !(await getWorkspace(input.lineId))) return { ok: false, why: 'There is no line with that id.' };
    await patchStudy(s.id, cur => {
      const sf = (cur.facts as { source: SourceFacts }).source;
      const next: SourceFacts = { ...sf, ...(input.name ? { name: input.name.trim(), named: input.suggested ? 'suggested' : 'person' } : {}), ...(input.description ? { description: input.description.trim(), describedBy: input.suggested ? 'luna' : 'person' } : {}), ...(input.client ? { client: input.client.trim() } : {}), ...(input.machine ? { machine: input.machine.trim() } : {}) };
      return { ...(input.name ? { name: next.name } : {}), ...(input.lineId ? { workspaceId: input.lineId } : {}), ...(input.projectId ? { projectId: input.projectId } : {}), facts: { ...cur.facts, source: next } as ToolStudy['facts'] };
    });
    const now = (await allSources()).find(x => x.id === s.id) as Source;
    void ctx;
    return { ok: true, says: `The file is ${sourceSaid(now, await lineNames())}.`, refs: [] };
  },
};

/* ── source_fields ── */
export const sourceFields: Capability = {
  name: 'source_fields', title: 'What a source holds', kind: 'read',
  validate: raw => checkObject(raw, { source: { kind: 'string', label: 'the source id', required: true, max: 120 }, sheet: { kind: 'string', label: 'the sheet', max: 120 } }),
  allowed: anyone,
  async run(ctx, input: { source: string; sheet?: string }): Promise<CapResult> {
    const r = await resolveId(input.source, ctx);
    if ('why' in r) return { ok: false, why: r.why };
    if (r.kind === 'workbook') {
      let p;
      try { p = await (await import('../lib/workbook/carry')).profileHere(r.fileId, r.name); } catch (e) { return { ok: true, says: `${e instanceof Error ? e.message : `“${r.name}” could not be read on this device.`} Nothing can be said of its figures until then.`, refs: [], data: { onDevice: false } }; }
      const sheets = input.sheet ? p.sheets.filter(s => s.name.toLowerCase() === input.sheet?.toLowerCase()) : p.sheets.filter(s => s.read);
      if (!sheets.length) return { ok: false, why: `“${r.name}” has no sheet “${input.sheet}” — it has ${p.sheets.map(s => s.name).join(', ')}.` };
      const says = sheets.map(s => `${s.name} (${s.rows.toLocaleString('en-GB')} rows): ${s.columns.map(c => `${c.name} — ${c.type}${c.counts.blank ? `, ${c.counts.blank.toLocaleString('en-GB')} blank` : ''}${c.counts.text && c.type === 'number' ? `, ${c.counts.text} words` : ''}`).join('; ')}`).join(' · ');
      let unread = '';
      if (p.notRead.length) {
        unread = ` Not read: ${p.notRead.map(x => `${x.what} — ${x.detail}`).join(' · ')}.`;
        if (unread.length > 1500) unread = `${unread.slice(0, 1400)}…`;
      }
      return { ok: true, says: `“${r.name}” holds — ${says}.${unread}`, refs: [], data: { sheets: sheets.map(s => ({ name: s.name, rows: s.rows, fields: s.columns.map(c => ({ name: c.name, type: c.type, blank: c.counts.blank, words: c.type === 'number' ? c.counts.text : 0 })) })) } };
    }
    const cov = fieldCoverage(r.dataset);
    return {
      ok: true, refs: [],
      says: `${r.dataset.name} (${plural(r.dataset.rows.length, 'row')}) holds — ${cov.map(c => `${c.name} (${c.type}${c.unit ? `, ${c.unit}` : ''}): recorded on ${c.recorded} of ${c.of}${c.calc ? `, worked out as ${c.calc}` : ''}${c.top?.length ? `; e.g. ${c.top.slice(0, 4).map(([v, n]) => `${v} ×${n}`).join(', ')}` : ''}`).join('; ')}. What it cannot hold: ${r.dataset.limits.join(' ')}`,
      data: { fields: cov, limits: r.dataset.limits },
    };
  },
};

/* ── query_data ── */
type QIn = Omit<Query, 'sheet'> & { source: string; sheet?: string; title: string; from?: string };
const MEASURE_OPS = ['sum', 'avg', 'min', 'max', 'count', 'distinct', 'median', 'p10', 'p25', 'p75', 'p90', 'stdev'];
const FILTER_OPS = ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'blank', 'notblank'];
function checkQuery(raw: unknown): Checked<QIn> {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return { ok: false, why: 'The question is missing.' };
  if (typeof o.source !== 'string' || !o.source.trim()) return { ok: false, why: 'source: the source id (from list_sources or resolve_source).' };
  if (typeof o.title !== 'string' || !o.title.trim()) return { ok: false, why: 'title: what the result is, in a few words ("Downtime minutes by shift").' };
  const measures = Array.isArray(o.measures) ? o.measures as { op?: string; column?: string }[] : [];
  if (!measures.length || measures.length > 6 || measures.some(m => !MEASURE_OPS.includes(String(m?.op)) || (m.op !== 'count' && typeof m.column !== 'string'))) return { ok: false, why: 'measures: one to six of sum, avg, min, max, count, distinct, median, p10, p25, p75, p90 or stdev, each with its field (count may have none).' };
  const filters = Array.isArray(o.filters) ? o.filters as { column?: string; op?: string }[] : [];
  if (filters.length > 8 || filters.some(f => typeof f?.column !== 'string' || !FILTER_OPS.includes(String(f.op)))) return { ok: false, why: 'filters: up to eight, each a field and an op.' };
  const groupBy = Array.isArray(o.groupBy) ? o.groupBy.filter((g): g is string => typeof g === 'string').slice(0, 3) : [];
  const time = o.time && typeof o.time === 'object' ? o.time as { column?: string; by?: string } : undefined;
  if (time && (typeof time.column !== 'string' || !['day', 'week', 'month', 'year'].includes(String(time.by)))) return { ok: false, why: 'time: a date field and by day, week, month or year.' };
  /* figures worked from the measures — a rate, a share, a change, a running total, a rank (lib/workbook/derive) */
  const derive = readDerive(o.derive);
  if (typeof derive === 'string') return { ok: false, why: derive };
  /* parts of a date as fields of the question — a weekday, an hour, a quarter (lib/workbook/parts) */
  const parts = readParts(o.parts);
  if (typeof parts === 'string') return { ok: false, why: parts };
  const lookups = readDataLookups(o.lookups);
  if (typeof lookups === 'string') return { ok: false, why: lookups };
  const calcs = readCalcs(o.calcs);
  if (typeof calcs === 'string') return { ok: false, why: calcs };
  /* which groups are shown: a condition on a figure, the top few within each group (lib/workbook/groups) */
  const having = readHaving(o.having);
  if (typeof having === 'string') return { ok: false, why: having };
  const top = readTop(o.top);
  if (typeof top === 'string') return { ok: false, why: top };
  const order = o.order && typeof o.order === 'object' ? o.order as { by?: unknown; desc?: unknown } : undefined;
  if (order && !(order.by === 'group' || (typeof order.by === 'number' && Number.isInteger(order.by) && order.by >= 0 && order.by < measures.length + derive.length))) return { ok: false, why: 'order.by is "group" or the position of a measure or a derived figure (0 for the first measure; the derived figures follow the measures).' };
  return {
    ok: true,
    input: {
      source: o.source.trim(), title: o.title.trim().slice(0, 120), measures: measures as Query['measures'], filters: filters as Query['filters'], groupBy,
      ...(derive.length ? { derive } : {}), ...(parts.length ? { parts } : {}), ...(lookups.length ? { lookups } : {}), ...(calcs.length ? { calcs } : {}), ...(having.length ? { having } : {}), ...(top ? { top } : {}),
      ...(time ? { time: time as Query['time'] } : {}), ...(typeof o.sheet === 'string' ? { sheet: o.sheet } : {}),
      ...(order ? { order: { by: order.by as 'group', ...(typeof order.desc === 'boolean' ? { desc: order.desc } : {}) } } : {}),
      limit: typeof o.limit === 'number' ? Math.max(1, Math.min(50, Math.round(o.limit))) : DEFAULT_QUERY_GROUPS,
      ...(typeof o.from === 'string' ? { from: o.from } : {}),
    },
  };
}
const plain = (v: number | string | null) => (v === null ? 'not recorded' : typeof v === 'number' ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-GB') : String(Math.round(v * 100) / 100)) : v);
export function resultSaid(r: QueryResult, max = 12): string {
  const head = `${r.rowsMatched.toLocaleString('en-GB')} of ${r.rowsScanned.toLocaleString('en-GB')} rows`;
  /* a derived figure is said as what it is — a share as a percentage, a rate with enough figures to quote (lib/workbook/derive) */
  const n2 = (v: number | string | null | undefined, i: number): string => derivedSaid(v ?? null, derivedAt(r, i)) ?? plain(v ?? null);
  if (!r.groups.length) return `${head}: ${r.measures.map((m, i) => `${m} ${n2(r.totals[i], i)}`).join(', ')}.`;
  /* A RESULT THAT IS CUT SAYS SO (21 November, the audit — "results are cut before she reads them, and she is not told"): the groups
     not said here — past `max`, or past the limit the question asked for — are counted, and the totals are said to be of every
     group, so a share is never taken of only the ones shown */
  /* ASKED WITH `top` (lib/workbook/groups — A6): said block by block — every value of the first thing grouped by with its top few
     and its others — so she reads every line's top three, never the first dozen rows of the first three lines */
  const blocked = r.top ? blocksSaid(r.groups, (v, i) => n2(v, i)) : undefined;
  const shown = blocked ? blocked.shown : Math.min(max, r.groups.length), more = r.groupsTotal - shown;
  const said = blocked ? blocked.text : r.groups.slice(0, shown).map(g => `${g.key.join(' · ')}: ${g.values.map((v, i) => n2(v, i)).join(', ')}`).join('; ');
  return `${head}; ${said}${more > 0 ? `; … ${more.toLocaleString('en-GB')} more group${more === 1 ? '' : 's'} not shown` : ''}. Totals${more > 0 ? ` (of all ${r.groupsTotal.toLocaleString('en-GB')} groups)` : ''}: ${r.measures.map((m, i) => `${m} ${n2(r.totals[i], i)}`).join(', ')}.`;
}

export const queryData: Capability = {
  name: 'query_data', title: 'Work it out', kind: 'read',
  validate: raw => checkQuery(raw),
  allowed: anyone,
  async run(ctx, input: QIn): Promise<CapResult> {
    const c = await conversation(ctx);
    if (!c.ok) return c;
    if (input.source.startsWith('dashboard:')) {
      const {source,title,from,sheet,...query} = input;
      const answer = await askSource(ctx,source,sheet,query);
      if (!answer.ok) return {ok:false,why:answer.why};
      const result = await keepResult(ctx,{title,query:{...query,sheet:answer.sheet},source:{kind:answer.kind,id:source,name:answer.name,sheet:answer.sheet,sourceId:source},result:answer.result,...(from ? {from} : {})});
      if ('why' in result) return {ok:false,why:result.why};
      const ref:CapRef = {kind:'result',id:result.id,label:title,href:''};
      return {ok:true,refs:[ref],show:ref,data:{resultId:result.id,result:result.result},
        says:[title,resultSaid(result.result),...result.result.notes].join(' · ')};
    }
    const r = await resolveId(input.source, ctx);
    if ('why' in r) return { ok: false, why: r.why };
    const { source: _s, title, from, sheet, ...q } = input;
    let result: QueryResult, srcName: string, sheetName: string | undefined;
    if (r.kind === 'workbook') {
      let p;
      try { p = await (await import('../lib/workbook/carry')).profileHere(r.fileId, r.name); } catch (e) { return { ok: true, says: `${e instanceof Error ? e.message : `“${r.name}” could not be read on this device.`} Nothing can be said of its figures until then.`, refs: [], data: { answered: false, why: 'not on this device' } }; }
      const sh = sheet ? p.sheets.find(s => s.name.toLowerCase() === sheet.toLowerCase()) : p.sheets.filter(s => s.read).length === 1 ? p.sheets.find(s => s.read) : undefined;
      if (!sh) return { ok: false, why: sheet ? `“${r.name}” has no sheet “${sheet}” — it has ${p.sheets.map(s => s.name).join(', ')}.` : `“${r.name}” has ${p.sheets.length} sheets (${p.sheets.map(s => s.name).join(', ')}) — say which.` };
      const fieldsOf = { fields: sh.columns.map(cl => ({ name: cl.name, type: 'text' as const, means: '' })) };
      const miss = missingFields(fieldsOf, q);
      if (miss.length) return cannot(r.name, miss, sh.columns.map(cl => cl.name), []);
      const sides = await resolveLookupSides(ctx, q.lookups);
      if ('why' in sides) return { ok: false, why: sides.why };
      try { result = await workbooks().query(r.fileId, { ...q, sheet: sh.name }, sides); } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) }; }
      srcName = r.name; sheetName = sh.name;
    } else {
      const miss = missingFields(r.dataset, q);
      if (miss.length) return cannot(r.dataset.name, miss, r.dataset.fields.map(f => f.name), r.dataset.limits);
      const sides = await resolveLookupSides(ctx, q.lookups);
      if ('why' in sides) return { ok: false, why: sides.why };
      try { result = runTable(r.dataset, q, sides); } catch (e) { return { ok: false, why: e instanceof TableError ? e.message : String(e) }; }
      srcName = r.dataset.name;
    }
    const kept: DataResult = {
      id: `R${uid().slice(0, 6)}`, title, at: ctx.now, query: { ...q, ...(sheetName ? { sheet: sheetName } : {}) },
      source: { kind: r.kind, id: r.kind === 'workbook' ? r.fileId : r.dataset.id, name: srcName, ...(sheetName ? { sheet: sheetName } : {}), ...(r.source ? { sourceId: r.source.id, workspaceId:r.source.lineId } : {}) },
      result: { ...result, groups: keptGroups(result.groups, GROUPS_KEPT, !!result.top) },
      ...(from ? { from } : {}),
    };
    await writeOutputs(c.s.id, o => ({ results: [...o.results, kept].slice(-RESULTS_KEPT) }));
    const empty = result.rowsMatched === 0;
    const says = `${title} [result ${kept.id}] — from ${srcName}${sheetName ? ` › ${sheetName}` : ''}: ${empty ? 'no row matches — nothing to say, which is not the same as zero.' : resultSaid(result)}${result.skipped.length ? ` Could not use: ${result.skipped.map(s => `${s.count} in ${s.measure} (${s.refs.slice(0, 3).join(', ')})`).join('; ')}.` : ''}${result.notes.length ? ` ${result.notes.join(' ')}` : ''}${r.kind === 'dataset' && r.dataset.limits.length ? ` (${r.dataset.limits[0]})` : ''}`;
    /* the result comes into view beside the conversation as the work (docs/LUNAR-ENVIRONMENT.md, the work pane) */
    const ref: CapRef = { kind: 'result', id: kept.id, label: title, href: '' };
    return { ok: true, says, refs: [ref], show: ref, data: { resultId: kept.id, result: kept.result } };
  },
};
function cannot(name: string, miss: string[], holds: string[], limits: string[]): CapResult {
  return {
    ok: true, refs: [],
    says: `This cannot be answered from ${name}: it holds no ${miss.map(m => `“${m}”`).join(', ')}. It holds ${holds.join(', ')}.${limits.length ? ` ${limits.join(' ')}` : ''} Say so plainly — what is missing and what would be needed to answer it — and never put a figure in its place.`,
    data: { answered: false, missing: miss, holds },
  };
}

/* ── make_chart / refine_chart ── */
const CHART_TYPES = ['bar', 'column', 'line', 'pie', 'pareto'];
const specFields = {
  type: { kind: 'enum' as const, label: 'the kind of chart', values: CHART_TYPES },
  title: { kind: 'string' as const, label: 'its title', max: 120 },
  measure: { kind: 'int' as const, label: 'which measure (0 for the first)', min: 0, max: 5 },
  percent: { kind: 'bool' as const, label: 'as percentages of the total shown' },
  exclude: { kind: 'strings' as const, label: 'categories left out', max: 30 },
  only: { kind: 'strings' as const, label: 'only these categories', max: 30 },
  top: { kind: 'int' as const, label: 'only the largest n', min: 1, max: 50 },
  target: { kind: 'num' as const, label: 'a target line' },
  targetLabel: { kind: 'string' as const, label: 'what the target is', max: 60 },
  compareResultId: { kind: 'string' as const, label: 'a result to compare with', max: 40 },
  compareLabel: { kind: 'string' as const, label: 'what the comparison is', max: 60 },
  unit: { kind: 'string' as const, label: 'the unit', max: 30 },
  xLabel: { kind: 'string' as const, label: 'the label along the bottom', max: 60 },
  yLabel: { kind: 'string' as const, label: 'the label up the side', max: 60 },
  measures: { kind: 'ints' as const, label: 'the measures to draw together', min: 0, max: 5, maxItems: 6 },
  layout: { kind: 'enum' as const, label: 'how several measures are drawn', values: ['group', 'stack', 'small'] },
  facet: { kind: 'int' as const, label: 'which group key is its own chart (-1 keeps one chart)', min: -1, max: 3 },
};
function chartSays(c: Chart, results: ReadonlyMap<string, DataResult>, change: string): CapResult {
  const spec = chartNow(c);
  const s = seriesOf(spec, results);
  if ('why' in s) return { ok: false, why: s.why };
  return { ok: true, says: `Chart ${c.id} v${c.versions.length} — ${change}: ${seriesSaid(s)}.${s.finding ? ` What it shows (drawn on it): ${s.finding}` : ''}${s.notes.length ? ` ${s.notes.join(' ')}` : ''} It is shown in the conversation with its download.`, refs: [{ kind: 'chart', id: `${c.id}@${c.versions.length}`, label: spec.title, href: '' }], show: { kind: 'chart', id: `${c.id}@${c.versions.length}`, label: spec.title, href: '' }, data: { chartId: c.id, version: c.versions.length } };
}

export const makeChart: Capability = {
  name: 'make_chart', title: 'Make a chart', kind: 'local',
  validate: raw => checkObject(raw, { resultId: { kind: 'string', label: 'the result to draw', required: true, max: 40 }, ...specFields }),
  allowed: anyone,
  async run(ctx, input: Partial<ChartSpec> & { resultId: string }): Promise<CapResult> {
    const c = await conversation(ctx);
    if (!c.ok) return c;
    const o = outputsOf(c.s);
    const res = resultMap(o);
    const r = res.get(input.resultId);
    if (!r) return { ok: false, why: `There is no result ${input.resultId} in this conversation — work it out with query_data first; a chart is drawn only from a result.` };
    if (input.compareResultId && !res.has(input.compareResultId)) return { ok: false, why: `There is no result ${input.compareResultId} to compare with.` };
    const drafted: ChartSpec = { type: 'column', measure: 0, title: r.title, ...stripUndefined(input), resultId: input.resultId } as ChartSpec;
    if (drafted.measures?.length) drafted.measure = drafted.measures[0];
    const spec = fitChart(drafted, r);
    const chart: Chart = { id: `C${uid().slice(0, 6)}`, versions: [spec], at: ctx.now };
    const check = seriesOf(spec, res);
    if ('why' in check) return { ok: false, why: check.why };
    await writeOutputs(c.s.id, x => ({ charts: [...x.charts, chart].slice(-40) }));
    return chartSays(chart, res, specChange(undefined, spec));
  },
};

export const refineChart: Capability = {
  name: 'refine_chart', title: 'Change the chart', kind: 'local',
  validate: raw => checkObject(raw, { chartId: { kind: 'string', label: 'the chart', required: true, max: 40 }, resultId: { kind: 'string', label: 'another result to draw', max: 40 }, back: { kind: 'enum', label: 'back to', values: ['previous', 'original'] }, clear: { kind: 'strings', label: 'settings to take off', max: 10 }, ...specFields }),
  allowed: anyone,
  async run(ctx, input: Partial<ChartSpec> & { chartId: string; back?: 'previous' | 'original'; clear?: string[] }): Promise<CapResult> {
    const c = await conversation(ctx);
    if (!c.ok) return c;
    const o = outputsOf(c.s);
    const res = resultMap(o);
    const chart = chartMap(o).get(input.chartId);
    if (!chart) return { ok: false, why: `There is no chart ${input.chartId} in this conversation.` };
    const now = chartNow(chart);
    let next: ChartSpec;
    if (input.back) {
      if (chart.versions.length < 2) return { ok: false, why: 'The chart has had no change to go back from.' };
      next = input.back === 'original' ? chart.versions[0] : chart.versions[chart.versions.length - 2];
    } else {
      const { chartId: _c, back: _b, clear, ...change } = input;
      next = { ...now, ...stripUndefined(change) } as ChartSpec;
      for (const k of clear ?? []) {
        delete (next as unknown as Record<string, unknown>)[k];
        if (k === 'top') next.showAll = true;
        if (k === 'facet') next.facet = -1;
      }
      if (change.top !== undefined) delete next.showAll;
      if (change.measures?.length) next.measure = change.measures[0];
      next = fitChart(next, res.get(next.resultId));
      if (change.resultId && !res.has(change.resultId)) return { ok: false, why: `There is no result ${change.resultId} in this conversation.` };
      if (change.compareResultId && !res.has(change.compareResultId)) return { ok: false, why: `There is no result ${change.compareResultId} to compare with.` };
    }
    const check = seriesOf(next, res);
    if ('why' in check) return { ok: false, why: check.why };
    const nc: Chart = { ...chart, versions: [...chart.versions, next].slice(-30) };
    await writeOutputs(c.s.id, x => ({ charts: x.charts.map(y => (y.id === chart.id ? nc : y)) }));
    return chartSays(nc, res, input.back ? `back to the ${input.back} (${specChange(now, next)})` : specChange(now, next));
  },
};
function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as Partial<T>;
}

/* ── build_report ── */
interface ReportIn { delivery?: 'pack'; reportId?: string; title?: string; form?: 'report' | 'presentation'; op?: 'add' | 'replace' | 'remove' | 'move'; sectionId?: string; after?: string; section?: Partial<ReportSection>; sections?: Partial<ReportSection>[] }
/* A WHOLE REPORT IN ONE STEP (22 November 2026 — the audit of 21 November, limit 5: "one report section a call … a find-out-why-and-
   report job takes eight to ten rounds where four would do"). `sections` is the report's sections in order, each added exactly as
   `op: add` adds one — the same check of every figure against the results it rests on, the same marks — so a four-section report is
   one step of hers where it was five. One section that cannot be added refuses the whole call, and nothing is kept. */
const SECTION_FIELDS = {
  kind: { kind: 'enum' as const, label: 'its kind', values: ['summary', 'finding', 'chart', 'table', 'recommendation', 'text', 'process'] },
  heading: { kind: 'string' as const, label: 'its heading', max: 140 }, text: { kind: 'string' as const, label: 'its words', max: 6000 },
  chartId: { kind: 'string' as const, label: 'the chart', max: 40 }, resultId: { kind: 'string' as const, label: 'the result', max: 40 },
  studyId: { kind: 'string' as const, label: 'the study whose picture this is', max: 80 },
  picture: { kind: 'enum' as const, label: 'the study picture', values: ['control', 'capability'] },
  evidence: { kind: 'strings' as const, label: 'the results it rests on', max: 10 }, by: { kind: 'enum' as const, label: 'whose view', values: ['luna', 'person'] },
};
export const REPORT_SECTIONS_MAX = 9;
/** `sections` checked one by one with the checker a single section has — or why not, naming which. */
function readSections(v: unknown): Partial<ReportSection>[] | string {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > REPORT_SECTIONS_MAX) return `sections is the report’s sections in order — at most ${REPORT_SECTIONS_MAX}, each with its kind and heading.`;
  const out: Partial<ReportSection>[] = [];
  for (const [i, s] of v.entries()) {
    const c = checkObject(s, SECTION_FIELDS);
    if (!c.ok) return `Section ${i + 1}: ${c.why}`;
    const sec = c.input as Partial<ReportSection>;
    if (!sec.kind || !sec.heading) return `Section ${i + 1} needs its kind and heading.`;
    out.push(sec);
  }
  return out;
}
function savedReportReceipt(report: ConvReport): CapResult {
  const ref = {kind: 'convreport' as const, id: report.id + '@' + report.version, label: report.title, href: ''};
  return {ok:true, says:'Already saved “' + report.title + '”.', refs:[ref], show:ref, data:{reportId:report.id, version:report.version}};
}

export const buildReport: Capability = {
  name: 'build_report', title: 'Build the report', kind: 'local',
  validate: raw => {
    /* `sections` is a list of sections, checked one by one; the rest as it always was */
    const { sections: rawSections, ...rest } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const many = readSections(rawSections);
    if (typeof many === 'string') return { ok: false, why: many };
    const c = checkObject(raw && typeof raw === 'object' ? rest : raw, {
      reportId: { kind: 'string', label: 'the report (none: a new one)', max: 40 }, title: { kind: 'string', label: 'its title', max: 140 },
      form: { kind: 'enum', label: 'report or presentation', values: ['report', 'presentation'] },
      delivery: { kind: 'enum', label: 'all output formats together', values: ['pack'] },
      op: { kind: 'enum', label: 'what to do to a section', values: ['add', 'replace', 'remove', 'move'] },
      sectionId: { kind: 'string', label: 'the section', max: 40 }, after: { kind: 'string', label: 'after which section (start for first)', max: 40 },
      section: { kind: 'object', label: 'the section', fields: SECTION_FIELDS },
    });
    return c.ok && many.length ? { ok: true, input: { ...(c.input as object), sections: many } } : c;
  },
  allowed: anyone,
  async run(ctx, input: ReportIn): Promise<CapResult> {
    const c = await conversation(ctx);
    if (!c.ok) return c;
    const target = ctx.reportEdition;
    if (target) {
      let result: ReturnType<typeof makeEdition> | undefined;
      await writeOutputs(c.s.id, current => {
        result = makeEdition(current.reports, target, ctx.now, uid);
        return 'reports' in result && result.reports ? { reports: result.reports } : {};
      });
      if (!result) return { ok: false, why: 'The conversation is unavailable.' };
      if ('why' in result) return { ok: false, why: result.why };
      const receipt = savedReportReceipt(result.report);
      if (!result.reports || !receipt.ok) return receipt;
      return { ...receipt, says: target.kind === 'rename' ? 'Renamed it “' + result.report.title + '”.'
        : 'I saved “' + result.report.title + '” separately. The original is unchanged.' };
    }
    const o = outputsOf(c.s);
    const res = resultMap(o), ch = chartMap(o);
    const operation = ctx.reportOperation;
    const previous = operation && o.reports.find(report => report.savedOperations?.includes(operation));
    if (previous) return savedReportReceipt(previous);
    let r = input.reportId ? o.reports.find(x => x.id === input.reportId) : undefined;
    if (r?.programme) return {ok:false,why:'Keep that programme edition intact. Ask to revise its cadence in chat.'};
    const draft=ctx.programmeDraft;
    if(draft && (input.reportId||input.op||input.delivery||input.section||input.form==='presentation'||ctx.strategyDraft))
      return {ok:false,why:programmeInstructions};
    const strategy = ctx.strategyDraft;
    if (r?.strategy && !strategy)
      return {ok:false,why:'Open the strategy A3 and request a revision so the original is preserved.'};
    const revising = strategy && 'source' in strategy;
    if (revising) {
      const {source} = strategy;
      const edits = [input];
      for (const raw of strategy.additional ?? []) {
        const checked = buildReport.validate(raw);
        if (!checked.ok) return {ok:false,why:checked.why};
        edits.push(checked.input as ReportIn);
      }
      if (edits.some(e => (e.reportId && e.reportId !== source.id) || e.op !== 'replace' ||
          e.sections || e.after || e.title || e.delivery || (e.form && e.form !== 'report')))
        return {ok:false,why:'Use one replacement for each section of this proposal.'};
      const current = await strategySource(c.s.id, ctx.userId, source.conversation === c.s.id,
        source.conversation === c.s.id ? source.id : undefined);
      if (!current || current.source.conversation !== source.conversation || current.source.id !== source.id ||
          current.source.version !== source.version) return {ok:false,why:'The strategy or its project changed. Reopen the intended proposal.'};
      // An independent edition in this chat. Never change the originating record or inherit delivery details.
      const sections = reviseStrategy(current.report, edits, ctx.readingWords ?? '');
      if (!sections) return {ok:false,why:'The changes could not be matched to distinct sections.'};
      r = {id:'D'+uid().slice(0,6), title:current.report.title, sections, form:'report', version:source.version+1,
        at:ctx.now, updated:ctx.now, strategy:{from:source}};
    } else if (strategy && (input.reportId || input.op || input.delivery || input.form==='presentation')) {
      return {ok:false,why:strategyInstructions};
    }
    if (input.reportId && !r) return { ok: false, why: `There is no report ${input.reportId} in this conversation.` };
    const said: string[] = [];
    if (!r) {
      if (!input.title?.trim()) return { ok: false, why: 'A new report needs its title.' };
      r = { id: `D${uid().slice(0, 6)}`, title: input.title.trim(), form: input.form ?? 'report', sections: [], at: ctx.now, updated: ctx.now, version: 1 };
      said.push(`Started ${r.form === 'presentation' ? 'the presentation' : 'the report'} “${r.title}” [report ${r.id}]`);
    } else {
      if (input.title?.trim() && input.title.trim() !== r.title) { const t = applyReportOp(r, { op: 'title', title: input.title }, res, ch, () => `S${uid().slice(0, 5)}`, ctx.now); if (t.ok) { r = t.r; said.push(t.says); } }
      if (input.form && input.form !== r.form) { const t = applyReportOp(r, { op: 'form', form: input.form }, res, ch, () => `S${uid().slice(0, 5)}`, ctx.now); if (t.ok) { r = t.r; said.push(t.says); } }
    }
    /* (`op: add` with the sections given together and no single section means those sections — not a refusal) */
    if (!revising && input.op && !(input.op === 'add' && !input.section && input.sections?.length)) {
      const op: ReportOp | undefined =
        input.op === 'add' ? (input.section?.kind && input.section.heading ? { op: 'add', section: { ...(input.section as ReportSection) }, ...(input.after ? { after: input.after } : {}) } : undefined)
          : input.op === 'replace' ? (input.sectionId ? { op: 'replace', sectionId: input.sectionId, section: input.section ?? {} } : undefined)
            : input.op === 'remove' ? (input.sectionId ? { op: 'remove', sectionId: input.sectionId } : undefined)
              : input.sectionId && input.after ? { op: 'move', sectionId: input.sectionId, after: input.after } : undefined;
      if (!op) return { ok: false, why: input.op === 'add' ? 'A section to add needs its kind and heading.' : `To ${input.op} a section, give its id${input.op === 'move' ? ' and where it goes (after)' : ''}.` };
      const t = applyReportOp(r, op, res, ch, () => `S${uid().slice(0, 5)}`, ctx.now);
      if (!t.ok) return { ok: false, why: t.why };
      r = t.r; said.push(t.says);
    }
    /* the sections given together, each added after the last — one refused refuses them all, and nothing has been kept */
    for (const [i, section] of (input.sections ?? []).entries()) {
      const t = applyReportOp(r, { op: 'add', section: { ...(section as ReportSection) } }, res, ch, () => `S${uid().slice(0, 5)}`, ctx.now);
      if (!t.ok) return { ok: false, why: `Section ${i + 1} (“${section.heading ?? ''}”): ${t.why} Nothing was added — give the sections again with that one put right.` };
      r = t.r; said.push(t.says);
    }
    if (input.delivery === 'pack' || r.delivery === 'pack') {
      const chartResults = new Set(r.sections.flatMap(section => {
        const chart = section.kind === 'chart' && section.chartId ? ch.get(section.chartId) : undefined;
        return chart ? [chartNow(chart).resultId] : [];
      }));
      if (!chartResults.size) return { ok: false, why: 'The pack needs a chart from the saved analysis. Make the chart, then include it in the pack.' };
      if (!r.sections.some(s => s.kind === 'finding' && s.evidence?.some(id => chartResults.has(id)))) return { ok: false, why: 'Include a written finding linked to the result shown on its chart, so the brief and presentation share the evidence.' };
      if (r.sections.some(s => s.unbacked?.length)) return { ok: false, why: 'The pack contains an unsupported figure. Check its evidence and rebuild before presenting it.' };
      r = { ...r, form: 'presentation', delivery: 'pack' };
    }
    if (strategy || r.strategy) {
      if (r.form !== 'report' || r.delivery || !strategySections(r.sections)) return {ok:false,why:strategyInstructions};
      r = {...r, strategy:r.strategy ?? {}, version:strategy && 'create' in strategy ? 1 : r.version};
    }
    if (draft) {
      const {source,weeks}=draft;
      if (source) {
        const {selection,sequence,experiment,reviseEvidence}=draft;
        const instructions=reviseEvidence?evidenceInstructions:experimentInstructions;
        const current=selection && await programmeSource(c.s.id,ctx.userId,selection.currentOnly,selection.selected);
        if (!current?.report.programme || current.report.id!==source.id || current.report.version!==source.version ||
            current.selection.folder!==selection?.folder || current.conversation!==source.conversation ||
            ![2,3].includes(weeks) || (!experiment && input.sections?.length))
          return {ok:false,why:'The programme or project changed. Reopen the draft.'};
        const prior=current.report.programme;
        const [part]=r.sections;
        if(experiment && (weeks!==prior.weeks || sequence || r.sections.length!==1 || part.kind!=='text' ||
            part.heading?.trim()!==experiment || !part.text || part.unbacked?.length))
          return {ok:false,why:instructions};
        const modules=experiment?experimentModules(prior,experiment,part.text??'',reviseEvidence):
          sequence?reorderedModules(prior,sequence.order):prior.modules;
        if(experiment && !modules)return {ok:false,why:instructions};
        if(!modules)return {ok:false,why:'The department list changed. Reopen the draft.'};
        const unchanged={...prior};
        delete unchanged.sequenceTurn;
        r={...r,sections:[],title:current.report.title,version:source.version+1,
          programme:{...unchanged,weeks,from:source,modules,...(sequence?{sequenceTurn:sequence.turn}:{})}};
      } else {
        const programme=readProgramme(r.sections,weeks);
        if(!programme || r.title.length>80)return {ok:false,why:programmeInstructions};
        if(!await programmeScope(c.s.id,ctx.userId))return {ok:false,why:'Reopen this conversation in its active project.'};
        // Keep private module content out of ordinary document exports.
        r={...r,sections:[],programme,version:1};
      }
    }
    const basis = r.strategy || r.programme ? 'Proposed for discussion.' : ctx.documentBasis ?? r.sourceNote;
    const sourceNote = r.form === 'presentation' && basis === 'General operational guidance.' &&
      r.sections.some(s => s.kind === 'chart' && s.evidence?.length)
      ? 'Figures come from the sources listed with the charts.' : basis;
    const final = { ...r, ...(sourceNote ? {sourceNote} : {}), ...(ctx.documentPurpose ? {purpose:ctx.documentPurpose} : {}) };
    let committed = final;
    await writeOutputs(c.s.id, x => {
      const existing = operation && x.reports.find(report => report.savedOperations?.includes(operation));
      if (existing) { committed = existing; return {}; }
      if (operation) final.savedOperations = [...(final.savedOperations ?? []), operation];
      return { reports: [...x.reports.filter(y => y.id !== final.id), final] };
    });
    if (committed !== final) return savedReportReceipt(committed);
    if(final.programme){
      const stored=await getStudy(c.s.id);
      const saved=stored && outputsOf(stored).reports.find(x=>x.id===final.id);
      if (!saved || saved.version!==final.version || JSON.stringify(saved.programme)!==JSON.stringify(final.programme))
        return {ok:false,why:'I could not verify this edition. Reopen the project to check it.'};
      const receipt=savedReportReceipt(saved);
      if (receipt.ok && saved.programme?.sequenceTurn)
        return {...receipt,says:'Saved version '+saved.version+' as a proposal. '+saved.programme.modules.map(m=>m.name).join(' → ')+'. Check the revised handovers with the teams before adopting them.'};
      return receipt.ok?{...receipt,says:'Saved a private programme proposal, version '+saved.version+'. The teams decide what to try.'}:receipt;
    }
    if (revising) {
      const stored = await getStudy(c.s.id);
      const saved = stored && outputsOf(stored).reports.find(x=>x.id===committed.id);
      if (!saved || saved.version !== strategy.source.version+1 || saved.strategy?.from?.id !== strategy.source.id ||
          saved.sections.some((s,i)=>s.id!==final.sections[i]?.id || s.text!==final.sections[i]?.text ||
            s.heading!==final.sections[i]?.heading) || saved.sections.length!==final.sections.length)
        return {ok:false,why:'I could not verify the saved strategy. Reopen the conversation to check it.'};
      const receipt = savedReportReceipt(saved);
      if (receipt.ok) return {...receipt,says:'Saved version '+saved.version+' of “'+saved.title+'”. The previous version is unchanged.'};
    }
    const flagged = final.sections.filter(s => s.unbacked?.length);
    return { ok: true, says: `${said.join(' ')} — ${final.form} “${final.title}” [report ${final.id}] v${final.version}, ${plural(final.sections.length, 'section')}: ${final.sections.map(s => `${s.heading} [${s.id}, ${s.kind}]`).join('; ') || 'none yet'}.${flagged.length ? ` Check this on ${flagged.map(s => `“${s.heading}” (${s.unbacked?.join(', ')})`).join('; ')} — figures not in its results.` : ''} The person downloads it from its card in the conversation.`, refs: [{ kind: 'convreport', id: `${final.id}@${final.version}`, label: final.title, href: '' }], show: { kind: 'convreport', id: `${final.id}@${final.version}`, label: final.title, href: '' }, data: { reportId: final.id, version: final.version } };
  },
};

/* ── outputs_state ── */
export const outputsState: Capability = {
  name: 'outputs_state', title: 'What we have made', kind: 'read',
  validate: raw => checkObject(raw ?? {}, {}),
  allowed: anyone,
  async run(ctx): Promise<CapResult> {
    const c = await conversation(ctx);
    if (!c.ok) return { ok: true, says: 'No conversation is open.', refs: [] };
    return { ok: true, says: outputsText(outputsOf(c.s)) || 'Nothing made in this conversation yet — no result, chart or report.', refs: [] };
  },
};

/** The conversation's outputs in words, newest first — sent with every turn so "that", "the previous graph" and "the other file" have
 *  something to point at. */
export function outputsText(o: Required<DataFacts>): string {
  const res = resultMap(o);
  const lines: string[] = [];
  for (const r of [...o.results].reverse().slice(0, 10)) lines.push(`Result ${r.id}: ${r.title} — ${r.source.name}${r.source.sheet ? ` › ${r.source.sheet}` : ''}${r.from ? ` (asked from ${r.from})` : ''}`);
  for (const c of [...o.charts].reverse().slice(0, 6)) { const s = chartNow(c); lines.push(`Chart ${c.id} v${c.versions.length}: ${s.title} — a ${s.type} of result ${s.resultId}${s.percent ? ', percentages' : ''}${s.exclude?.length ? `, without ${s.exclude.join(', ')}` : ''}${s.only?.length ? `, only ${s.only.join(', ')}` : ''}${s.top ? `, top ${s.top}` : ''}${s.compareResultId ? `, compared with ${s.compareResultId}` : ''}${res.has(s.resultId) ? '' : ' (its result is gone)'}`); }
  for (const r of [...o.reports].reverse().slice(0, 3)) lines.push(`${r.form === 'presentation' ? 'Presentation' : 'Report'} ${r.id} v${r.version}: “${r.title}” — ${r.sections.map(s => `${s.heading} [${s.id}, ${s.kind}${s.unbacked?.length ? ', CHECK THIS' : ''}]`).join('; ') || 'no sections yet'}`);
  return lines.join('\n');
}
export const outputsOfConversation = outputsOf;

/* ── refresh_report (docs/LUNA-NEXT.md L5) ── */
// A shared title or a missing line is never permission to read another project.
async function reportHistory(here: ToolStudy, userId?: string) {
  const { studies } = await recallHistory(await listAllStudies(), here, userId);
  return studies.filter(s => folderIdOf(s) === folderIdOf(here) && (s.facts as { colleague?: boolean }).colleague);
}
interface RefreshIn { reportId: string; fromConversation?: string; title?: string }
export const refreshReport: Capability = {
  name: 'refresh_report', title: 'Bring the report up to date', kind: 'local',
  validate: raw => checkObject(raw, { reportId: { kind: 'string', label: 'the report', required: true, max: 40 }, fromConversation: { kind: 'string', label: 'the earlier conversation it is in', max: 80 }, title: { kind: 'string', label: 'the new report\'s title', max: 140 } }),
  allowed: anyone,
  async run(ctx, input: RefreshIn): Promise<CapResult> {
    const here = await conversation(ctx);
    if (!here.ok) return here;
    const copy = input.fromConversation && input.fromConversation !== here.s.id;
    const away = copy ? (await reportHistory(here.s, ctx.userId)).find(s => s.id === input.fromConversation) : undefined;
    if (copy && !away) return { ok:false, why:'That report is unavailable in this project.' };
    const src = outputsOf(away ?? here.s);
    const rep = src.reports.find(r => r.id === input.reportId);
    if (!rep) return { ok: false, why: `There is no report ${input.reportId} in ${away ? 'that conversation' : 'this conversation'}.` };
    const oldRes = resultMap(src), oldCharts = chartMap(src);
    /* every result the report rests on, asked again of the data as it is now */
    const used = new Set<string>();
    for (const sec of rep.sections) {
      if (sec.resultId) used.add(sec.resultId);
      for (const e of sec.evidence ?? []) used.add(e);
      const c = sec.chartId ? oldCharts.get(sec.chartId) : undefined;
      if (c) { used.add(chartNow(c).resultId); if (chartNow(c).compareResultId) used.add(chartNow(c).compareResultId as string); }
    }
    const map = new Map<string, string>();
    const moved: string[] = [], kept: string[] = [];
    const joins: DataResult[] = [];
    const tot = (r: { result: QueryResult }) => r.result.totals.map(v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v ?? 'not recorded')).join(', ');
    for (const id of used) {
      const r = oldRes.get(id);
      if (!r) continue;
      const q = r.query as Record<string, unknown>;
      if (q.join) { joins.push(r); continue; }
      let fresh: DataResult | undefined, why = '';
      if (q.explain) {
        const { explainChange } = await import('./dig');
        const x = await explainChange.run(ctx, q.explain);
        const nid = x.ok ? (x.data as { resultId?: string }).resultId : undefined;
        if (nid) fresh = resultMap(outputsOf((await getStudy(here.s.id)) as ToolStudy)).get(nid); else why = x.ok ? 'nothing to keep' : x.why;
      } else {
        const { sheet, ...qq } = q as Omit<Query, 'sheet'> & { sheet?: string };
        const a = await askSource(ctx, r.source.kind === 'workbook' ? r.source.sourceId ?? r.source.id : r.source.id, sheet ?? r.source.sheet, qq as Omit<Query, 'sheet'>);
        if (a.ok) { const k = await keepResult(ctx, { title: r.title, source: r.source, query: r.query, result: a.result, from: r.id }); if (!('why' in k)) fresh = k; else why = k.why; }
        else why = a.why === 'cannot' ? 'its source no longer holds a field it asks' : a.why;
      }
      if (fresh) { map.set(id, fresh.id); if (tot(fresh) !== tot(r)) moved.push(`“${r.title}” ${tot(r)} → ${tot(fresh)}`); }
      else kept.push(`“${r.title}” (${why})`);
    }
    for (const r of joins) {
      const j = (r.query as { join: { a: string; b: string; measureA: number; measureB: number; rules: { a: string; b: string }[] } }).join;
      const now = resultMap(outputsOf((await getStudy(here.s.id)) as ToolStudy));
      const a = now.get(map.get(j.a) ?? '') ?? oldRes.get(j.a), b = now.get(map.get(j.b) ?? '') ?? oldRes.get(j.b);
      const { joinResults } = await import('../lib/data/join');
      /* (each side in full, as the join itself was made — joined on the kept lists it said figures had moved when none had) */
      const x = a && b ? joinResults(await wholeResult(ctx, a), await wholeResult(ctx, b), j.measureA, j.measureB, j.rules) : { why: 'its two results are gone' };
      if ('why' in x) { kept.push(`“${r.title}” (${x.why})`); continue; }
      const k = await keepResult(ctx, { title: r.title, source: r.source, query: { join: { ...j, a: a?.id, b: b?.id } }, result: x.result, from: r.id });
      if (!('why' in k)) { map.set(r.id, k.id); if (tot(k) !== tot(r)) moved.push(`“${r.title}” ${tot(r)} → ${tot(k)}`); }
    }
    /* the charts drawn again from the new results, the sections pointed at them and their figures checked again */
    const cur = outputsOf((await getStudy(here.s.id)) as ToolStudy);
    const res = resultMap(cur);
    const newCharts: Chart[] = [];
    const chartFor = new Map<string, string>();
    for (const sec of rep.sections) {
      const c = sec.chartId ? oldCharts.get(sec.chartId) : undefined;
      if (!c || chartFor.has(c.id)) continue;
      const spec = chartNow(c);
      const next: ChartSpec = { ...spec, resultId: map.get(spec.resultId) ?? spec.resultId, ...(spec.compareResultId ? { compareResultId: map.get(spec.compareResultId) ?? spec.compareResultId } : {}) };
      if (!res.has(next.resultId)) { const old = oldRes.get(spec.resultId); if (old) res.set(old.id, old); }
      const nc: Chart = { id: `C${uid().slice(0, 6)}`, versions: [next], at: ctx.now };
      newCharts.push(nc); chartFor.set(c.id, nc.id);
    }
    /* a result kept as it was (not asked again) still stands behind its sections — carried over from the earlier conversation */
    for (const id of used) if (!map.has(id) && !res.has(id)) { const old = oldRes.get(id); if (old) res.set(id, old); }
    const charts = new Map([...chartMap(cur), ...newCharts.map(c => [c.id, c] as const)]);
    const sections: ReportSection[] = [];
    for (const sec of rep.sections) {
      const moved2: ReportSection = { ...sec, ...(sec.resultId ? { resultId: map.get(sec.resultId) ?? sec.resultId } : {}), ...(sec.evidence ? { evidence: sec.evidence.map(e => map.get(e) ?? e) } : {}), ...(sec.chartId ? { chartId: chartFor.get(sec.chartId) ?? sec.chartId } : {}) };
      const c = checkSection(moved2, res, charts, false);
      sections.push(c.ok ? c.s : moved2);
    }
    const carried = [...used].filter(id => !map.has(id) && !cur.results.some(r => r.id === id)).map(id => oldRes.get(id)).filter((r): r is DataResult => !!r);
    const same = !away;
    const next: ConvReport = same
      ? { ...rep, ...(input.title?.trim() ? { title: input.title.trim() } : {}), sections, updated: ctx.now, version: rep.version + 1 }
      : { id: `D${uid().slice(0, 6)}`, title: input.title?.trim() || rep.title, form: rep.form, sections, at: ctx.now, updated: ctx.now, version: 1 };
    await writeOutputs(here.s.id, o => ({ results: [...o.results, ...carried].slice(-RESULTS_KEPT), charts: [...o.charts, ...newCharts].slice(-40), reports: [...o.reports.filter(r => r.id !== next.id), next] }));
    const flagged = sections.filter(x => x.unbacked?.length);
    return {
      ok: true,
      says: `${same ? `Brought “${next.title}” up to date` : `Made “${next.title}” like the earlier report`} [report ${next.id}] v${next.version}: ${map.size} of ${used.size} result${used.size === 1 ? '' : 's'} asked again of the data as it is now.${moved.length ? ` Moved: ${moved.join('; ')}.` : ' No figure behind it has moved.'}${kept.length ? ` Kept as before: ${kept.join('; ')}.` : ''}${flagged.length ? ` Check this — words that no longer match their results: ${flagged.map(x => `“${x.heading}” (${x.unbacked?.join(', ')})`).join('; ')}. Rewrite them from the new results (build_report replace).` : ''}`,
      refs: [{ kind: 'convreport', id: `${next.id}@${next.version}`, label: next.title, href: '' }],
      show: { kind: 'convreport', id: `${next.id}@${next.version}`, label: next.title, href: '' },
      data: { reportId: next.id, version: next.version, results: Object.fromEntries(map) },
    };
  },
};

/* ── M2 resolve_report_section / M3 patch_report (docs/LUNA-ABILITIES.md §4, docs/LUNA-ROOM.md) ── */
function mergeQuery(base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const out = { ...base, ...patch };
  if (Array.isArray(patch.filters)) {
    const next = patch.filters as { column?: string }[];
    const cols = new Set(next.map(f => String(f.column ?? '').toLowerCase()).filter(Boolean));
    const kept = (Array.isArray(base.filters) ? base.filters as { column?: string }[] : []).filter(f => !cols.has(String(f.column ?? '').toLowerCase()));
    out.filters = [...kept, ...next];
  }
  return out;
}

/** Part of a query_data question — merged onto what the section already rested on (patch_report, docs/LUNA-ROOM.md M3). */
function checkQueryPatch(raw: unknown): Checked<Record<string, unknown>> {
  if (raw === undefined || raw === null) return { ok: true, input: {} };
  const o = raw as Record<string, unknown>;
  if (typeof o !== 'object' || Array.isArray(o)) return { ok: false, why: 'How to ask the data again must be an object of filters, groupBy, measures, or time.' };
  const allow = new Set(['filters', 'groupBy', 'measures', 'time', 'derive', 'parts', 'having', 'top', 'order', 'limit', 'title']);
  const extra = Object.keys(o).filter(k => !allow.has(k));
  if (extra.length) return { ok: false, why: `How to ask the data again has fields it does not take: ${extra.join(', ')}.` };
  const out: Record<string, unknown> = {};
  if (o.filters !== undefined) {
    const filters = Array.isArray(o.filters) ? o.filters as { column?: string; op?: string }[] : [];
    if (filters.length > 8 || filters.some(f => typeof f?.column !== 'string' || !FILTER_OPS.includes(String(f.op)))) return { ok: false, why: 'filters: up to eight, each a field and an op.' };
    out.filters = filters;
  }
  if (o.groupBy !== undefined) out.groupBy = Array.isArray(o.groupBy) ? o.groupBy.filter((g): g is string => typeof g === 'string').slice(0, 3) : [];
  if (o.measures !== undefined) {
    const measures = Array.isArray(o.measures) ? o.measures as { op?: string; column?: string }[] : [];
    if (!measures.length || measures.length > 6 || measures.some(m => !MEASURE_OPS.includes(String(m?.op)) || (m.op !== 'count' && typeof m.column !== 'string'))) return { ok: false, why: 'measures: one to six of sum, avg, min, max, count or distinct, each with its field.' };
    out.measures = measures;
  }
  if (o.time !== undefined) {
    const time = o.time as { column?: string; by?: string };
    if (typeof time?.column !== 'string' || !['day', 'week', 'month', 'year'].includes(String(time.by))) return { ok: false, why: 'time: a date field and by day, week, month or year.' };
    out.time = time;
  }
  const derive = readDerive(o.derive);
  if (typeof derive === 'string') return { ok: false, why: derive };
  if (derive.length) out.derive = derive;
  const parts = readParts(o.parts);
  if (typeof parts === 'string') return { ok: false, why: parts };
  if (parts.length) out.parts = parts;
  const having = readHaving(o.having);
  if (typeof having === 'string') return { ok: false, why: having };
  if (having.length) out.having = having;
  const top = readTop(o.top);
  if (typeof top === 'string') return { ok: false, why: top };
  if (top) out.top = top;
  if (o.order !== undefined) {
    const order = o.order as { by?: unknown; desc?: unknown };
    const mCount = Array.isArray(o.measures) ? (o.measures as unknown[]).length : 1;
    const dCount = Array.isArray(out.derive) ? (out.derive as unknown[]).length : 0;
    if (!(order.by === 'group' || (typeof order.by === 'number' && Number.isInteger(order.by) && order.by >= 0 && order.by < mCount + dCount))) return { ok: false, why: 'order.by is "group" or the position of a measure or derived figure.' };
    out.order = order;
  }
  if (typeof o.limit === 'number') out.limit = Math.max(1, Math.min(50, Math.round(o.limit)));
  if (typeof o.title === 'string' && o.title.trim()) out.title = o.title.trim().slice(0, 120);
  return { ok: true, input: out };
}

export const resolveReportSectionCap: Capability = {
  name: 'resolve_report_section', title: 'Which part of the report', kind: 'read',
  validate: raw => checkObject(raw, {
    reportId: { kind: 'string', label: 'the report', max: 40 },
    sectionId: { kind: 'string', label: 'the section id if already known', max: 40 },
    words: { kind: 'string', label: 'what the person pointed at in speech', max: 200 },
  }),
  allowed: anyone,
  async run(ctx, input: { reportId?: string; sectionId?: string; words?: string }): Promise<CapResult> {
    const c = await conversation(ctx);
    if (!c.ok) return c;
    const o = outputsOf(c.s);
    const reportId = input.reportId ?? factsOfConversation(c.s).sessionFocus?.reportId;
    if (!reportId) return { ok: false, why: 'Nothing is on screen in Present — name the report, or open Present from its card.' };
    const report = o.reports.find(r => r.id === reportId);
    if (!report) return { ok: false, why: `There is no report ${reportId} in this conversation.` };
    if (!input.sectionId && !input.words?.trim()) return { ok: false, why: 'Say what they pointed at — a heading, “the chart”, or a month like October.' };
    const res = resultMap(o), ch = chartMap(o);
    const picked = resolveReportSection(input.words ?? '', report, res, ch, input.sectionId);
    if (!picked.ok) return { ok: false, why: picked.ask?.length ? `${picked.why} Pick one: ${picked.ask.map(x => `${x.heading} [${x.id}]`).join('; ')}.` : picked.why };
    const s = picked.section;
    return { ok: true, says: `On “${report.title}”: “${s.heading}” [${s.id}, ${s.kind}] — ${picked.why}. Use this sectionId with patch_report.`, refs: [{ kind: 'convreport', id: `${report.id}@${report.version}`, label: report.title, href: '' }], data: { reportId: report.id, version: report.version, sectionId: s.id, kind: s.kind } };
  },
};

interface PatchIn { reportId?: string; sectionId?: string; words?: string; title?: string; query?: Record<string, unknown>; section?: Partial<ReportSection> }
export const patchReport: Capability = {
  name: 'patch_report', title: 'Change what is on screen', kind: 'local',
  validate: raw => {
    const { query: rawQuery, ...rest } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const qp = checkQueryPatch(rawQuery);
    if (!qp.ok) return qp;
    const c = checkObject(rest, {
      reportId: { kind: 'string', label: 'the report', max: 40 },
      sectionId: { kind: 'string', label: 'the section', max: 40 },
      words: { kind: 'string', label: 'what they pointed at', max: 200 },
      title: { kind: 'string', label: 'title for the new result', max: 120 },
      section: { kind: 'object', label: 'section words to change', fields: SECTION_FIELDS },
    });
    if (!c.ok) return c;
    const q = qp.input;
    const sec = (c.input as PatchIn).section;
    if (!Object.keys(q).length && !sec?.text && !sec?.heading) return { ok: false, why: 'Give the new question (query) to re-ask the data, or new words for the section.' };
    return { ok: true, input: { ...(c.input as object), query: q } };
  },
  allowed: anyone,
  async run(ctx, input: PatchIn): Promise<CapResult> {
    const c = await conversation(ctx);
    if (!c.ok) return c;
    const o = outputsOf(c.s);
    const focus = factsOfConversation(c.s).sessionFocus;
    const reportId = input.reportId ?? focus?.reportId;
    if (!reportId) return { ok: false, why: 'No report is on screen — use Present, or name reportId.' };
    let report = o.reports.find(r => r.id === reportId);
    if (!report) return { ok: false, why: `There is no report ${reportId} in this conversation.` };
    const res = resultMap(o), ch = chartMap(o);
    const picked = resolveReportSection(input.words ?? '', report, res, ch, input.sectionId);
    if (!picked.ok) return { ok: false, why: picked.why };
    const sec = picked.section;
    const base = resultBehindSection(sec, res, ch);
    const patch: Partial<ReportSection> = { ...(input.section ?? {}) };
    let freshId: string | undefined;
    const reask = !!(input.query && Object.keys(input.query).length);
    if (reask) await setSectionUpdating(patchStudy, c.s.id, { reportId: report.id, sectionId: sec.id });
    try {
    if (reask && input.query) {
      if (!base) return { ok: false, why: `“${sec.heading}” has no result to re-ask — add a chart or table first, or use build_report replace.` };
      const q0 = base.query as Record<string, unknown>;
      const merged = mergeQuery(q0, input.query) as Omit<Query, 'sheet'> & Record<string, unknown>;
      const title = input.title?.trim() || base.title;
      const sheet = (q0 as { sheet?: string }).sheet ?? base.source.sheet;
      const source = base.source.kind === 'workbook' ? base.source.sourceId ?? base.source.id : base.source.id;
      const asked = await askSource(ctx, source, sheet, { ...merged, measures: merged.measures as Query['measures'] ?? (q0.measures as Query['measures']) });
      if (!asked.ok) return { ok: false, why: asked.why === 'cannot' ? `This cannot be asked: ${(asked as { cannot?: unknown }).cannot ?? 'a field is missing'}` : asked.why };
      const kept = await keepResult(ctx, { title, source: base.source, query: { ...merged, ...(sheet ? { sheet } : {}) }, result: asked.result, from: base.id });
      if ('why' in kept) return { ok: false, why: kept.why };
      freshId = kept.id;
      const cur = outputsOf((await getStudy(c.s.id)) as ToolStudy);
      const resNow = resultMap(cur);
      const chNow = chartMap(cur);
      if (sec.kind === 'chart' && sec.chartId) {
        const chart = chNow.get(sec.chartId);
        if (chart) {
          const now = chartNow(chart);
          const next: ChartSpec = { ...now, resultId: freshId, ...(input.title ? { title: input.title } : {}) };
          const check = seriesOf(next, resNow);
          if ('why' in check) return { ok: false, why: check.why };
          const nc: Chart = { ...chart, versions: [...chart.versions, next].slice(-30) };
          await writeOutputs(c.s.id, x => ({ charts: x.charts.map(y => (y.id === chart.id ? nc : y)) }));
        }
      } else if (sec.kind === 'table') patch.resultId = freshId;
      else patch.evidence = [...new Set([...(sec.evidence ?? []), freshId])];
      const sayFig = resultSaid(kept.result, 6);
      if (!patch.text && (sec.kind === 'finding' || sec.kind === 'summary')) patch.text = `${sec.text ?? ''}\n${sayFig}`.trim().slice(0, 6000);
    }
    const cur2 = outputsOf((await getStudy(c.s.id)) as ToolStudy);
    const t = applyReportOp(report, { op: 'replace', sectionId: sec.id, section: patch }, resultMap(cur2), chartMap(cur2), () => `S${uid().slice(0, 5)}`, ctx.now);
    if (!t.ok) return { ok: false, why: t.why };
    report = t.r;
    const saved = report;
    await writeOutputs(c.s.id, x => ({ reports: [...x.reports.filter(r => r.id !== saved.id), saved] }));
    if (focus?.reportId === saved.id) await setSessionFocus(patchStudy, c.s.id, { reportId: saved.id, version: saved.version });
    const ref: CapRef = { kind: 'convreport', id: `${saved.id}@${saved.version}`, label: saved.title, href: '' };
    const freshRes = freshId ? resultMap(cur2).get(freshId) : undefined;
    return {
      ok: true,
      says: `Updated “${saved.title}” [report ${saved.id}] v${saved.version}: “${sec.heading}” on screen now rests on the data asked again.${freshRes ? ` ${resultSaid(freshRes.result, 4)}` : ''}${t.says}`,
      refs: [ref],
      data: { reportId: saved.id, version: saved.version, sectionId: sec.id, ...(freshId ? { resultId: freshId } : {}) },
    };
    } finally {
      if (reask) await setSectionUpdating(patchStudy, c.s.id);
    }
  },
};

const artifactRef = (a: { id: string; title: string }): CapRef => ({
  kind: 'artifact', id: a.id, label: a.title, href: `/ai?work=artifact:${encodeURIComponent(a.id)}`,
});

export async function artifactsInHand(ctx: CapCtx, openFolder?: string): Promise<StandingArtifact[]> {
  const [s, chat] = await Promise.all([handScope(), chatScopeOf(ctx)]);
  let projectId = chat?.folderId;
  if (!ctx.conversationId && openFolder) {
    const folder = await getStudy(openFolder);
    const facts = folder?.facts as { lunaFolder?: boolean; projectArchivedAt?: number; client?: string } | undefined;
    if (!facts?.lunaFolder || facts.projectArchivedAt || (facts.client && (archivedKeys(s.archived).has(customerKey(facts.client)) || (s.filtering && customerKey(facts.client) !== customerKey(s.client))))) return [];
    projectId = openFolder;
  }
  const gone = archivedKeys(s.archived);
  return (await standingArtifacts()).filter(a => {
    if ((a.folderId ?? '') !== (projectId ?? '')) return false;
    const whose = a.client ?? '';
    if (!whose) return !s.filtering || s.clients.length <= 1;
    if (gone.has(customerKey(whose))) return false;
    if (s.filtering && customerKey(whose) !== customerKey(s.client)) return false;
    return true;
  });
}

/** Customer dashboard library. Project-scoped conversations still use artifactsInHand. */
export async function dashboardsInHand(folder?:string) {
  const [scope,studies] = await Promise.all([handScope(),listAllStudies()]);
  const gone = archivedKeys(scope.archived);
  const visible = (name:string) => name ? !gone.has(customerKey(name)) && (!scope.filtering || customerKey(name)===customerKey(scope.client)) : !scope.filtering || scope.clients.length<=1;
  const live = new Map(studies.filter(s=>!s.deletedAt).map(s=>[s.id,s]));
  const projects = new Map(studies.filter(s=>!s.deletedAt && isLunaFolder(s) && !(s.facts as LunaFolderFacts).projectArchivedAt && visible(customerOfFolder(s))).map(s=>[s.id,s]));
  const available = !folder || projects.has(folder);
  const items = (available ? await standingArtifacts(studies) : []).flatMap(artifact=>{
    if (!artifact.recipe || (folder && artifact.folderId!==folder)) return [];
    const project = artifact.folderId ? projects.get(artifact.folderId) : undefined;
    if (artifact.folderId && !project) return [];
    if (!visible(artifact.client || artifact.recipe.client || (project && customerOfFolder(project)) || '') || (artifact.recipe.client && !visible(artifact.recipe.client))) return [];
    const chat = live.has(artifact.conversationId) ? artifact.conversationId : undefined;
    return [{artifact,project:project && folderTitle(project),chat}];
  }).sort((a,b)=>b.artifact.updatedAt-a.artifact.updatedAt);
  return {items,available};
}

/* ── list_artifacts ── */
export const listArtifacts: Capability = {
  name: 'list_artifacts', title: 'Artifacts', kind: 'read',
  validate: raw => checkObject(raw ?? {}, { words: { kind: 'string', label: 'words in its title', max: 120 } }),
  allowed: anyone,
  async run(ctx, input: { words?: string }): Promise<CapResult> {
    const words = (input.words ?? '').toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const listed = (await artifactsInHand(ctx)).filter(a => !words.length || words.some(w => a.title.toLowerCase().includes(w)));
    const said = listed.length
      ? `Artifacts (newest first): ${listed.slice(0, 12).map(a => {
          const when = new Date(a.at).toISOString().slice(0, 10);
          const metrics = (a.metrics ?? []).slice(0, 3).map(m => `${m.label} ${m.value}`).join(', ');
          return `“${a.title}” — made ${when}${metrics ? `; ${metrics}` : ''} [${a.id}]`;
        }).join('; ')}.`
      : 'Nothing in Artifacts yet for this customer.';
    return {
      ok: true,
      refs: listed.slice(0, 12).map(artifactRef),
      says: said,
      data: { artifacts: listed.slice(0, 20).map(a => ({ id: a.id, title: a.title, at: a.at, metrics: a.metrics ?? [] })) },
    };
  },
};

/** Publish selected source results during the turn, with a receipt the model can verify. */
export const saveDashboard: Capability = {
  name:'save_dashboard', title:'Save a KPI dashboard', kind:'local', allowed:anyone,
  validate:raw=>checkObject(raw,{title:{kind:'string',label:'the dashboard title',required:true,max:80},
    artifactId:{kind:'string',label:'the existing dashboard ID',max:120},
    resultIds:{kind:'strings',label:'the KPI results',required:true,min:1,max:12}}),
  async run(ctx,input:{title:string;resultIds:string[];artifactId?:string}):Promise<CapResult> {
    const chat=await conversation(ctx);
    if(!chat.ok) return chat;
    const {results}=outputsOf(chat.s), ids=[...new Set(input.resultIds)];
    const destination=input.artifactId ? (await artifactsInHand(ctx)).find(a=>a.id===input.artifactId && a.conversationId===chat.s.id) : undefined;
    if (input.artifactId && (!destination?.recipe || ctx.level==='client')) return {ok:false,why:'Open the original dashboard in a conversation you can edit.'};
    const selected:DataResult[]=[], sections:ReportSection[]=[], charts:Chart[]=[];
    const methods:Record<string,'upload'|'link'|'microsoft'>={};
    for(const id of ids){
      if (destination?.recipe?.queries.some(q=>q.id===id)) continue;
      const r=results.find(item=>item.id===id);
      if(!r || !Array.isArray(r.query.measures)) return {ok:false,why:'Use a source result from this conversation for each KPI. '+id+' does not identify one.'};
      const sourceId=r.source.sourceId ?? r.source.id;
      const resolved=await resolveId(sourceId,ctx);
      if('why' in resolved) return {ok:false,why:resolved.why};
      if(resolved.kind==='workbook'){
        const origin=resolved.source?.facts.origin;
        methods[sourceId]=origin ? (origin.kind==='link'?'link':'microsoft') : 'upload';
      }
      selected.push(r);
      const spec=fitChart({resultId:id,title:r.title,measure:0,type:r.query.time?'line':'bar'},r);
      if(r.result.groups.length>1 && !('why' in seriesOf(spec,new Map([[id,r]])))){
        const chart:Chart={id:'chart-'+id,versions:[spec],at:ctx.now};
        charts.push(chart);
        sections.push({id:'panel-'+id,kind:'chart',heading:r.title,chartId:chart.id,evidence:[id]});
      } else sections.push({id:'panel-'+id,kind:'table',heading:r.title,resultId:id,evidence:[id]});
    }
    const {dashboardWithSources}=await import('../colleague/dashboardTracking');
    const client=(await activeClientNow()).client;
    const fingerprint=new TextEncoder().encode(JSON.stringify([chat.s.id,input.title,ids]));
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',fingerprint));
    const reportId='kpi-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    const publish=async()=>{
      if (destination && !selected.length) return destination;
      const existing=!destination && (await artifactsInHand(ctx)).find(a=>a.conversationId===chat.s.id && a.reportId===reportId);
      if(existing) return existing;
      return dashboardWithSources(ctx,client,{id:reportId,title:input.title,sections,charts,
        queries:selected.map(r=>({id:r.id,title:r.title,source:r.source,query:r.query})),methods},destination);
    };
    const saved=globalThis.navigator?.locks ? await navigator.locks.request(reportId,publish) : await publish();
    const ref=artifactRef(saved);
    return {ok:true,says:(destination ? 'Updated “' : 'Saved “')+saved.title+'” in Artifacts. '+(saved.metrics ?? []).map(m=>m.label+' '+m.value).join('; ')+'.',
      refs:[ref],show:ref,data:{artifactId:saved.id,metrics:saved.metrics,sourceResults:ids}};
  },
};

/** Apply a whole proposed layout against the authorised dashboard before publishing it. */
export const composeDashboard: Capability = {
  name:'compose_dashboard', title:'Edit dashboard pages', kind:'local', allowed:anyone,
  validate:raw=>{
    if (!raw || typeof raw!=='object' || Array.isArray(raw)) return {ok:false,why:'Give the dashboard ID and its page edits.'};
    const {edits,...rest}=raw as Record<string,unknown>;
    const board=checkObject(rest,{artifactId:{kind:'string',label:'the dashboard ID',required:true,max:120}});
    if (!board.ok) return board;
    if (!Array.isArray(edits) || !edits.length || edits.length>32) return {ok:false,why:'Give between one and 32 page edits in one request.'};
    const changes=[];
    for (const item of edits) {
      const c=checkObject(item,{op:{kind:'enum',label:'page operation',required:true,values:['create','move','film','remove','layout','diagram','rename']},
        page:{kind:'string',label:'page name',required:true,max:80},subject:{kind:'string',label:'result or film title',max:240}});
      if (!c.ok) return c;
      if ((c.input.op!=='remove' && c.input.op!=='create') && !c.input.subject) return {ok:false,why:'Supply the subject for the requested page edit.'};
      changes.push(c.input);
    }
    return {ok:true,input:{artifactId:board.input.artifactId,edits:changes}};
  },
  async run(ctx,input:{artifactId:string;edits:import('../colleague/dashboardComposition').BoardEdit[]}) {
    if (!ctx.conversationId) return {ok:false,why:'Open a conversation to edit a dashboard.'};
    const {editDashboardBatch}=await import('../colleague/dashboardTracking');
    try {
      const saved=await editDashboardBatch(ctx,ctx.conversationId,input.artifactId,input.edits.map(board=>({words:'',edit:{board}})));
      const ref=artifactRef(saved);
      return {ok:true,says:'Saved the updated pages in '+saved.title+'.',show:ref,refs:[ref],
        data:{artifactId:saved.id,pages:saved.recipe?.pages,metrics:saved.metrics}};
    } catch(error) { return {ok:false,why:error instanceof Error ? error.message : 'The dashboard could not be updated.'}; }
  },
};

/* ── open_artifact ── */
export const openArtifact: Capability = {
  name: 'open_artifact', title: 'Open an artifact', kind: 'local',
  validate: raw => checkObject(raw ?? {}, { artifactId: { kind: 'string', label: 'the artifact', max: 80 }, words: { kind: 'string', label: 'words in its title', max: 120 } }),
  allowed: anyone,
  async run(ctx, input: { artifactId?: string; words?: string }): Promise<CapResult> {
    const listed = await artifactsInHand(ctx);
    let hit = input.artifactId ? listed.find(a => a.id === input.artifactId) : undefined;
    if (!hit && input.artifactId) {
      const named = await getStandingArtifact(input.artifactId);
      if (named) return { ok: false, why: named.client ? `“${named.title}” is ${named.client}’s — nothing of one customer is opened while another is in hand.` : 'That artifact is not in Artifacts for this customer.' };
      return { ok: false, why: 'There is no artifact with that id in Artifacts.' };
    }
    if (!hit && input.words) {
      const w = input.words.toLowerCase();
      const matches = listed.filter(a => a.title.toLowerCase().includes(w));
      if (matches.length === 1) hit = matches[0];
      else if (matches.length > 1) return { ok: true, says: `Several match “${input.words}”: ${matches.slice(0, 8).map(a => `“${a.title}” [${a.id}]`).join('; ')}. Say which.`, refs: matches.slice(0, 8).map(artifactRef) };
      else return { ok: false, why: `There is no artifact called “${input.words}” in Artifacts for this customer.` };
    }
    if (!hit) hit = listed[0];
    if (!hit) return { ok: false, why: 'There is nothing in Artifacts yet for this customer. Ask me to make an HTML dashboard from a chart or report in this chat.' };
    const ref = artifactRef(hit);
    return { ok: true, says: `Opening “${hit.title}” from Artifacts.`, refs: [ref], show: ref };
  },
};

/* ── earlier_reports ── */
export const earlierReports: Capability = {
  name: 'earlier_reports', title: 'Reports made before', kind: 'read',
  validate: raw => checkObject(raw ?? {}, { words: { kind: 'string', label: 'words in its title', max: 120 } }),
  allowed: anyone,
  async run(ctx, input: { words?: string }): Promise<CapResult> {
    const here = ctx.conversationId ? await getStudy(ctx.conversationId) : undefined;
    // Reads are available before a chat opens, but there is no scope for a search yet.
    if (!here || here.deletedAt || (here.ownerId && here.ownerId !== ctx.userId) ||
        (here.facts as { archivedChat?:boolean }).archivedChat) {
      return { ok:true, refs:[], says:'Open a conversation to search its project for earlier reports.', data:{reports:[]} };
    }
    const history = await reportHistory(here, ctx.userId);
    const words = (input.words ?? '').toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const out: { conversation: string; id: string; title: string; updated: number; sections: number; form: string }[] = [];
    for (const s of [here, ...history]) {
      for (const r of outputsOf(s).reports) if (!words.length || words.some(w => r.title.toLowerCase().includes(w))) out.push({ conversation: s.id, id: r.id, title: r.title, updated: r.updated, sections: r.sections.length, form: r.form });
    }
    out.sort((a, b) => b.updated - a.updated);
    return { ok: true, refs: [], says: out.length ? `Reports made before (newest first): ${out.slice(0, 10).map(r => `“${r.title}” — ${r.form}, ${r.sections} sections, ${new Date(r.updated).toISOString().slice(0, 10)} [report ${r.id}${r.conversation === ctx.conversationId ? ', this conversation' : `, conversation ${r.conversation}`}]`).join('; ')}.` : 'No report has been made before for this client.', data: { reports: out.slice(0, 20) } };
  },
};

export const DATA: readonly Capability[] = [listSources, resolveSourceCap, nameSource, sourceFields, queryData, makeChart, refineChart, buildReport, outputsState, refreshReport, resolveReportSectionCap, patchReport, earlierReports, listArtifacts, saveDashboard, composeDashboard, openArtifact];
