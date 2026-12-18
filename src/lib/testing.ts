import type { ActionSource } from './actionSources';
/* TESTING — THE WHOLE MODEL.
 *
 * Rowland, after four rebuilds of something far more elaborate:
 *
 *   "What do we plan to do. What machine. What's the pass, the expectation.
 *    Then the day happens, and the day is fluid. What product did you run, what
 *    was the result, but more importantly what issues did we find on the day.
 *    Then we agree the next steps with the OEM, and that's what we do next.
 *    It's a project cycle. Simple. Really simple."
 *
 * So there is ONE record — a TEST — and it has four parts, in the order the day
 * runs:
 *
 *   THE PLAN    what we plan to do · which machine · when · what it passes on
 *   THE DAY     what we actually ran · when it actually happened · what happened
 *   WHAT WE FOUND   the issues, with the photos and video
 *   WHAT'S NEXT     agreed with the OEM, and each one can become the next test
 *
 * And that is the loop. Nothing else exists.
 *
 * WHAT THIS REPLACED. Five kinds of record, an asset × pack grid, materials with
 * supersession and staleness, a conditions dropdown asking which material spec a
 * result was got on, A/B/C grades on everything, and a 28-item library to pick
 * what a machine must prove. Every one of those was a concept the job does not
 * have. If something here needs a fifth concept to explain it, the answer is
 * that it does not belong.
 *
 * THE PLAN IS NOT REWRITTEN AFTER THE DAY. `plannedFor` and `ranOn` are two
 * fields, as are `planned` and `product`, because the day is fluid and the
 * difference between what you meant to do and what you did is usually the story.
 * One field that quietly follows the result around always reports that
 * everything went to plan.
 */
import type { ID, Known, MediaRef } from '../types';
import { readProduct, runsOpen, runsUnderWay, type ProductRun, type RunAgreed, type RunDay } from './run';

/** A file somebody was sent — an OEM report, a spec, a drawing. The bytes ride
 *  the same blob store as a snag photo, so it opens on the floor with no signal. */
export interface DocRef {
  pins?: import('../types').MediaPin[];
  id: ID;
  name: string;
  blobKey: string;
  mime: string;
  bytes?: number;
  savedAt: number;
  /** THE MACHINE'S OWN PICTURE (3 November — Rowland: "the picture of the machines to go in on the lines"): on a machine's `docs`, the
   *  one image that is the machine itself, not a paper somebody sent. Never listed as a document (lib/machinePicture). */
  picture?: boolean;
}

/** ITS FILES IN WORDS — "2 files: GA drawings rev C.pdf, Schematics.pdf" —
 *  for the day, the customer report and the handover report, so "yes, here
 *  they are" reaches paper by name (docs/PANELS.md item 3). '' when none. */
export const filesSaid = (t: { docs?: DocRef[] }): string => {
  const d = t.docs ?? [];
  return d.length ? `${d.length} file${d.length === 1 ? '' : 's'}: ${d.map(x => x.name).join(', ')}` : '';
};

/* ================================= MACHINES ================================ */

export type AssetState = 'awaited' | 'onSite' | 'installed' | 'running';

export const ASSET_STATE_WORD: Record<AssetState, string> = {
  awaited: 'Not here yet', onSite: 'On site', installed: 'Installed', running: 'Running',
};

export const ASSET_STATE_ORDER: AssetState[] = ['awaited', 'onSite', 'installed', 'running'];

/** Where a machine has got to, read off its dates rather than off the word —
 *  the same rule programs already follow in `stateOf`. The four dates ARE the
 *  four states: the day it landed is the day it became "on site", and a machine
 *  with a `runningOn` that still said "installed" would be a record contradicting
 *  itself. A machine with no dates at all keeps whatever it says: one already on
 *  site when the job started never needed a date, and an invented one reads as
 *  a fact. A machine with only a due date is not here yet — that is what "due"
 *  means — which is the one case where a date moves the word BACKWARDS. */
export function assetStateOf(a: Pick<Asset, 'state' | 'dueOn' | 'onSiteOn' | 'installedOn' | 'runningOn'>): AssetState {
  if (a.runningOn) return 'running';
  if (a.installedOn) return 'installed';
  if (a.onSiteOn) return 'onSite';
  if (a.dueOn) return 'awaited';
  return a.state;
}

/** The date that goes with the state it is in — what the machine card prints
 *  beside the word, so "On site" and "since 12 Sep" are read as one fact. */
export function assetStateOn(a: Pick<Asset, 'state' | 'dueOn' | 'onSiteOn' | 'installedOn' | 'runningOn'>): string | undefined {
  switch (assetStateOf(a)) {
    case 'running': return a.runningOn;
    case 'installed': return a.installedOn;
    case 'onSite': return a.onSiteOn;
    case 'awaited': return a.dueOn;
  }
}

/** A machine on the line. It carries no checklist of its own: what it has to
 *  prove is whatever tests name it, which is why the same stages repeat down a
 *  line without anybody being made to set them up twice. */
export interface Asset {
  id: ID;
  /** The job that brought it in — '' when it is on no job: a machine of the
   *  line's own, named in Your factory or on the line's page. */
  projectId: ID;
  /** THE LINE IT STANDS ON — a line of the factory (docs/BLUEPRINT.md,
   *  Stage 2). Read through lib/lineRecords lineOfMachine. */
  workspaceId?: ID;
  name: string;
  oem?: string;
  state: AssetState;
  note?: string;
  docs?: DocRef[];

