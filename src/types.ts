import type { MethodKey } from './lib/methods';
import type { Cause, HoldCheck, ProblemSource, SixM } from './lib/sixm';
/* Faultline — the data model. One object matters: the Observation. Every one of
 * the seven quality tools is a *read* over Observation[], never a reshape.
 * Workspaces are the hard isolation boundary; time is epoch-ms; taxonomies are
 * plain strings that grow inline. Kept deliberately small. */

export type ID = string; // crypto.randomUUID()
export type Millis = number; // epoch ms (Date.now())
export type Measure = 'count' | 'time' | 'cost'; // cost = idle-labour £, ranks like time
export type DimensionKey = 'asset' | 'category' | 'subcategory' | 'shift';

/* ============ HOW A THING ABOUT THE FACTORY IS KNOWN (8 November, docs/FACTORY-KNOWLEDGE.md F1) ============
 * Per field of a machine or a line: confirmed (a person said it is right — only a person sets it) · reported (said in a
 * conversation) · document (taken from a document, with its words) · inferred (proposed, e.g. a kind guessed from a name, not
 * confirmed). A field with no entry is simply unknown. Read in words by lib/factoryKnowledge howSaid. */
export type KnownHow = 'confirmed' | 'reported' | 'document' | 'inferred';
export interface KnownFact {
  how: KnownHow;
  source?: { kind: 'conversation' | 'document' | 'person'; id?: string; quote?: string; label?: string };
  at: Millis;
  by?: string;
}
export type Known = Record<string, KnownFact>;

/* ============ WORKSPACE — top-level isolation container ============ */
export interface Workspace {
  id: ID;
  /** Who created it (auth user id). Set by sync; local-only rows may lack it. */
  ownerId?: string;
  name: string;
  color: string; // single accent, auto-assigned on create
  createdAt: Millis;
  updatedAt: Millis; // LWW clock for future sync

  // Managed vocabularies. Categories and assets are plain string lists;
  // sub-categories are scoped PER category (each drills to its own Pareto).
  categories: string[]; // WHAT — seeded with lean defaults
  subcategories: Record<string, string[]>; // category → its sub-categories
  assets: string[]; // WHERE — starts empty; the operator adds their machines
  shifts: Shift[]; // optional stratifier; starts empty

  // Idle-labour cost model: crew × wage × on-costs ratio = cost per hour;
  // a downtime event costs (its hours) × that rate — so cost ranks like time.
  // The ratio turns the wage into what a person actually costs the business
  // (employer NI, pension, holiday cover — typically ×1.25–1.4).
  crew?: number; // people on the line
  labourRatePerHour?: number; // £ per person-hour (base wage)
  labourBurden?: number; // on-costs multiplier; unset = 1 (wage only)
  // Optional lost-output refinement: contribution of the packs never made.
  packsPerMin?: number; // rated line speed
  marginPerPack?: number; // £ contribution per pack
  materialsPerPack?: number; // £ a pack's materials — the line's typical figure, for what a reject or product held costs (knowledge/MONEY.md §3)

  /** Loss Engine v3 economics snapshot — versioned on Save (jsonb when synced). */
  lossEngineEconomics?: {
    version: number;
    savedAt: number;
    crew?: number;
    labourRatePerHour?: number;
    labourBurden?: number;
    packsPerMin?: number;
    marginPerPack?: number;
    scrapPerReject?: number;
    labourPerHourPence?: number;
    assumed?: boolean;
    /** Set when packs a minute was confirmed from a maker's published rate. */
    packsPerMinSource?: 'maker' | 'line';
    makerPageTitle?: string;
    makerSourceUrl?: string;
    makerRateId?: string;
  };

  // Sticky capture defaults so a repeat event is one tap (START).
  lastCategory?: string;
  lastAsset?: string;

  // Resume: the full hash the user last stood on in this workspace.
  lastRoute?: string;
  // Device-local recency for the Home sort — deliberately NOT the sync clock,
  // so opening a workspace never gives stale data a fresher LWW stamp.
  lastOpenedAt?: Millis;

  // Running stopwatch survives app close (persisted, debounced).
  activeTimer?: ActiveTimer;

