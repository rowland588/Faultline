/* THE RULES OF A TURN, SHARED (10 November, docs/LUNA-EXAM.md — Rowland: "The important thing is that the exam tests the actual live
 * capabilities, not a mock version of Luna"). What AI Mode does around each step Luna asks for — kept here once, so the Bagger
 * investigation exam runs the very same rules the person meets in AI Mode, never a copy that could drift:
 *
 *   prepareCall   a write checked before its card: validated, allowed for this person, its preview — and whether it goes in without a
 *                 card: CONFIRM ONCE (a record already said yes to in this conversation, docs/AI-OPERATING.md) or a capture step
 *                 inside an investigation the person agreed (Work within, W3, capabilities/scope)
 *   noteConfirmed after a confirmed write: the record it made or wrote into is said yes to from now on; an agreed investigation is
 *                 kept on its own list
 *   usedOf        a step as the conversation keeps it under the turn
 *
 * Pure but for the conversation record it reads and writes (db). */
import { handSnapshot } from '../capabilities/hand';
import { recallHistory } from '../capabilities/recallScope';
import { recentLines } from './recall';
import { projectInstructions, projectRecall } from './projectRecall';
import { myOrgRole } from '../org/orgRole';
import { forcedOrgRole } from '../org/orgStore';
import { ORG_ROLES, roleName } from '../org/organisation';
import { greetName } from '../lib/greetName';
import { readBrand } from '../lib/brand';
import { personSaid } from './person';
import { dataVersion, getProject, getStudy, patchStudy } from '../db';
import type { ToolStudy } from '../lib/study';
import { capabilityByName, runCall } from '../capabilities/registry';
import { inAgreedScope } from '../capabilities/scope';
import type { CapCall, CapCtx, CapResult } from '../capabilities/types';
import type { Prepared, Step } from './colleagueAsk';
import type { FigureSource } from './figureCheck';
import { addRefs, appendAction, changeThreads, changeTurn, currentThread, earlierSteps, factsOfConversation, focusText, isConversation, turnsOfConversation, type Thread, type Used } from './conversation';
import { carriedDraftLines } from '../capabilities/drafts';
import { documentProject, projectDocumentDrafts } from '../capabilities/draftStore';
import { projectMethodLabel } from '../lib/planModel';
import { outputsOfConversation, outputsText, sourcesForChat } from '../capabilities/data';
import { newestFiles, sourceSaid } from '../lib/data/sources';
import { photoLabels } from '../tools/talk/talk';
import { customerOfFolder, folderTitle, isLunaFolder, standingOfNamed, type LunaFolderFacts } from './lunaFolder';
import { customerKey } from '../lib/customers';
import { filesKnown } from './knows';
import { jobOpen } from './job';
import { jobWriteMayAuto } from './jobWrites';
import { readTold } from './keepUp';
import { pictureNow } from './picture';
import { walkPhotoLine } from './liveWalk';
import { worldNow } from './world';
import { connectionHealthNow } from './connectionHealth';
import { notebookOf, notebookText, readNotebooks } from './notebook';
import { businessFocus } from '../capabilities/businessKnowledge';
import { getWorkspace } from '../db/workspaces';
import { activeClientNow, chosenClient } from '../lib/activeClient';
import type { ColleagueWorkbook } from '../capabilities/types';
import type { WalkFacts } from '../lib/walk';
import { chartViews, chartWorth, graphsRequested, offerWorth } from './autoChart';
import { presentForm, presentOffer, presentWorth } from './presentAsk';
import { uid } from '../lib/ids';

type Lists = { authorised?: string[]; agreed?: string[] };