  /* ---------------- WHEN, not just WHERE IT HAS GOT TO ----------------
   *
   * Rowland: "a date of an asset coming to site, for example — it will happen."
   *
   * A machine was the one record in this app carrying a state and no date,
   * which is exactly why it was the one thing that could not go on the plan.
   * Shaped like a material's `due` and `inOn` for the same reason they are
   * shaped that way: what was promised and what actually happened are two
   * facts, and a system that lets one follow the other around always reports
   * that everything went to plan.
   *
   * All optional. A machine already on site when the job started has no due
   * date and never needed one, and an invented date reads as a fact. */
  /** ISO date it is expected on site. */
  dueOn?: string;
  /** ISO dates it actually reached each state. A machine is the only thing on
   *  the plan drawn as a BAR rather than a point, because arriving and running
   *  are different days and the gap between them is the commissioning. */
  onSiteOn?: string;
  installedOn?: string;
  runningOn?: string;

  /** ONE RECORD OF A MACHINE (lib/machineMerge): a second record of a machine
   *  its line already held, put away into the one kept — its id. Kept, never
   *  deleted, so a merge can be read back and undone. */
  mergedInto?: ID;

  /** WHAT IT IS (8 November, docs/FACTORY-KNOWLEDGE.md F1 — supabase/MACHINE_KNOWLEDGE.sql): its kind in the factory's words
   *  (scale, checkweigher, mixer, case packer — lib/factoryKnowledge KINDS), its model and serial. '' is a value cleared on
   *  this device (sent to the cloud as null), read as not said. */
  kind?: string;
  model?: string;
  serial?: string;
  /** How each of those (and its name, maker) is known — lib/factoryKnowledge howSaid. */
  known?: Known;
  /** A MACHINE REPLACED: the record that replaced it. This one is kept, never deleted, and read as history — its studies,
   *  problems and programs stay on it. */
  replacedBy?: ID;

  sort: number;
  updatedAt: number;
  deletedAt?: number;
}

/* =================================== TESTS ================================= */

/** Planned, and then one of three things once the day has happened. `notRun` is
 *  a real answer — the day came and it did not happen — and is deliberately not
 *  the same as still being planned. */
export type Outcome = 'planned' | 'passed' | 'failed' | 'notRun';

/* A TEST AND A FIX ARE THE SAME RECORD WITH DIFFERENT WORDS.
 *
 * Rowland: "fix — literally what we're fixing, the same thing, same sort of
 * format: what's the problem, who's doing it, what was the end result."
 *
 * He is describing this record. A test asks a question of the machine and
 * writes down the answer; a fix states a problem and writes down what was done
 * about it. Both are planned for a day, belong to a machine, are done with
 * somebody, and end in an outcome — and both carry observations and actions
 * underneath. So this is a SECOND FACE, not a second table: no new mapper, no
 * second migration, and every derived thing in the app — the verdict, the
 * plan, what we are waiting on, the customer report, the card — reads a fix the
 * day it is added, with nothing new written to draw it. */
export const TEST_KINDS = ['test', 'fix', 'install'] as const;
export type TestKind = typeof TEST_KINDS[number];

/* A THIRD FACE: AN INSTALL STEP.
 *
 * Rowland: "an installing section — the ability to understand the issues and
 * stages that are taking place on a day to day basis, telling a story."
 *
 * A machine already went Not here yet → On site → Installed → Running, and the
 * weeks between landing and running — the installation — were one date. An
 * install step is the same record again: planned for a day, on a machine,
 * done by somebody, with what was found doing it and the fixes that came out
 * of it. "Connect air to the case packer, Tuesday, Brillopak fitter — done,
 * regulator missing." So it is a face, not a table, for the reason a fix is. */

/** Which face a record is wearing. Absent is a test — see `Test.kind`. */
export const faceOf = (t: Pick<Test, 'kind'>): TestKind => t.kind ?? 'test';
export const isTestFace = (t: Pick<Test, 'kind'>): boolean => faceOf(t) === 'test';
export const isInstall = (t: Pick<Test, 'kind'>): boolean => t.kind === 'install';

/** The stages most machines go through between landing and running, offered in
 *  one tap on a machine with no install steps yet. They are ordinary steps from
 *  the moment they exist — renamed, dated, deleted — because no two machines
 *  install the same way and a fixed list would be a form nobody fits. */
/* THE GATES A STAGE-GATE JOB GOES THROUGH. Rowland: "these are the gates to
   do install — next gate set up, programs; next commissioning; and after that
   handover." Install, Set up and Hand over are each a list of stages ticked
   off per machine — the same record (an install step, below), told apart by
   `gate`. Commission is the tests. */
export type StepGate = 'install' | 'setup' | 'handover';
export const gateOf = (t: Pick<Test, 'gate'>): StepGate => t.gate ?? 'install';

/** Set up — the machine made ready to run what it will run. Editable per job. */
export const SETUP_STAGES = [
  'Programs loaded',
  'Recipes and settings set',
  'Change parts fitted',
  'HMI and alarms checked',
  'Guards and interlocks on',
] as const;

/** Hand over — what the client takes with the machine. Editable per job. */
export const HANDOVER_STAGES = [
  'Manuals and drawings handed over',
  'Operators and engineers trained',
  'Spares list agreed',
  'Safety sign-off (PUWER)',
  'Client signed off',
] as const;

/** COMMISSION — the tests each machine is proved by, against what was
 *  agreed. Rowland, 6 October: "in commissioning we don't yet have a default
 *  set that you made for the other gates." The app's guess, editable per job
 *  like the other three; each is an ordinary test once it is on a machine.
 *  The programs are proved here too, one test each (lib/programs), and are not
 *  on this list: they are the machine's own. */
export const COMMISSION_TESTS = [
  'Safety functions proven (E-stops, guards, interlocks)',
  'Runs with product at the agreed speed',
  'Packs to spec (seal, weight, code, label)',
  'Rejects and checks proven (metal, weight, vision)',
  'Changeover in the agreed time',
  'Performance run at the agreed rate',
] as const;

