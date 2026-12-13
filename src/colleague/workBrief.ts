// One instruction, whether it arrived by voice or keyboard. Store references
// beside the person's words. Never copy source content or grant access here.
import type { ColleagueWorkbook } from '../capabilities/types';
import type { ConvReport } from '../lib/data/outputs';
import { currentThread, type ColleagueFacts, type ColleagueTurn } from './conversation';
import type { HtmlArtifact } from './htmlArtifacts';
import type { WorkRef } from './visualWork';
import { continuedBrief } from './voiceBrief';
import { creationPlan } from './creationPlan';

type Selection = { artifact: string; result: string; measure: number };
type Focus =
  | { kind: 'artifact'; id: string; version: number; updated: number; selection?: Selection }
  | { kind: 'convreport'; id: string; version: number }
  | { kind: 'visuals'; id: string };

export interface WorkBrief {
  version: 1;
  conversation: string;
  operation: string;
  output?: string;
  sourceTurn?: string;
  files?: FileRef[];
  focus?: Focus;
  scope: ReturnType<typeof workScope>;
  books: { id: string; at: number; bytes: number }[];
  continuation?: string[];
}

export function workScope(facts: ColleagueFacts) {
  const thread = currentThread(facts.threads ?? []);
  return {
    customer: facts.client, folder: facts.projectId ?? facts.folderId, thread: thread?.id,
    line: thread?.scope.lineId, project: thread?.scope.projectId, problem: thread?.scope.problemId,
    study: thread?.scope.studyId, machine: thread?.scope.machine, story: thread?.scope.storyId,
  };
}

export function availableBooks(facts: ColleagueFacts) {
  return ((facts as { workbooks?: ColleagueWorkbook[] }).workbooks ?? [])
    .filter(b => b.status === 'ready' || b.status === 'partial');
}

function bookVersions(facts: ColleagueFacts) {
  return availableBooks(facts).map(({id, at, bytes}) => ({id, at, bytes}));
}

type Outputs = { reports: readonly ConvReport[]; artifacts: readonly HtmlArtifact[] };

function pin(ref: WorkRef | null, outputs: Outputs, selection?: Selection): Focus | undefined {
  if (ref?.kind === 'artifact') {
    const file = outputs.artifacts.find(a => a.id === ref.id && !a.deletedAt);
    if (file) return { kind: 'artifact', id: file.id, version: file.reportVersion, updated: file.updatedAt,
      ...(selection?.artifact === file.id ? {selection} : {}) };
  }
  if (ref?.kind === 'convreport') {
    const [id, edition] = ref.id.split('@');
    const report = outputs.reports.find(r => r.id === id);
    if (report) return {kind:'convreport', id, version: edition ? Number(edition) : report.version};
  }
  if (ref?.kind === 'visuals') return {kind:'visuals', id:ref.id};
}

export function prepareWork(words: string, history: readonly ColleagueTurn[], lineId?: string, allowContinuation = true) {
  const continuation = allowContinuation ? continuedBrief(words, history) : undefined;
  const text = continuation ?? words;
  return { text, continuation, plan: creationPlan(text, history, lineId) };
}
export type PreparedWork = ReturnType<typeof prepareWork>;

export function captureWork(input: {
  conversation: string; operation: string; prepared: PreparedWork; facts: ColleagueFacts;
  history: readonly ColleagueTurn[]; sourceTurn?: string; open: WorkRef | null;
  outputs: Outputs; selection?: Selection;
}): WorkBrief {
  const { conversation, operation, prepared, facts, history, sourceTurn, open, outputs, selection } = input;
  return {
    version: 1, conversation, operation, output: prepared.plan.output, sourceTurn,
    scope: workScope(facts), books: bookVersions(facts),
    focus: sourceTurn ? undefined : pin(open, outputs, selection),
    // A continuation can use the place, original instruction and offer. Rebuild
    // from those turns so striking one also withdraws it from future retries.
    continuation: prepared.continuation ? history.filter(t => !t.struck).slice(-3).map(t => t.id) : undefined,
  };
}

export const retryWords = (words: string) =>
  /^(?:luna[, ]+)?(?:please\s+)?(?:retry|(?:try|ask|send) (?:it |that )?again)(?:[, ]+please)?[.!?]*$/i.test(words.trim());

// Only unanswered work is eligible. A finished exchange or a struck request
// breaks the chain, even if an earlier request used the same wording.
export function pendingRequest(turns: readonly ColleagueTurn[]) {
  for (let i = turns.length - 1; i >= 0; --i) {
    const t = turns[i];
    if (t.kind === 'reply' && !t.answering) return;
    if (t.kind !== 'said' && t.kind !== 'typed') continue;
    if (t.struck) return;
    if (!retryWords(t.text ?? t.heard ?? '')) return t;
  }
}

// The caller supplies freshly authorised outputs, never cached HTML or a title match.
export function workChanged(brief: WorkBrief, cid: string, turn: string, facts: ColleagueFacts,
  history: readonly ColleagueTurn[], outputs: Outputs): string | undefined {
  const now = workScope(facts);
  if (brief.version !== 1 || brief.conversation !== cid || brief.operation !== turn ||
      (Object.keys(now) as (keyof typeof now)[]).some(k => now[k] !== brief.scope[k]))
    return 'The work in this chat has changed. What would you like me to do here?';
  const present = (id: string) => history.some(t => t.id === id && !t.struck);
  if ((brief.sourceTurn && !present(brief.sourceTurn)) || brief.continuation?.some(id => !present(id)))
    return 'The original instruction or its source is no longer here. What should I use?';
  const books = bookVersions(facts);
  if (brief.books.length !== books.length || brief.books.some((b,i) =>
    b.id !== books[i].id || b.at !== books[i].at || b.bytes !== books[i].bytes))
    return 'The workbooks changed before I could finish. Which files should I use now?';
  const focus = brief.focus;
  if (!focus) return;
  if (focus.kind === 'artifact' && !outputs.artifacts.some(a => !a.deletedAt && a.id === focus.id &&
      a.reportVersion === focus.version && a.updatedAt === focus.updated))
    return 'The original view changed or is unavailable. Which version should I use?';
  if (focus.kind === 'convreport' && !outputs.reports.some(r => r.id === focus.id && r.version === focus.version))
    return 'That document changed or is unavailable. Which version should I edit?';
  if (focus.kind === 'visuals' && !present(focus.id))
    return 'The original charts are no longer here. Which figures should I use?';
}

export function workRef(focus?: Focus): WorkRef | null {
  if (!focus) return null;
  return {kind:focus.kind, id:focus.kind === 'convreport' ? focus.id + '@' + focus.version : focus.id, label:'', href:''};
}

type FileRef = Pick<import('./documentGrounding').AuthorSource, 'id' | 'kind'>;
export function sameFiles(saved: readonly FileRef[], current: readonly FileRef[]) {
  return saved.length === current.length && saved.every((s, i) => s.id === current[i].id && s.kind === current[i].kind);
}

// A lost acknowledgement must not run the same document job twice. Don't
// extrapolate completion of an entire multi-step plan from one saved section.
export function recoveredDocument(brief: WorkBrief, reports: readonly ConvReport[]) {
  if (!['document','presentation'].includes(brief.output ?? '')) return;
  const operation = brief.operation + ':0';
  const saved = reports.filter(r => r.savedOperations?.includes(operation) && r.sections.length);
  if (saved.length !== 1) return;
  const report = saved[0];
  return {kind:'convreport' as const, id:report.id + '@' + report.version, label:report.title, href:''};
}