export async function prepareCall(ctx: CapCtx, cid: string, call: CapCall): Promise<Prepared> {
  const c = capabilityByName(call.name);
  if (!c) return { ok: false, title: call.name, why: 'The app has no such step.' };
  const v = c.validate(call.input);
  if (!v.ok) return { ok: false, title: c.title, why: v.why };
  const a = await c.allowed(ctx, v.input);
  if (!a.ok) return { ok: false, title: c.title, why: a.why };
  const preview = c.preview ? await c.preview({ ...ctx, callId: call.id }, v.input) : c.title;
  if (typeof preview !== 'string') return { ok: false, title: c.title, why: preview.why };
  const target = c.target?.(v.input);
  const facts = factsOfConversation((await getStudy(cid)) as ToolStudy);
  const cf = facts as Lists;
  const authorised = cf.authorised ?? [];
  const job = currentThread(facts.threads ?? [])?.job;
  const said = (target ? authorised.includes(target) : false) || await inAgreedScope(call.name, v.input as Record<string, unknown>, cf.agreed ?? [])
    || (jobOpen(job) && jobWriteMayAuto(job, c.name));
  return { ok: true, title: c.title, preview, input: (v.input ?? {}) as Record<string, unknown>, ...(said ? { authorised: true } : {}) };
}

export async function noteConfirmed(cid: string, call: CapCall, r: CapResult): Promise<void> {
  if (!r.ok) return;
  const d = (r.data ?? {}) as { studyId?: string; standardId?: string; id?: string };
  const c = capabilityByName(call.name);
  const ids = [c?.target?.(call.input), d.studyId, d.standardId, call.name === 'make_record' ? d.id : undefined, r.show?.kind === 'study' ? r.show.id : undefined,
    ...(call.name === 'start_project' ? r.refs.filter(x => x.kind === 'project').map(x => x.id) : []),
    ...(call.name === 'raise_problem' ? r.refs.filter(x => x.kind === 'problem').map(x => x.id) : [])].filter((x): x is string => !!x);
  if (ids.length) await patchStudy(cid, cur => { const had = ((cur.facts as Lists).authorised ?? []); return { facts: { ...cur.facts, authorised: [...new Set([...had, ...ids])].slice(-200) } as ToolStudy['facts'] }; });
  /* an investigation agreed (work_within, W3) is kept on its own list — only that yes lets capture steps go in without a card */
  const pid = (call.input as { projectId?: unknown } | undefined)?.projectId;
  if (call.name === 'work_within' && typeof pid === 'string') await patchStudy(cid, cur => ({ facts: { ...cur.facts, agreed: [...new Set([...(((cur.facts as Lists).agreed) ?? []), pid])] } as ToolStudy['facts'] }));
}

export const usedOf = (step: Step, said?: string): Used => ({
  callId: step.call.id, name: step.call.name, title: step.title, kind: step.kind, status: step.status, says: step.says, refs: step.refs,
  ...(step.auto ? { auto: true } : {}), ...(step.preview ? { preview: step.preview } : {}), ...(step.input ? { input: step.input } : {}), ...(step.batch ? { batch: step.batch } : {}), ...(said ? { said } : {}), at: Date.now(),
});

/** The notebook Luna is told with each turn: the client of the subject's line — with no line in hand, the client the person is in
 *  (lib/activeClient, chosen in the top bar; docs/CONSULTANT-WORKSPACE.md C1) — and the person's own (docs/LUNA-NEXT.md L3). */
export async function notebookFor(threads: readonly Thread[]): Promise<string> {
  const line = currentThread(threads)?.scope.lineId;
  const client = line ? (await getWorkspace(line))?.clientName?.trim() ?? '' : (await activeClientNow()).client;
  const nb = await readNotebooks(client);
  return notebookText(nb.own, nb.client);
}

/** What Luna is told of the conversation each round — its threads, notebook, outputs, files, where the person is, drafts, imports and
 *  workbooks; AI Mode adds what is on the screen beside her and the photos' labels. */
type FocusOpts = NonNullable<Parameters<typeof focusText>[1]>;
type FocusExtra = Pick<FocusOpts, 'screen' | 'names' | 'photos' | 'placeKind'> & { preferredName?: string };