export const INSTALL_STAGES = [
  'Positioned and levelled',
  'Mechanically complete',
  'Air and power connected',
  'Electrically complete',
  /* "I/O" is inputs and outputs — every sensor, switch, valve and motor wired
     to the controller, tested one at a time. Said in words first, because
     not everybody on a job speaks controls. */
  'Sensors and controls checked (I/O)',
  'Dry run',
] as const;

export const OUTCOME_WORD: Record<Outcome, string> = {
  planned: 'Planned', passed: 'Passed', failed: 'Didn’t pass', notRun: 'Didn’t run',
};

/** The same four outcomes, said the way a fix says them. "Passed" is a word
 *  about a question; a fix either got done or it did not. */
export const FIX_OUTCOME_WORD: Record<Outcome, string> = {
  planned: 'Planned', passed: 'Fixed', failed: 'Didn’t fix it', notRun: 'Didn’t happen',
};

/** An install step is done, or it hit a problem, or the day came and it did
 *  not happen. */
export const INSTALL_OUTCOME_WORD: Record<Outcome, string> = {
  planned: 'Planned', passed: 'Done', failed: 'Hit a problem', notRun: 'Didn’t happen',
};

const OUTCOME_WORDS: Record<TestKind, Record<Outcome, string>> = {
  test: OUTCOME_WORD, fix: FIX_OUTCOME_WORD, install: INSTALL_OUTCOME_WORD,
};

/* IT HAPPENED, AND NOBODY HAS SAID WHETHER IT PASSED.
 *
 * Rowland ran a test on the floor, dated it, typed what happened — "started at
 * 73%, achieved 90% over a 97 minute run" — and pocketed the phone. The row
 * reached the cloud. On his laptop the test sat under "Next up" reading "Not
 * run yet", with everything he had written hidden behind it, because the
 * outcome was still `planned` and every screen and both PDFs took that one
 * word as the whole truth. His words for it: "it shows on the laptop as next
 * one up with all information missing ... I never get asked."
 *
 * The outcome is a VERDICT. It is not evidence of whether the day happened —
 * the date and the result are. So a record carrying either has run, whatever
 * the verdict says, and one that has run without a verdict is a question the
 * app owes the person, not a plan it should keep filing. It is deliberately
 * not a fifth outcome: nothing is stored, and the moment somebody answers, it
 * reads as passed or didn't like any other. */
export const needsVerdict = (t: Pick<Test, 'outcome' | 'ranOn' | 'result'> & Partial<Pick<Test, 'kind' | 'runs'>>): boolean =>
  /* A STAGE IS JUDGED DONE OR A PROBLEM, nothing in between. Rowland, 5
     October: "leave it indigo until marked done or a problem." What was said
     about a stage part-way through is an account of the work, not a question
     owed — it stays planned (still ahead, or late once its day has gone). A
     test or a fix that ran is still owed its verdict. */
  t.kind !== 'install' && t.outcome === 'planned' && (!!t.ranOn || !!t.result?.trim())
  /* A PERFORMANCE RUN WITH PRODUCTS STILL TO RUN is under way, not owed a
     verdict: its numbers give it when the last product is in (lib/run
     patchRuns), and until then it is booked — or late once its day has gone. */
  && !runsOpen(t);

export const outcomeWord = (t: Pick<Test, 'kind' | 'outcome'> & Partial<Pick<Test, 'ranOn' | 'result' | 'runs'>>): string =>
  needsVerdict({ kind: t.kind, outcome: t.outcome, ranOn: t.ranOn, result: t.result, runs: t.runs })
    ? 'No verdict yet'
    /* A performance run part-way through its products (lib/run). */
    : t.outcome === 'planned' && (t.kind ?? 'test') === 'test' && runsUnderWay(t) ? 'Under way'
    : OUTCOME_WORDS[t.kind ?? 'test'][t.outcome];

/** The question the screen asks when the verdict is owed — in the face's own words. */
export const verdictQuestion = (kind: TestKind): string =>
  kind === 'fix' ? 'Did it fix it?' : kind === 'install' ? 'Is it done?' : 'Did it pass?';

/** What each field is CALLED depends on which face you are looking at. One
 *  record, two vocabularies, and the screens and both documents take the words
 *  from here rather than each deciding for themselves. */
export const WORDS: Record<TestKind, {
  one: string; many: string; expectation: string; happened: string;
  withWhom: string; plan: string; day: string;
  /** What the card prints when the expectation box is empty. */
  noPlan: string;
  /** The heading over what was written down under it. */
  found: string;
  /** The heading over its pictures on the card. */
  pictures: string;
}> = {
  test: {
    one: 'Test', many: 'Tests',
    expectation: 'Passes if — the expectation',
    happened: 'What happened',
    withWhom: 'Done with',
    plan: 'What we planned', day: 'What happened',
    noPlan: 'Nothing agreed in advance', found: 'What we found on the day', pictures: 'Pictures from the day',
  },
  fix: {
    one: 'Fix', many: 'Fixes',
    expectation: 'The problem',
    happened: 'The end result',
    withWhom: 'Who is doing it',
    plan: 'What’s the fix', day: 'What was done',
    noPlan: 'The problem was not written down', found: 'What we found doing it', pictures: 'The problem, and it fixed',
  },
  install: {
    one: 'Install step', many: 'Install steps',
    expectation: 'Done means',
    happened: 'What was done',
    withWhom: 'Who is doing it',
    plan: 'What we are installing', day: 'What was done',
    noPlan: 'Nothing written down for what done means', found: 'What we found doing it', pictures: 'How it was left',
  },
};