  archived?: boolean;
  /** THE BUSINESS IT BELONGS TO (11 November, supabase/ORGANISATIONS.sql; docs/ORGANISATION.md O1) — its people see it as far as
   *  their scope reaches (ORG_VISIBILITY.sql). Absent: nobody's business but its owner's and those it was shared with. */
  orgId?: string;
  /** YOUR FACTORY (supabase/FACTORY.sql) — what kind of line it is, in the
   *  factory's own words ("Packing", "Processing"), and where it sits on the
   *  floor: the order lines are listed in everywhere (lib/lines). */
  lineType?: string;
  /** Whose line it is, which of their sites, which area of it (8 November, docs/CONSULTANT.md K1 — supabase/CLIENT_SITE_AREA.sql):
   *  words on the line, never a record; the Factory page groups and titles by them. */
  clientName?: string;
  siteName?: string;
  areaName?: string;
  floorOrder?: number;
  /** A DUAL LINE (supabase/DUAL_LINES.sql — Rowland, 23 October: "2a 2b are 2
   *  lines but they happen to be a dual line"): the factory lines this line is
   *  made of. Absent or empty: an ordinary line. Each of them says it is part
   *  of this one (lib/lines dualOf). */
  madeOf?: string[];
  /** How each of the line's own words is known (supabase/MACHINE_KNOWLEDGE.sql) — e.g. its clientName reported in a
   *  conversation; absent: as typed on the page, said as nothing more. */
  known?: Known;
  schemaVersion: number; // starts at 1 (migration guard)
}

export interface Shift {
  name: string;
  start: string; // "06:00"
  end: string; // "14:00"
  /** Minutes of planned breaks in the shift — the line's planned stops, taken
   *  off the shift for its planned production time (docs/CAPACITY.md §5). */
  breakMin?: number;
  /** Relief covers the breaks: the line keeps running through them, so they
   *  are not planned stops and nothing comes off the shift. */
  relief?: boolean;
}

export interface ActiveTimer {
  category: string;
  subcategory?: string;
  asset: string;
  startedAt: Millis; // elapsed = Date.now() - startedAt on resume
}

/* ============ OBSERVATION — the one row; every lens reads this ============ */
export interface Observation {
  id: ID;
  /** Who captured it — shown to teammates in a shared workspace. */
  ownerId?: string;
  workspaceId: ID; // ISOLATION KEY — every query filters on this

  category: string; // WHAT  (Pareto axis)
  subcategory?: string; // WHAT, level 2 — the category's sub-level (its own Pareto on drill)
  asset: string; // WHERE (primary drill entry point)
  shift?: string; // optional stratifier (reserved)

  startedAt: Millis; // event start = run-chart X, shift bucket
  endedAt?: Millis; // stopwatch stop; absent for instant/typed
  durationMs: number; // 0 = instant/count-only; >0 = timed (Pareto "time", histogram)
  timing: 'stopwatch' | 'typed' | 'instant';

  count: number; // default 1; a batch ("jammed 6×") stays one row
  valueNum?: number; // reserved: scatter Y / measure (P1)
  costPer?: number; // reserved: £ accessor (P1)

  note?: string; // free text; searched, never charted
  media: MediaRef[]; // evidence metadata; blobs live in the `media` store

  createdAt: Millis;
  updatedAt: Millis; // LWW clock
  deletedAt?: Millis; // soft delete — tombstone for future sync
  /** The cause family the floor gave this stop, when they gave one — one tap
   *  on the six chips when it is timed (docs/SIXM.md). Absent: the fishbone
   *  suggests a bone from the category and reason, and says it is a guess. */
  causeM?: SixM;
}

/* Aliased on the way in: `Measure` is already taken here by the engine's
   count | time | cost, and that one is older and used in more places. */
import type { Measure as LineMeasure, Period as LinePeriod } from './lib/measures';

/* Lightweight — NO blob. Blob & thumb live in the `media` store by these keys. */
export interface MediaRef {
  id: ID;
  kind: 'photo' | 'video';
  blobKey: string; // key into `media` store
  thumbKey?: string; // key into `media` store (poster)
  mime: string;
  capturedAt: Millis;
  /** THE MARKS ON A PHOTO — Rowland, 6 October: "press the picture and then
   *  say what's wrong within the picture at certain locations." Numbered in
   *  this order. Kept ON the picture, so they go wherever it goes (a snag sent
   *  to a job as a problem, a fix's card, the customer report) and sync inside
   *  the `media` jsonb every record already has — no column of their own. */
  pins?: MediaPin[];
}

