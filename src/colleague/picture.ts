/* WHAT STANDS NOW — THE CUSTOMER'S STANDING PICTURE, TOLD WITH EVERY QUESTION (22 November 2026, docs/LUNA-AGENT.md G3b).
 *
 * Rowland, 21 November: "Luna linked to data … no more analysis, Luna knows everything. Ask her a question … like Iron Man's Jarvis."
 *
 * G3a told her what each FILE says. This tells her how the customer in hand STANDS: each of its lines in the Today page's own word
 * (critical problems, problems open, nothing open) with the worst thing open on it, and Today's own briefing — what is past its day,
 * what is new since the person was last in, what is due. So "what needs me today?", "anything late?", "how is Line 3?" and a plain
 * "morning" are answered at once, with no step.
 *
 * ONE NUMBER, EVERYWHERE (docs/STEADY.md). Nothing is worked out here that a page does not already say:
 *   the briefing   lib/today briefing() over the very rows the Actions page reads for the active client
 *                  (lib/useProjectActions loadClientEveryAction) and the register's problems that are its — the Today page's sentences;
 *   a line's word  lib/today lineState() over its open problems — the Today page's and the Factory board's word.
 * So what Luna says from it is what the person sees when they look — and every figure in it is the app's own, checked in her answer
 * as such (the turn's context is among what the figure check reads).
 *
 * WHOSE: the customer in hand's, by the scope every page filters by (capabilities/hand handScope) — never another customer's, never an
 * archived customer's. No AI. Read at most once a change of the records (it is asked for on every round of every question). */
import { planModel } from '../lib/planModel';
import type { HandSnapshot } from '../capabilities/hand';
import type { Workspace } from '../types';
import type { Snag } from '../snag/types';
import { briefing, lastSeen, lineState, type BriefItem } from '../lib/today';
import type { ClientScope } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import type { ToolStudy } from '../lib/study';

export const PICTURE = { /** How many lines are said by name. */ lines: 8, /** How long it may be. */ chars: 1100 } as const;
export const STANDS_NOW = 'What stands now';

export interface PictureLine { name: string; open: number; critical: number; /** The worst thing open on it. */ worst?: { what: string; owner?: string; late: boolean } }
export interface PictureIn { /** The customer in hand — '' when all are shown, or none is named. */ client: string; lines: readonly PictureLine[]; brief: readonly BriefItem[] }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const quote = (s: string) => `“${s.length > 60 ? `${s.slice(0, 57)}…` : s}”`;
const ORDER = 'ragwn';

/** The worst problem open on a line: critical before high before low, then one past its day, then the oldest. */
export function worstOf(open: readonly { problem: string; priority?: string; owner?: string; dueAt?: number; raisedAt?: number }[], now: number): PictureLine['worst'] {
  const rank = (p?: string) => (p === 'critical' ? 0 : p === 'high' ? 1 : 2);
  const late = (s: { dueAt?: number }) => !!s.dueAt && s.dueAt < now;
  const w = [...open].sort((a, b) => rank(a.priority) - rank(b.priority) || Number(late(b)) - Number(late(a)) || (a.raisedAt ?? 0) - (b.raisedAt ?? 0))[0];
  return w ? { what: w.problem, ...(w.owner?.trim() ? { owner: w.owner.trim() } : {}), late: late(w) } : undefined;
}

/** THE PICTURE IN WORDS — nothing when there is nothing to say (no line and no briefing). Pure. */
export function pictureSaid(p: PictureIn): string | undefined {
  if (!p.lines.length && !p.brief.length) return undefined;
  const out: string[] = [`${STANDS_NOW}${p.client ? ` for ${p.client}` : ''} — the app’s own reading of the records, in the words its pages use (a question this answers is answered from it at once, with no step; anything finer through the line’s own reads):`];
  if (p.brief.length) out.push(`  Today: ${p.brief.map(b => b.says).join(' ')}`);
  if (p.lines.length) {
    const said = p.lines.map(l => ({ l, ...lineState(l.open, l.critical) })).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || b.l.open - a.l.open);
    const busy = said.filter(x => x.l.open > 0), quiet = said.filter(x => x.l.open === 0);
    const one = (x: typeof said[number]) => `${x.l.name} — ${x.word}${x.l.critical && x.l.open > x.l.critical ? ` (${x.l.open} open in all)` : ''}${x.l.worst ? `; the worst ${quote(x.l.worst.what)}, ${x.l.worst.owner ?? 'nobody yet'}${x.l.worst.late ? ', past its day' : ''}` : ''}`;
    const named = busy.slice(0, PICTURE.lines);
    const rest = busy.length - named.length;
    const parts = [...named.map(one), ...(rest > 0 ? [`and ${plural(rest, 'more line')} with problems open`] : [])];
    /* the lines with nothing open are named while there is room, else counted — a quiet line is still a line she knows of */
    if (quiet.length) parts.push(quiet.length <= 6 ? `nothing open on ${quiet.map(x => x.l.name).join(', ')}` : `nothing open on ${plural(quiet.length, 'other line')}`);
    out.push(`  Lines: ${parts.join(' · ')}.`);
  }
  const text = out.join('\n');
  return text.length <= PICTURE.chars ? text : `${text.slice(0, PICTURE.chars - 1).replace(/\s+\S*$/, '')}…`;
}