/* A STEP'S WORDS BY ITS GATE. An install step, a set-up step and a hand-over
   item are one record (kind 'install'); what the page, the card and the PDF
   call it follows its gate. */
const GATE_WORDS: Record<'setup' | 'handover', (typeof WORDS)['install']> = {
  setup: { ...WORDS.install, one: 'Set-up step', many: 'Set-up steps', plan: 'What we are setting up', found: 'What we found setting it up' },
  handover: { ...WORDS.install, one: 'Hand-over item', many: 'Hand-over items', plan: 'What we are handing over', found: 'What we found handing over', pictures: 'The proof it was handed over' },
};
export const wordsOf = (t: { kind?: TestKind; gate?: Test['gate'] }): (typeof WORDS)['install'] =>
  t.kind === 'install' && t.gate ? GATE_WORDS[t.gate] : WORDS[t.kind ?? 'test'];

export interface Test {
  sources?: ActionSource[];
  id: ID;
  projectId: ID;

  /** WHICH GATE an install-kind step belongs to — Set up or Hand over. Absent
   *  means Install, which is every step written before the other gates
   *  existed. Only install-kind records carry it. */
  gate?: Exclude<StepGate, 'install'>;

  /** WHERE IT IS ON THE LINE — a spot on a frame of the filmed walk (the
   *  Evidence tab). Rowland: "we had a really good system … press on the
   *  picture." A fix pinned here shows as a dot on that frame, and the frame
   *  shows the fix; the customer report prints the frame with the dot. x and y
   *  are percentages of the picture, the same as a pinned snag. */
  pin?: { frameId: ID; x: number; y: number };

  /** Which face. Absent means a test — every row written before fixes existed
   *  is a test, and reading it that way needs no migration of the data. */
  kind?: TestKind;

  /* ---- the plan, written before the day ---- */
  /** What we plan to do. On a fix, what we are fixing. */
  title: string;
  /** Which machine. Absent means the line itself. */
  assetId?: ID;
  /** WHICH PROGRAM IT IS ABOUT, when it is about one.
   *
   *  Rowland: "you can have a setup of a program, a test of a program, then a
   *  fix of a program, or a fix of an asset."
   *
   *  A program was already able to point at the test that proved it; this is
   *  the same link read from the other end, so a fix can say "this is the
   *  Tesco Express program" rather than only saying it in its title. Optional,
   *  and absent is the ordinary case — most work is about a machine or about
   *  the line. */
  programId?: ID;
  /** ISO date it is planned for — the FIRST day when it is a block. */
  plannedFor?: string;
  /** THE LAST DAY OF THE PLANNED WINDOW, when it is not a single day.
   *
   *  Rowland: "sometimes it's a block, it's like a week commencing... we plan
   *  the test from X date to another date."
   *
   *  Absent is the normal case and means one day. The plan already knows how to
   *  draw a window — a machine is a bar because arriving and running are
   *  different days — so a test or a fix with one becomes a bar with nothing
   *  new to draw, on the screen and on the A3 alike. */
  plannedTo?: string;
  /** What it passes on — the expectation, agreed in advance. On a fix, the
   *  problem being fixed. */
  passesIf?: string;
  /** AN OVERLAP SAID TO BE FINE. Starting before the step ahead on its machine
   *  has finished is often the plan — two things done at once, a range with
   *  no set day. Asked once on the dates form; true stops the plan flagging
   *  it (lib/story overlapOf). Rowland, 6 October. */
  overlapOk?: boolean;
  /** Who it is being done with. Usually the OEM; on a fix, whose job it is. */
  withWhom?: string;
  /** The product we plan to run. */
  planned?: string;

  /* ---- the day ---- */
  /** ISO date it actually happened, which is often not the planned one. The
   *  FIRST day when it took more than one. */
  ranOn?: string;
  /** The last day it actually ran. Absent means it was one day. */
  ranTo?: string;
  /** What we actually put down the machine. */
  product?: string;
  /** What happened, in whatever terms that test is measured in. On a fix, the
   *  end result. */
  result?: string;
  outcome: Outcome;

  /* ---- a run at a rate, in numbers (lib/run) ---- */
  /** WHAT THE RUN IS JUDGED ON — the rate, how long, the most rejects —
   *  agreed before the day. Kept by the owner like a written passesIf. */
  runAgreed?: RunAgreed;
  /** WHAT THE DAY DID — minutes run, packs made, rejects, the speed it ran
   *  at, minutes stood. The net rate and reject % are worked out, not kept. */
  run?: RunDay;
  /** THE PRODUCT RUNS — a performance run is many products, each planned
   *  ahead with what it is judged on and measured on the day (lib/run
   *  ProductRun). Absent on a test written before the list: its one run
   *  above reads as the list's first product (lib/run productRuns), and the
   *  first change to the list writes it here whole. */
  runs?: ProductRun[];

  /* ---- what is attached ---- */
  media?: MediaRef[];
  docs?: DocRef[];

  /** The test this was planned from, so a line of them reads as a follow-on. */
  fromTestId?: ID;