// Start all three consumers from the same rows. Only the first work round
// needs the earlier figures and attribution. Tool follow-ups read afresh.
function readTurn(cid: string) {
  return {cid, version: dataVersion(), customer: chosenClient(), study: getStudy(cid), hand: handSnapshot()};
}
export function firstConversationRound(cid: string, extra: FocusExtra = {}, ctx?: CapCtx) {
  const read = readTurn(cid);
  return {
    focus: focusForTurn(read, extra, ctx),
    client: read.hand.then(s => s.active.client),
    earlier: read.study.then(previousFigures),
  };
}
export async function earlierProjectMessages(cid: string, userId: string | undefined, question: string, expectedFolder: string) {
  const snapshot = await handSnapshot();
  const here = snapshot.studies.find(s => s.id === cid);
  const fallback = 'Answer only from this conversation. Ask if the detail is missing. Leave all records unchanged.';
  if (!here || !isConversation(here) || factsOfConversation(here).note) return fallback;
  const history = await recallHistory(snapshot.studies, here, userId, snapshot);
  if (snapshot.stored !== chosenClient()) throw Error('The selected customer changed. Ask again in the current workspace.');
  return history.project?.id === expectedFolder
    ? projectRecall(history.project, history.studies, question) : fallback;
}

export function conversationFocus(cid: string, extra: FocusExtra = {}, ctx?: CapCtx) {
  return focusForTurn(readTurn(cid), extra, ctx);
}
async function focusForTurn(read: ReturnType<typeof readTurn>, extra: FocusExtra, ctx?: CapCtx): Promise<string> {
  const {cid, version, customer} = read;
  const [study, snapshot, vv] = await Promise.all([read.study, read.hand, import('../lib/visits')]);
  if (!study) throw Error('The conversation is unavailable.');
  const { studies, active: ac } = snapshot;
  const f = factsOfConversation(study);
  const wf = f as WalkFacts;
  const projectId = f.projectId ?? f.folderId;
  /* THIS CHAT'S FILES (24 November): attached here, and when the chat is in a Luna work folder, that folder's library —
     never another chat's, never another project's, never an archived customer's (capabilities/data sourcesForChat).
     Each with what it SAYS, the headline its first look left (colleague/knows): a question it answers needs no file attached. */
  /* twelve FILES, never twelve readings: a linked file that changes daily is one file, said with the one reading before it (22 Nov) */
  /* what changed in a file is told as news for a few days, and marked while her note of it is still up on this device (keepUp readTold) */
  /* independent reads together so the first work round does not wait on files then notebook then Today in a line */
  const picked = (f as { ownerSource?: { id: string; userId: string } }).ownerSource;
  /* THE CLIENT THE PERSON IS IN (C1) — said when the lines name more than one, so a talk at a business's page is that business's */
  /* THE VISIT IN HAND (C6, lib/visits) — the customer and the visit always said, so a new business with no line is still in hand */
  const v = vv.visitForCustomer(vv.visitsOf(studies), vv.storedVisit(), ac.client);
  const visit = v && !projectId ? { client: v.client, ...(v.site ? { site: v.site } : {}), day: vv.visitDayLong(v), since: new Date(v.startedAt).toTimeString().slice(0, 5), ...(v.brief ? { brief: v.brief } : {}) } : null;
  /* WHO SHE IS TALKING TO (colleague/person): the person and their practice (Your brand), their capacity — independent, or a member
     of one business in the role its administrator gave — and the business in hand. For depth and manner only. */
  const role = forcedOrgRole() ?? myOrgRole();
  const person = personSaid({ name: greetName(undefined, extra.preferredName) || undefined, practice: readBrand()?.business, ...(role ? { role: roleName(role), roleIs: ORG_ROLES.find(r => r.role === role)?.who } : {}), own: role === 'admin' || role === undefined, clients: ac.personal ? [] : ac.clients, client: ac.client });
  /* WHAT STANDS NOW (G3b, colleague/picture): the customer in hand's lines and Today's briefing, in the pages' own words — read at
     most once a change of the records; a picture that cannot be read is left out, never made up */
  const folder = projectId ? studies.find(s => s.id === projectId && !s.deletedAt && isLunaFolder(s)) : undefined;
  const client = folder && customerOfFolder(folder);
  const engagement = folder?.facts as LunaFolderFacts | undefined;
  const projectVisible = folder && !engagement?.projectArchivedAt && standingOfNamed(client ?? '', ac, customerKey).in;
  // A saved thread can outlive a line's placement. Resolve all current and
  // parked references against the same snapshot before naming a line or
  // using its customer's notebook. Leave the saved conversation untouched.
  const owner = client || f.client;
  const threads = (f.threads ?? []).filter(({scope}) => {
    if (projectId && !projectVisible) return false;
    if (scope.projectId && !snapshot.scope.project(scope.projectId)) return false;
    if (!scope.lineId) return true;
    const line = snapshot.lines.find(w => w.id === scope.lineId && !w.archived);
    if (!line || !snapshot.scope.line(line.id)) return false;
    const name = snapshot.scope.lineClient(line.id);
    return !owner || customerKey(name) === customerKey(owner);
  });
  const current = currentThread(threads);
  const projectPicture = projectVisible ? [
    `Current Luna project: ${folderTitle(folder)}.`,
    `Project overview: /ai?folder=${encodeURIComponent(folder.id)}&projectView=overview. For delete or archive use archive_luna_project on its own confirmation card. To bring the work back use restore_luna_project.`,
    engagement?.goal ? `Project goal: ${engagement.goal}` : '',
    engagement?.faultlineProjectId ? `Method record: ${engagement.faultlineProjectId}. Read project_state for its measured evidence. For “did the action work?” use action_outcomes and quote its baseline, follow-up, sample and limits. Use link_action_outcome to link named shift evidence on confirmation.` : 'This project has no method yet.',
    ...(engagement?.visitNotes ?? []).slice(-3).map(n => `Reported on visit (unverified): ${n.text.slice(0, 360)}`),
    engagement?.shiftWatch ? 'OEE tracking is active. Use project_kpi to compare its baseline and latest source.' : '',
  ].filter(Boolean).join('\n') : undefined;
  /* a Luna project keeps the line picture when the customer matches; another customer's lines stay out */
  const who: CapCtx = { now: Date.now(), conversationId: cid, ...ctx, userId: ctx?.userId ?? study.ownerId };
  const readDrafts = async () => {
    if ((projectId && !projectVisible) || currentThread(f.threads ?? []) !== current) return;
    const opId = await documentProject(who, study);
    if (opId && study && isConversation(study)) {
      const [rows, project] = await Promise.all([projectDocumentDrafts(who, study, opId), getProject(opId)]);
      const here = new Set((f.drafts ?? []).map(d => d.id));
      const open = rows.map(row => row.d).filter(d => d.status === 'draft' && !here.has(d.id));
      const method = project && !project.deletedAt && !project.archivedAt ? projectMethodLabel(project) : undefined;
      const said = carriedDraftLines(open, method);
      if (said.length) return said;
    }
  };
  const lineId = current?.scope.lineId;
  const [visible, connectionHealth, standingNow, carriedDrafts, history] = await Promise.all([
    sourcesForChat({ ...ctx, now: Date.now(), conversationId: cid }, snapshot),
    projectId ? undefined : connectionHealthNow(Date.now(), snapshot).catch(() => undefined),
    !projectId || projectVisible
      ? pictureNow(Date.now(), projectVisible && client ? client : undefined, { ...snapshot, version })
          .catch(e => { console.warn('what stands now could not be read', e); return undefined; })
      : undefined,
    readDrafts(),
    recallHistory(studies, study, ctx?.userId, snapshot),
  ]);
  const picture = [projectVisible && projectInstructions(history.project), projectPicture, standingNow, connectionHealth].filter(Boolean).join('\n') || undefined;
  const selected = picked?.userId && picked.userId === ctx?.userId ? visible.find(s => s.id === picked.id) : undefined;
  const knownFiles = filesKnown(newestFiles(visible), (x, o) => sourceSaid(x, undefined, o), undefined, { now: Date.now(), unseen: new Set(readTold().map(x => x.sourceId)) });
  const files = selected ? [`Selected file: ${sourceSaid(selected)}. Use this source for follow-up questions.`, ...knownFiles] : knownFiles;
  /* WHAT THE BUSINESS IS (lib/businessKnowledge): the line's customer, else the visit, else the customer in hand.
     A Luna project is skipped, as the notebook is. Nothing kept, and not a new customer on a visit, stays quiet. */
  const lineClient = snapshot.scope.lineClient(lineId);
  const notebookClient = lineId ? lineClient : ac.client;
  const nb = projectId ? undefined : notebookText(notebookOf(studies, ''), notebookClient ? notebookOf(studies, notebookClient) : undefined);
  const bizClient = projectId ? '' : (lineClient || v?.client || ac.client);
  const works = bizClient ? await businessFocus(bizClient, !!v, snapshot) : '';
  /* HER WORLD — the open note and the method in one picture, so a note sees the fields and a later chat sees what is still empty */
  let world = '';
  try {
    const noteBits: string[] = [];
    if (f.note) {
      const labels = photoLabels(turnsOfConversation(f));
      for (const t of turnsOfConversation(f)) {
        if (t.struck || t.kind === 'reply') continue;
        if (t.kind === 'photo') {
          noteBits.push(walkPhotoLine(t, labels.get(t.id)));
          continue;
        }
        const words = (t.text || t.heard || t.transcript || '').trim();
        if (words) noteBits.push(words);
      }
      for (const thread of threads) for (const n of thread.notes) if (n.text?.trim()) noteBits.push(n.text.trim());
    }
    const worldCustomer = projectId ? (projectVisible && client ? client : '') : lineClient || v?.client || ac.client || '';
    world = await worldNow({
      ...(worldCustomer ? { customer: worldCustomer } : {}),
      ...(noteBits.length ? { note: noteBits.join('\n') } : {}),
      ...(visible.length ? { files: visible.map(s => s.facts.name || s.facts.fileName).filter(Boolean) } : {}),
      snapshot,
      ...(folder && projectVisible ? { folder } : {}),
    });
  } catch (e) { console.warn('her world could not be read', e); }
  const o = outputsOfConversation({ facts: f } as ToolStudy);
  const sf = f.sessionFocus;
  const onScreen = sf ? o.reports.find(r => r.id === sf.reportId) : undefined;
  const present = onScreen && sf ? {
    reportId: sf.reportId, version: sf.version, title: onScreen.title, form: onScreen.form,
    sections: onScreen.sections.map((s, i) => `${i + 1}. “${s.heading}” [${s.id}, ${s.kind}]`).join('; '),
  } : undefined;
  /* PAST CONVERSATIONS AND WALKS (10 December, colleague/recall): the newest few, so she knows where things were left */
  if (customer !== snapshot.stored || chosenClient() !== customer) throw Error('The selected customer changed. Ask again in the current workspace.');
  const recent = (projectId && !projectVisible) || threads.length !== (f.threads ?? []).length ? [] : recentLines(history.studies, Date.now(), cid, 6);
  return focusText(threads, { ...(recent.length ? { recent } : {}), ...(world ? { world } : {}), ...(f.note ? { note: true } : {}), ...(person ? { person } : {}), ...(f.room?.length ? { room: f.room } : {}), ...(picture ? { picture } : {}), ...(nb ? { notebook: nb } : {}), ...(works ? { works } : {}), ...(projectId ? (projectVisible && client ? { client } : {}) : !ac.personal && (ac.several || ac.client) ? { client: ac.client } : {}), visit, ...extra, ...(present ? { present } : {}), ...(carriedDrafts ? { carriedDrafts } : {}), outputs: outputsText(o), files, ...(wf.position ? { position: wf.position } : {}), trail: wf.walk ?? [], drafts: f.drafts ?? [], imports: (f as { imports?: { id: string; name: string; rows: unknown[] }[] }).imports ?? [], workbooks: (f as { workbooks?: ColleagueWorkbook[] }).workbooks ?? [] });
}