/** The picture from what was read: the lines in hand with their open problems, and Today's briefing of the client's rows. Pure. */
export function pictureOf(cs: Pick<ClientScope, 'client' | 'line'>, lines: readonly Pick<Workspace, 'id' | 'name'>[], open: readonly Snag[], brief: readonly BriefItem[], now: number): string | undefined {
  const mine = lines.filter(l => cs.line(l.id));
  return pictureSaid({
    client: cs.client,
    lines: mine.map(l => { const on = open.filter(s => s.workspaceId === l.id); return { name: l.name, open: on.length, critical: on.filter(s => s.priority === 'critical').length, ...(on.length ? { worst: worstOf(on, now) } : {}) }; }),
    brief,
  });
}

/* ------------------------------------------------------------------ read, and kept while the records it rests on stand
 * It is asked for on every round of every question, and a conversation writes to the database with every step (its own record) —
 * so "has anything changed" cannot be the app's one change notice. What it rests on is fingerprinted cheaply (the problems, the
 * tasks and the projects: how many, and the newest change among them); the full read — every project's owed rows, as the Actions
 * page reads them — is made again only when that moves, or once a minute while anything at all is being written. */
const kept = new Map<'now', { key: string; version: number; fp: string; at: number; text: string | undefined; brief: BriefItem[] }>();
export const PICTURE_STALE_MS = 60_000;

const STUDY_WORD: Record<string, string> = {
  capability: 'capability study', chart: 'control chart', analysis: 'analysis', sampling: 'work sampling',
  reliability: 'reliability study', map: 'value stream', balance: 'line balance', changeover: 'changeover',
  losses: 'losses', calc: 'calculation', doc: 'document', scored: 'scored study', board: 'board', log: 'check log',
};

/** The newest tool study on each line, named. No figure. A talk, a folder, and a conversation are not a study. */
export function latestStudySaid(lines: readonly { id: string; name: string }[], studies: readonly Pick<ToolStudy, 'name' | 'tool' | 'workspaceId' | 'updatedAt' | 'deletedAt' | 'facts'>[]): string | undefined {
  const rows = lines.flatMap(line => {
    const latest = studies.filter(s => s.workspaceId === line.id && !s.deletedAt && s.tool !== 'talk').sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0];
    return latest ? [{ line, latest }] : [];
  }).sort((a, b) => (b.latest.updatedAt ?? 0) - (a.latest.updatedAt ?? 0));
  const shown = rows.slice(0, 4);
  if (!shown.length) return undefined;
  const rest = rows.length - shown.length;
  const day = (at?: number) => (at ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const one = (row: typeof shown[number]) => `${row.line.name} — “${row.latest.name}” (${STUDY_WORD[row.latest.tool] ?? row.latest.tool}${day(row.latest.updatedAt) ? `, ${day(row.latest.updatedAt)}` : ''})`;
  return `Latest study: ${shown.map(one).join(' · ')}.${rest > 0 ? ` And ${rest} more lines not listed.` : ''} A question this answers needs no tool call.`;
}

/** What stands now for the customer in hand — as the Today page would say it this moment.
 *  `onlyClient` keeps a Luna project’s chat on that customer when no customer is selected in the bar.
 *  The same read keeps Today's briefing, so the opening note and the picture say one thing. */
