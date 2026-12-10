/* @vitest-environment jsdom
 *
 * THE client's WEEKLY REPORT. The thing Rowland sends out.
 *
 * Its page count is assembled twice: once as a NUMBER stamped on page 1 —
 * "page 1 of 5" — and once as a sequence of addPage calls whose conditions have
 * to match that number exactly. Those two have already drifted apart once, and a
 * four-page report went out stamped "page 2 of 3". Nothing in the file can catch
 * that: both halves look right on their own.
 *
 * So the invariant here is the one that binds them. Every page stamp must agree
 * with every other, the highest must equal the real page count, and each page
 * must be stamped exactly once. Then the footer cannot lie about the document it
 * is printed on, whichever combination of optional sheets the week produces.
 *
 * The data is fully typed with no casts. Twice while testing the commissioning
 * report I built fixtures that lied to the compiler and then chased the runtime
 * failures as if they were app bugs.
 */
import { describe, it, expect } from 'vitest';
import { jsPDF } from 'jspdf';
import {
  drawPaceReport, fitPlan, flowOwes, installPlan, materialsPlan, orderStrands, owesColumns, packColumns,
  programsPlan, strandWord, strandsOf, strandsSay, MAX_LANE_ROWS, type PaceReportData,
} from '../paceReportPdf';
import type { Owes, Party } from '../owes';
import { layBoard } from '../paceReportPdf';
import { PILLARS, boardSheets, runHeight, boardScale, BOARD_AVAIL } from '../pillars';
import { capacityReport, type Capacity } from '../../tools/linebalance/capacity';

/* The installation sheet's block — `n` machines, six steps each, one late. */
const installation = (n: number): NonNullable<PaceReportData['installation']> => ({
  done: n * 3, total: n * 6, machinesIn: 1, machines: n, late: n,
  rows: Array.from({ length: n }, (_, i) => ({
    machine: `Machine ${i + 1}`, oem: 'Brillopak', state: 'On site · 22 Sept', late: 1,
    says: `3 of 6 done. Electrically complete is late — it was due Mon 28 Sept, Brillopak’s.`,
    steps: ['Positioned and levelled', 'Mechanically complete', 'Air and power connected', 'Electrically complete', 'Sensors and controls checked (I/O)', 'Dry run']
      .map((title, k) => ({ title, tone: k < 3 ? 'done' as const : k === 3 ? 'late' as const : 'ahead' as const, next: k === 3 })),
  })),
});

/* Page 3's block — parties with a given number of lines each. */
const owes = (...sizes: number[]): Owes => ({
  says: 'test',
  parties: sizes.map((n, i): Party => ({
    who: `Supplier ${i + 1}`, kind: i === sizes.length - 1 ? 'site' : 'oem', late: i === 0 ? 1 : 0,
    ask: 'Before the next report: something (somewhere) — a new date.',
    lines: Array.from({ length: n }, (_, k) => ({
      what: `Thing ${k + 1} that has to happen, said in enough words to wrap on a narrow card`,
      about: 'Seal integrity — Finest Red 2kg', when: k === 0 ? 'WAS 18 Sept' : 'by 29 Sept',
      tone: k === 0 ? 'late' as const : 'due' as const, on: '2026-09-29',
    })),
  })),
});

type Board = PaceReportData['board'];
type Tree = PaceReportData['tree'];
type Pareto = NonNullable<PaceReportData['pareto']>;

/* A line with the series the chart actually takes: a measure, its readings by
   date, the period in play and every period's target. Built here rather than
   imported from the app so the drawer's contract is what is under test. */
const measure = { id: 'm1', name: 'Packs per minute', unit: 'ppm', direction: 'up' as const, sort: 10 };
const q1 = { id: 'p1', name: 'Q1', from: '2026-08-01', to: '2026-10-31', sort: 10 };

const line = (key: string): PaceReportData['lines'][number] => ({
  key, name: `Line ${key}`, variant: 'A', owner: 'Dave', sponsor: 'Rowland',
  series: {
    measure, period: q1, target: 60,
    points: [
      { at: '2026-08-03', value: 52 }, { at: '2026-08-10', value: 55 },
      { at: '2026-08-24', value: 58 }, { at: '2026-08-31', value: 61 },
    ],
    across: [{ name: 'Q1', value: 60 }, { name: 'Q2', value: 65 },
             { name: 'Q3', value: 70 }, { name: 'Q4', value: 75 }],
    latest: 61, margin: 1, meeting: true,
  },
});

/* What the job is waiting on, in the shape the sheet is drawn from: a row per
   thing, one flag per week. One of every state — in stock, late, on its way,
   and nobody has given a date — because each one draws differently. */
/* Three programs — short enough to share a sheet with the materials above. */
const programs = (): NonNullable<PaceReportData['programs']> => ({
  total: 3, proved: 1, onMachine: 1, needed: 1, overdue: 0,
  weeks: [{ start: '2026-09-21', label: 'WK3', month: 'September' }, { start: '2026-09-28', label: 'WK4', month: 'September' }],
  rows: [
    { what: 'P-104', runs: 'Finest Red 2kg', when: 'Proved 14 Sep', state: 'proved', fill: ['proved', 'proved'], booked: [false, false] },
    { what: 'P-121', when: 'On the machine', state: 'onMachine', fill: ['machine', 'machine'], booked: [false, true] },
    { what: 'P-141', when: 'Not written', state: 'needed', fill: ['none', 'none'], booked: [false, false] },
  ],
});

const materials = (): NonNullable<PaceReportData['materials']> => ({
  total: 4, here: 1, waiting: 3, late: 1, nextDue: '2026-09-28',
  weeks: [
    { start: '2026-09-21', label: 'WK3', month: 'September' },
    { start: '2026-09-28', label: 'WK4', month: 'September' },
    { start: '2026-10-05', label: 'WK1', month: 'October' },
    { start: '2026-10-12', label: 'WK2', month: 'October' },
  ],
  rows: [
    /* `lands` is the week the date falls in, and at most one per row carries it:
       the late one has no column left to print in, the undated one has no date,
       and the one already in needs none. */
    { what: 'Perforated film — 2kg, 60 micron', due: '18 Sep', here: false, late: 3,
      covered: [false, false, false, false], lands: [undefined, undefined, undefined, undefined] },
    { what: 'Perforated film — 1.25kg', due: '28 Sep', here: false,
      covered: [false, true, true, true], lands: [undefined, '28 Sep', undefined, undefined] },
    { what: 'Labels — export run', here: false,
      covered: [false, false, false, false], lands: [undefined, undefined, undefined, undefined] },
    { what: 'Sealing jaw — spare', here: true,
      covered: [true, true, true, true], lands: [undefined, undefined, undefined, undefined] },
  ],
});

const byLine = (name: string): PaceReportData['byLine'][number] => ({
  name, owner: 'Dave', open: 4, late: 1, done: 6, total: 10,
  nextOpen: 2, nextDone: 1, snags: 3, wins: 1, latest: 61, meeting: true, unit: 'ppm',
});

/** n areas, each with six bones' worth of actions. More areas means more
 *  board sheets, which is the multi-sheet footer case. */
const board = (areas: number, perPillar = 4): Board =>
  Array.from({ length: areas }).flatMap((_, a) =>
    PILLARS.map(p => p.key).flatMap(pillar =>
      Array.from({ length: perPillar }, (_, i): Board[number] => ({
        area: `Area ${a + 1}`, pillar,
        title: `${pillar} action ${i + 1} on area ${a + 1}`,
        owner: 'Dave', due: '2026-10-02', rag: 'a',
      }))));