  sort: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/* ============================ WHAT HANGS OFF ONE ===========================
 *
 * Two lists under a test and ONE table under them, because a finding and a next
 * step are the same shape — a line of words, somebody's name, a date, and
 * whatever was filmed. Splitting them into two tables would have bought nothing
 * but a second mapper and a second migration.
 */

/* A NOTE FOR THE MEETING is the third kind, and the same shape again: a line
   of words, on a step — or on the whole job, which is a testId of ''. Ticked
   (doneAt) once it has been raised. Rowland: "write in preparation for a
   meeting so I don't forget what I want to talk about … associated to either
   a step or the entire project." Private preparation: no document prints it. */
/* THE PLAN FOR TODAY is the fourth, and the same shape once more: a line the
   morning huddle agreed for one day (`due`), ticked done through it, on the
   whole job or a record (lib/huddle). Unlike a note it is not private: the
   day's story and Today's update say how the plan went. */
export type ItemKind = 'found' | 'next' | 'note' | 'today';

/** A part's status, said on a day with what was seen (TestItem.results).
 *  Baseline achieved is under way; passed is done; failed is a failure. */
/** How a program stands, as the floor says it. Rowland, 8 October: "pass,
 *  fail, baseline achieved"; 12 October: "we need option not tested, and no
 *  program" — said, with commentary, and neither is the program done. */
export type PartResultIs = 'baseline' | 'passed' | 'failed' | 'notTested' | 'noProgram';
export interface PartResult {
  is: PartResultIs;
  /** ISO day it was said. */
  on: string;
  /** What was seen — "Running 32 ppm at baseline settings, film tracking to tune". */
  note?: string;
  at: number;
}

/** One way round a critical problem (TestItem.ways). `agreed` marks the one
 *  the job is going with; several can be written and none agreed yet. */
export interface WayRound { id: ID; what: string; agreed?: boolean }

/** The testId a note about the whole project carries. */
export const WHOLE_JOB = '';

export interface TestItem {
  id: ID;
  projectId: ID;
  testId: ID;
  kind: ItemKind;
  /** What we found, or what we agreed to do. */
  what: string;
  note?: string;
  /** Whose it is. */
  owner?: string;
  /** ISO date it is wanted by. On a meeting note, the day to be reminded. */
  due?: string;
  /** A note's reminder is also drawn on the plan (the Gantt), in its own
   *  colour. Absent / false: a reminder only. */
  onPlan?: boolean;
  /** WHY A STAGE MOVED. On something found, when it was written because the
   *  step's finish was pushed later: the finish it moved from and to. Its
   *  words are the reason; its media, the film and the pictures. */
  movedFrom?: string;
  movedTo?: string;
  /** HOURS LOST. On a problem, what it cost in hours, when that is what was
   *  known. A stage's hours add up; a full working day of them pushes the
   *  finish, kept as a move on the problem that tipped it (lib/hoursLost). */
  hoursLost?: number;
  /** CRITICAL — a problem that puts the agreed date or the business at risk
   *  (lib/critical). Rowland, 6 October: "the ability to say that this is
   *  critical, and to write more narrative behind it — potential solutions,
   *  what it means for the business." It leads every screen and the report. */
  critical?: boolean;
  /** What it means for the business, in words — "the line cannot go back to
   *  production on the agreed day". */
  impact?: string;
  /** The ways round it, and the one agreed — "a belt to bypass the robot". */
  ways?: WayRound[];
  /** HIGH RISK — it has not happened yet; watch it (lib/critical). Rowland,
   *  7 October: "I have critical, and I need like a high risk." Amber where
   *  critical is red. Critical wins when both are set. */
  risk?: boolean;
  /** THE HOURS IT COULD COST — an estimate, never counted as lost ("I have
   *  100 hours lost, but it's a possible assumption — it's not reality").
   *  `hoursLost` stays what it did cost. */
  couldLose?: number;
  /** Closed, or done. Absent means open. */
  doneAt?: number;
  /** HOW A PART STANDS, IN WORDS — each time it is said, newest last
   *  (supabase/PART_STATUS.sql; lib/noted partState). Rowland, 8 October:
   *  "show status of program, not just problem — pass, fail, baseline
   *  achieved ... I need status with commentary." Only on a part ('next'). */
  results?: PartResult[];
  media?: MediaRef[];
  /** Where it is on the line — a spot on a frame of the filmed walk, the same
   *  as a fix's pin. An install problem or a test finding can be pointed at. */
  pin?: Test['pin'];
  /** For a next step that became the next test. */
  becameTestId?: ID;