/** One spot pointed at on a photo, and what is wrong there. x/y are
 *  PERCENTAGES 0–100 across and down, as the walk's pins are, so a mark stays
 *  right at any size, on the screen and on paper. */
export interface MediaPin { id: ID; x: number; y: number; note: string }

/* ============ ENGINE VIEW STATE — resumable, mirrors the URL hash ============ */
export interface DrillStep {
  dimension: DimensionKey;
  value: string;
}
export type DrillPath = DrillStep[]; // [{asset,"Brillopack"},{category,"Changeover"}]

export interface WorkstreamView {
  workspaceId: ID;
  measure: Measure; // count | time
  dimensionOrder: DimensionKey[]; // default ['asset','category','reason']
  path: DrillPath; // current drill position
  mode: 'analyse' | 'present';
}

/* ============ CASE — the thin A3: a folder with a number on it ============
 * The product's ONE deliberate addition beyond the original objects (see
 * docs/PRODUCT.md — the coherence rule). A Case is a question, a saved scope
 * (a drill path — the same shape the engine filters by), a baseline and a
 * target. Everything in its A3 boxes DERIVES from data that already exists:
 * current condition = the scoped rows' weekly loss, analysis = the drill,
 * countermeasures = snags carrying this caseId, follow-up = the scoped trend
 * against the target. It stores no chart, no analysis, no copies. */
/** The receipt — the study's numbers FROZEN at the moment the team called
 *  the verdict. Without it a "proven" claim silently recomputes forever:
 *  next month's data would rewrite last month's verdict. With it, the claim
 *  is auditable (what was known, when) and everything logged after the call
 *  becomes a separate question — "is it holding?" — not a revision. */
export interface StudyReceipt {
  beforeN: number;
  beforeMeanMs: number;
  afterN: number;
  afterMeanMs: number;
  changePct: number;
  savedMsWeek: number;
  /** how much CALENDAR the samples cover — density, so a 3-day blitz can't
   *  impersonate a 3-month collection */
  beforeSpanMs: number;
  afterSpanMs: number;
  /** events/week either side, from the spans (informational; £ stays duration-based) */
  beforeRateWk: number | null;
  afterRateWk: number | null;
  /** Welch one-sided p (after < before). null = too few samples to test. */
  pValue: number | null;
  calledAt: Millis;
}

/** The confirmation study — the Case's proof phase. Everything before
 *  `startedAt` is the BEFORE sample, everything after is the AFTER sample,
 *  both over the same scope, measured the same way. `targetN` is the sample
 *  size promised up front (defaults to matching the baseline's), `closedAt`
 *  is when the team called the result, `receipt` freezes what they saw when
 *  they called it. A field, not an object — the Case stays the product's
 *  only addition. */
export interface CaseStudy {
  startedAt: Millis;
  targetN: number;
  closedAt?: Millis;
  receipt?: StudyReceipt;
}

export interface Case {
  id: ID;
  ownerId?: string;      // who opened it (auth user id) — set by sync
  workspaceId: ID;
  title: string;         // the problem, in the team's words
  path: DrillPath;       // the saved scope — which slice of the data it watches
  note?: string;         // one-line background, optional
  /** The 5-Whys chain — each entry a "because…"; the LAST one is the root
   *  cause. The floor's action composer asks WHAT to do; this asks WHY it
   *  happens — different altitudes, and the A3's Analysis box needs both. */
  whys?: string[];
  study?: CaseStudy;     // the proof phase — see above
  /** Weekly loss when the Case opened (avg of the 4 full weeks before) —
   *  auto-filled from data, never typed. The honest "before". */
  baselineMsWeek: number;
  targetMsWeek?: number; // the promise; unset = "make it better"
  status: 'open' | 'closed';
  openedAt: Millis;
  closedAt?: Millis;
  updatedAt: Millis;     // LWW clock for cloud sync
  deletedAt?: Millis;    // soft delete (tombstone)
  /* THE PROBLEM OF THE 6M METHOD (docs/SIXM.md). A Case was always the thin
     A3 — a problem, its whys, a baseline and a target. On a running line it is
     the head of the fishbone: the fields below put it on its project and line,
     say what its head was taken from, carry the causes on its six bones and
     the check that keeps the gain. Absent on Cases opened before — those still
     read as they did. */
  /** The project and line it belongs to. */
  projectId?: string;
  lineId?: string;
  /** What the head of the fish was taken from: the gap, a Pareto bar, the constraint, or something seen. */
  source?: ProblemSource;
  /** The causes on the six bones, each with its whys. */
  causes?: Cause[];
  /** Keeping the gain, once it worked. */
  hold?: HoldCheck;
}

