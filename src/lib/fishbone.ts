/* THE FISHBONE ENGINE — a problem's six bones, filled from what the line
 * already knows (docs/SIXM.md, "How it flows", step 3).
 *
 * Pure: plain records in, plain views out. Nothing here touches the database
 * or React, so the screens (through lib/useProblems.ts) and the customer report
 * (which builds its views without a hook) read exactly the same answer.
 *
 * WHAT IS DERIVED AND WHAT IS STORED. A suggestion is worked out every time
 * from the records it points at — the timed stops, the walk, the standard, the
 * line balance, the materials, the programs, the gaps in the log, the notes —
 * and is never stored. Accepting one saves a Cause on the problem carrying the
 * suggestion's `source`; from then on that source is recognised and the
 * suggestion is not offered again.
 *
 * THE NUMBERS. A week is a calendar week from Monday (lib/stats weekStart, the
 * same edge weeklyLoss and a Case's baseline use). "Minutes a week" and "hours
 * a week" are the average over the last FOUR FULL weeks — the current, partial
 * week never counts towards a weekly figure, so a Tuesday cannot read as a
 * miraculous improvement. Evidence for a suggestion (which stops, how many)
 * includes the current week too, so something timed this morning is seen.
 */
import { problemMoney } from './sixmMoney';
import { neckOf } from './lineLoss';
import { thereforeBranches } from './whyTree';
import type { Case, DrillPath, Observation, Workspace } from '../types';
import type { PaceLineRow } from '../db/rows';
import type { PaceAction } from './actionShapes';
import type { Bone, Phase, ProblemMeasure, ProblemView, Suggestion } from './problems';
import type { Cause, CauseSource, Grade, SixM } from './sixm';
import type { WalkSnag } from './walkSnags';
import type { Standard } from '../tools/linestandard/standard';
import type { Material } from './materials';
import type { Program } from './programs';
import type { Measure, Period, Reading, Target } from './measures';
import { SIXM, boneOfStop, unscopedObservation } from './sixm';
import { weekStart } from './stats';
import { niceDay, todayISO, daysBetween } from './weeks';
import { analyse, type Capacity } from '../tools/linebalance/capacity';
import { fmtN } from '../tools/linebalance/capacityWords';
import { headcount } from '../tools/linestandard/standard';
import type { ToolStudy } from './study';
import { secs } from '../tools/linework/balance';
import { boneOfStep, currentBalance, currentLosses, currentSampling, lossFiguresOf } from './studyLinks';
import { boneOfActivity, samplingLine, samplingOffers, worstWords } from '../tools/sampling/sampling';
import { idealWord, minWords, shiftWords, type LossBar } from '../tools/losses/losses';
import { dur, flowFigures, stepAt, stepFigure, valueOf, waitOf, whereOf } from '../tools/valuestream/steps';
import { figuresOf, mins, stepFigure as changeoverStepFigure } from '../tools/changeover/changeover';
import { stateOf as materialState, daysLate } from './materials';
import { standingOf, stateOf as programState, daysOverdue } from './programs';
import { bySort, lineSeries, say, seriesFor } from './measures';
import { studyBalance } from '../tools/linework/balanceLink';

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** How many full weeks a weekly figure is averaged over. */
export const FULL_WEEKS = 4;

/* ================================ the inputs ================================ */

/** An action on the board as the fishbone reads it — the board's own shape
 *  (lib/actionShapes PaceAction) plus the three fields a countermeasure needs:
 *  which cause it is for, what it should change, and the day it was done. */
export type Countermeasure = PaceAction & {
  /** "<caseId>:<causeId>" (PaceTodoRow.causeRef). */
  causeRef?: string;
  /** What it should change, said before it is done (PaceTodoRow.expect). */
  expect?: string;
  /** YYYY-MM-DD, set by the store when it was marked done (PaceTodoRow.doneOn). */
  doneOn?: string;
};

/** Free text written somewhere on the project that is not a stop's own note —
 *  an action's notes or outcome, a snag's words. Read for Environment. */
export interface FishNote {
  text: string;
  kind: 'action' | 'snag';
  /** The record it came from — the action id or snag id. */
  ref: string;
  lineId?: string;
}

/** Everything the fishbone is filled from, for one project. A plain object, so
 *  a report can build it without React (lib/useProblems loadProblems). */
export interface FishboneData {
  lines: PaceLineRow[];
  /** Every line's timed log — all of the project's workspaces. */
  observations: Observation[];
  /** The lines' workspaces: their crew and shifts. */
  workspaces: Workspace[];
  /** The filmed walk's snags (lib/walkSnags). */
  snags: WalkSnag[];
  standards: Standard[];
  /** The job's studies — the work balance on its line standard (lib/study). */
  studies: ToolStudy[];
  materials: Material[];
  programs: Program[];
  /** The project's own measures and periods (Project.measures/periods). */
  measures: Measure[];
  periods: Period[];
  targets: Target[];
  readings: Reading[];
  /** The board — every action on the project. */
  actions: Countermeasure[];
  notes: FishNote[];
}

/** An empty FishboneData with whatever is given laid over it. */
export const fishboneData = (o: Partial<FishboneData> = {}): FishboneData => ({
  lines: [], observations: [], workspaces: [], snags: [], standards: [], studies: [], materials: [], programs: [],
  measures: [], periods: [], targets: [], readings: [], actions: [], notes: [], ...o,
});

/* ================================ small helpers ============================= */