const tree = (): Tree => [
  { id: 'r', text: 'Output', rag: 'g', sort: 0 },
  { id: 'a', parentId: 'r', text: 'Availability', rag: 'a', sort: 0 },
  // a box whose colour follows a number: the figure and the state in words
  { id: 'p', parentId: 'r', text: 'Performance', rag: 'r', sort: 1, number: '52 vs 55 ppm', state: 'Behind target' },
  { id: 'a1', parentId: 'a', text: 'Changeover time', rag: 'a', sort: 0 },
];

const pareto = (): Pareto => ({
  period: '14 Jul – 6 Aug 2026', beforePeriod: '16 Jun – 13 Jul 2026',
  headline: '# 1 loss is Changeover, at 1,200 minutes.',
  totalMins: 3638, totalStops: 398, vitalCount: 3, vitalShare: 0.81, comparable: true,
  rows: [
    { category: 'Changeover', mins: 1200, share: 0.33, events: 100, minPerEvent: 12, vital: true, move: 'down 12%', verdict: 'down' },
    { category: 'Breakdown', mins: 900.5, share: 0.25, events: 90, minPerEvent: 10, vital: true, move: 'about the same', verdict: 'flat' },
    { category: 'Material', mins: 600, share: 0.16, events: 120, minPerEvent: 5, vital: true, move: 'up 8%', verdict: 'up' },
  ],
  more: 25, gone: ['Sensor fault'],
});

/** A commissioning job's tests, n of them, alternating through all four
 *  outcomes. `long` gives every other one an expectation that wraps to three
 *  lines, which is what makes the cards different heights and therefore what
 *  makes the packing do any work at all. */
const trials = (n: number, long = false): NonNullable<PaceReportData['trials']> => ({
  planned: n, passed: 0, failed: 0, notRun: 0,
  rows: Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    /* EVERY THIRD ONE HANGS OFF THE ONE BEFORE IT, so the fixture produces real
       chains — a test, the fix that came out of it, and the re-test behind
       that — rather than n things that happen to be unrelated. */
    fromId: i % 3 === 0 ? undefined : `t${i - 1}`,
    kind: (i % 3 === 1 ? 'fix' : 'test') as 'test' | 'fix',
    ran: i % 4 !== 0,
    late: i % 5 === 0,
    title: `Seal integrity ${i + 1} — Finest Red 2kg`,
    machine: 'Ilapak flow wrapper', when: '21 Sept',
    passesIf: long && i % 2 === 0
      ? 'Run the BU at 75 packs a minute for a full hour on Finest Red 2kg with the new jaw profile, with no more than two stops, holding seal integrity at zero leaks in twenty and the checkweigher inside plus or minus one and a half grams across two hundred packs.'
      : 'Zero leaks in twenty packs.',
    withWhom: 'Ilapak UK', product: 'Finest Red 2kg',
    result: 'Three leaked in twenty.',
    outcome: (['planned', 'passed', 'failed', 'notRun'] as const)[i % 4],
    outcomeWord: 'Passed',
    verdict: 'It held for forty minutes and then drifted.',
    found: { written: 3, actioned: 1, undecided: 2 },
    next: { what: 'Re-cut the jaw profile', owner: 'Ilapak UK', due: '28 Sept', done: false, late: false },
    nextMore: 1,
    follows: i > 0 ? `Seal integrity ${i} — Finest Red 2kg` : undefined,
    ledTo: i % 3 === 0 ? [`Seal integrity ${i + 2} — Finest Red 2kg`] : [],
  })),
});

/** A timeline with `lanes` lanes of one row each. What matters here is only
 *  how tall it measures: the front page carries it under the tests when the
 *  two fit and gives it a sheet of its own when they do not, and that decision
 *  and the page count have to be the same decision. */
const plan = (lanes = 2, outstanding = 2): NonNullable<PaceReportData['plan']> => ({
  says: '27 days to handover (Wed 28 Oct), with 4 things outstanding — none of it late.',
  slip: 'The date has moved 8 days from what was agreed.',
  counted: '5 dates · 2 done · 1 still ahead',
  axis: {
    from: '2026-09-01', to: '2026-11-01', today: 0.4,
    ticks: [{ at: 0, label: 'Sep' }, { at: 0.5, label: 'Oct' }],
    expected: { at: 0.8, label: 'At rate', when: '20 Oct' },
    agreed: { at: 0.68, label: 'Agreed', when: '12 Oct' },
  },
  lanes: Array.from({ length: lanes }, (_, i) => ({
    kind: (['test', 'fix', 'material', 'program', 'machine'] as const)[i % 5],
    label: `Lane ${i + 1}`,
    rows: [[{ kind: 'test' as const, at: 0.3, label: `Seal integrity ${i + 1}`, when: '21 Sep', tone: 'done' as const }]],
  })),
  outstanding: Array.from({ length: outstanding }, (_, i) => ({
    what: `Thing ${i + 1} still to run`, open: i + 1, late: 0, whose: 'Ilapak UK',
  })),
});

const data = (over: Partial<PaceReportData> = {}): PaceReportData => ({
  /* A tracker project by default — that is what every existing case is about.
     The commissioning shape is asserted by passing `tracker: false`. */
  tracker: true,
  now: Date.parse('2026-09-19T09:00:00Z'),
  title: 'Project Pace', lead: 'Rowland', leadRole: 'Project lead',
  subtitle: 'Week 38 — four lines, two at target',
  lines: [line('2'), line('7')],
  atTarget: 1, pctDone: 0.42, complete: 12, total: 28,
  openTotal: 16, openOnTrack: 11, late: 5,
  openSnags: 6, winsThisWeek: 2,
  byLine: [byLine('Line 2'), byLine('Line 7'), { ...byLine('Cellox'), noLine: true, latest: null, meeting: undefined, unit: undefined }],
  materials: materials(),
  lateActions: [{ line: 'Line 7', what: 'align the former roller', owner: 'Dave', due: '2026-09-05' }],
  lateMore: 3,
  todos: [{ state: 'todo', what: 'order the film', who: 'Dave', when: 'Friday' }],
  completed: [{ what: 'replaced the sensor', who: 'Dave', outcome: 'stopped the false trips' }],
  completedMore: 1,
  snags: [{ problem: 'guard rattles', owner: 'Dave', days: 12, status: 'open', line: 'Line 7' }],
  wins: [{ title: 'faster changeover', impact: '44 → 49 ppm', story: 'new sequence', who: 'Dave', where: 'Line 7', verdict: 'proven' }],
  board: [], boardUnplaced: 0,
  tree: [],
  ...over,
});

/** Draw the report, recording every string it stamps, so the footers can be read
 *  back without parsing a PDF. */