/* ============ PROJECT — groups multiple workspaces (lines) under one initiative ============
 * A Project is an improvement initiative (e.g., "Project Pace") that spans multiple
 * production lines (workspaces). It holds quarterly targets and tracks actual performance
 * weekly/daily, enabling presentation of multiple lines' progress in one A3. */
export interface Project {
  id: ID;
  ownerId?: string;
  name: string;           // "Project Pace"
  description?: string;   // brief project overview
  color: string;          // branded color
  workspaceIds: ID[];     // legacy: lines used to be listed here. Lines now carry
                          // their own projectId, which survives being reordered.
  /** The project's own filmed walk — the workspace its Evidence tab opens.
   *  On the project row so every device finds the same walk; it used to be
   *  remembered only in the device's meta store, and a laptop opening a job
   *  the phone had filmed made a second, empty walk (docs/REVIEW.md, 1). */
  walkWorkspaceId?: ID;

  /** The one person accountable for the whole project — the lead. Shown on the
   *  customer report and at the top of the project, so a reader always knows whose
   *  initiative this is. Each LINE then has its own owner and sponsor. */
  lead?: string;          // "Rowland Glew"
  leadEmail?: string;     // so the lead is also a person who can be invited

  /** OPT-IN TOOLS. Not every project wants every surface, and a door that
   *  leads somewhere a team has decided not to use is a door in the way.
   *
   *  The lever tree suits an initiative with one measurable outcome and a
   *  chain of conditions under it. Most projects are not shaped like that, so
   *  it is off unless a project asks for it — the screen, the route and the
   *  report page all stay built, they simply are not offered. */
  leverTree?: boolean;
  /** How many hours make a working day on this job — what hours lost to
   *  problems add up to before they push a finish by a day (lib/hoursLost).
   *  Eight when blank. */
  dayHours?: number;
  /** Opt in to the Pareto surface — see ParetoScreen. Off unless the project
   *  asks for it, the same as the lever tree: both are tools some projects run
   *  on and most do not, and an unused door is a door in the way. */
  pareto?: boolean;
  /** Run this project as a COMMISSIONING job — a line being handed over by an
   *  OEM, tracked on readiness rather than on improvement actions. The third
   *  plan model, picked when the project is started; see lib/commissioning.ts
   *  for why a handover does not fit the 3P board. */
  commissioning?: boolean;
  /** THE METHOD THIS PROJECT RUNS — one of the eight (src/lib/methods.ts, docs/METHODS.md; PROJECT_METHOD.sql). Absent on every
   *  project made before it: those are read from `leverTree` / `commissioning` as they always were (lib/methods
   *  methodOfProject). Agreed, like those two: only the owner changes it. */
  method?: MethodKey;
  /** A scenario programme stays with the engagement even when its improvement method changes. */
  programKey?: 'line-recovery';