/** A step kept under its turn, its records on the thread, and a write's outcome on the conversation's actions. */
export async function recordStep(cid: string, rid: string, steps: Map<string, Used>, step: Step, said?: string): Promise<Used> {
  const u = usedOf(step, said);
  steps.set(u.callId, u);
  await changeTurn(patchStudy, cid, rid, t => ({ ...t, used: [...steps.values()] }));
  if (step.status === 'done' && step.refs.length) await changeThreads(patchStudy, cid, ts => addRefs(ts, step.refs));
  if (step.kind === 'write' && (step.status === 'done' || step.status === 'declined' || step.status === 'failed'))
    await appendAction(patchStudy, cid, { callId: u.callId, name: u.name, title: u.title, status: step.status, says: u.says, refs: u.refs, at: u.at });
  return u;
}

/** A TREND IS A PICTURE (colleague/autoChart, 12 November): after Luna's answer, when the turn worked out a series over time or a graph
 *  was asked for and she drew nothing, the app draws it from that result through make_chart itself — recorded on her turn, no second
 *  answer asked for. Otherwise says whether a graph is worth OFFERING. One place for AI Mode's screen and the exam (20 November — the
 *  workbook exam's runner had no such step, so "the chart is above" was marked a claim). `said`: what the person said this turn. */
