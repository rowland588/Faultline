/* A TRUSTED INVESTIGATION REPORT — THE MODEL (10 December — Rowland: "how is Luna going to create accurate results all the time? … I need
 * to trust her"). Luna fills this from what is said and photographed on a walk; the app does everything else. The AI's job ends at the
 * model: the shape of the report, the layout, every sum and every drawing are code (lib/data/investigation/maths, layout, html, svg), and the
 * checks (lib/data/investigation/checks) run before anything is handed over.
 *
 * Every figure is one of three things, said beside it wherever it is printed: MEASURED (a screen, a scale, a count), STATED on the walk
 * (said by the person), or an ESTIMATE (flagged in amber, in plain sight). Pure types. */

export type Source = 'measured' | 'stated' | 'estimated';
export const SOURCE_WORD: Record<Source, string> = { measured: 'Measured', stated: 'Stated on the walk', estimated: 'ESTIMATE' };

/** TIMWOODS — the eight wastes. */
export type Waste = 'transport' | 'inventory' | 'motion' | 'waiting' | 'overproduction' | 'overprocessing' | 'defects' | 'skills';
export const WASTE_WORD: Record<Waste, string> = {
  transport: 'Transport', inventory: 'Inventory', motion: 'Motion', waiting: 'Waiting', overproduction: 'Overproduction',
  overprocessing: 'Over-processing', defects: 'Defects', skills: 'Unused skills',
};
export const WASTES = Object.keys(WASTE_WORD) as Waste[];

export type StageIcon = 'sack' | 'scale' | 'mixer' | 'divider' | 'prover' | 'oven' | 'packing' | 'paper' | 'generic';
export interface Stage { id: string; name: string; floor?: string; icon: StageIcon }

/** A photo: on the device by its key (a walk), or by a picture handed in (a fixture, a test). Never its bytes in the model. */
export interface Photo { id: string; caption: string; at?: number; blobKey?: string; read?: string; stage?: string; /** Height over width, when known — the layout sizes the frame to it. */ aspect?: number; /** A part of another photo, enlarged (a screen cut from the photo of the machine): shown with a finding, not again in the appendix. */ of?: string }

export interface Measurement { id: string; label: string; value: number; unit: string; source: Source; from?: string; stage?: string; line?: string }

export type Severity = 'high' | 'medium' | 'low' | 'open';
export const SEVERITY_WORD: Record<Severity, string> = { high: 'High', medium: 'Medium', low: 'Low', open: 'Open — to investigate' };

export interface Finding {
  id: string;
  stage: string;
  line?: string;
  waste: Waste[];
  title: string;
  /** What was seen and said. */
  observation: string;
  /** What it means for the line. */
  meaning?: string;
  severity: Severity;
  /** Photo ids, drawn side by side. */
  photos: string[];
  /** Measurement ids it rests on. */
  measurements: string[];
  /** The person's or the operator's own words. */
  quotes: string[];
  /** Still to find out — a finding marked open needs no evidence yet. */
  open?: string;
}

/** One number that goes into a calculation, and where it came from. A constant (4.33 weeks a month) is said, not sourced. */
export interface CalcInput { label: string; value: number; unit: string; source: Source; from?: string; constant?: boolean; /** The calc this input is the result of. */ calc?: string }
/** Every figure in the impact is one of these: the inputs, the formula, the working, the result, its unit and its source. */
export interface Calc {
  id: string;
  label: string;
  inputs: CalcInput[];
  /** In words: "stops per shift × minutes per stop × shifts × pass speed". */
  formula: string;
  /** In figures: "50 × 1 min × 2 × 41 ppm". */
  worked: string;
  result: number;
  unit: string;
  /** Decimal places when printed. */
  dp: number;
  /** The weakest source among the inputs: one estimate makes the result an estimate. */
  source: Source;
  assumptions: string[];
  note?: string;
}

export interface Action { id: string; text: string; stage?: string; owner?: string; due?: string }
export interface Comparison { id: string; title: string; columns: string[]; rows: { label: string; cells: string[] }[]; note?: string }
export interface ChainLink { stage: string; cause: string; effect: string }

export interface Investigation {
  id: string;
  title: string;
  area: string;
  /** As printed: "10 December 2026". */
  date: string;
  /** "Sack tip → Mixing → Divider → Prover → Packing". */
  flowLine: string;
  preparedBy?: string;
  preparedFor?: string;
  audience: 'out' | 'us';
  /** The problem in two or three sentences. */
  problem: string;
  stages: Stage[];
  findings: Finding[];
  photos: Photo[];
  measurements: Measurement[];
  calcs: Calc[];
  /** The calcs the one-page summary leads with (ids), largest first. */
  headline: string[];
  comparisons: Comparison[];
  chain: ChainLink[];
  /** The end of the chain: what it costs. */
  chainResult?: string;
  /** The stage the target is at (for the drawings). */
  target: { title: string; why: string; stage?: string; expected: string[]; expectedText?: string[] };
  /** Said under the impact when there is no money figure: what is needed to work one (never guessed). */
  moneyNote?: string;
  actions: Action[];
  keyPoints: string[];
  openItems: string[];
  assumptions: string[];
}

export const stageOf = (inv: Pick<Investigation, 'stages'>, id: string): Stage | undefined => inv.stages.find(s => s.id === id);
export const calcOf = (inv: Pick<Investigation, 'calcs'>, id: string): Calc | undefined => inv.calcs.find(c => c.id === id);
/** A photo's number as printed: originals only, in order; an enlarged part takes its original's number. */
export const photoNumber = (inv: Pick<Investigation, 'photos'>, p: Photo): number => { const originals = inv.photos.filter(x => !x.of); const o = p.of ? originals.find(x => x.id === p.of) : p; return o ? originals.indexOf(o) + 1 : 0; };
export const photoOf = (inv: Pick<Investigation, 'photos'>, id: string): Photo | undefined => inv.photos.find(p => p.id === id);