  /** THE TWO DATES A COMMISSIONING JOB IS JUDGED ON. ISO dates.
   *
   *  `plannedAt` is the date the line was agreed to be ours by, written once and
   *  never quietly rewritten — it is what every slip is measured from. A system
   *  that lets the baseline follow the forecast around always reports that
   *  everything is on time, which is how an earlier cut watched a handover slip
   *  three weeks and had nothing to say about it. `expectedAt` is the one that
   *  moves. */
  plannedAt?: string;
  expectedAt?: string;
  /** The job's own "usual install stages" — what "Add the usual stages"
   *  puts on a machine. Absent means the app's six (INSTALL_STAGES). */
  installStages?: string[];
  /** THE OTHER GATES' STAGES — Set up and Hand over, each the job's own list,
   *  edited as freely as the install stages. Absent (or a gate absent) means
   *  the app's defaults (lib/gates). `commission` is the job's usual TESTS —
   *  what "Add the usual tests" plans on a machine (testing COMMISSION_TESTS);
   *  each is an ordinary test once it is on one. */
  gateStages?: {
    setup?: string[]; handover?: string[]; commission?: string[];
    /** WHO A USUAL STAGE IS USUALLY WITH (docs/JOBSTART.md) — the machine's
     *  supplier, or the site — keyed `gate:stage` (lib/install usualKey).
     *  Absent means the app's default: the site's own work (air and power,
     *  electrics, the sign-offs) with the site, the rest with the supplier.
     *  Kept here, beside the lists, so it is agreed as they are (the owner's,
     *  supabase/ACCESS_LEVELS.sql keeps gate_stages), and an older device that
     *  does not know it reads past it. */
    usualWith?: Record<string, 'supplier' | 'site'>;
    /** HOW EACH IS ANSWERED (docs/PANELS.md) — Done, Paperwork, Sign-off,
     *  Programs, Run — where the owner chose other than its name gives
     *  (lib/install answerOf), keyed `gate:stage` like usualWith. */
    usualAnswer?: Record<string, 'done' | 'paperwork' | 'signoff' | 'programs' | 'run'>;
    /** WHAT A USUAL TEST MUST SHOW — written once, given to every machine's
     *  test of that name (lib/install usualAgreed). Keyed `commission:test`. */
    usualAgreed?: Record<string, { passesIf?: string; runAgreed?: { rate?: number; minutes?: number; rejectsMax?: number } }>;
    /** WHAT A STEP WAITS FOR (FC-215, knowledge/specs/FC-215-critical-path.md, Part 2) — by step id (or `a:<machine id>` for a
     *  machine arriving), the ids it cannot start before they have finished. A key present is the owner's word (an empty list:
     *  it starts at the beginning); absent, the page proposes from the dates. Kept here so it is agreed as the lists are, with no
     *  new column; an older device reads past it. */
    waitsFor?: Record<string, string[]>;
  };

  /** WHAT THIS BUSINESS MEASURES, and what it calls its periods.
   *
   *  Both are small lists owned entirely by the project, edited rarely and
   *  always read with it, so they live on the row rather than in tables of
   *  their own. They replaced `q1..q4` packs-per-minute welded into the line
   *  type — see lib/measures.ts. */
  measures?: LineMeasure[];
  periods?: LinePeriod[];

  /** PUT AWAY, NOT DESTROYED. A finished commissioning job should leave the
   *  list without anybody having to decide whether they will ever want the
   *  handover file again — that decision is the whole reason people keep dead
   *  projects on screen for years. Archiving is reversible and loses nothing;
   *  deleting from the archive is the separate, deliberate act. */
  archivedAt?: Millis;
  /** THE LEAD'S COMMENTARY on the reports — a few sentences on what the
   *  numbers mean now, printed on the status report and the customer report
   *  (supabase/REPORT_COMMENTARY.sql). Rowland, 9 October: "we have numbers
   *  but not the story ... I need a way to add commentary." */
  reportNote?: string;
  /** When it was last written — printed beside it. */
  reportNoteAt?: Millis;

  createdAt: Millis;
  updatedAt: Millis;
  deletedAt?: Millis;     // soft delete
}

/** Quarterly target for one line in a project. Defines the goal at each quarter.
 *  Q1-Q4 targets let the project dashboard show progression and calculate weekly targets. */
export interface ProjectLineTarget {
  id: ID;
  projectId: ID;
  workspaceId: ID;        // which line (workspace)
  lineVariant?: string;   // "2A", "2B" etc. if a line has sub-lines
  q1Target: number;       // ppm (or other metric)
  q2Target: number;
  q3Target: number;
  q4Target: number;
  startDate: Millis;      // when Q1 starts (e.g., Aug 2026)
  createdAt: Millis;
  updatedAt: Millis;
  deletedAt?: Millis;
}

/** Daily/weekly actual performance for one line. Tracks real-world ppm against targets. */
export interface ProjectLineActual {
  id: ID;
  projectId: ID;
  workspaceId: ID;
  lineVariant?: string;
  date: Millis;           // the date this measurement was taken
  actualPpm: number;      // observed packs per minute
  createdAt: Millis;
  updatedAt: Millis;
  deletedAt?: Millis;
}