  /* ---- an observation, and the action somebody decided to take out of it ----
   *
   * A finding is written down live, on the floor, while the trial is running.
   * Most of them are not actions and were never meant to be: they are what you
   * saw. Deciding one IS an action is a separate act, done later, by a person —
   * and it makes a next step, which is the row that carries an owner and a date
   * and gets chased.
   *
   * Both ends of the link are stored so either row reads on its own. */
  /** On an observation: the next step it was turned into. */
  becameItemId?: ID;
  /** On a next step: the observation it came out of. */
  fromItemId?: ID;
  sort: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/* ================================== derived ================================
 *
 * Everything on every screen is read off the records above. There is no status
 * field anywhere in this model to disagree with them.
 */

export const live = <T extends { deletedAt?: number }>(rows: T[]): T[] => rows.filter(r => !r.deletedAt);

export const isOpen = (i: TestItem): boolean => i.doneAt == null;

/* ===================== AN OBSERVATION, AND WHAT YOU DECIDE ==================
 *
 * "What we found on the day" is not a list of actions. It is what somebody
 * wrote down while the line was running, and most of it is not an action and
 * was never meant to be. Reading it as one — "5 open of 5" — tells the room
 * that five things are going wrong when what actually happened is that five
 * things were noticed.
 *
 * So an observation has three standings, and two of them are decisions a
 * person makes afterwards:
 *
 *   NEW       written down. Nobody has decided anything about it yet.
 *   ACTIONED  somebody decided it needs doing, so it became a next step —
 *             the row that carries an owner and a date and gets chased.
 *   NOTED     somebody decided it needs nothing. Seen, and let go.
 *
 * ACTIONED is derived from the next step still being there rather than from a
 * flag, so deleting the action puts the observation back among the undecided
 * instead of leaving a claim behind that nothing supports. */

export type Standing2 = 'new' | 'actioned' | 'noted';

/** The next step an observation became, if it still exists. */
export const actionOf = (obs: TestItem, items: TestItem[]): TestItem | undefined =>
  obs.becameItemId ? live(items).find(i => i.id === obs.becameItemId) : undefined;

/** WHAT SOMEBODY DECIDED ABOUT AN OBSERVATION.
 *
 *  `becameTestId` is checked FIRST and is the usual answer now: an observation
 *  you decide is a fix becomes its own record, and this only followed the old
 *  line-under-a-test link — so a finding you had already dealt with went on
 *  being counted under "observations to decide on", on the screen and in the
 *  customer report. `actionOf` stays for any device that has not yet converted
 *  its lines; see db/testing's actionsBecomeFixes. */
export const standingOfItem = (obs: TestItem, items: TestItem[]): Standing2 =>
  obs.becameTestId || actionOf(obs, items) ? 'actioned' : obs.doneAt != null ? 'noted' : 'new';

export interface FoundTally {
  /** Everything written down. */
  written: number;
  actioned: number;
  noted: number;
  /** Written down, and nobody has said yet whether it needs doing. */
  undecided: number;
}

export function foundTally(found: TestItem[], items: TestItem[]): FoundTally {
  const rows = live(found);
  let actioned = 0, noted = 0;
  for (const r of rows) {
    const st = standingOfItem(r, items);
    if (st === 'actioned') actioned++;
    else if (st === 'noted') noted++;
  }
  return { written: rows.length, actioned, noted, undecided: rows.length - actioned - noted };
}

/** WHAT THE TALLY SAYS, IN WORDS, IN ONE PLACE.
 *
 *  This sentence was written out five times — the test screen, the card
 *  screen, the customer report screen, and both PDFs — and all five said
 *  "N actioned", which is the noun Rowland had already taken out of the app.
 *  One copy, so the screen and the document cannot say it differently, which is
 *  the point of the rule about designing the two halves together. */
/* AN OBSERVATION IS A NOTE. It used to carry a decision — a fix, not a
   problem, or "to decide" — made by ticking it on the test. Rowland: "me
   putting in what did we find and then sending it tick to fix is the messy
   part." A fix is made on the Fixes screen against its test, so there is no
   decision left on the observation, and a count of undecided ones would be a
   count nobody could ever bring down. */
export const foundWords = (t: Pick<FoundTally, 'written'>): string =>
  t.written === 0 ? 'nothing written down' : `${t.written} written down`;

/** Has the day happened yet. */
export const hasRun = (t: Test): boolean => t.outcome !== 'planned' || needsVerdict(t);

/** OFF THE LIST, OR STILL ON IT — and it is not the same question as whether
 *  the day happened.
 *
 *  Rowland: "if I change the status from fixed to not fixed, because that's
 *  what happens, it still falls under done."
 *
 *  For a TEST, any outcome settles it: a test that ran and failed still told
 *  you something, and what you do about it is a NEW record. `notRun` is the
 *  same — a recorded answer, deliberately not the same as still being planned.
 *
 *  For a FIX, the work is the point. "Didn't fix it" means the problem is still
 *  there and somebody is still going to have to deal with it, so it stays on
 *  the list until it is actually fixed. Using "has the day happened" for both
 *  put a fix that had failed under Done, which is the opposite of true.
 *
 *  This decides both lists, the verdict's count, the row in what we are waiting
 *  on and whether something can be late — so it is asked in one place. */
/** THE TESTS AS THEY STAND NOW — the latest attempt of each, not every attempt
 *  ever made. A test that failed and was run again is history: the re-test
 *  says where it is. Counting every attempt kept a gate, a header and a
 *  report line red for good after the re-test passed, with nothing the user
 *  could press to clear it. The attempts themselves are still all listed. */
export const latestAttempts = (all: Test[]): Test[] => {
  const tests = all.filter(t => !t.deletedAt && (t.kind ?? 'test') === 'test');
  const followedOn = new Set(tests.filter(t => t.fromTestId).map(t => t.fromTestId as string));
  const byId = new Map(tests.map(t => [t.id, t]));
  /* A PROGRAM'S PASS STANDS (lib/programJourney; Rowland, 14 October:
     "successful at, say, 50 packs per minute. Great. Now let's do a retest at
     55 ... There is no real pass and fail ultimate. It's just the status of
     what was done"). A program's test that did not pass, or did not run,
     after an earlier attempt of it passed does not take the pass away: the
     pass is where it stands, the later attempt is a step in its journey. */
  const standing = (t: Test): Test => {
    if (!t.programId || (t.outcome !== 'failed' && t.outcome !== 'notRun')) return t;
    for (let cur = t.fromTestId ? byId.get(t.fromTestId) : undefined, guard = 0; cur && guard < 100; cur = cur.fromTestId ? byId.get(cur.fromTestId) : undefined, guard++) {
      if (cur.outcome === 'passed') return cur;
    }
    return t;
  };
  return tests.filter(t => !followedOn.has(t.id)).map(standing);
};

/** A record's words, with its machine in front ONLY where two records would
 *  otherwise read the same.
 *
 *  Install and set-up steps are written once per machine from the same stage
 *  list, so a job with three machines owes "Dry run" three times — three rows
 *  saying the same words that differ only by something the row did not print.
 *  With the machine in front ("Pick and place — Dry run", as the day report
 *  already says it) they are three different things to do. A title nothing
 *  else shares is left exactly as it was written: prefixing every row with its
 *  machine would bury the words people actually look for. */
export const titleOnMachine = (
  t: Pick<Test, 'id' | 'title' | 'assetId'>,
  all: Pick<Test, 'id' | 'title' | 'assetId' | 'deletedAt'>[],
  assets: Pick<Asset, 'id' | 'name' | 'deletedAt'>[],
): string => {
  const m = t.assetId ? assets.find(a => a.id === t.assetId && !a.deletedAt) : undefined;
  if (!m) return t.title;
  const key = t.title.trim().toLowerCase();
  const shared = all.some(o => !o.deletedAt && o.id !== t.id && o.assetId !== t.assetId && o.title.trim().toLowerCase() === key);
  return shared ? `${m.name} — ${t.title}` : t.title;
};

export const isSettled = (t: Test): boolean =>
  /* An install step is off the list when it is DONE, like a fix — one that
     hit a problem is still a step the machine has not got past. */
  t.kind === 'fix' || t.kind === 'install' ? t.outcome === 'passed' : hasRun(t);

/* The reader's OWN day. toISOString() is UTC: at half past midnight in
   Manchester all summer it still says yesterday, so a verdict tapped on the
   night shift was stamped with the day before, and a test planned for today
   was not yet late while the film due today already was. One definition,
   from weeks.ts, for every list on the dashboard. */
import { todayISO } from './weeks';

/** Planned for a date that has been and gone, and still not run. */
/** The last day of the planned window, which on a single-day plan IS the
 *  planned day. Everything that asks "has the day gone" asks this. */
export const plannedEnd = (t: Test): string | undefined => t.plannedTo ?? t.plannedFor;

/** The last day it actually ran. */
export const ranEnd = (t: Test): string | undefined => t.ranTo ?? t.ranOn;

/** LATE IS THE END OF THE WINDOW, NOT THE START. A test booked for the 5th to
 *  the 9th is not late on the 6th — it is in progress, which is the whole point
 *  of being able to book a block. This one line decides the verdict's late
 *  count, the row in what-we-are-waiting-on and the colour on the plan, so it
 *  is the only place the question is asked. */
/** `today` is for a caller that already knows the day it is judging by — the
 *  standing sentence, whose every other rule reads its own `today`. Left to
 *  the clock, this one rule disagreed with the rest once the dates passed. */
export const isOverdue = (t: Test, today = todayISO()): boolean => {
  const end = plannedEnd(t);
  /* "The day came and it did not happen" is settled as a day and still late
     as a debt: the client is owed that demonstration until it is rebooked.
     Page 1 of the report said Ilapak was late for it while page 2 said
     nothing was — two rules for one word on one document. */
  return (t.outcome === 'notRun' || !isSettled(t)) && !!end && end < today;
};

/** Newest first for what has happened; soonest first for what has not. A list
 *  of past tests reads backwards from today, and a list of planned ones reads
 *  forwards — the same order in both would put the thing you are about to do at
 *  the bottom of the screen. */
export const byWhenRun = (a: Test, b: Test): number =>
  (b.ranOn ?? b.plannedFor ?? '').localeCompare(a.ranOn ?? a.plannedFor ?? '') || b.sort - a.sort;

export const byWhenPlanned = (a: Test, b: Test): number =>
  (a.plannedFor ?? '9999').localeCompare(b.plannedFor ?? '9999') || a.sort - b.sort;

export interface Standing {
  /** Planned and not yet run, soonest first. */
  upcoming: Test[];
  /** Run, newest first. */
  done: Test[];
  /** Everything written down on every trial. Observations, not actions. */
  observations: TestItem[];
  /** The ones nobody has yet said needs doing or needs nothing. */
  undecided: TestItem[];
  /** Everything agreed and still outstanding. */
  openNext: TestItem[];
  ran: number;
  total: number;
  passed: number;
  /** One paragraph, in plain words. The same sentence everywhere. */
  sentence: string;
}

const plural = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;

export function standing(tests: Test[], items: TestItem[]): Standing {
  const ts = live(tests);
  const its = live(items);
  const ids = new Set(ts.map(t => t.id));
  // An item whose test was deleted is not counted against anybody.
  const mine = its.filter(i => ids.has(i.testId));

  const upcoming = ts.filter(t => !isSettled(t)).sort(byWhenPlanned);
  const done = ts.filter(isSettled).sort(byWhenRun);
  const observations = mine.filter(i => i.kind === 'found');
  const undecided = observations.filter(i => standingOfItem(i, mine) === 'new');
  const openNext = mine.filter(i => i.kind === 'next' && isOpen(i));

  return {
    upcoming,
    done,
    observations,
    undecided,
    openNext,
    ran: done.length,
    total: ts.length,
    passed: done.filter(t => t.outcome === 'passed').length,
    /* Neither observations nor next-step lines are outstanding work any more:
       an observation is a note, and the work is a fix on the Fixes screen. */
    sentence: sentenceFor(ts, done.length, 0, 0),
  };
}

/** What somebody would say out loud if you asked where the job is.
 *
 *  Written as a sentence rather than a row of tiles: a tile says "4" and a
 *  sentence says "4 issues are still open", and only one of those can be read
 *  out in a meeting. */
function sentenceFor(tests: Test[], ran: number, found: number, next: number): string {
  if (!tests.length) return 'Nothing planned yet. Plan the first test.';

  const bits: string[] = [];
  /* An observation nobody has decided on is not "in the way" — it is waiting on
     somebody to say whether it matters. That is a different sentence, and
     saying it the old way reported five problems where five things had merely
     been noticed. */
  if (next) bits.push(`${plural(next, 'next step')} outstanding`);
  if (found) bits.push(`${plural(found, 'observation')} to decide on`);

  const tally = ran ? `${ran} of ${tests.length} tests have run.` : `${plural(tests.length, 'test')} planned, none run yet.`;
  // "Nothing outstanding" before anything has run is technically true and says
  // nothing; the tally alone is the honest sentence there.
  if (!bits.length) return ran ? `Nothing outstanding. ${tally}` : tally;

  /* Stated, not dramatised. "In the way" was fair of an open issue and is not
     fair of an observation somebody has yet to look at. */
  const list = bits.length === 1 ? bits[0] : bits.join(', and ');
  return `${list[0].toUpperCase()}${list.slice(1)}. ${tally}`;
}

/** What one test stands at, in its own terms: the result when there is one, the
 *  expectation when there is not. */
export function standsAt(t: Test): string {
  if (t.outcome === 'planned') return t.passesIf?.trim() ? `Passes if: ${t.passesIf}` : 'Planned';
  if (t.outcome === 'notRun') return t.result?.trim() || 'The day came and it did not happen';
  return t.result?.trim() || outcomeWord(t);
}

/** The findings and next steps belonging to one test, in their own order. */
export const itemsOf = (items: TestItem[], testId: ID, kind: ItemKind): TestItem[] =>
  live(items).filter(i => i.testId === testId && i.kind === kind).sort((a, b) => a.sort - b.sort);

/** A new test planned from an old one, carrying forward what would otherwise be
 *  retyped: the machine, the product, and who it is with. THE LOOP, in one
 *  function — it is the only thing in the app that creates work from work. */
/** THE TEST A RECORD BELONGS TO: itself when it is a test (or an install
 *  step), otherwise the
 *  nearest test up its `fromTestId` chain. Old data has fixes hanging off
 *  fixes, and tests planned "from" a fix — made by a button that should never
 *  have been on a fix page. Rather than rewrite those links behind anybody's
 *  back, every reader resolves them to the test they are really about. */
export function rootTestOf(t: Test | undefined, all: Test[]): Test | undefined {
  const seen = new Set<string>();
  let cur = t;
  while (cur && !seen.has(cur.id)) {
    /* An install step is something a fix can be for, the way a test is. */
    if ((cur.kind ?? 'test') !== 'fix') return cur;
    seen.add(cur.id);
    const parent = cur.fromTestId;
    cur = parent ? all.find(x => x.id === parent && !x.deletedAt) : undefined;
  }
  return undefined;
}

/** The test a FIX is for — the nearest test above it, never the fix itself. */
export const testOfFix = (fix: Test, all: Test[]): Test | undefined => {
  const parent = fix.fromTestId ? all.find(x => x.id === fix.fromTestId && !x.deletedAt) : undefined;
  return rootTestOf(parent, all);
};

export function nextFrom(t: Test, mkId: () => string, at: number, title?: string,
  kind: TestKind = 'test', problem?: string): Test {
  const fix = kind === 'fix';
  return {
    id: mkId(),
    projectId: t.projectId,
    kind,
    /* A next step becoming a test keeps its OWN words — it is that work, not a
       re-run of the test that found it. Only a plain re-test is named one. */
    /* a re-test of a re-test is still "— re-test", never "— re-test — re-test"
       (the stage-gate walk, 16 October); its place in the chain is its "Follows" */
    title: title?.trim() || (fix ? t.title : / — re-test$/.test(t.title.trim()) ? t.title.trim() : `${t.title} — re-test`),
    assetId: t.assetId,
    /* The program it proves goes with it: a re-test of "Prove program P-121"
       is still proving P-121, and its pass is what proves it (lib/programs). */
    ...(t.programId ? { programId: t.programId } : {}),
    /* A FIX INHERITS THE PROBLEM, A TEST INHERITS THE EXPECTATION. Both live in
       `passesIf` because they are the same field wearing two names — what this
       record is measured against — but carrying a test's pass criterion onto a
       fix would state an expectation nobody agreed. What a fix wants is the
       observation that caused it, which is what `problem` carries in. */
    planned: fix ? undefined : (t.product ?? t.planned),
    passesIf: fix ? problem?.trim() || undefined : t.passesIf,
    /* A re-run of a performance run is judged on the same agreed numbers
       (lib/run); its own day starts empty. With many products, the ones that
       did not pass (or never ran) are what is run again — every one when the
       verdict was given against the numbers. */
    ...(!fix && t.runAgreed && !t.runs ? { runAgreed: { ...t.runAgreed } } : {}),
    ...(!fix && t.runs?.length ? { runs: rerunOf(t.runs).map(p => ({ id: mkId(), product: p.product, ...(p.program ? { program: p.program } : {}), ...(p.agreed ? { agreed: { ...p.agreed } } : {}) })) } : {}),
    withWhom: t.withWhom,
    fromTestId: t.id,
    outcome: 'planned',
    sort: t.sort + 1,
    createdAt: at,
    updatedAt: at,
  };
}

/** The products a re-test runs again: each product's latest row that did
 *  not pass — or every product when all of them did (the verdict was given
 *  against the numbers, so the whole run is what is asked again). */
function rerunOf(runs: ProductRun[]): ProductRun[] {
  const key = (p: ProductRun) => p.product.trim().toLowerCase() || p.id;
  const latest = runs.filter((p, i) => !runs.slice(i + 1).some(q => key(q) === key(p)));
  const notMet = latest.filter(p => readProduct(p).state !== 'met');
  return notMet.length ? notMet : latest;
}

/** Whole days between two ISO dates, positive when `b` is later. */
export function daysBetween(a?: string, b?: string): number | undefined {
  if (!a || !b) return undefined;
  const x = Date.parse(a), y = Date.parse(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  return Math.round((y - x) / 86_400_000);
}

/** Weeks from today to an ISO date. Negative is gone. */
export function weeksTo(iso?: string, today = new Date()): number | undefined {
  const d = daysBetween(todayISO(today), iso);
  return d === undefined ? undefined : Math.round(d / 7);
}