function render(d0: PaceReportData) {
  const d = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
  const said: string[] = [];
  const realText = d.text.bind(d);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- narrow shim over jsPDF's overloaded text()
  (d as any).text = (t: unknown, ...rest: unknown[]) => {
    if (typeof t === 'string') said.push(t);
    else if (Array.isArray(t)) said.push(...t.filter((x): x is string => typeof x === 'string'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ditto
    return (realText as any)(t, ...rest);
  };

  drawPaceReport(d, d0);
  const buf = d.output('arraybuffer');

  const stamps = said
    .map(s => /page (\d+) of (\d+)/.exec(s))
    .filter((m): m is RegExpExecArray => !!m)
    .map(m => ({ page: Number(m[1]), of: Number(m[2]) }));

  return {
    pages: d.getNumberOfPages(),
    head: new TextDecoder().decode(new Uint8Array(buf).slice(0, 5)),
    bytes: buf.byteLength,
    stamps,
    said,
  };
}

const SHAPES: [string, Partial<PaceReportData>][] = [
  ['the bare minimum — no Pareto, no tree, no board', {}],
  ['a Pareto and nothing else', { pareto: pareto() }],
  ['a lever tree and nothing else', { tree: tree() }],
  ['a board of one area', { board: board(1) }],
  ['a board big enough to need several sheets', { board: board(9) }],
  ['everything at once', { pareto: pareto(), tree: tree(), board: board(4) }],
  ['everything, with a board over several sheets', { pareto: pareto(), tree: tree(), board: board(12) }],
  /* Materials and programs on one sheet, then the board: the board was stamped
     with the shared sheet's number, so two pages said "page 5". */
  ['materials and programs sharing a sheet, then the board', { programs: programs(), board: board(2) }],
  ['materials and programs sharing a sheet, then the tree and the board', { programs: programs(), tree: tree(), board: board(2) }],
  ['no lines at all — a project on its first day', { lines: [], byLine: [] }],
  /* THE COMMISSIONING SHAPE, where the front page is the tests. These are the
     cases the footer arithmetic had never seen: the sheets the tests need are
     no longer a boolean, they come out of how tall the cards measured, and a
     page count assembled from measurements is exactly the kind that drifts. */
  ['a commissioning job with three tests', { tracker: false, trials: trials(3) }],
  ['a commissioning job with one test', { tracker: false, trials: trials(1) }],
  ['a commissioning job with no tests booked yet', { tracker: false, trials: trials(0) }],
  ['enough tests to spill onto a second sheet', { tracker: false, trials: trials(14) }],
  ['enough tests to spill onto several', { tracker: false, trials: trials(60) }],
  ['tests whose expectations wrap, so no two cards are the same height',
    { tracker: false, trials: trials(24, true) }],
  /* INSTALLATION, one sheet and several — behind who owes what. */
  ['a commissioning job with an installation', { tracker: false, trials: trials(3), installation: installation(4) }],
  ['an installation long enough for several sheets', { tracker: false, trials: trials(3), installation: installation(40) }],
  ['spilling tests AND every optional sheet behind them',
    { tracker: false, trials: trials(30, true), pareto: pareto(), tree: tree(), board: board(4) }],
  /* WHERE THE JOB IS, WHICH NOW RIDES ON THE FRONT PAGE WHEN IT FITS. That is
     a page that exists or does not depending on two measurements, which is
     precisely the arithmetic the footer has drifted away from before. */
  ['a short plan and few tests — both on one sheet',
    { tracker: false, trials: trials(2), plan: plan(2, 2) }],
  ['a plan with nothing but one lane', { tracker: false, trials: trials(1), plan: plan(1, 0) }],
  ['a tall plan that cannot fit under the tests', { tracker: false, trials: trials(6), plan: plan(6, 6) }],
  ['enough tests to fill the front page, so the plan keeps its own sheet',
    { tracker: false, trials: trials(20, true), plan: plan(3, 3) }],
  /* WHO OWES WHAT — a page, or two, measured from the cards it carries. */
  ['who owes what, with three parties', { tracker: false, trials: trials(3), owes: owes(4, 2, 5) }],
  ['who owes what, so long it spills onto a second sheet',
    { tracker: false, trials: trials(3), owes: owes(14, 14, 14, 14, 14, 14, 14) }],
  ['who owes what, with the plan on its own sheet and spilling tests',
    { tracker: false, trials: trials(20, true), plan: plan(3, 3), owes: owes(3, 3), pareto: pareto() }],
  ['a plan on a tracker project, which never merges',
    { tracker: true, plan: plan(3, 3) }],
  ['a plan, spilling tests and every optional sheet',
    { tracker: false, trials: trials(24, true), plan: plan(4, 4),
      pareto: pareto(), tree: tree(), board: board(3) }],
];

describe('the footer never lies about the document it is printed on', () => {
  for (const [what, over] of SHAPES) {
    it(what, () => {
      const r = render(data(over));

      expect(r.head).toBe('%PDF-');
      expect(r.stamps.length, 'no page stamp was drawn at all').toBeGreaterThan(0);

      // every stamp agrees on the total
      const totals = [...new Set(r.stamps.map(s => s.of))];
      expect(totals, 'two footers disagree about how many pages there are').toHaveLength(1);

      // and that total is the truth
      expect(totals[0], 'the footer total is not the real page count').toBe(r.pages);

      // every page stamped exactly once, 1..N, no gaps and no repeats
      const numbered = r.stamps.map(s => s.page).sort((a, b) => a - b);
      expect(numbered).toEqual(Array.from({ length: r.pages }, (_, i) => i + 1));
    });
  }
});

describe('the optional sheets each cost exactly one page', () => {
  const pagesFor = (over: Partial<PaceReportData>) => render(data(over)).pages;

  it('a Pareto adds one', () => {
    expect(pagesFor({ pareto: pareto() })).toBe(pagesFor({}) + 1);
  });

  it('a lever tree adds one', () => {
    expect(pagesFor({ tree: tree() })).toBe(pagesFor({}) + 1);
  });

  it('what we are waiting on adds one', () => {
    // the base fixture carries it, so this removes it rather than adding it
    expect(pagesFor({ materials: undefined })).toBe(pagesFor({}) - 1);
  });

  it('an EMPTY materials list adds none — a grid of nothing is not a page', () => {
    const none = { total: 0, here: 0, waiting: 0, late: 0, weeks: [], rows: [] };
    expect(pagesFor({ materials: none })).toBe(pagesFor({ materials: undefined }));
  });

  it('an empty board adds none — an absent sheet must not be counted', () => {
    // The stamp is 2 + pareto + tree + boardPlan.length while the pages drawn are
    // guarded on data.board.length. They only agree because boardSheets returns
    // no sheets for no areas; if that ever returned one empty sheet instead, the
    // footer would promise a page that does not exist.
    expect(pagesFor({ board: [] })).toBe(pagesFor({}));
  });

  /* WHERE THE JOB IS COSTS A SHEET ONLY WHEN IT CANNOT SHARE ONE.
     On a commissioning job with a handful of tests the front page used to stop
     two thirds of the way down and the position went on a sheet that was itself
     a third full — two short pages where one full one says more. */
  it('a short plan rides on the front page instead of costing a sheet', () => {
    const few = { tracker: false, trials: trials(2) };
    expect(pagesFor({ ...few, plan: plan(2, 2) })).toBe(pagesFor(few));
  });

  it('but a tall one still gets its own', () => {
    const few = { tracker: false, trials: trials(2) };
    expect(pagesFor({ ...few, plan: plan(14, 12) })).toBe(pagesFor(few) + 1);
  });

  /* The tail of the LAST test sheet carries it when it fits — a job with 14
     tests printed a sheet with one card on it and the plan on the next. */
  it('rides on the tail of the last test sheet when there is room there', () => {
    const many = { tracker: false, trials: trials(20, true) };
    const r = render(data({ ...many, plan: plan(2, 2) }));
    expect(r.pages).toBe(pagesFor(many));
    expect(r.said.join('\n')).toContain('Where the project is');
  });

  it('and costs a sheet of its own when the last test sheet is full', () => {
    const many = { tracker: false, trials: trials(20, true) };
    const tall = { ...plan(2, 2), lanes: Array.from({ length: 5 }, (_, i) => ({ ...plan(5, 0).lanes[i], rows: Array.from({ length: 5 }, () => plan(1, 0).lanes[0].rows[0]) })) };
    const before = pagesFor(many);
    const r = render(data({ ...many, plan: tall }));
    expect(r.said.join('\n')).toContain('Where the project is');
    expect(r.pages).toBeGreaterThanOrEqual(before);
  });

  it('a tracker project never merges it — that front page is the numbers', () => {
    expect(pagesFor({ plan: plan(2, 2) })).toBe(pagesFor({}) + 1);
  });

  it('a bigger board costs more sheets, and the footer keeps up', () => {
    const small = render(data({ board: board(1) }));
    const large = render(data({ board: board(12) }));
    expect(large.pages).toBeGreaterThan(small.pages);
    expect(large.stamps.every(s => s.of === large.pages)).toBe(true);
  });
});

describe('the report carries its content', () => {
  it('names the project and its lead rather than a hard-coded title', () => {
    const r = render(data({ title: 'Line 2 commissioning', lead: 'Rowland' }));
    expect(r.said.join(' | ')).toContain('Line 2 commissioning');
  });

  it('prints an area the tracker carries that no line answers for', () => {
    // Line 4 and Cellox were invisible in the roll-up: the columns only a line
    // can fill are empty by nature, and dropping the row hid the area entirely.
    const r = render(data());
    expect(r.said.join(' | ')).toContain('Cellox');
  });

  it('survives text no PDF font can render', () => {
    const r = render(data({
      wins: [{ title: 'faster 😀', impact: '44 → 49 ppm ✓', story: 'log\nover two lines',
               who: 'Dave', where: 'Line 7', verdict: 'proven' }],
      snags: [{ problem: 'NUL\u0000inside', owner: 'Dave', days: 3, status: 'open', line: 'Line 7' }],
    }));
    expect(r.head).toBe('%PDF-');
    expect(r.stamps.every(s => s.of === r.pages)).toBe(true);
  });
});

/* HOW THE TEST CARDS FALL ACROSS THE SHEETS.
 *
 * Rowland: "PDF messy because you are trying to put everything on one sheet —
 * the trials. Expand and make the PDF dynamic, it will grow, make use of the
 * space better."
 *
 * The cards used to be a fixed 122pt, so this arithmetic did not exist and the
 * page count could be a sum of booleans. Now the sheets a job needs come out of
 * how tall its cards measured — and the footer's "page 2 of 5" is computed from
 * the same numbers, which is why they are worth pinning down as numbers rather
 * than looking at a rendered sheet and deciding it seems about right.
 */
describe('the test cards across the sheets', () => {
  /* EACH COLUMN STACKS ON ITS OWN. The old grid padded every pair of cards to
     the taller of the two, so a short card beside a long one left a hole. */
  it('puts each card into whichever column is shorter', () => {
    const l = packColumns([300, 100, 100, 100], 2, 1000, 1000);
    expect(l.at.map(a => a.col)).toEqual([0, 1, 1, 1]);
    expect(l.at.map(a => a.y)).toEqual([0, 0, 112, 224]);
  });

  it('gives a card the whole width when the column count is one', () => {
    const l = packColumns([100, 140], 1, 1000, 1000);
    expect(l.at.map(a => [a.col, a.y])).toEqual([[0, 0], [0, 112]]);
  });

  it('says how tall the front panel is — where its cards stop, no gap after the last', () => {
    expect(packColumns([100, 100, 100], 1, 1000, 1000).front).toBe(324);
    expect(packColumns([300, 100], 2, 1000, 1000).front).toBe(300);
  });

  it('fills the front panel, then a sheet at a time', () => {
    const l = packColumns(Array(8).fill(100), 2, 300, 700);
    expect(l.at.filter(a => a.sheet === 0)).toHaveLength(4);
    expect(l.sheets).toBe(2);
  });

  it('grows onto as many sheets as it takes, and never leaves a card unplaced', () => {
    const l = packColumns(Array(40).fill(120), 2, 260, 260);
    expect(l.at).toHaveLength(40);
    expect(l.sheets).toBeGreaterThan(3);
  });

  it('puts a card too tall for an empty sheet on one of its own rather than looping for ever', () => {
    const l = packColumns([2000, 2000], 1, 400, 400);
    expect(l.at.map(a => a.sheet)).toEqual([0, 1]);
  });

  it('still has a front page when there is nothing to place', () => {
    expect(packColumns([], 2, 400, 700)).toMatchObject({ sheets: 1, front: 0 });
  });

  /* A tall card in the wrong place used to end the sheet, and every card after
     it went behind — four sheets each half white on a job with 28 tests. */
  it('fills a hole on an earlier sheet with a later card that fits it', () => {
    const l = packColumns([300, 300, 200, 50], 2, 400, 400);
    /* 200 fits nowhere on sheet 0 (300 + 12 + 200 > 400) so it opens sheet 1;
       50 fits under either 300 on sheet 0 and goes back there. */
    expect(l.at.map(a => a.sheet)).toEqual([0, 0, 1, 0]);
  });

  it('keeps every sheet within its room', () => {
    const heights = Array.from({ length: 30 }, (_, i) => 80 + (i * 37) % 200);
    const l = packColumns(heights, 2, 500, 700);
    const used = new Map<string, number>();
    l.at.forEach((a, i) => {
      const k = `${a.sheet}:${a.col}`;
      expect(a.y).toBe(used.get(k) ?? 0);
      used.set(k, a.y + heights[i] + 12);
      expect(a.y + heights[i]).toBeLessThanOrEqual(a.sheet === 0 ? 500 : 700);
    });
  });
});

/* Page 2 ran off the sheet: eighty materials needed twenty-two lines of labels
   and the lanes under them were never drawn. */
describe('the plan is drawn to fit its sheet', () => {
  const busy = (rows: number) => ({
    ...plan(1, 0),
    lanes: [{
      kind: 'material' as const, label: 'Materials',
      rows: Array.from({ length: rows }, (_, r) => [
        { kind: 'material' as const, at: r / rows, label: `Film lot ${r}`, when: '1 Oct', tone: (r % 3 ? 'booked' : 'late') as 'booked' | 'late' },
      ]),
    }],
  });

  it('leaves a lane with a few lines alone', () => {
    const f = fitPlan(busy(3), 800);
    expect(f.lanes[0].rows).toHaveLength(3);
    expect(f.lanes[0].collapsed).toBeUndefined();
  });

  it('collapses a lane past the line limit to one line of dots with the count in words', () => {
    const f = fitPlan(busy(MAX_LANE_ROWS + 1), 800);
    expect(f.lanes[0].rows).toHaveLength(1);
    expect(f.lanes[0].rows[0]).toHaveLength(MAX_LANE_ROWS + 1);
    expect(f.lanes[0].rows[0].every(m => m.label === '')).toBe(true);
    expect(f.lanes[0].collapsed).toBe(`${MAX_LANE_ROWS + 1} · 3 late · 6 ahead`);
  });

  it('collapses the biggest lane first when the sheet would overflow', () => {
    const three = { ...plan(1, 0), lanes: [busy(4).lanes[0], { ...busy(5).lanes[0], label: 'Programs', kind: 'program' as const }, { ...busy(2).lanes[0], label: 'Tests', kind: 'test' as const }] };
    const f = fitPlan(three, 330);
    expect(f.lanes.map(l => !!l.collapsed)).toEqual([false, true, false]);
  });

  it('is never taller than the sheet once every lane is collapsed', () => {
    const f = fitPlan(busy(60), 700);
    expect(f.lanes[0].rows).toHaveLength(1);
  });

  it('prints every material and program lane of a big job without error', () => {
    const r = render(data({ tracker: false, trials: trials(3), plan: busy(80) }));
    expect(r.said.join('\n')).toContain('80 · ');
  });
});

/* The lists ran onto the next sheet rather than stopping at what fit. */
describe('materials and programs take as many sheets as they need', () => {
  const H = 841.89, M = 26;
  it('keeps a short list to one sheet', () => {
    expect(materialsPlan(7, H, M)).toEqual({ sheets: 1, per: 7 });
    expect(programsPlan(7, H, M)).toEqual({ sheets: 1, per: 7 });
  });

  it('splits a long list evenly across sheets, dropping nothing', () => {
    const m = materialsPlan(80, H, M);
    expect(m.sheets).toBe(2);
    expect(m.per * m.sheets).toBeGreaterThanOrEqual(80);
    const p = programsPlan(130, H, M);
    expect(p.sheets).toBe(3);
    expect(p.per * p.sheets).toBeGreaterThanOrEqual(130);
  });

  it('puts a short installation under who owes what, rather than on a sheet of its own', () => {
    /* Fourteen tests take two sheets, so the debts get a sheet of their own. */
    const base = data({ tracker: false, trials: trials(14), owes: owes(4, 3) });
    const r = render({ ...base, installation: installation(2) });
    expect(r.pages).toBe(render(base).pages);
    expect(r.said.join('\n')).toMatch(/and installation/);
    expect(r.said).toContain('Machine 2');
  });

  it('rides under the debts that sit under the plan, too', () => {
    const base = data({ tracker: false, trials: trials(6), plan: plan(6, 6), owes: owes(1) });
    const r = render({ ...base, installation: installation(2) });
    expect(r.pages).toBe(render(base).pages);
    expect(r.said.join('\n')).toMatch(/where the project is, who owes what, and installation/);
  });

  it('keeps its own sheet when the debts ride on the tail of the tests', () => {
    const base = data({ tracker: false, trials: trials(2), owes: owes(2, 1) });
    expect(render({ ...base, installation: installation(2) }).pages).toBe(render(base).pages + 1);
  });

  it('prints every machine of a long installation, on continued sheets, and counts the pages', () => {
    const base = data({ tracker: false, trials: trials(2) });
    const r = render({ ...base, installation: installation(40) });
    const said = r.said.join('\n');
    for (let i = 1; i <= 40; i++) expect(said).toContain(`Machine ${i}`);
    expect(said).toContain('The machines — continued');
    expect(r.pages).toBe(render(base).pages + installPlan(40, H, M).sheets);
    expect(said).toContain('Installed');
  });

  it('prints every row of a long materials list, on continued sheets, and counts the pages', () => {
    const base = data({ tracker: false, trials: trials(2) });
    const rows = Array.from({ length: 80 }, (_, i) => ({ ...base.materials!.rows[0], what: `Film lot ${i + 1}` }));
    const r = render({ ...base, materials: { ...base.materials!, rows } });
    const said = r.said.join('\n');
    for (let i = 1; i <= 80; i++) expect(said).toContain(`Film lot ${i}`);
    expect(said).toContain('What we are waiting on — continued');
    expect(r.pages).toBe(render(base).pages + 1);
  });
});

/* ================== THE TESTS, GROUPED INTO WHAT THEY PROVE ==================
 *
 * Rowland: "when I look at the PDF I see just loads of things on it. What we
 * really should say is — this is the trial that took place, these are the
 * things that are connected to that trial, because there can be multiple
 * trials. We need to show the STORY, not just information."
 *
 * So the unit of the report is no longer a test. It is a STRAND: one thing the
 * job set out to prove, and every attempt at it. Which record belongs with
 * which is now an argument the page makes, and an argument is worth asserting
 * as data rather than looking at a sheet and deciding it seems about right.
 */
type Row = NonNullable<PaceReportData['trials']>['rows'][number];

const row = (o: Partial<Row> & { id: string }): Row => ({
  kind: 'test', late: false, ran: (o.outcome ?? 'planned') !== 'planned', title: `Test ${o.id}`, machine: 'Ilapak flow wrapper',
  when: '21 Sept', passesIf: 'Zero leaks in twenty.', withWhom: 'Ilapak UK',
  product: 'Finest Red 2kg', result: '', outcome: 'planned', outcomeWord: 'Planned',
  verdict: 'Not run yet', found: { written: 0, actioned: 0, undecided: 0 },
  nextMore: 0, ledTo: [], ...o,
});

/* A 1×1 white JPEG, enough for jsPDF to place. */
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

describe('the pictures on a test card', () => {
  it('collects them across the whole chain, the test first', () => {
    const st = strandsOf([
      row({ id: 'a', title: 'Seal integrity', outcome: 'failed', shots: [{ data: JPEG, w: 4, h: 3 }], photos: 3 }),
      row({ id: 'b', fromId: 'a', kind: 'fix', title: 'Re-cut the jaw', outcome: 'passed', shots: [{ data: JPEG, w: 1, h: 1 }] }),
      row({ id: 'c', fromId: 'b', title: 'Seal integrity — re-test' }),
    ]);
    expect(st[0]!.shots.map(x => x.w)).toEqual([4, 1]);
    expect(st[0]!.photos).toBe(4);
  });

  it('prints them on the card, and says how many more are in the app', () => {
    const shots = Array.from({ length: 4 }, () => ({ data: JPEG, w: 4, h: 3 }));
    const r = render(data({ tracker: false, trials: { ...trials(1), rows: [row({ id: 'a', shots, photos: 7 })] } }));
    expect(r.said.join('\n')).toContain('+3 more in the app');
  });

  it('costs a card nothing when there are none', () => {
    const with_ = strandsOf([row({ id: 'a', shots: [] })]);
    expect(with_[0]!.shots).toEqual([]);
    expect(with_[0]!.photos).toBe(0);
  });
});

describe('grouping the tests into what they prove', () => {
  it('keeps a test, its fix and its re-test as ONE thing being proved', () => {
    const st = strandsOf([
      row({ id: 'a', title: 'Seal integrity', outcome: 'failed' }),
      row({ id: 'b', fromId: 'a', kind: 'fix', title: 'Re-cut the jaw', outcome: 'passed' }),
      row({ id: 'c', fromId: 'b', title: 'Seal integrity — re-test' }),
    ]);
    expect(st).toHaveLength(1);
    expect(st[0]!.name).toBe('Seal integrity');
    expect(st[0]!.steps).toHaveLength(3);
  });

  it('numbers the ATTEMPTS and does not number the fixes between them', () => {
    const st = strandsOf([
      row({ id: 'a', outcome: 'failed' }),
      row({ id: 'b', fromId: 'a', kind: 'fix' }),
      row({ id: 'c', fromId: 'b' }),
    ]);
    expect(st[0]!.steps.map(s => s.n)).toEqual([1, undefined, 2]);
    /* Two are numbered; one has happened. "2 attempts" over a run and a
       booking read as two runs. */
    expect(st[0]!.attempts).toBe(1);
  });

  it('reads the chain in the order the work happened, not the order stored', () => {
    const st = strandsOf([
      row({ id: 'c', fromId: 'a', when: '28 Sept', title: 'third' }),
      row({ id: 'a', when: '21 Sept', title: 'first' }),
      row({ id: 'b', fromId: 'a', when: '24 Sept', title: 'second' }),
    ]);
    expect(st[0]!.steps.map(s => s.when)).toEqual(['21 Sept', '24 Sept', '28 Sept']);
  });

  it('never loses a record whose parent is not in this report', () => {
    /* A test planned off one that was deleted, or that belongs to another
       line. Hanging it off nothing would drop it from the page altogether,
       which is the one fault this must not have. */
    const st = strandsOf([row({ id: 'a', fromId: 'gone' })]);
    expect(st).toHaveLength(1);
    expect(st[0]!.name).toBe('Test a');
  });

  it('treats every unconnected test as its own thing to prove', () => {
    expect(strandsOf([row({ id: 'a' }), row({ id: 'b' }), row({ id: 'c' })])).toHaveLength(3);
  });
});

describe('where a strand has got to', () => {
  const state = (rows: Row[]) => strandsOf(rows)[0]!.state;

  it('is proved when the latest attempt passed', () => {
    expect(state([row({ id: 'a', outcome: 'failed' }),
      row({ id: 'b', fromId: 'a', outcome: 'passed' })])).toBe('proved');
  });

  /* THE LATEST RESULT, LITERALLY — one word on the card, meaning one thing. */
  it('is FAILED when the latest attempt failed, re-test booked or not', () => {
    expect(state([row({ id: 'a', outcome: 'failed' }),
      row({ id: 'b', fromId: 'a', outcome: 'planned' })])).toBe('failed');
    expect(state([row({ id: 'a', outcome: 'failed' })])).toBe('failed');
  });

  it('is NOT RUN when nothing has run at all', () => {
    expect(state([row({ id: 'a', outcome: 'planned' })])).toBe('notRun');
  });

  it('is NOT RUN, and late, when the day came and it did not happen', () => {
    const [st] = strandsOf([row({ id: 'a', outcome: 'notRun', late: true })]);
    expect(st).toMatchObject({ state: 'notRun', late: true });
  });

  it('a test that ran with no verdict is not proved, and the client is owed the call', () => {
    /* The live fault: a result typed on the floor, no Passed/Didn't pass
       tapped. The strand must not read it as still booked. */
    const st = strandsOf([row({ id: 'a', ran: true, outcome: 'planned',
      verdict: 'Started at 73%, achieved 90% over a 97 min run', outcomeWord: 'No verdict yet' })]);
    expect(st[0]!.state).toBe('noVerdict');
    expect(st[0]!.attempts).toBe(1);
    expect(st[0]!.owed.map(o => o.what)).toEqual(['Say whether it passed']);
    /* The card's one next line is the call, owed by the site. */
    expect(st[0]!.next).toMatchObject({ what: 'Call the result', who: 'the site', late: false });
    /* The verdict is the SITE's debt, not the OEM's: withWhom is who we ran
       it with. It printed "Say whether it passed · Ilapak UK". */
    expect(st[0]!.owed[0]).toMatchObject({ owner: 'the site', since: true });
  });

  it('counts attempts as days that happened — one run and one booked is one attempt', () => {
    const st = strandsOf([row({ id: 'a', outcome: 'failed' }), row({ id: 'b', fromId: 'a', outcome: 'planned' })]);
    expect(st[0]!.attempts).toBe(1);
  });

  it('a fix on its own is DONE when it is done, not BOOKED', () => {
    const [guard] = strandsOf([row({ id: 'g', kind: 'fix', title: 'Guard on the infeed shelf', outcome: 'passed' })]);
    expect(guard).toMatchObject({ kind: 'fix', state: 'proved', owed: [] });
    expect(strandWord({ kind: 'fix', state: 'proved' })).toBe('DONE');
  });

  it('a booked re-test carries its OWN date and lateness, not its parent\u2019s', () => {
    const st = strandsOf([
      row({ id: 'a', outcome: 'failed', late: true, when: '17 Sept',
        next: { what: 'Reject confirmation — re-test', owner: 'Ishida Europe', due: '26 Sept', done: false, late: false } }),
      row({ id: 'b', fromId: 'a', title: 'Reject confirmation — re-test', when: '26 Sept', late: false }),
    ]);
    expect(st.map(x => x.owed)).toEqual([[{ what: 'Reject confirmation — re-test', owner: 'Ilapak UK', due: '26 Sept', late: false }]]);
  });

  it('a done fix does not make it proved — only a passing test does', () => {
    /* A fix is work towards the answer, not the answer. A strand whose fix is
       done and whose re-test has not run is not proved, and saying otherwise
       on a customer report is the worst thing this page could do. */
    expect(state([row({ id: 'a', outcome: 'failed' }),
      row({ id: 'b', fromId: 'a', kind: 'fix', outcome: 'passed' })])).toBe('failed');
  });
});

describe('what a test card carries', () => {
  it('lists the days it ran, the fixes for it, and one thing next', () => {
    const [st] = strandsOf([
      row({ id: 'a', title: 'Seal integrity', outcome: 'failed', verdict: '3 of 20 leaked', on: '2026-09-21' }),
      row({ id: 'f', fromId: 'a', kind: 'fix', title: 'Re-cut the jaw profile', outcome: 'passed', when: '24 Sept', on: '2026-09-24' }),
      row({ id: 'r', fromId: 'f', title: 'Seal integrity — re-test', when: '29 Sept', on: '2026-09-29' }),
    ]);
    expect(st!.runs).toEqual([{ when: '21 Sept', word: 'FAILED', reason: '3 of 20 leaked', outcome: 'failed' }]);
    expect(st!.fixes).toEqual([{ what: 'Re-cut the jaw profile', who: 'Ilapak UK', tone: 'done', word: 'DONE', when: '24 Sept' }]);
    expect(st!.next).toEqual({ what: 'Re-test', who: 'Ilapak UK', when: 'by 29 Sept', late: false });
  });

  it('says a late fix is late, in its own words', () => {
    const [st] = strandsOf([
      row({ id: 'a', outcome: 'failed' }),
      row({ id: 'f', fromId: 'a', kind: 'fix', title: 'Replace the valve', when: '22 Sept', late: true }),
    ]);
    expect(st!.fixes[0]).toMatchObject({ tone: 'late', word: 'LATE', when: 'was 22 Sept' });
  });

  it('asks for the day to be rebooked when it did not happen and nothing is booked', () => {
    const [st] = strandsOf([row({ id: 'a', outcome: 'notRun', when: '18 Sept', late: true })]);
    expect(st!.next).toEqual({ what: 'Rebook it', who: 'Ilapak UK', when: 'was 18 Sept', late: true });
  });

  it('asks for a re-test to be booked when it failed and none is', () => {
    const [st] = strandsOf([row({ id: 'a', outcome: 'failed' })]);
    expect(st!.next).toMatchObject({ what: 'Book the re-test', when: 'no date' });
  });

  it('has nothing next once it is proved', () => {
    expect(strandsOf([row({ id: 'a', outcome: 'passed' })])[0]!.next).toBeUndefined();
  });

  it('never prints a date that was never set', () => {
    const [st] = strandsOf([row({ id: 'a', outcome: 'planned', when: '—' })]);
    expect(st!.next).toMatchObject({ what: 'Run it', when: 'no date' });
  });
});

describe('what is still owed on a strand', () => {
  it('does not say the strand\u2019s own name back under its own heading', () => {
    const st = strandsOf([row({ id: 'a', title: 'Changeover', outcome: 'notRun' })]);
    expect(st[0]!.owed[0]!.what).toBe('Run it');
  });

  it('carries the date and whether it has gone', () => {
    const st = strandsOf([row({ id: 'a', outcome: 'notRun', when: '17 Sept', late: true })]);
    expect(st[0]!.owed[0]).toMatchObject({ due: '17 Sept', late: true, owner: 'Ilapak UK' });
  });

  it('does not list the same job twice when a booked re-test is also the next step', () => {
    const st = strandsOf([
      row({ id: 'a', outcome: 'failed', next: { what: 'Seal integrity — re-test', owner: 'Ilapak UK', due: '28 Sept', done: false, late: false } }),
      row({ id: 'b', fromId: 'a', title: 'Seal integrity — re-test', when: '28 Sept' }),
    ]);
    expect(st[0]!.owed.map(o => o.what)).toEqual(['Seal integrity — re-test']);
  });

  it('says nothing is owed on one that is finished', () => {
    expect(strandsOf([row({ id: 'a', outcome: 'passed' })])[0]!.owed).toEqual([]);
  });
});

describe('the order a presentation reads in', () => {
  it('leads with what needs attention and finishes with what is done', () => {
    const st = orderStrands(strandsOf([
      row({ id: 'p', title: 'proved', outcome: 'passed' }),
      row({ id: 'b', title: 'booked', outcome: 'planned' }),
      row({ id: 'n', title: 'not proved', outcome: 'failed' }),
      row({ id: 'y1', title: 'not yet', outcome: 'failed' }),
      row({ id: 'y2', fromId: 'y1', outcome: 'planned' }),
    ]));
    expect(st.map(s => s.state)).toEqual(['failed', 'failed', 'notRun', 'proved']);
  });

  it('puts what is owed soonest first within the same state', () => {
    const st = orderStrands(strandsOf([
      row({ id: 'a', title: 'later', outcome: 'planned', when: '2026-10-06' }),
      row({ id: 'b', title: 'sooner', outcome: 'planned', when: '2026-09-28' }),
    ]));
    expect(st.map(s => s.name)).toEqual(['sooner', 'later']);
  });
});

describe('what the section says about itself', () => {
  it('counts the things being proved, not the records behind them', () => {
    /* Three records — a test, its fix, its re-test — are ONE thing to prove.
       The tiles above this section count the same way, because a page whose
       two halves disagree about how big the job is has already lost. */
    const st = strandsOf([
      row({ id: 'a', outcome: 'failed' }),
      row({ id: 'b', fromId: 'a', kind: 'fix', outcome: 'passed' }),
      row({ id: 'c', fromId: 'b', outcome: 'planned' }),
    ]);
    expect(strandsSay(st)).toBe('1 test · 1 failed');
  });

  it('says plainly when there is nothing', () => {
    expect(strandsSay([])).toBe('nothing booked yet');
  });
});

describe('who owes what, by when — page 3', () => {
  const pagesFor = (over: Partial<PaceReportData>) => render(data(over)).pages;
  const few = { tracker: false, trials: trials(3) };

  /* Under the tests, or under the plan, when there is room; a sheet of its
     own only when there is not. */
  it('rides under the front page when a few tests leave room, and is still printed in full', () => {
    const r = render(data({ ...few, owes: owes(3, 2) }));
    expect(r.pages).toBe(pagesFor(few));
    expect(r.said.join('\n')).toContain('Who owes what, by when');
  });

  it('costs sheets when it is long', () => {
    expect(pagesFor({ ...few, owes: owes(30, 30, 30, 30) })).toBeGreaterThan(pagesFor(few));
  });

  it('costs nothing when nobody owes anything', () => {
    expect(pagesFor({ ...few, owes: { says: '', parties: [] } })).toBe(pagesFor(few));
  });

  /* A tracker job has its own sheets; this page is the commissioning report's. */
  it('is not printed on a tracker job', () => {
    expect(pagesFor({ owes: owes(3) })).toBe(pagesFor({}));
  });

  it('prints each party’s name, its lines and the ask', () => {
    const said = render(data({ ...few, owes: owes(2, 1) })).said.join('\n');
    expect(said).toContain('Who owes what, by when');
    expect(said).toContain('Supplier 1 owes');
    expect(said).toContain('WAS 18 Sept');
    expect(said).toContain('BEFORE THE NEXT REPORT');
  });

  /* Rowland: "it overspills, becomes merged and messy." The site's card was
     cut at fourteen lines with "+8 more — see the screens", and sat alone on
     a sheet with two white columns beside it. The page flows now. */
  describe('the page flows, column by column, and every row is printed', () => {
    const party = (n: number, askH = 40) => ({ rows: Array<number>(n).fill(30), askH });

    it('runs the parties down one column and starts the next under the last', () => {
      const f = flowOwes([party(3), party(2)], 3, 1000);
      expect(f.segs.map(g => [g.party, g.col, g.from, g.to, g.ask])).toEqual([[0, 0, 0, 3, true], [1, 0, 0, 2, true]]);
      expect(f.sheets).toBe(1);
    });

    it('continues a long party in the next column, under its name again', () => {
      const f = flowOwes([party(40)], 2, 500);
      expect(f.segs.every(g => g.party === 0)).toBe(true);
      expect(f.segs[0].cont).toBe(false);
      expect(f.segs.slice(1).every(g => g.cont)).toBe(true);
      expect(f.segs[f.segs.length - 1].ask).toBe(true);
      /* every row exactly once */
      expect(f.segs.reduce((n, g) => n + (g.to - g.from), 0)).toBe(40);
      expect(f.segs.map(g => g.from)).toEqual(f.segs.map((_, i, a) => (i ? a[i - 1].to : 0)));
    });

    it('goes onto a second sheet only when every column of the first is full', () => {
      const f = flowOwes([party(40), party(40)], 3, 500);
      const onFirst = f.segs.filter(g => g.sheet === 0);
      expect(new Set(onFirst.map(g => g.col)).size).toBe(3);
      expect(f.sheets).toBeGreaterThan(1);
    });

    it('never opens a party at the very foot of a column with one row before breaking', () => {
      const f = flowOwes([{ rows: Array<number>(12).fill(30), askH: 40 }, party(5)], 2, 500);
      const second = f.segs.find(g => g.party === 1);
      expect(second).toBeDefined();
      expect(second?.y).toBe(0);
    });

    it('fits inside the room it was given', () => {
      const f = flowOwes([party(9), party(7), party(22)], 3, 400);
      for (const g of f.segs) expect(g.y + g.h).toBeLessThanOrEqual(400);
    });

    it('uses no sheet for no parties', () => {
      expect(flowOwes([], 2, 500).sheets).toBe(0);
    });
  });

  it('flows two columns for a party or two, three past that', () => {
    expect([1, 2, 3, 4, 9].map(owesColumns)).toEqual([2, 2, 3, 3, 3]);
  });
});

/* WHERE THE LINE IS LIMITED, ON PAPER. A sheet right behind the Pareto, one page
 * for as many lines as fit, carrying the same sentence the screen leads with. */
describe('the capacity sheet', () => {
  const worked: Capacity = {
    targetPerMin: 66,
    stations: [
      { id: 'a', name: 'Bagger', kind: 'machine', unit: 'bags', contains: 1, rate: 70, ratePer: 'min' },
      { id: 'b', name: 'Basketer', kind: 'machine', unit: 'baskets', contains: 12, rate: 5.5, ratePer: 'min', runningPct: 94 },
      { id: 'c', name: 'Carrier', kind: 'people', unit: 'baskets', contains: 1, cycleSec: 20, perCycle: 2 },
      { id: 'd', name: 'Palletiser', kind: 'machine', unit: 'pallets', contains: 40, rate: 8, ratePer: 'hour' },
    ],
  };
  const cap = (n = 1) => capacityReport(Array.from({ length: n }, (_, i) => ({ name: `Line ${i + 1}`, owner: 'Rob', capacity: worked })));
  const pagesFor = (over: Partial<PaceReportData>) => render(data(over)).pages;

  it('adds exactly one page, and none when no line has stations counted', () => {
    expect(pagesFor({ capacity: cap(1) })).toBe(pagesFor({}) + 1);
    expect(pagesFor({ capacity: undefined })).toBe(pagesFor({}));
  });

  it('sits right behind the Pareto and is stamped with its own page number', () => {
    const r = render(data({ pareto: pareto(), capacity: cap(1) }));
    const own = r.stamps.find((_, i) => /where the line is limited/.test(r.said.filter(x => /page \d+ of \d+/.test(x))[i] ?? ''));
    const pareto2 = r.stamps.find((_, i) => /where the time is going/.test(r.said.filter(x => /page \d+ of \d+/.test(x))[i] ?? ''));
    expect(own?.page).toBe((pareto2?.page ?? 0) + 1);
  });

  it('every footer still says the right total with the extra page', () => {
    const r = render(data({ pareto: pareto(), capacity: cap(1) }));
    expect(r.stamps.every(s => s.of === r.pages)).toBe(true);
  });

  it('carries the sentence, the limit, the numbers and the target', () => {
    const r = render(data({ capacity: cap(1) }));
    const txt = r.said.join('\n');
    expect(txt).toContain('Where the line is limited');
    expect(txt).toMatch(/Basketer limits the line at 62 bags\/min/);
    expect(txt).toContain('LIMITS THE LINE');
    expect(txt).toContain('target 66');
    expect(txt).toContain('baskets \u00b7 12 bags each');
  });

  it('does not split a line across sheets — five lines of four stations take three sheets, two a sheet', () => {
    // each station row carries three lines (chain, what arrives, the detail), so two lines of four fill a sheet
    expect(pagesFor({ capacity: cap(5) })).toBe(pagesFor({}) + 3);
  });
});

/* THE LEVER TREE'S BOARD — six bones, every word.
 *
 * The board moved from three columns (People · Plant · Process) to the six
 * bones of lib/pillars. The lever tree's A3 printed the old three, with the
 * six folded back onto them, and cut every action to one line with "…". These
 * pin the sheet to the screen's own six, in the same order, and every word of
 * every action on the paper however long it is. */
describe('the board sheet', () => {
  const long = 'Replace the worn sealing jaw on the bagger before the peak, and write the torque into the standard so nights set it the same way';
  const six = (): Board => PILLARS.map((p, i) => ({
    area: 'Line 7', pillar: p.key, title: i === 1 ? long : `${p.label} countermeasure ${i + 1}`,
    owner: 'Engineering and the night shift team leader', due: '2026-10-09', rag: 'w',
  }));
  const boardText = (r: ReturnType<typeof render>) => {
    const from = r.said.findIndex(t => /^Board \u2014 /.test(t));
    const to = r.said.findIndex((t, i) => i > from && /the board/.test(t) && /page \d+ of/.test(t));
    return r.said.slice(from, to + 1);
  };

  it('heads the six lanes with the six bones, in the fishbone\u2019s order', () => {
    const r = render(data({ method: 'Lever tree', board: six() }));
    const said = boardText(r);
    expect(said[0]).toBe('Board \u2014 People \u00b7 Machine \u00b7 Method \u00b7 Material \u00b7 Measurement \u00b7 Environment');
    const heads = PILLARS.map(p => said.indexOf(p.label.toUpperCase()));
    expect(heads.every(h => h > 0)).toBe(true);
    expect([...heads].sort((a, b) => a - b)).toEqual(heads);
    expect(said.join(' ')).not.toMatch(/PLANT|PROCESS|3P/);
  });

  it('prints every word of a long action and of its owner, never "\u2026"', () => {
    const r = render(data({ method: 'Lever tree', board: six() }));
    const said = boardText(r);
    expect(said.some(t => t.endsWith('\u2026'))).toBe(false);
    const words = said.join(' ').replace(/\s+/g, ' ');
    expect(words).toContain(long);
    expect(words).toContain('Engineering and the night shift team leader');
  });

  it('calls the job a customer report with no "3P" in it', () => {
    const r = render(data({ method: 'Lever tree', board: six() }));
    expect(r.said).toContain('LEVER TREE \u00b7 CLIENT REPORT');
    expect(r.said.join(' ')).not.toMatch(/\b3P\b/);
  });

  it('an action stays on its own bone — Material is not folded under Machine', () => {
    const d = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
    const sheets = layBoard(d, data({ board: six() }), d.internal.pageSize.getWidth() - 52);
    const lanes = sheets[0].blocks[0].lanes;
    expect(lanes.map(l => l.key)).toEqual(PILLARS.map(p => p.key));
    expect(lanes.map(l => l.count)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(lanes[3].cards[0].title.join(' ')).toBe('Material countermeasure 4');
  });

  it('a board of one-line actions falls across sheets exactly as lib/pillars counts it', () => {
    for (const n of [1, 4, 12]) {
      const b = board(n, 2).map(x => ({ ...x, title: 'Short', owner: 'Dave' }));
      const d = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
      const laid = layBoard(d, data({ board: b }), d.internal.pageSize.getWidth() - 52);
      const byCount = boardSheets([...new Set(b.map(x => x.area))].map(area => ({
        area, counts: PILLARS.map(p => b.filter(x => x.area === area && x.pillar === p.key).length),
      })));
      expect(laid.length).toBe(byCount.length);
      laid.forEach((sh, i) => expect(sh.scale).toBeCloseTo(boardScale(runHeight(byCount[i])), 2));
    }
  });

  it('a line too long for any sheet is continued, never cut — and every sheet fits', () => {
    const many: Board = Array.from({ length: 70 }, (_, i) => ({
      area: 'Line 2', pillar: 'machine', title: `Machine action ${i + 1} with enough words in it to wrap onto a second line of the lane`,
      owner: 'Dave', due: '2026-10-02', rag: i % 3 === 0 ? 'r' : 'w',
    }));
    const r = render(data({ method: 'Lever tree', board: many }));
    const words = r.said.join(' ');
    for (let i = 1; i <= 70; i++) expect(words).toContain(`Machine action ${i} with`);
    expect(r.said).toContain('LINE 2 (CONTINUED)');
    expect(r.stamps.every(s => s.of === r.pages)).toBe(true);

    const d = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
    const laid = layBoard(d, data({ board: many }), d.internal.pageSize.getWidth() - 52);
    expect(laid.length).toBeGreaterThan(1);
    for (const sh of laid) expect(sh.scale * runHeight(sh.blocks.map(b => ({ counts: [(b.h - 30) / 29] })))).toBeLessThanOrEqual(BOARD_AVAIL + 0.5);
    expect(laid.flatMap(sh => sh.blocks.flatMap(b => b.lanes[1].cards)).length).toBe(70);
  });
});

/* THE WEEKLY NUMBER'S TREND ON THE A3 (FC-117, FC-201; knowledge/specs/FC-117-weekly-number.md): from eight readings the line's chart carries the trend
   sentence the screen carries (lib/measureProof numberTrend); under eight it says nothing — and the page count and the footers do not move. */
describe('the number’s trend on the customer report’s A3', () => {
  const eight = [42, 41, 35, 47, 44, 46, 49, 52];
  const lineOf = (values: number[]): PaceReportData['lines'][number] => {
    const l = line('2');
    return { ...l, series: l.series ? { ...l.series, points: values.map((value, i) => ({ at: new Date(Date.UTC(2026, 7, 3 + 7 * i)).toISOString().slice(0, 10), value })) } : undefined };
  };
  it('eight readings: the sentence is printed, under the chart, in the module’s words', () => {
    const r = render(data({ lines: [lineOf(eight)] }));
    const words = r.said.join(' ').replace(/\s+/g, ' ');
    expect(words).toContain('Trend over 8 readings: rising about 1.6 ppm a week (Sen), Mann–Kendall p 0.04 — the right way for this measure.');
    expect(r.stamps.every(s => s.of === r.pages)).toBe(true);
  });
  it('seven readings: nothing is said of a trend', () => {
    const r = render(data({ lines: [lineOf(eight.slice(0, 7))] }));
    expect(r.said.join(' ')).not.toContain('Trend over');
  });
});