type TurnReading = HandSnapshot & { version: number };
async function standingNow(now: number, onlyClient?: string, reading?: TurnReading): Promise<{ text: string | undefined; brief: BriefItem[] }> {
  const [db, { handSnapshot }, { liveProductionLines }, { loadClientEveryAction }, { chosenClient }] = await Promise.all([import('../db'), import('../capabilities/hand'), import('../lib/lines'), import('../lib/useProjectActions'), import('../lib/activeClient')]);
  /* the database's own count of its changes — moved the moment a write lands (db/core dataVersion), never a tick later */
  const asked = db.dataVersion();
  const only = onlyClient?.trim() ?? '';
  const key = JSON.stringify([only, chosenClient(), new Date(now).toISOString().slice(0, 10)]);
  const memo = kept.get('now');
  const fresh = memo?.key === key && Date.now() - memo.at < PICTURE_STALE_MS;
  if (fresh && memo.version === asked) return { text: memo.text, brief: memo.brief };
  /* WHOSE is read afresh every time anything has changed: a customer archived this moment is out of the picture this moment */
  // Never associate an earlier turn's inputs with a newer cache key.
  const snapshot = reading?.version === asked && reading.stored === chosenClient() ? reading : await handSnapshot();
  const { scope: cs, lines: ws, studies } = snapshot;
  const [snags, projects, todos] = await Promise.all([db.listAllSnags(), db.allProjects(), db.listAllPaceTodos()]);
  const live = projects.filter(p => !p.archivedAt && cs.project(p.id));
  const allowed = new Set(live.map(p => p.id));
  // A check can change without touching its project or any action row.
  const checks = live.some(p => planModel(p) === 'board')
    ? (await db.listHoldChecks()).filter(c => (!c.projectId || allowed.has(c.projectId)) && cs.record(c))
    : [];
  const visible = (id: string) => cs.line(id) && (!only || customerKey(cs.lineClient(id)) === customerKey(only));
  const tools = studies.filter(s => s.tool !== 'talk' && !s.deletedAt && s.workspaceId &&
    visible(s.workspaceId) && (!s.projectId || allowed.has(s.projectId)));
  // A reassignment can keep the same row count and newest timestamp. A chat
  // turn changes neither a line's study nor the placement of its actions.
  const fp = JSON.stringify([
    cs.client, cs.clients, cs.archived.map(c => c.name),
    ws.map(w => [w.id, w.clientName, w.name, w.archived, w.updatedAt]),
    snapshot.jobLines.map(l => [l.id, l.projectId, l.workspaceId, l.updatedAt]),
    live.map(p => [p.id, p.walkWorkspaceId, p.updatedAt]),
    snags.map(s => [s.id, s.projectId, s.workspaceId, s.updatedAt, s.archivedAt, s.deletedAt]),
    todos.map(t => [t.id, t.projectId, t.workspaceId, t.clientName, t.updatedAt]),
    checks.map(c => [c.id, c.projectId, c.workspaceId, c.lineId, c.title, c.hold]),
    studies.filter(s => s.projectId && allowed.has(s.projectId) && cs.record(s))
      .map(s => [s.id, s.projectId, s.workspaceId, s.updatedAt]),
    tools.map(s => [s.id, s.workspaceId, s.projectId, s.name, s.tool, s.updatedAt]),
  ]);
  if (fresh && memo.fp === fp) { kept.set('now', { ...memo, version: asked }); return { text: memo.text, brief: memo.brief }; }
  const floor = await liveProductionLines(ws);
  const lines = floor.filter(l => visible(l.id));
  const ids = new Set(lines.map(l => l.id));
  const read = await loadClientEveryAction(cs, live, undefined, {workspaces: ws, floor, snags, todos, checks, studies});
  const rows = only ? read.rows.filter(a => (a.workspaceId && ids.has(a.workspaceId)) || (!a.workspaceId && !!a.clientName && customerKey(a.clientName) === customerKey(only))) : read.rows;
  const register = only ? read.register.filter(p => !!p.workspaceId && ids.has(p.workspaceId)) : read.register;
  const open = snags.filter(s => !s.deletedAt && !s.archivedAt && s.status !== 'closed' && (!only || ids.has(s.workspaceId)));
  const brief = briefing(rows, register, lastSeen(now));
  const text = [pictureOf({ client: only || cs.client, line: cs.line }, lines, open, brief, now), latestStudySaid(lines, tools)].filter(Boolean).join('\n') || undefined;
  kept.set('now', { key, version: asked, fp, at: Date.now(), text, brief });
  return { text, brief };
}

export async function pictureNow(now: number = Date.now(), onlyClient?: string, reading?: TurnReading): Promise<string | undefined> {
  return (await standingNow(now, onlyClient, reading)).text;
}

/** Today's briefing for the opening note — the same sentences the picture tells her once she is asked. */
export async function openingBrief(now: number = Date.now(), onlyClient?: string): Promise<BriefItem[]> {
  return (await standingNow(now, onlyClient)).brief;
}