export async function drawWhatWasAsked(ctx: CapCtx, cid: string, rid: string, steps: Map<string, Used>, said: string): Promise<{ drawn: Used[]; offer: boolean }> {
  const o = outputsOfConversation((await getStudy(cid)) as ToolStudy);
  const results = new Map(o.results.map(r => [r.id, r]));
  const completed = [...steps.values()];
  const form = presentForm(said);
  if (form === 'table' || form === 'report') return { drawn: [], offer: false };
  const skipUnasked = presentOffer(said);
  const single = graphsRequested(said) ? null : (skipUnasked ? null : chartWorth(said, completed, results));
  const wants = single ? [single] : chartViews(said, completed, results, new Map(o.charts.map(c => [c.id, c]))).missing;
  const drawn: Used[] = [];
  for (const want of wants) {
    const call: CapCall = { id: uid(), name: 'make_chart', input: want };
    const r = await runCall(ctx, call, { confirmed: false });
    if (r.ok) drawn.push(await recordStep(cid, rid, steps, { call, title: 'Make a chart', kind: 'local', status: 'done', says: r.says, refs: r.refs, input: { ...want } }));
  }
  const worth = skipUnasked ? presentWorth(completed, results) : offerWorth(completed, results);
  return { drawn, offer: !wants.length && worth };
}

/** What the app worked out earlier in this conversation — each kept result's figures (and its shares), and what every step that RAN
 *  said (conversation earlierSteps) — for the figure check: a figure Luna quotes from an earlier answer's working is the app's, not
 *  hers (20 November, the workbook exam; the steps since 21 November, the investigation measured — docs/LUNA-EVAL.md §6). */
export async function earlierResults(cid: string): Promise<FigureSource[]> {
  return previousFigures(await getStudy(cid));
}
function previousFigures(s?: ToolStudy): FigureSource[] {
  if (!s) return [];
  return [...outputsOfConversation(s).results.map(r => ({ data: r.result })), ...earlierSteps(turnsOfConversation(factsOfConversation(s)))];
}