const norm = (s?: string) => (s ?? '').trim().toLowerCase();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const isoMs = (iso: string) => Date.parse(`${iso}T12:00:00`);
const isoOf = (ms: number) => todayISO(new Date(ms));
const stops = (o: Observation) => Math.max(1, o.count || 1);
const sameThing = (a?: string, b?: string): boolean => {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

/** Monday 00:00 (local), `n` weeks before the week `t` falls in. Done on the
 *  calendar, not by subtracting 7 × 24 h, so a clock change cannot shift it. */
function mondayBack(t: number, n: number): number {
  const d = new Date(weekStart(t));
  d.setDate(d.getDate() - 7 * n);
  return d.getTime();
}

/** The last `n` full weeks before the week `t` is in: [from, to). */
export function fullWeeks(t: number, n = FULL_WEEKS): { from: number; to: number } {
  return { from: mondayBack(t, n), to: weekStart(t) };
}

/** Hours as a person says them: "3.2 h", "12 h", "45 min". */
export function fmtHours(ms: number): string {
  const h = ms / HOUR;
  if (h >= 10) return `${Math.round(h)} h`;
  if (h >= 1) return `${Math.round(h * 10) / 10} h`;
  if (ms > 0 && ms < 30_000) return '<1 min';
  return `${Math.round(ms / 60_000)} min`;
}

/** The first letter lowered when the word is an ordinary one ("The rail" →
 *  "the rail"), kept when it is an acronym ("PLC"). */
const lowerFirst = (s: string) => (s.length > 1 && /[a-z]/.test(s[1]) ? s[0].toLowerCase() + s.slice(1) : s);

/* ================================== scope ================================== */

/** The line a problem is on — by its lineId, or (a Case opened before
 *  problems had lines) by the line whose workspace it lives in. */
export function lineOf(problem: Case, lines: PaceLineRow[]): PaceLineRow | undefined {
  return (problem.lineId ? lines.find(l => l.id === problem.lineId) : undefined)
    ?? lines.find(l => !!l.workspaceId && l.workspaceId === problem.workspaceId);
}

/** Whether a Case is one of this project's problems (and this line's, when a
 *  line is asked for). New ones say so on the row; a LEGACY Case with no
 *  projectId belongs to the line whose workspace it lives in. */
export function belongsTo(problem: Case, projectId: string, lines: PaceLineRow[], lineId?: string): boolean {
  if (problem.deletedAt) return false;
  if (problem.projectId) {
    if (problem.projectId !== projectId) return false;
  } else if (!lines.some(l => !!l.workspaceId && l.workspaceId === problem.workspaceId)) {
    return false;
  }
  if (!lineId) return true;
  if (problem.lineId) return problem.lineId === lineId;
  const line = lines.find(l => l.id === lineId);
  return !!line?.workspaceId && line.workspaceId === problem.workspaceId;
}

/** The workspace whose log a problem reads: its line's, else its own. */
const logWorkspace = (problem: Case, data: FishboneData): string =>
  lineOf(problem, data.lines)?.workspaceId ?? problem.workspaceId;

/** The line's whole log, live rows only. */
export function lineLog(problem: Case, data: FishboneData): Observation[] {
  const ws = logWorkspace(problem, data);
  return data.observations.filter(o => o.workspaceId === ws && o.deletedAt == null);
}

export interface Scope {
  /** "Minor stop on the Basketer", "Stops on the Basketer", "Lost time on Line 2A". */
  label: string;
  /** Whether a stop is inside the head of the fish. */
  match: (o: Observation) => boolean;
  /** True when the scope is the line's whole log (the gap, or nothing narrower). */
  whole: boolean;
  /** The machine the scope is about, when it is about one. */
  asset?: string;
}

/** What part of the log the head of the fish covers:
 *  - a Pareto bar (or something seen, when it names one): its category,
 *    sub-category and machine;
 *  - the constraint: the limiting station's machine;
 *  - a Case opened before problems had a source: its saved drill path;
 *  - a written observation with no stop filters: no attributed stops;
 *  - the gap or a historic case that covers the whole line: the line's log. */
export function scopeOf(problem: Case, data: FishboneData): Scope {
  const src = problem.source;
  const line = lineOf(problem, data.lines);
  if (unscopedObservation(problem)) return { label: problem.title, match: () => false, whole: false };
  const whole: Scope = { label: `Lost time on ${line?.name ?? 'the line'}`, match: () => true, whole: true };
  if (src?.kind === 'constraint') {
    /* the station on the line's capacity — its own, else its Line capacity (lineCapacityOf) */
    const st = lineCapacityOf(line, data.standards, data.programs)?.cap.stations.find(s => s.id === src.station || sameName(s.name, src.station));
    const name = st?.name || src.station || src.asset || '';
    const asset = st?.asset?.trim() || st?.name || src.asset || src.station;
    if (!asset) return whole;
    return { label: `Stops on the ${name || asset}`, match: o => norm(o.asset) === norm(asset), whole: false, asset };
  }
  if (src && src.kind !== 'gap' && (src.category || src.subcategory || src.asset)) {
    const what = [src.category, src.subcategory].filter(Boolean).join(' · ');
    return {
      label: `${what || 'Stops'}${src.asset ? ` on the ${src.asset}` : ''}`,
      match: o => (!src.category || o.category === src.category)
        && (!src.subcategory || o.subcategory === src.subcategory)
        && (!src.asset || norm(o.asset) === norm(src.asset)),
      whole: false,
      asset: src.asset,
    };
  }
  if ((!src || src.kind === 'observed') && problem.path.length) {
    return {
      label: problem.path.map(s => s.value).join(' · '),
      match: o => problem.path.every(s => dimValue(o, s.dimension) === s.value),
      whole: false,
      asset: problem.path.find(s => s.dimension === 'asset')?.value,
    };
  }
  return whole;
}
const sameName = (a?: string, b?: string) => !!norm(a) && norm(a) === norm(b);
/* The same buckets as engine/types dimOf — copied rather than imported so
   this file stays a leaf. */
function dimValue(o: Observation, d: DrillPath[number]['dimension']): string {
  switch (d) {
    case 'asset': return o.asset || '(unassigned)';
    case 'category': return o.category || '(uncategorised)';
    case 'subcategory': return o.subcategory || '(none)';
    default: return o.shift || '(no shift)';
  }
}

/** Average lost time a week of the scoped stops over [from, to), which is a
 *  whole number of weeks. */
function msWeekOf(rows: Observation[], from: number, to: number): number {
  const weeks = Math.max(1, Math.round((to - from) / (7 * DAY)));
  return rows.filter(o => o.startedAt >= from && o.startedAt < to).reduce((n, o) => n + o.durationMs, 0) / weeks;
}

/** The scope's lost time a week, averaged over the last four full weeks — what
 *  a new problem's baseline is set from. */
export function scopeMsWeek(problem: Case, data: FishboneData, today = Date.now()): number {
  const scope = scopeOf(problem, data);
  const { from, to } = fullWeeks(today);
  return msWeekOf(lineLog(problem, data).filter(scope.match), from, to);
}

/* ============================ a Pareto ref, and back ======================== */

/** The ref a stop group's suggestion carries: the drill path that opens its
 *  bar ("category=Minor stop;subcategory=Misfeed;asset=Basketer") and the bone
 *  it is on, so two bones of the same bar stay two suggestions. */
function paretoRef(m: SixM, category: string, subcategory: string | undefined, asset: string): string {
  return [`category=${category}`, subcategory ? `subcategory=${subcategory}` : '', asset ? `asset=${asset}` : '', `m=${m}`]
    .filter(Boolean).join(';');
}

/** The drill path inside a Pareto source's ref — what "open the Pareto bar"
 *  needs. Empty for a ref that is not a drill path. */
export function drillOfRef(ref?: string): DrillPath {
  const out: DrillPath = [];
  for (const part of (ref ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i), v = part.slice(i + 1);
    if (k === 'category' || k === 'subcategory' || k === 'asset' || k === 'shift') out.push({ dimension: k, value: v });
  }
  return out;
}

/** "<problemId>:<causeId>" — what an action's causeRef holds. */
export const causeRefOf = (problemId: string, causeId: string, whyId?: string): string => `${problemId}:${causeId}${whyId ? `#${whyId}` : ''}`;
export function parseCauseRef(ref?: string): { problemId: string; causeId: string; whyId?: string } | undefined {
  const i = (ref ?? '').indexOf(':');
  if (!ref || i <= 0 || i === ref.length - 1) return undefined;
  const rest = ref.slice(i + 1), h = rest.indexOf('#');
  /* a fix on one ROOT of the why tree (FC-148) is `<problem>:<cause>#<why>`; it is still the cause's fix */
  return h > 0 ? { problemId: ref.slice(0, i), causeId: rest.slice(0, h), whyId: rest.slice(h + 1) } : { problemId: ref.slice(0, i), causeId: rest };
}
/** Is this ref one of the cause's — its own, or one on a root of its why tree? */
export const refIsCause = (ref: string | undefined, problemId: string, causeId: string): boolean => {
  const base = causeRefOf(problemId, causeId);
  return !!ref && (ref === base || ref.startsWith(`${base}#`));
};

/** Accepting a suggestion is saving a cause with its source. Suspected until
 *  somebody confirms it; no whys yet. */
export function acceptSuggestion(s: Suggestion, o: { id: string; at: number; by?: string }): Cause {
  return {
    id: o.id, m: s.m, text: s.text, grade: s.grade, status: 'suspected', whys: [], at: o.at,
    source: { ...s.source, ...(s.minutesWeek != null ? { minutesWeek: s.minutesWeek } : {}) },
    ...(o.by ? { by: o.by } : {}),
  };
}

/* ============================ the old five whys ============================ */

/** The chain a Case opened before 6M carries (Case.whys, the last one the
 *  root), its blank answers dropped. Empty when there is none. */
export const oldWhysOf = (problem: Pick<Case, 'whys'>): string[] =>
  (problem.whys ?? []).map(w => (w ?? '').trim()).filter(Boolean);

/** THE OLD WHYS, PUT ON A BONE. A Case opened before the fishbone carries its
 *  five whys as a plain list and no causes, so on the fishbone they were
 *  invisible. Put on a bone, the chain becomes ONE cause: its first answer is
 *  the cause, the rest are the whys under it, and it is marked drilled to its
 *  root only when there was a chain under it (two or more answers) — the old
 *  A3 said its last answer was the root. It is `reported` (written down, not
 *  measured or seen today) and `suspected` until somebody confirms it, with no
 *  source: it came from the old A3, not from the data. Null when there is
 *  nothing to put on. The caller clears Case.whys in the same write, so the
 *  chain is never shown twice. */
export function causeFromOldWhys(whys: string[], m: SixM, o: { newId: () => string; at: number; by?: string }): Cause | null {
  const chain = oldWhysOf({ whys });
  if (!chain.length) return null;
  return {
    id: o.newId(), m, text: chain[0], grade: 'reported', status: 'suspected',
    whys: chain.slice(1).map(text => ({ id: o.newId(), text })),
    ...(chain.length >= 2 ? { root: true } : {}),
    at: o.at, ...(o.by ? { by: o.by } : {}),
  };
}

/* =============================== suggestions =============================== */

const mk = (kind: CauseSource['kind'], ref: string, m: SixM, text: string, grade: Grade, o: Partial<Suggestion> & { label?: string; tool?: CauseSource['tool'] } = {}): Suggestion => {
  const { label, tool, ...rest } = o;
  return {
    key: `${kind}:${ref}`, m, text, grade,
    source: { kind, ref, ...(label ? { label } : {}), ...(tool ? { tool } : {}), ...(rest.minutesWeek != null ? { minutesWeek: rest.minutesWeek } : {}) },
    ...rest,
  };
};

/* WHAT A PROBLEM IS ABOUT, IN ITS OWN WORDS (flow audit #18). A late
 * material or a program not proved was offered on every problem of the job —
 * "P-150 perforation not proved" under Method and "Upgraded jaw heater is
 * 1 day late" under Material on a problem about basket misfeeds. Breadth is
 * the fishbone's job; noise is not. So a thing the job waits on is offered
 * when it is on the problem's line, or — on no line — when it is on the
 * machine the head is about or shares a word with the problem: its title,
 * where it came from, its causes and their whys. */
const NOT_A_WORD = new Set(('the and for with from that this not are was has have been its into onto over under off out '
  + 'than then when after before every each all any our new old one two per too more less only still very '
  + 'line lines day days week weeks hour hours min mins minute minutes time times late early '
  + 'stop stops minor problem problems issue issues target rate ppm below above against good bad').split(' '));

/** The words that say what a text is about: three letters or more, not the
 *  glue of a sentence or the words every problem on a line shares. */
export function aboutWords(...texts: (string | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const t of texts) for (const w of (t ?? '').toLowerCase().split(/[^a-z\u00c0-\u024f]+/)) {
    if (w.length >= 3 && !NOT_A_WORD.has(w)) out.add(w);
  }
  return out;
}

/** Two words are one when they are the same, or one is the other with an
 *  ending ("heat" · "heater", "splice" · "splices"), or they share their
 *  first six letters ("perforated" · "perforation"). */
const sameWord = (a: string, b: string): boolean =>
  a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) || (a.length >= 6 && b.length >= 6 && a.slice(0, 6) === b.slice(0, 6));

/** Whether a text shares a word with what the problem is about. */
export const sharesAWord = (problem: Set<string>, ...texts: (string | undefined)[]): boolean => {
  const mine = [...aboutWords(...texts)];
  return mine.some(w => [...problem].some(x => sameWord(w, x)));
};

/** Everything a problem says about itself: its title, the head it was taken
 *  from, its causes and their whys, and the chain written before 6M. */
export function problemWords(problem: Case): Set<string> {
  const src = problem.source;
  return aboutWords(problem.title, src?.category, src?.subcategory, src?.asset, src?.station,
    ...(problem.causes ?? []).flatMap(c => [c.text, ...c.whys.map(w => w.text)]), ...(problem.whys ?? []));
}

/** At most this many stop groups on one fishbone — beyond it is the long tail,
 *  and the Pareto is where the tail lives. */
const MAX_STOP_GROUPS = 8;
const MAX_PER_SOURCE = 5;

const ENV: { key: string; word: string; re: RegExp }[] = [
  { key: 'heat', word: 'Heat', re: /\b(heat|heatwave|hot|overheat\w*)\b/i },
  { key: 'humidity', word: 'Humidity', re: /\b(humid\w*|damp)\b/i },
  { key: 'condensation', word: 'Condensation', re: /\b(condensation|condensing|steam(ed|ing)? up|misted)\b/i },
  { key: 'dust', word: 'Dust', re: /\b(dust\w*)\b/i },
];

/** The stops a problem is read from — the line's log from the first of the
 *  last FULL_WEEKS full weeks up to now (the current week included, so a stop
 *  timed this morning is seen), and the part of it inside the head of the
 *  fish. The suggestions and the facts read the same stops, so "11 of 18" is
 *  the same 18 on the bone and on the problem. */
function evidenceOf(problem: Case, data: FishboneData, today: number) {
  const scope = scopeOf(problem, data);
  const log = lineLog(problem, data);
  const weeks = fullWeeks(today);
  const evidence = log.filter(o => o.startedAt >= weeks.from && o.startedAt <= today);
  return { scope, log, weeks, evidence, scoped: evidence.filter(scope.match) };
}

/** Fewer stops than this in the head say nothing about where they fall. */
const MIN_STOPS = 5;

/** How the stops in the head fall over one thing they carry (the shift, the
 *  machine, the reason): each value with its stops, most first; `total`, every
 *  stop in the head (a batch counts as its count), those with the value blank
 *  included; and `ran`, the values the LINE logged anything on in the same
 *  stops — where it ran, so a value with none in the head is a real "none". */
function spreadOf(evidence: Observation[], scoped: Observation[], key: (o: Observation) => string | undefined) {
  const val = (o: Observation) => (key(o) ?? '').trim();
  const by = new Map<string, number>();
  let total = 0;
  for (const o of scoped) {
    const n = stops(o);
    total += n;
    const v = val(o);
    if (v) by.set(v, (by.get(v) ?? 0) + n);
  }
  const ran = [...new Set(evidence.map(val).filter(Boolean))];
  return { total, ran, by: [...by.entries()].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value)) };
}

/** What the data says might belong on each bone of this problem, worked out
 *  from the records each one points at. Suggestions already accepted (a cause
 *  whose source has the same kind and ref) are left out. */
/** The line standard a line is read against: the one for this line's
 *  product (its program is on the line, or it was drawn on the line's own
 *  workspace), else — unless `strict` — the project's first. */
export function lineStandardOf(line: PaceLineRow | undefined, all: Standard[], programs: Program[], strict = false): Standard | undefined {
  const linePrograms = new Set(programs.filter(p => !p.deletedAt && !!line && p.lineId === line.id).map(p => p.id));
  const standards = all.filter(s => !s.deletedAt).sort((a, b) => a.sort - b.sort);
  return standards.find(s => !!s.programId && linePrograms.has(s.programId))
    ?? (line?.workspaceId ? standards.find(s => s.workspaceId === line.workspaceId) : undefined)
    ?? (strict ? undefined : standards[0]);
}

/** A line's capacity, and the product's Line capacity it was read from. */
export interface LineCapacity { cap: Capacity; product?: string; standardId?: string }

/** THE LINE'S CAPACITY, AS A JOB ON IT READS IT (docs/BLUEPRINT.md D3: "Line
 *  capacity lives per product on the line; a 6M job reads it"): the job
 *  line's own line balance when it has stations, else the line's Line
 *  capacity — a product's on this line (its program is on the line, or it
 *  was worked out on the line's workspace) with stations, the one last
 *  worked on when there are several. Flow audit #8: "The constraint says
 *  not counted yet although a capacity for that line is on that job." */
export function lineCapacityOf(line: PaceLineRow | undefined, all: Standard[], programs: Program[] = []): LineCapacity | undefined {
  if (!line) return undefined;
  if (line.capacity?.stations.length) return { cap: line.capacity };
  const linePrograms = new Set(programs.filter(p => !p.deletedAt && p.lineId === line.id).map(p => p.id));
  const s = all.filter(x => !x.deletedAt && (x.capacity?.stations.length ?? 0) > 0
      && ((!!x.programId && linePrograms.has(x.programId)) || (!!line.workspaceId && x.workspaceId === line.workspaceId)))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return s?.capacity ? { cap: s.capacity, product: s.product, standardId: s.id } : undefined;
}

export function suggestionsFor(problem: Case, data: FishboneData, today = Date.now()): Suggestion[] {
  const out: Suggestion[] = [];
  const line = lineOf(problem, data.lines);
  const lineWs = logWorkspace(problem, data);
  const { scope, log, weeks, evidence, scoped } = evidenceOf(problem, data, today);
  const since = niceDay(isoOf(weeks.from));
  const todayIso = isoOf(today);

  /* 1. THE TIMED STOPS inside the head, grouped by bone, reason and machine.
     The bone is the floor's tap when it gave one, else a guess from the
     category and words — and said to be a guess. */
  const groups = new Map<string, { m: SixM; category: string; sub?: string; asset: string; rows: Observation[]; told: number }>();
  for (const o of scoped) {
    const m = o.causeM ?? boneOfStop(o.category, o.subcategory, o.note);
    const category = o.category || 'Uncategorised';
    const asset = o.asset || '';
    const ref = paretoRef(m, category, o.subcategory || undefined, asset);
    const g = groups.get(ref) ?? { m, category, sub: o.subcategory || undefined, asset, rows: [], told: 0 };
    g.rows.push(o);
    if (o.causeM) g.told++;
    groups.set(ref, g);
  }
  const stopSuggestions = [...groups.entries()].map(([ref, g]) => {
    const minutesWeek = Math.round((msWeekOf(g.rows, weeks.from, weeks.to) / 60_000) * 10) / 10;
    const n = g.rows.reduce((a, o) => a + stops(o), 0);
    const timed = g.rows.some(o => o.durationMs > 0);
    const text = `${g.category}${g.sub ? ` — ${g.sub}` : ''}${g.asset ? ` on the ${g.asset}` : ''}`;
    const detail = `${plural(n, 'stop')} since ${since}${minutesWeek > 0 ? ` · ${fmtHours(minutesWeek * 60_000)} a week` : ''}`
      + (g.told && g.told < g.rows.length ? ` · ${g.told} put on this bone by the floor` : '');
    return { s: mk('pareto', ref, g.m, text, timed ? 'measured' : 'counted', { minutesWeek, detail, guessed: g.told === 0, label: text }), n };
  }).sort((a, b) => (b.s.minutesWeek ?? 0) - (a.s.minutesWeek ?? 0) || b.n - a.n).slice(0, MAX_STOP_GROUPS);
  out.push(...stopSuggestions.map(x => x.s));

  /* 2. CONCENTRATIONS. Most of the stops on one shift is a People question —
     but only on a line that logs more than one shift, or "all on days" says
     nothing. */
  const byShift = spreadOf(evidence, scoped, o => o.shift);
  const top = byShift.ran.length >= 2 ? byShift.by[0] : undefined;
  if (top && byShift.total >= MIN_STOPS && top.n / byShift.total >= 0.6) {
    out.push(mk('pareto', `shift=${top.value}`, 'people', `Most stops on ${top.value}`, 'measured', {
      detail: `${top.n} of ${byShift.total} stops since ${since} were on ${top.value}`, label: `Stops by shift — ${top.value}`,
    }));
  }

  /* 3. THE WALK. Open snags on the machine the head is about — or, for the
     whole line, every open snag on the line's walk. Seen first-hand. */
  const open = data.snags.filter(s => s.state !== 'closed');
  const onIt = scope.asset ? open.filter(s => sameThing(s.frameName, scope.asset)) : scope.whole ? open.filter(s => s.wsId === lineWs) : [];
  for (const s of [...onIt].sort((a, b) => b.found.localeCompare(a.found)).slice(0, MAX_PER_SOURCE)) {
    const late = !!s.due && s.due < todayIso;
    out.push(mk('snag', s.id, 'machine', s.what, 'observed', {
      detail: [`On the walk${s.frameName ? ` — ${s.frameName}` : ''}`, `found ${niceDay(s.found)}`, s.owner ? s.owner : '', late ? 'past due' : '']
        .filter(Boolean).join(' · '),
      label: s.frameName,
    }));
  }

  /* 4. THE LINE STANDARD'S CREW. The standard for this line's product (one
     whose program is on this line), else the project's first. Counted. */
  const std = lineStandardOf(line, data.standards, data.programs);
  if (std) {
    const need = headcount(std);
    const crew = data.workspaces.find(w => w.id === lineWs)?.crew;
    if (need > 0 && (crew == null || crew < need)) {
      out.push(mk('standard', std.id, 'people',
        crew == null
          ? `The standard for ${std.product} needs ${plural(need, 'person', 'people')} — is that the crew on every shift?`
          : `Crew below the standard — ${crew} on the line, the standard needs ${need}`,
        'counted', { detail: `Line standard: ${std.product}, ${plural(need, 'person', 'people')}`, label: std.product }));
    }
    /* 4b. ITS WORK, TIMED (lib/ie/balance): whoever carries more than takt is
       the Method bone — the work is not shared to the pace — and a crew the
       work needs but the map does not have is People. Measured when every
       element on it was timed; reported when any was typed. Only when every
       element has a time: an untimed element is not zero seconds. The ref is
       "<study id>#<who>" — one cause per person, each opening the study. */
    const study = currentBalance(data.studies, std.id);
    const f = study ? studyBalance(study) : undefined;
    if (study && f?.taktSec && !f.untimed) {
      const graded = (src: string): Grade => (src === 'timed' ? 'measured' : 'reported');
      const head = `Line balance: ${std.product}, ${secs(f.total)} of work at a ${secs(f.taktSec)} takt`;
      for (const p of f.people.filter(x => x.overBy > 0).sort((a, b) => b.overBy - a.overBy).slice(0, MAX_PER_SOURCE)) {
        out.push(mk('study', `${study.id}#${p.who}`, 'method', `${p.who} carries ${secs(p.work)} against a ${secs(f.taktSec)} takt — over by ${secs(p.overBy)}`,
          graded(p.source), { detail: head, label: std.product }));
      }
      const onMap = headcount(std);
      if (f.fewest !== undefined && onMap > 0 && f.fewest > onMap) {
        out.push(mk('study', `${study.id}#crew`, 'people', `The work needs ${plural(f.fewest, 'person', 'people')} at a ${secs(f.taktSec)} takt — the standard has ${onMap}`,
          f.people.some(p => p.source !== 'timed') ? 'reported' : 'measured', { detail: head, label: std.product }));
      }
    }
  }

  /* 4c. THE LINE'S VALUE STREAM (lib/ie/steps): its newest map on this job,
     on this line. Its biggest wait, and its work that is waste, each on the
     bone of whose work it is (maintenance — Machine; stores — Material;
     quality — Measurement; else Method). About one machine, only its steps.
     Measured when the step was timed on the walk; reported when typed; a
     step carried from before is not offered — it has not been seen again.
     The ref is "<map id>#<step id>" — opening it opens the map. */
  const map = lineWs ? data.studies.filter(x => !x.deletedAt && x.tool === 'map' && x.workspaceId === lineWs).sort((a, b) => b.startedAt - a.startedAt)[0] : undefined;
  if (map && (scope.whole || scope.asset)) {
    const a = map.agreed?.map;
    const ff = flowFigures(map.facts.flow, a);
    const head = `Value stream map: ${map.name}, lead time ${ff.untimed ? 'at least ' : ''}${dur(ff.leadSec)}`;
    const seen = (map.facts.flow ?? []).filter(st => st.source !== 'carried' && (!scope.asset || sameThing(whereOf(st, a), scope.asset)));
    const wait = scope.whole ? [...seen].filter(st => (waitOf(st, a).sec ?? 0) > 0).sort((x, y) => (waitOf(y, a).sec ?? 0) - (waitOf(x, a).sec ?? 0))[0] : undefined;
    const waste = seen.filter(st => st.id !== wait?.id && st.kind !== 'wait' && st.kind !== 'store' && valueOf(st) === 'waste' && (st.cycleSec ?? 0) > 0)
      .sort((x, y) => (y.cycleSec ?? 0) / (y.batch ?? 1) - (x.cycleSec ?? 0) / (x.batch ?? 1));
    for (const st of [...(wait ? [wait] : []), ...waste].slice(0, 3)) {
      const at = stepAt(st, a);
      out.push(mk('study', `${map.id}#${st.id}`, boneOfStep(st, map), `${st.name.trim() || 'A step'}${at ? ` (${at})` : ''} — ${stepFigure(st, a)}`,
        st.source === 'timed' ? 'measured' : 'reported', { detail: head, label: map.name, tool: 'map' }));
    }
  }

  /* 4d. THE LINE'S SMED (lib/ie/changeover): its newest changeover on this
     job, on this line — when the head is the whole line, a changeover loss,
     or the machine it was timed on. The external work still done with the
     line stopped is how the changeover is organised — Method, one cause
     naming its elements; the setting, adjusting and trial runs (Shingo's
     third and fourth functions, the first to eliminate) — Machine; then the
     longest internal elements — Machine; three at most. Measured when timed,
     reported when typed; an element carried from before is not offered — it
     has not been timed again. The ref is "<study id>#external",
     "<study id>#adjust" or "<study id>#<element id>" — opening it opens SMED. */
  const co = lineWs ? data.studies.filter(x => !x.deletedAt && x.tool === 'changeover' && x.workspaceId === lineWs).sort((a, b) => b.startedAt - a.startedAt)[0] : undefined;
  const aboutChange = /changeover|set.?up|product change|size|format change|label.*change/i.test(`${problem.source?.category ?? ''} ${problem.source?.subcategory ?? ''} ${problem.title}`);
  if (co && (scope.whole || aboutChange || (!!scope.asset && sameThing(co.machine, scope.asset)))) {
    const seen = (co.facts.sequence ?? []).filter(st => st.source !== 'carried' && (st.sec ?? 0) > 0);
    const f = figuresOf(co.facts);
    const who = [co.facts.fromProduct, co.facts.toProduct ?? co.product].filter(Boolean).join(' → ');
    const head = `SMED: ${who || co.name}, ${f.untimed ? 'at least ' : ''}${mins(f.nowSec)} — ${mins(f.internalSec)} internal, ${mins(f.externalSec)} external`;
    const grade = (xs: typeof seen): Grade => (xs.some(x => x.source !== 'timed') ? 'reported' : 'measured');
    const offers: Suggestion[] = [];
    const ext = seen.filter(st => st.side === 'external').sort((a, b) => (b.sec ?? 0) - (a.sec ?? 0));
    if (ext.length) {
      const sum = ext.reduce((t, st) => t + (st.sec ?? 0), 0);
      const names = ext.slice(0, 3).map(st => st.name.trim() || 'an element').join(', ');
      offers.push(mk('study', `${co.id}#external`, 'method', `${mins(sum)} of external work done with the line stopped — ${names}${ext.length > 3 ? ` and ${ext.length - 3} more` : ''}`,
        grade(ext), { detail: head, label: co.name, tool: 'changeover' }));
    }
    const adjust = seen.filter(st => st.fn === 'adjust' || st.fn === 'trial');
    if (adjust.length) {
      const sum = adjust.reduce((t, st) => t + (st.sec ?? 0), 0);
      offers.push(mk('study', `${co.id}#adjust`, 'machine', `${mins(sum)} of setting, adjusting and trial runs in the changeover — ${adjust.slice(0, 3).map(st => st.name.trim() || 'an element').join(', ')}${adjust.length > 3 ? ` and ${adjust.length - 3} more` : ''}`,
        grade(adjust), { detail: head, label: co.name, tool: 'changeover' }));
    }
    for (const st of seen.filter(x => x.side === 'internal' && !adjust.includes(x)).sort((a, b) => (b.sec ?? 0) - (a.sec ?? 0))) {
      offers.push(mk('study', `${co.id}#${st.id}`, 'machine', `${st.name.trim() || 'An element'} — ${changeoverStepFigure(st)}, the line stopped`,
        grade([st]), { detail: head, label: co.name, tool: 'changeover' }));
    }
    out.push(...offers.slice(0, 3));
  }

  /* 4d. A SHIFT'S LOSSES (lib/ie/losses): the line's latest shift counted on
     this job — its biggest bars (three at most): the stops by cause and the
     changeovers, each on the bone its stops sit on (the floor's taps, else
     the reason's usual bone), and once a running speed is timed, the slow
     running and the short stops, on Machine. About one machine, only that
     machine's bars (the slow running is the pace-setter's, whose ideal
     speed the rate is — on People when a person paces the line). Measured when every stop under it was timed on the
     stopwatch, or the running speed timed; reported when any was typed;
     the short stops counted — what the packs counted leave. The slow
     running and short stops not yet told apart are never offered: nobody
     can say which they are — they are in the detail.
     The ref is "<count id>#<bar key>" — opening it opens the count. */
  const count = lineWs ? currentLosses(data.studies, lineWs) : undefined;
  if (count?.facts.losses && (scope.whole || scope.asset)) {
    const c = count.facts.losses;
    const lf = lossFiguresOf(count, { observations: data.observations, workspaces: data.workspaces });
    if (lf.enough && lf.split && (lf.lostMin ?? 0) > 0) {
      const when = `${shiftWords(c)}, ${niceDay(isoOf(c.from))}`;
      const rest = lf.performanceMin ?? 0;
      const head = `Loss count: ${when} — ${minWords(lf.lostMin ?? 0)} lost${rest > 0.5 ? `, ${minWords(rest)} of slow running and short stops${lf.slowMin === undefined ? ', not yet told apart' : ''}` : ''}`;
      const about = (x: LossBar) => (x.kind === 'slow' ? c.rateMachine ?? c.ratePerson : x.asset);
      const biggest = lf.bars.filter(x => (x.kind === 'cause' || x.kind === 'changeover' || x.kind === 'slow' || x.kind === 'short') && x.min > 0.5 && (!scope.asset || sameThing(about(x), scope.asset)))
        .sort((a, b) => b.min - a.min).slice(0, 3);
      for (const b of biggest) {
        const what = b.kind === 'slow' ? (c.rateFrom === 'plate' && c.rateMachine ? `Slow running below the ${c.rateMachine}’s plate speed`
          : c.rateFrom === 'standard-time' && c.ratePerson ? `Slow running below ${c.ratePerson}’s standard-time pace` : `Slow running below the ${idealWord(c)}`)
          : b.kind === 'short' ? 'Short stops, too short to log' : `${b.label}${b.asset ? ` on the ${b.asset}` : ''}`;
        out.push(mk('study', `${count.id}#${b.key}`, b.bone, `${what} — ${minWords(b.min)} of the ${minWords(lf.lostMin ?? 0)} lost on ${when}`,
          b.kind === 'short' ? 'counted' : b.grade === 'measured' ? 'measured' : 'reported', { detail: head, label: count.name, tool: 'losses' }));
      }
    }
  }

  /* 4e. THE LINE'S WORK SAMPLING (lib/ie/sampling): its newest on this job,
     on this line — not a bottleneck walk. Each share that is not the work
     and is a tenth of a person's time or more, from enough taps (three at
     most, biggest first): away on People, walking, searching and waiting on
     Method. Counted — taps at random moments — and each says its margin and
     how many taps it stands on. When the head is the whole line or about
     people, waiting or searching. The ref is "<study id>#<who>#<activity>" —
     opening it opens the study. */
  const sm = lineWs ? currentSampling(data.studies, lineWs) : undefined;
  const aboutPeople = /people|operator|labour|crew|wait|search|walk|absent|away|staff/i.test(`${problem.source?.category ?? ''} ${problem.source?.subcategory ?? ''} ${problem.title}`);
  if (sm && (scope.whole || aboutPeople)) {
    const a = sm.agreed?.sampling;
    const head = `Work sampling: ${sm.name} — ${samplingLine({ who: a?.who, taps: sm.facts.taps ?? [] })}`;
    for (const x of samplingOffers(a, sm.facts.taps ?? []).slice(0, 3)) {
      out.push(mk('study', `${sm.id}#${x.who}#${x.activity}`, boneOfActivity(x.activity), worstWords(x), 'counted', { detail: head, label: sm.name, tool: 'sampling' }));
    }
  }

  /* 5. THE LINE BALANCE. The limiting station, when the head is about it or
     about the whole line. A person is People; a machine is Machine. Read
     from the line's capacity as the job reads it — its own line balance,
     else the product's Line capacity on the line (lineCapacityOf). */
  const lineCap = lineCapacityOf(line, data.standards, data.programs);
  if (lineCap) {
    const r = analyse(lineCap.cap);
    const st = r.limit?.station;
    const about = !!st && (scope.whole || problem.source?.kind === 'constraint'
      || sameThing(st.asset?.trim() || st.name, scope.asset));
    if (st && r.limit && r.line != null && about) {
      const nm = st.name.trim() || `Station ${r.limit.index + 1}`;
      const short = r.target != null && (r.gap ?? 0) > 0 ? `, ${fmtN(r.gap as number)} short of ${fmtN(r.target)}` : '';
      const stopsNotSpeed = r.limitAtRunning && r.limitAtRunning.index !== r.limit.index ? ' — its stops, not its speed, hold the line' : '';
      out.push(mk('capacity', st.id, st.kind === 'people' ? 'people' : 'machine',
        `${nm} limits the line at ${fmtN(r.line)} ${r.unit}/min${short}`,
        st.source === 'estimate' || st.source === 'reported' ? 'reported' : 'measured',
        { detail: `${r.limit.feed}${stopsNotSpeed}`, label: nm }));
    }
  }

  /* 6. MATERIALS LATE — on this problem's line, or on no line and about
     this problem: its machine, or a word it shares (problemWords). The job's
     whole list on every problem was noise (flow audit #18). */
  const words = problemWords(problem);
  const aboutIt = (...texts: (string | undefined)[]) =>
    sharesAWord(words, ...texts) || (!!scope.asset && texts.some(t => sameThing(t, scope.asset)));
  const onLine = (x: { lineId?: string; workspaceId?: string }) =>
    !!line && (x.lineId === line.id || (!x.lineId && !!x.workspaceId && x.workspaceId === line.workspaceId));
  const forLine = (x: { lineId?: string; workspaceId?: string }, ...texts: (string | undefined)[]) =>
    onLine(x) || (!x.lineId && !x.workspaceId && aboutIt(...texts));
  const late = data.materials.filter(m => !m.deletedAt && forLine(m, m.what, m.note) && materialState(m, todayIso) === 'late')
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '')).slice(0, MAX_PER_SOURCE);
  for (const m of late) {
    const n = daysLate(m, todayIso) ?? 0;
    out.push(mk('material', m.id, 'material', `${m.what} is ${plural(n, 'day')} late`, 'counted', {
      detail: [m.howMuch, m.from ? `from ${m.from}` : '', m.due ? `due ${niceDay(m.due)}` : ''].filter(Boolean).join(' · '),
      label: m.what,
    }));
  }

  /* 7. PROGRAMS NOT PROVED: past their test day, or on the machine with no
     day at all — on this problem's line, or about it (as 6). */
  const unproved = data.programs.filter(p => !p.deletedAt && forLine(p, p.what, p.runs, p.note)).flatMap(p => {
    const standing = standingOf(p, todayIso);
    if (standing === 'overdue') {
      const n = daysOverdue(p, todayIso) ?? 0;
      return [{ p, rank: 0, text: `${p.what} not proved — its test day has passed`, detail: [`booked ${niceDay(p.testOn)}, ${plural(n, 'day')} ago`, p.runs ? `runs ${p.runs}` : ''] }];
    }
    if (standing === 'undated' && programState(p) === 'onMachine') {
      return [{ p, rank: 1, text: `${p.what} is on the machine and not proved — no test day`, detail: [p.runs ? `runs ${p.runs}` : '', p.from ? `from ${p.from}` : ''] }];
    }
    return [];
  }).sort((a, b) => a.rank - b.rank || a.p.sort - b.p.sort).slice(0, MAX_PER_SOURCE);
  for (const u of unproved) {
    out.push(mk('program', u.p.id, 'method', u.text, 'counted', { detail: u.detail.filter(Boolean).join(' · '), label: u.p.what }));
  }

  /* 8. MEASUREMENT — the data itself. Days in the last two weeks with nothing
     logged, on the weekdays this line usually logs; and a measure nobody has
     read for a fortnight. */
  const gaps = logGaps(log, today);
  if (gaps.missing.length >= 3) {
    out.push(mk('reading', 'log-gaps', 'measurement',
      `${gaps.missing.length} days in the last 2 weeks with nothing logged — the Pareto may be short`, 'measured', {
        detail: `Nothing logged on ${gaps.missing.slice(0, 4).map(d => niceDay(d, { weekday: 'short' })).join(', ')}${gaps.missing.length > 4 ? ' …' : ''}`,
        label: 'The stop log',
      }));
  }
  if (line) {
    const measure = (problem.source?.measureId ? bySort(data.measures).find(m => m.id === problem.source?.measureId) : undefined)
      ?? bySort(data.measures)[0];
    const series = measure ? seriesFor(data.readings, line.id, measure.id) : [];
    const last = series[series.length - 1];
    if (measure && last && daysBetween(last.at, todayIso) > 14) {
      out.push(mk('reading', `measure=${measure.id}`, 'measurement', `No ${measure.name} reading since ${niceDay(last.at)}`, 'counted', {
        detail: `${plural(daysBetween(last.at, todayIso), 'day')} since ${line.name}'s last ${measure.name} reading`, label: measure.name,
      }));
    }
  }

  /* 9. ENVIRONMENT — the words people wrote. A stop's note is the floor's own
     (observed); an action's or a snag's is reported. */
  const texts: { text: string; observed: boolean }[] = [
    ...scoped.filter(o => !!o.note).map(o => ({ text: o.note as string, observed: true })),
    ...data.notes.filter(n => !n.lineId || (!!line && n.lineId === line.id)).map(n => ({ text: n.text, observed: false })),
  ];
  for (const e of ENV) {
    const hits = texts.filter(t => e.re.test(t.text));
    if (!hits.length) continue;
    const first = hits[0].text.trim();
    out.push(mk('observation', `note:${e.key}`, 'environment', `${e.word} mentioned in ${plural(hits.length, 'note')}`,
      hits.some(h => h.observed) ? 'observed' : 'reported', {
        detail: `“${first.length > 80 ? `${first.slice(0, 79)}…` : first}”`, label: e.word,
      }));
  }

  /* Already on the fishbone? Then not offered again. */
  const taken = new Set((problem.causes ?? []).filter(c => c.source?.ref).map(c => `${c.source?.kind}:${c.source?.ref}`));
  return out.filter(s => !taken.has(`${s.source.kind}:${s.source.ref}`));
}

/** The days in the last fourteen (today not counted) with nothing logged, on
 *  weekdays this line usually logs — a weekday it logged on at least twice in
 *  the four weeks before. Only for a line that normally logs (8+ days in those
 *  four weeks); a line that never logs has no gaps, only an empty Pareto. */
export function logGaps(log: Observation[], today = Date.now()): { missing: string[]; usual: number[] } {
  const logged = new Set(log.filter(o => o.deletedAt == null).map(o => isoOf(o.startedAt)));
  const dayAt = (n: number) => { const d = new Date(today); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
  const perWeekday = new Array(7).fill(0) as number[];
  let prior = 0;
  for (let i = 15; i <= 42; i++) {
    const d = dayAt(i);
    if (logged.has(todayISO(d))) { prior++; perWeekday[d.getDay()]++; }
  }
  if (prior < 8) return { missing: [], usual: [] };
  const usual = perWeekday.flatMap((n, wd) => (n >= 2 ? [wd] : []));
  const missing: string[] = [];
  for (let i = 1; i <= 14; i++) {
    const d = dayAt(i);
    if (usual.includes(d.getDay()) && !logged.has(todayISO(d))) missing.push(todayISO(d));
  }
  return { missing: missing.sort(), usual };
}

/* ============================ countermeasures, roots ======================== */

/** The causes confirmed and drilled to a root. */
export const rootsOf = (problem: Case): Cause[] =>
  (problem.causes ?? []).filter(c => c.root && c.status === 'confirmed');

/** The problem's countermeasures: actions pointing at one of its causes, or
 *  raised for it (caseId). */
export function countermeasuresOf<A extends Countermeasure>(problem: Case, actions: A[]): A[] {
  const pre = `${problem.id}:`;
  return actions.filter(a => (!!a.causeRef && a.causeRef.startsWith(pre)) || (!!a.caseId && a.caseId === problem.id));
}

/** The countermeasures for one cause. */
export const countermeasuresFor = <A extends Countermeasure>(problemId: string, causeId: string, actions: A[]): A[] =>
  actions.filter(a => refIsCause(a.causeRef, problemId, causeId));

const isDone = (a: PaceAction) => /^done$/i.test(a.status.trim());

/** The last day a countermeasure was done, when one was. */
function lastDone(actions: Countermeasure[]): string | undefined {
  const done = actions.filter(isDone);
  if (done.some(a => !a.doneOn || !/^\d{4}-\d{2}-\d{2}$/.test(a.doneOn))) return undefined;
  return done.map(a => a.doneOn as string).sort().pop();
}

/* ================================== phase ================================== */

/** Where a problem is on its way (lib/problems Phase):
 *  - open, no confirmed root yet → finding;
 *  - a confirmed root, and countermeasures still to do (or none raised yet) → acting;
 *  - a confirmed root and every countermeasure done → proving;
 *  - closed with no hold check → closed;
 *  - closed with a hold check: the number gone back (moved worse, or no
 *    better than before) → slipped; moved the right way → holding; not
 *    measured since (no full week yet, or no readings) → proving, "Checking
 *    it worked". Holding is green, the colour of done, so it is said only
 *    when the number shows it — closing it is not proof it worked. */
export function phaseOf(problem: Case, actions: Countermeasure[], measure: ProblemMeasure | null, _today = Date.now()): Phase {
  if (problem.status === 'closed') {
    if (!problem.hold) return 'closed';
    if (measure?.moved === 'worse' || measure?.moved === 'same') return 'slipped';
    return measure?.moved === 'better' ? 'holding' : 'proving';
  }
  if (!rootsOf(problem).length) return 'finding';
  const mine = countermeasuresOf(problem, actions);
  return mine.length > 0 && mine.every(isDone) ? 'proving' : 'acting';
}

/* ================================= measure ================================= */

/** Better, worse or the same, given which way is good. A change smaller than
 *  `tol` of the before figure is the same. */
function movedOf(before: number, after: number, better: 'lower' | 'higher', tol: number): 'better' | 'worse' | 'same' {
  const d = after - before;
  const band = Math.abs(before) * tol;
  if (before === 0 && after === 0) return 'same';
  if (Math.abs(d) <= band) return 'same';
  return (better === 'lower' ? d < 0 : d > 0) ? 'better' : 'worse';
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
const round1 = (n: number) => Math.round(n * 10) / 10;

/** The problem's own number, before and now (lib/problems ProblemMeasure).
 *
 *  A Pareto bar, the constraint or something seen: hours a week lost in its
 *  scope. Before is the baseline it opened with (Case.baselineMsWeek), or the
 *  four full weeks before it opened; now is the last four full weeks. `moved`
 *  compares before with the full weeks after the last countermeasure was done
 *  (a 10% band is "the same"), and is absent until one full week has passed.
 *
 *  The gap: the line's measure (its headline, unless the problem names one).
 *  Before is the mean of the readings in the four weeks before it opened (else
 *  the last one before); now the mean of the last four weeks' (else the
 *  latest); target the period in play's. `moved` uses the readings after the
 *  last countermeasure (a 5% band). Null when there is nothing to measure. */
export function measureOf(problem: Case, data: FishboneData, today = Date.now()): ProblemMeasure | null {
  // Older unscoped observations saved the line's entire timed loss as their baseline.
  if (unscopedObservation(problem)) return null;
  const line = lineOf(problem, data.lines);
  const done = lastDone(countermeasuresOf(problem, data.actions));

  if (problem.source?.kind === 'gap') {
    if (!line) return null;
    const todayIso = isoOf(today);
    const s = lineSeries(data.measures, data.periods, data.targets, data.readings, line.id, problem.source.measureId, todayIso);
    if (!s) return null;
    const better = s.measure.direction === 'up' ? 'higher' as const : 'lower' as const;
    const pts = s.points.filter(p => p.at && p.at <= todayIso);
    const opened = isoOf(problem.openedAt);
    const openedFrom = isoOf(problem.openedAt - 28 * DAY);
    const recentFrom = isoOf(today - 28 * DAY);
    const before = mean(pts.filter(p => p.at >= openedFrom && p.at < opened).map(p => p.value))
      ?? [...pts].reverse().find(p => p.at < opened)?.value;
    const now = mean(pts.filter(p => p.at >= recentFrom).map(p => p.value)) ?? pts[pts.length - 1]?.value;
    const after = done ? mean(pts.filter(p => p.at > done).map(p => p.value)) : undefined;
    return {
      label: `${s.measure.name} on ${line.name}`,
      unit: s.measure.unit ?? '',
      /* A tenth: an average of readings is not known to the hundredth, and the
         fish's head, its sentence and the paper must say the same figure. */
      ...(before != null ? { before: round1(before) } : {}),
      ...(now != null ? { now: round1(now) } : {}),
      ...(s.target != null ? { target: s.target } : {}),
      better,
      ...(before != null && after != null ? { moved: movedOf(before, after, better, 0.05) } : {}),
    };
  }

  const scope = scopeOf(problem, data);
  const rows = lineLog(problem, data).filter(scope.match);
  if (!rows.length && !(problem.baselineMsWeek > 0)) return null;
  const nowW = fullWeeks(today);
  const openW = fullWeeks(problem.openedAt);
  // An empty timing window cannot establish zero loss or prove a gain.
  const measuredWeek = (from: number, to: number) => rows.some(o => o.durationMs > 0 && o.startedAt >= from && o.startedAt < to)
    ? msWeekOf(rows, from, to) : undefined;
  const beforeMs = problem.baselineMsWeek > 0 ? problem.baselineMsWeek : measuredWeek(openW.from, openW.to);
  const nowMs = measuredWeek(nowW.from, nowW.to);
  const hours = (ms: number) => ms > 0 && ms < HOUR / 10 ? ms / HOUR : round1(ms / HOUR);
  let moved: ProblemMeasure['moved'];
  if (done) {
    const from = mondayBack(isoMs(done), -1);   // the Monday after the day it was done
    const to = nowW.to;
    const afterMs = to - from >= 7 * DAY ? measuredWeek(from, to) : undefined;
    if (beforeMs != null && afterMs != null) moved = movedOf(beforeMs, afterMs, 'lower', 0.1);
  }
  return {
    label: scope.label,
    unit: 'h a week',
    ...(beforeMs != null ? { before: hours(beforeMs) } : {}),
    ...(nowMs != null ? { now: hours(nowMs) } : {}),
    ...(problem.targetMsWeek != null ? { target: hours(problem.targetMsWeek) } : {}),
    better: 'lower',
    ...(moved ? { moved } : {}),
  };
}

/* ================================== the view ================================= */

/** The sentence for the head of the fish and the report. */
function saysOf(problem: Case, data: FishboneData, measure: ProblemMeasure | null, today: number): string {
  if (!measure) return problem.title;
  if (problem.source?.kind === 'gap') {
    if (measure.now == null) return `${measure.label}: nothing measured yet`;
    /* "the four-week average": the line's own sentence (lib/measures gapOf)
       quotes the latest reading, so the two figures side by side must say
       which is which. */
    return `${measure.label}: ${say(measure.now, measure.unit)} on the four-week average${measure.target != null ? `, against a target of ${say(measure.target, measure.unit)}` : ''}`;
  }
  const scope = scopeOf(problem, data);
  const { from, to } = fullWeeks(today);
  const log = lineLog(problem, data);
  const mine = msWeekOf(log.filter(scope.match), from, to);
  if (mine <= 0) return `${measure.label} — nothing timed in the last ${FULL_WEEKS} full weeks`;
  const all = msWeekOf(log, from, to);
  const share = !scope.whole && all > 0 ? `, ${Math.round((mine / all) * 100)}% of the line’s lost time` : '';
  return `${measure.label} — ${fmtHours(mine)} a week${share}`;
}

/** A problem as every screen and the report read it: all six bones in SIXM
 *  order (an empty one says "looked, nothing found"), its causes and the
 *  suggestions not yet taken, the roots, the countermeasures, its number and
 *  its phase. */
export function buildView(problem: Case, data: FishboneData, today = Date.now()): ProblemView {
  const suggestions = suggestionsFor(problem, data, today);
  const causes = problem.causes ?? [];
  const bones: Bone[] = SIXM.map(({ key }) => ({
    m: key,
    causes: causes.filter(c => c.m === key),
    suggestions: suggestions.filter(s => s.m === key),
  }));
  const measure = measureOf(problem, data, today);
  const actions = countermeasuresOf(problem, data.actions);
  /* the number in money, by the line's cost model and its bottleneck (lib/sixmMoney, FC-146) */
  const money = problemMoney(measure, scopeOf(problem, data), data.workspaces.find(w => w.id === problem.workspaceId), neckOf(data.standards, problem.workspaceId));
  return {
    problem,
    phase: phaseOf(problem, data.actions, measure, today),
    bones,
    measure,
    ...(money ? { money } : {}),
    actions,
    roots: rootsOf(problem),
    says: saysOf(problem, data, measure, today),
  };
}

/** The "therefore" test (docs/OPEX.md): the chain read back up from the root
 *  to the head of the fish. With whys [w1 … wn] under a cause, wn the root:
 *    "wn, therefore wn-1" … "w1, therefore <cause>", "<cause>, therefore <problem>".
 *  Empty whys are skipped. If any line does not hold, it is not the root. */
export function therefore(cause: Cause, problemTitle: string): string[] {
  /* a tree reads branch by branch (FC-148); a chain is one branch, the same lines as ever; a line shared by two branches is said once */
  return [...new Set(thereforeBranches(cause, problemTitle).flat())];
}

/* ======================== the working method's shapes ======================== */

/** WHERE A PROBLEM IS, AND WHERE IT IS NOT (docs/SIXM.md, the working method,
 *  step 2) — each line one fact in words; `is` carries where it concentrates,
 *  `isNot` where it is absent though the line ran. */
export interface ProblemFacts { is: string[]; isNot: string[] }

/** One starting answer to "why does it happen?": what it is, its minutes a
 *  week, its usual bone, and the drill path that opens it on the Pareto. */
export interface StartingWhy { text: string; minutesWeek: number; m: SixM; ref?: string }

type Dim = DrillPath[number]['dimension'];

/** What the head of the fish already fixes — "all on the Basketer" says
 *  nothing about a problem that IS the Basketer, and a problem that is one
 *  reason has no breakdown by reason. */
function fixedOf(problem: Case, scope: Scope): Set<Dim> {
  const f = new Set<Dim>();
  const src = problem.source;
  if (scope.whole) return f;
  if (scope.asset) f.add('asset');
  if (src && src.kind !== 'gap' && src.kind !== 'constraint') {
    if (src.category) f.add('category');
    if (src.subcategory) f.add('subcategory');
  }
  if (!src || src.kind === 'observed') for (const p of problem.path) f.add(p.dimension);
  return f;
}

/** "the Bagger", "the Bagger or the Wrapper", "the Bagger, the Wrapper or 3 others". */
function orList(xs: string[]): string {
  if (xs.length <= 3) return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs[0] ?? '';
  return `${xs.slice(0, 2).join(', ')} or ${xs.length - 2} others`;
}
const isWholeLine = (v: string) => /^whole line$/i.test(v.trim());

/** WHERE A PROBLEM IS, AND WHERE IT IS NOT — read from the timed stops in its
 *  scope, never typed: "11 of 18 on nights", "all 18 on the Basketer",
 *  "mostly Misfeed — 9 of 18", "none on days".
 *
 *  Read from the same stops as the suggestions (evidenceOf: the last
 *  FULL_WEEKS full weeks and this one), over the shift, the machine, the
 *  reason and the loss — each one the head does not already fix. Said only
 *  with at least MIN_STOPS stops in the head and the line logging two or more
 *  values of the thing (a line that only logs days says nothing by "all on
 *  days"). `is`: a value carrying half the stops or more, and more than any
 *  other. `isNot`, for the shift and the machine only (a reason the problem
 *  never has is not a fact about it): the values the line logged stops on
 *  with none of these among them. No ids — the names the floor logged. */
export function factsOf(problem: Case, data: FishboneData, today = Date.now()): ProblemFacts {
  const out: ProblemFacts = { is: [], isNot: [] };
  const { scope, evidence, scoped } = evidenceOf(problem, data, today);
  const fixed = fixedOf(problem, scope);
  const on = (d: Dim, v: string) => (d === 'shift' ? `on ${lowerFirst(v)}` : isWholeLine(v) ? 'on the whole line' : `on the ${v}`);
  const dims: { d: Dim; key: (o: Observation) => string | undefined; where: boolean }[] = [
    { d: 'shift', key: o => o.shift, where: true },
    { d: 'asset', key: o => o.asset, where: true },
    { d: 'subcategory', key: o => o.subcategory, where: false },
    { d: 'category', key: o => o.category, where: false },
  ];
  for (const { d, key, where } of dims) {
    if (fixed.has(d)) continue;
    const sp = spreadOf(evidence, scoped, key);
    if (sp.total < MIN_STOPS || sp.ran.length < 2) continue;
    const [top, next] = sp.by;
    if (top && top.n * 2 >= sp.total && (!next || top.n > next.n)) {
      const all = top.n === sp.total;
      out.is.push(where
        ? (all ? `all ${sp.total} ${on(d, top.value)}` : `${top.n} of ${sp.total} ${on(d, top.value)}`)
        : (all ? `all ${top.value} — ${plural(sp.total, 'stop')}` : `mostly ${top.value} — ${top.n} of ${sp.total}`));
    }
    if (where && sp.by.length) {
      /* "None on the whole line" would read as "none at all": the bucket for
         stops on no one machine is never a place the problem is not. */
      const none = sp.ran.filter(v => !sp.by.some(b => b.value === v) && !isWholeLine(v)).sort((a, b) => a.localeCompare(b));
      if (none.length) out.isNot.push(`none on ${orList(none.map(v => (d === 'shift' ? lowerFirst(v) : `the ${v}`)))}`);
    }
  }
  return out;
}

/** At most this many starting answers — beyond them is the problem's own
 *  long tail. */
const MAX_STARTING = 5;

/** The starting answers to "why does it happen?" — the problem's own
 *  breakdown with minutes a week, biggest first: its sub-categories, else
 *  (when the head is one reason, or the stops carry none) its machines; none
 *  when the head fixes both. Minutes are the timed stops' average over the
 *  last FULL_WEEKS full weeks, as the problem's own number is; an answer with
 *  no timed minutes is left out.
 *
 *  Each says the bone it usually belongs on: the floor's own tap when its
 *  stops carry one (the bone with the most minutes told), else the bone its
 *  stops are given on the fish (boneOfStop: a note naming the room, then the
 *  sub-category's usual bone, boneOfSub, then the words) carrying the most
 *  minutes — so a starting answer and its stops' suggestion on the fish name
 *  the same bone. `ref` is the drill path that opens
 *  it on the Pareto ("category=Minor stop;subcategory=Misfeed;asset=Basketer",
 *  read back by drillOfRef) — whatever all its stops share. */
export function startingWhys(problem: Case, data: FishboneData, today = Date.now()): StartingWhy[] {
  const scope = scopeOf(problem, data);
  const { from, to } = fullWeeks(today);
  const rows = lineLog(problem, data).filter(o => scope.match(o) && o.startedAt >= from && o.startedAt < to && o.durationMs > 0);
  const fixed = fixedOf(problem, scope);
  const has = (d: 'subcategory' | 'asset') => !fixed.has(d) && rows.some(o => !!o[d]?.trim());
  const dim = has('subcategory') ? 'subcategory' : has('asset') ? 'asset' : undefined;
  if (!dim) return [];
  const groups = new Map<string, Observation[]>();
  for (const o of rows) {
    const v = (o[dim] ?? '').trim();
    if (v) groups.set(v, [...(groups.get(v) ?? []), o]);
  }
  /* The bone carrying the most minutes among some stops, each stop's bone
     given by `of`. */
  const heaviest = (g: Observation[], of: (o: Observation) => SixM | undefined): SixM | undefined => {
    const w = new Map<SixM, number>();
    for (const o of g) { const m = of(o); if (m) w.set(m, (w.get(m) ?? 0) + o.durationMs); }
    return [...w.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const shared = (g: Observation[], k: 'category' | 'subcategory' | 'asset') => {
    const vs = [...new Set(g.map(o => (o[k] ?? '').trim()))];
    return vs.length === 1 && vs[0] ? `${k}=${vs[0]}` : '';
  };
  return [...groups.entries()].map(([text, g]): StartingWhy => {
    const ref = [shared(g, 'category'), shared(g, 'subcategory'), shared(g, 'asset')].filter(Boolean).join(';');
    return {
      text,
      minutesWeek: round1(msWeekOf(g, from, to) / 60_000),
      m: heaviest(g, o => o.causeM) ?? heaviest(g, o => boneOfStop(o.category, o.subcategory, o.note)) ?? 'machine',
      ...(ref ? { ref } : {}),
    };
  }).filter(w => w.minutesWeek > 0)
    .sort((a, b) => b.minutesWeek - a.minutesWeek || a.text.localeCompare(b.text))
    .slice(0, MAX_STARTING);
}
