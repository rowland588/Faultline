/* THE IMMEDIATE LOSS REPORT — the first thing said when a workbook, CSV or TSV is attached.
 * Every figure is worked here. A blank is not zero. The model is not asked. */

import { patternOf, weekdayOf, type PatternRow } from '../data/pattern';
import { paretoEvidence, type Source } from '../../capabilities/intel/pareto';
import { runLossEngine } from '../lossEngine/runLossEngine';
import { formatPence, labourPenceForMinutes, perHourLabourPence } from '../lossEngine/money';
import { parseLossShiftCsv } from '../lossEngine/importShiftCsv';
import { isTotalLabel, textDate, textNumber } from '../workbook/textCells';
import { reshapeForLoss } from '../workbook/reshape';
import { guessColumns, ROLE_LABEL, type Ambiguous, type Picked, type RememberedColumn, type Role, type Suggested } from './guessColumns';

export type Cell = number | string | boolean | null;
export interface ImmediateColumn {
  name: string;
  type?: string;
  duration?: boolean;
  min?: number;
  max?: number;
  distinct?: number;
  top?: [string, number][];
  filled?: number;
  percent?: boolean;
  seq?: boolean;
  colour?: boolean;
}
export interface ImmediateSheet { name: string; columns: ImmediateColumn[]; rows: Cell[][]; /** Rows on the sheet when the read was capped. */ rowCount?: number }
export interface LineMoney {
  crew?: number;
  wagePerHour?: number;
  burden?: number;
  packsPerMin?: number;
  marginPerPack?: number;
  scrapPerPack?: number;
  /** Set only after the owner confirmed the maker-rate card. Absent: the line's own rate. */
  rateBasis?: 'maker';
  makerTitle?: string;
}
export interface ImmediateInput {
  fileName: string;
  sheets: readonly ImmediateSheet[];
  line?: LineMoney;
  force?: { role: string; column: string; sheet: string };
  /** A map this device already confirmed for this layout. Applied before the headings are guessed. */
  remembered?: readonly RememberedColumn[];
}
export interface MappingAsk { role: string; roleLabel: string; options: { column: string; sheet: string }[] }
export interface ImmediateReport {
  text: string;
  suggestions: string[];
  analysable: boolean;
  mapping?: MappingAsk;
  /** A saved column map was applied. The person can clear it. */
  usedMemory?: boolean;
}

const CHANGE = /\b(change[\s-]?over|changeover|set[\s-]?up|start[\s-]?up)\b/i;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const num = (n: number): string => {
  const r = Math.round(n * 10) / 10;
  const whole = Math.abs(r - Math.round(r)) < 0.05;
  return (whole ? Math.round(r) : r).toLocaleString('en-GB', { maximumFractionDigits: 1 });
};
const pct = (n: number): string => {
  const p = Math.round(n * 1000) / 10;
  return `${Number.isInteger(p) ? p.toFixed(0) : p.toFixed(1)}%`;
};
const ratioText = (n: number): string => {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};

export function minutesOf(v: Cell, header: string, alreadyMinutes = false): number | null {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  if (typeof v === 'string') {
    const t = v.trim();
    if (!t) return null;
    const hms = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(t);
    if (hms) {
      const h = Number(hms[1]);
      const m = Number(hms[2]);
      const s = hms[3] ? Number(hms[3]) : 0;
      if (m > 59 || s > 59) return null;
      return h * 60 + m + s / 60;
    }
    const tn = textNumber(t);
    if (tn && !tn.percent) {
      if (/^h/i.test(tn.unit)) return tn.value * 60;
      if (/^s/i.test(tn.unit)) return tn.value / 60;
      return tn.value;
    }
    const n = Number(t.replace(/,/g, ''));
    if (!Number.isFinite(n) || n < 0) return null;
    return scale(n, header, alreadyMinutes);
  }
  if (!Number.isFinite(v) || v < 0) return null;
  return scale(v, header, alreadyMinutes);
}

function scale(n: number, header: string, alreadyMinutes: boolean): number {
  if (alreadyMinutes) return n;
  const h = header.toLowerCase();
  if (/\b(hours?|hrs)\b/.test(h) && !/\b(mins?|minutes)\b/.test(h)) return n * 60;
  if (/\b(secs?|seconds)\b/.test(h)) return n / 60;
  return n;
}

export function numberOf(v: Cell): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  const t = v.trim();
  if (!t) return null;
  const tn = textNumber(t);
  if (tn && !tn.percent) return tn.value;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function clock(v: Cell): { abs: number | null; tod: number | null } | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  const hm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (hm) {
    const h = Number(hm[1]);
    const m = Number(hm[2]);
    if (m > 59 || h > 48) return null;
    return { abs: null, tod: h * 60 + m };
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(t);
  if (!iso) return null;
  return { abs: Date.UTC(+iso[1], +iso[2] - 1, +iso[3], +iso[4], +iso[5]), tod: +iso[4] * 60 + +iso[5] };
}

export function spanMinutes(a: Cell, b: Cell): number | null {
  const s = clock(a);
  const e = clock(b);
  if (!s || !e) return null;
  if (s.abs != null && e.abs != null) {
    const d = (e.abs - s.abs) / 60000;
    if (d > 0 && d <= 1440) return Math.round(d * 10) / 10;
  }
  if (s.tod != null && e.tod != null) {
    let d = e.tod - s.tod;
    if (d <= 0) d += 1440;
    if (d > 0 && d <= 1440) return Math.round(d * 10) / 10;
  }
  return null;
}

export function dayOf(v: Cell): string | null {
  if (typeof v === 'string') {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(v.trim());
    if (m && weekdayOf(m[1])) return m[1];
    const ms = textDate(v.trim());
    if (ms != null) {
      const iso = new Date(ms).toISOString().slice(0, 10);
      if (weekdayOf(iso)) return iso;
    }
  }
  return null;
}

function mondayOf(iso: string): string | null {
  if (!weekdayOf(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() - day + 1);
  return dt.toISOString().slice(0, 10);
}
const dayLabel = (iso: string): string => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};
const moved = (prev: number, last: number): 'higher' | 'lower' | 'flat' => {
  if (prev <= 0) return last > 0 ? 'higher' : 'flat';
  if (last > prev * 1.05) return 'higher';
  if (last < prev * 0.95) return 'lower';
  return 'flat';
};

function at(sheet: ImmediateSheet, picked: readonly Picked[], role: Role): { index: number; name: string; duration: boolean } | null {
  const hit = picked.find(p => p.sheet === sheet.name && p.role === role);
  if (!hit) return null;
  const index = sheet.columns.findIndex(c => c.name === hit.column);
  if (index < 0) return null;
  return { index, name: hit.column, duration: !!sheet.columns[index].duration };
}

function textAt(row: Cell[], index: number | undefined): string | null {
  if (index == null || index < 0) return null;
  const v = row[index];
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t : null;
}

function isTotal(row: Cell[]): boolean {
  return row.some(c => typeof c === 'string' && isTotalLabel(c));
}

function oneOf(values: number[]): number | null {
  const u = [...new Set(values.map(v => Math.round(v * 1000) / 1000))];
  return u.length === 1 ? u[0] : null;
}

interface Stop { reason: string | null; mins: number | null; line: string | null; shift: string | null; product: string | null; person: string | null; machine: string | null; day: string | null; changeover: boolean }

function stopsOf(sheet: ImmediateSheet, picked: readonly Picked[]): { stops: Stop[]; blankMins: number; fromSpan: boolean } {
  const reason = at(sheet, picked, 'reason');
  const down = at(sheet, picked, 'downtime');
  const start = at(sheet, picked, 'start');
  const end = at(sheet, picked, 'end');
  const line = at(sheet, picked, 'line');
  const shift = at(sheet, picked, 'shift');
  const product = at(sheet, picked, 'product');
  const person = at(sheet, picked, 'person');
  const machine = at(sheet, picked, 'machine');
  const date = at(sheet, picked, 'date');
  const fromSpan = !down && !!start && !!end;
  const stops: Stop[] = [];
  let blankMins = 0;
  for (const row of sheet.rows) {
    if (isTotal(row)) continue;
    const why = reason ? textAt(row, reason.index) : null;
    let mins: number | null = null;
    if (down) mins = minutesOf(row[down.index] ?? null, down.name, down.duration);
    else if (fromSpan && start && end) mins = spanMinutes(row[start.index] ?? null, row[end.index] ?? null);
    if (reason && !why && mins == null) continue;
    if ((down || fromSpan) && mins == null && (why || textAt(row, product?.index))) blankMins += 1;
    stops.push({
      reason: why,
      mins,
      line: textAt(row, line?.index),
      shift: textAt(row, shift?.index),
      product: textAt(row, product?.index),
      person: textAt(row, person?.index),
      machine: textAt(row, machine?.index),
      day: date ? dayOf(row[date.index] ?? null) : null,
      changeover: !!why && CHANGE.test(why),
    });
  }
  return { stops, blankMins, fromSpan };
}

function standout(stops: readonly Stop[]): string | null {
  const pairs: [keyof Stop, keyof Stop][] = [['product', 'shift'], ['product', 'line'], ['line', 'shift'], ['person', 'shift'], ['person', 'product']];
  let best: { ratio: number; a: string; high: string; low: string; only: boolean } | null = null;
  for (const [f, g] of pairs) {
    const groups = new Map<string, Map<string, { loss: number; n: number }>>();
    for (const s of stops) {
      if (s.mins == null || s.mins <= 0 || s.changeover) continue;
      const a = s[f];
      const b = s[g];
      if (typeof a !== 'string' || typeof b !== 'string') continue;
      const by = groups.get(a) ?? new Map();
      const cur = by.get(b) ?? { loss: 0, n: 0 };
      cur.loss += s.mins;
      cur.n += 1;
      by.set(b, cur);
      groups.set(a, by);
    }
    for (const [a, by] of groups) {
      const parts = [...by.entries()].filter(([, v]) => v.n >= 3 && v.loss > 0).sort((x, y) => y[1].loss - x[1].loss);
      if (parts.length < 2) continue;
      const ratio = parts[0][1].loss / parts[parts.length - 1][1].loss;
      if (ratio < 1.5) continue;
      const only = groups.size === 1;
      if (!best || ratio > best.ratio) best = { ratio, a, high: parts[0][0], low: parts[parts.length - 1][0], only };
    }
  }
  if (!best) return null;
  const times = `${ratioText(best.ratio)}× the minutes of ${best.low}`;
  return best.only ? `${best.high} loses ${times}.` : `${best.a} on ${best.high} loses ${times}.`;
}

function foundText(fileName: string, sheets: readonly ImmediateSheet[]): string {
  if (!sheets.length) return `I read ${fileName}. It has no sheet I can add up.`;
  const bits = sheets.slice(0, 4).map(s => {
    const cols = s.columns.map(c => c.name).filter(Boolean).slice(0, 8);
    return `${s.name}, ${s.rows.length.toLocaleString('en-GB')} rows${cols.length ? `: ${cols.join(', ')}` : ''}`;
  });
  return `I read ${fileName}. ${bits.join('. ')}. Nothing here is a downtime reason, minutes lost, or output I can add up.`;
}

function shiftShape(sheet: ImmediateSheet): boolean {
  const names = sheet.columns.map(c => c.name.toLowerCase().replace(/[_\s]+/g, ' '));
  const hints = ['sigma minutes', 'good packs', 'row type', 'planned co minutes', 'rate per min'];
  return hints.filter(h => names.includes(h)).length >= 2;
}

function csvOf(sheet: ImmediateSheet): string {
  const cell = (v: Cell) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [sheet.columns.map(c => cell(c.name)).join(','), ...sheet.rows.map(r => sheet.columns.map((_, i) => cell(r[i] ?? null)).join(','))].join('\n');
}

function moneyLine(input: ImmediateInput, rate: number, sigma: number, good: number, scrap: number, shortHint: boolean, gapSaid: boolean, maker = false): { lines: string[]; missing: string[]; report?: ReturnType<typeof runLossEngine> } {
  const line = input.line;
  const missing: string[] = [];
  const crew = line?.crew ?? 0;
  const wage = line?.wagePerHour ?? 0;
  if (!(crew > 0)) missing.push('crew size');
  if (!(wage > 0)) missing.push('£/hr');
  const margin = line?.marginPerPack;
  const scrapCost = line?.scrapPerPack;
  if (margin == null && shortHint) missing.push('contribution per pack');
  if (scrap > 0 && scrapCost == null) missing.push('scrap cost a reject');
  if (!(sigma > 0) || !(rate > 0) || good < 0) return { lines: [], missing };
  const report = runLossEngine({
    sigmaMinutes: sigma,
    goodPacks: good,
    rejectPacks: scrap,
    economics: {
      crew,
      wagePencePerHour: Math.round(wage * 100),
      burdenThousandths: Math.round(((line?.burden && line.burden > 0 ? line.burden : 1) * 1000)),
      ratePerMin: rate,
      ...(margin != null ? { marginPencePerPack: Math.round(margin * 100) } : {}),
      ...(scrapCost != null ? { scrapPencePerReject: Math.round(scrapCost * 100) } : {}),
    },
    structure: { plannedChangeoverMinutes: 0 },
  });
  const lines: string[] = [];
  lines.push(`OEE ${pct(report.oee)} of the ${num(report.availableMinutes ?? report.sigmaMinutes)} available minutes. Calculated.`);
  if (maker) lines.push("OEE performance is based on the maker's published rate.");
  if (!gapSaid) lines.push(`${num(report.shortPacks)} packs short of the ${num(report.expectedPacks)} the rate would make. Calculated.`);
  if (crew > 0 && wage > 0) {
    lines.push(`Idle labour ${formatPence(report.money.idleLabourPence)} for the minutes short of the rate. Calculated.`);
  }
  if (report.money.contributionPence != null) lines.push(`Lost contribution ${formatPence(report.money.contributionPence)} — kept apart from labour.`);
  if (report.money.scrapPence != null) lines.push(`Scrap ${formatPence(report.money.scrapPence)} from rejects — kept apart from labour and from contribution.`);
  if (missing.length) lines.push(`Still missing: ${missing.join(', ')}.`);
  lines.push('Planned changeover was not taken off the shift length. Assumed, because the file does not give it apart from the loss. Breaks were not in the file, so they stay in the shift length.');
  return { lines, missing, report };
}

function fromShiftFile(input: ImmediateInput): ImmediateReport | null {
  const sheet = input.sheets.find(shiftShape);
  if (!sheet) return null;
  const parsed = parseLossShiftCsv(csvOf(sheet));
  if (!(parsed.facts.sigmaMinutes > 0) || parsed.facts.goodPacks == null || parsed.facts.goodPacks < 0) return null;
  const rate = parsed.facts.ratePerMin ?? input.line?.packsPerMin ?? 0;
  const scrap = parsed.facts.rejectPacks ?? 0;
  const lines: string[] = [`Immediate loss report — ${input.fileName}`];
  const makerRate = parsed.facts.ratePerMin == null && input.line?.rateBasis === 'maker';
  const money = rate > 0 ? moneyLine(input, rate, parsed.facts.sigmaMinutes, parsed.facts.goodPacks, scrap, true, false, makerRate) : { lines: [] as string[], missing: ['a rate', 'crew size', '£/hr', 'contribution per pack'] };
  lines.push(money.missing.length ? 'Part counted — the shift is in. Some of the money is still missing.' : 'Counted — time, packs and money.');
  lines.push(`Shift length ${num(parsed.facts.sigmaMinutes)} minutes. Good packs ${num(parsed.facts.goodPacks)}. Measured.`);
  if (parsed.ledger.length) {
    const top = [...parsed.ledger].sort((a, b) => b.minutes - a.minutes).slice(0, 3);
    lines.push(`Top losses: ${top.map(r => `${r.label} ${num(r.minutes)} min`).join('. ')}.`);
  }
  if (rate > 0) {
    const how = parsed.facts.ratePerMin != null
      ? 'The rate is in the file. Measured.'
      : input.line?.rateBasis === 'maker'
        ? `The rate is ${num(rate)} packs a minute. It is the maker's published rate, not the factory's actual rate${input.line.makerTitle ? `, from “${input.line.makerTitle}”` : ''}.`
        : 'The rate is the line’s. Assumed for this file.';
    lines.push(how);
    lines.push(...money.lines);
  } else lines.push('OEE needs a rate. The file has no rate a minute, and Line economics has none.');
  if (parsed.refused.length) lines.push(`Rows left out: ${parsed.refused.slice(0, 3).join(' ')}`);
  const suggestions = money.missing.length ? ['Set Line economics', 'Start a project on the biggest loss', 'Show this as a Pareto'] : ['Start a project on the biggest loss', 'Show this as a Pareto'];
  lines.push(`Next: ${suggestions.join(', ').replace(/, ([^,]*)$/, ', or $1')}.`);
  return { text: lines.join('\n'), suggestions: suggestions.slice(0, 3), analysable: true };
}

/** The first message. Fully coded. A wide sheet is read as rows first; a sheet that is already long is the same object. */
export function lossReport(input: ImmediateInput): ImmediateReport {
  const shaped = reshapeForLoss(input.sheets);
  const report = writeLossReport(shaped.note ? { ...input, sheets: shaped.sheets } : input);
  if (!shaped.note) return report;
  const nl = report.text.indexOf('\n');
  const text = nl < 0 ? `${report.text}\n${shaped.note}` : `${report.text.slice(0, nl)}\n${shaped.note}${report.text.slice(nl)}`;
  return { ...report, text };
}

function writeLossReport(input: ImmediateInput): ImmediateReport {
  const shift = input.force ? null : fromShiftFile(input);
  if (shift) return shift;
  const guess = guessColumns(input.sheets.map(s => ({ name: s.name, columns: s.columns })), input.force, input.remembered);
  const mapping = askOfGuess(guess);
  const blocked = new Set(guess.ambiguous.map(a => `${a.sheet}:${a.role}`));
  const picked = guess.picked.filter(p => !blocked.has(`${p.sheet}:${p.role}`));
  const lossSheet = [...input.sheets].filter(s => at(s, picked, 'reason') && (at(s, picked, 'downtime') || (at(s, picked, 'start') && at(s, picked, 'end')))).sort((a, b) => b.rows.length - a.rows.length)[0];
  const outputSheet = [...input.sheets].filter(s => at(s, picked, 'planned') || at(s, picked, 'actual') || at(s, picked, 'good')).sort((a, b) => (at(b, picked, 'shiftLength') ? 1 : 0) - (at(a, picked, 'shiftLength') ? 1 : 0) || b.rows.length - a.rows.length)[0];
  if (!lossSheet && !outputSheet) {
    const text = foundText(input.fileName, input.sheets);
    const withMemory = guess.fromMemory.length ? `${text} ${memorySaid()}` : text;
    return mapping ? { text: `${withMemory} ${askSaid(mapping)}`, suggestions: mappingChips(mapping), analysable: false, mapping: askOf(mapping), ...(guess.fromMemory.length ? { usedMemory: true } : {}) } : { text: withMemory, suggestions: [], analysable: false, ...(guess.fromMemory.length ? { usedMemory: true } : {}) };
  }

  const read = lossSheet ? stopsOf(lossSheet, picked) : { stops: [] as Stop[], blankMins: 0, fromSpan: false };
  const timed = read.stops.filter(s => s.reason && s.mins != null);
  const lossTotal = timed.reduce((n, s) => n + (s.mins ?? 0), 0);
  const source: Source = {
    basis: 'imported',
    label: input.fileName,
    rows: timed.map(s => ({
      category: s.reason as string,
      mins: s.mins as number,
      events: 1,
      ...(s.line ? { line: s.line } : {}),
      ...(s.day ? { at: Date.parse(`${s.day}T00:00:00Z`) } : {}),
    })),
  };
  const pareto = timed.length ? paretoEvidence([source]) : undefined;
  const top = pareto?.sources[0]?.byTime?.slice(0, 3) ?? [];
  const patternRows: PatternRow[] = read.stops.map(s => ({
    dims: { line: s.line, weekday: s.day ? weekdayOf(s.day) : null, shift: s.shift, product: s.product, person: s.person, reason: s.reason },
    loss: s.mins,
    exposure: null,
    day: s.day,
  }));
  const pattern = patternRows.some(r => r.loss != null) ? patternOf(patternRows, { conditions: ['line', 'weekday', 'shift', 'product', 'person'], reason: 'reason' }) : undefined;

  const coRows = read.stops.filter(s => s.changeover && s.mins != null);
  const coMins = coRows.reduce((n, s) => n + (s.mins ?? 0), 0);

  const out = outputSheet ? outputTotals(outputSheet, picked) : null;
  const sigma = out?.sigma ?? 0;
  const good = out?.good ?? null;
  const scrap = out?.scrap ?? 0;
  const planned = out?.planned ?? null;
  const actual = out?.actual ?? null;
  const rateChoice = chooseRate(outputSheet, picked, input.line, planned, sigma);
  const hasPacks = good != null || actual != null;
  const hasTime = lossTotal > 0 || sigma > 0;
  const downtimeOnly = !outputSheet && !out?.sigma && lossTotal > 0;
  const missingForHint = !(input.line?.crew && input.line.wagePerHour);
  const lines: string[] = [`Immediate loss report — ${input.fileName}`];
  if (hasTime && hasPacks && missingForHint) lines.push('Part counted — the time and the packs are in. The money is still missing.');
  else if (hasTime && hasPacks) lines.push('Counted — time, packs and money.');
  else if (hasTime) lines.push('Counted — the minutes are in. The packs are not in this file.');
  else lines.push('Part counted — the packs are in. The minutes lost are not.');

  if (input.sheets.some(s => s.rowCount != null && s.rowCount > s.rows.length)) lines.push('The first 8,000 rows were read. The sheet has more.');
  const used = picked.filter(p => (lossSheet && p.sheet === lossSheet.name) || (outputSheet && p.sheet === outputSheet.name)).slice(0, 8);
  if (used.length) lines.push(`Columns: ${used.map(p => `${ROLE_LABEL[p.role]} “${p.column}”`).join(', ')}.`);

  if (downtimeOnly && pareto?.says) {
    lines.push(pareto.says);
    if (read.fromSpan) lines.push('The minutes are calculated from the start and the end.');
  } else if (lossTotal > 0) {
    const how = read.fromSpan ? 'Calculated from start and end.' : 'Measured.';
    lines.push(`On the floor, ${num(lossTotal)} minutes were lost. ${how}`);
    if (top.length) lines.push(`Top losses: ${top.map(r => `${r.category} ${num(r.mins ?? 0)} min, ${Math.round(r.share * 100)}%`).join('. ')}.`);
    const perHour = labourPerHour(input.line);
    if (top.length && perHour != null) lines.push(`Idle labour on those, from the line’s crew and wage: ${top.map(r => `${r.category} ${formatPence(labourPenceForMinutes(perHour, r.mins ?? 0))}`).join('. ')}. Kept apart from contribution.`);
    if (read.blankMins) lines.push(`${num(read.blankMins)} ${read.blankMins === 1 ? 'row had' : 'rows had'} no minutes recorded, so ${read.blankMins === 1 ? 'it stays' : 'they stay'} out of the total.`);
  }
  if (!downtimeOnly && pattern?.sits) lines.push(`The minutes sit with ${pattern.sits.value}: ${num(pattern.sits.loss)} of ${num(pattern.totalLoss)}.`);
  const stand = standout(read.stops);
  if (stand) lines.push(stand);
  const people = new Map<string, number>();
  for (const s of read.stops) if (s.person && s.mins != null) people.set(s.person, (people.get(s.person) ?? 0) + s.mins);
  const personTop = [...people.entries()].sort((a, b) => b[1] - a[1]);
  if (personTop.length >= 2 && lossTotal > 0 && personTop[0][1] / lossTotal >= 0.7) lines.push(`${personTop[0][0]} holds ${num(personTop[0][1])} of the ${num(lossTotal)} minutes.`);
  const machines = new Map<string, { mins: number; n: number }>();
  for (const s of read.stops) {
    if (!s.machine || s.mins == null) continue;
    const cur = machines.get(s.machine) ?? { mins: 0, n: 0 };
    cur.mins += s.mins;
    cur.n += 1;
    machines.set(s.machine, cur);
  }
  const machineTop = [...machines.entries()].filter(([, v]) => v.n >= 3).sort((a, b) => b[1].mins - a[1].mins);
  if (machineTop.length >= 2 && machineTop[1][1].mins > 0 && machineTop[0][1].mins >= machineTop[1][1].mins * 1.5) lines.push(`${machineTop[0][0]} loses ${ratioText(machineTop[0][1].mins / machineTop[1][1].mins)}× the minutes of ${machineTop[1][0]}.`);
  if (coRows.length) lines.push(`Changeovers: ${num(coRows.length)}, ${num(coMins)} minutes. Measured.`);
  const weeks = weekTotals(read.stops.map(s => ({ day: s.day, n: s.mins })));
  if (weeks.length >= 2) {
    const prev = weeks[weeks.length - 2];
    const last = weeks[weeks.length - 1];
    lines.push(`The week of ${dayLabel(prev.key)} lost ${num(prev.n)} minutes; the week of ${dayLabel(last.key)} lost ${num(last.n)}. ${cap(moved(prev.n, last.n))}.`);
  }
  const linesNamed = [...new Set(read.stops.map(s => s.line).filter((x): x is string => !!x))];
  if (linesNamed.length === 1) lines.push(`All of this is on ${linesNamed[0]}.`);

  if (planned != null && (actual != null || good != null)) {
    const made = actual ?? good ?? 0;
    const gap = planned - made;
    lines.push(`Planned ${num(planned)} packs, made ${num(made)}. ${gap >= 0 ? `${num(gap)} packs short` : `${num(-gap)} packs over`}. The planned and the made are measured. The gap is calculated.`);
  } else if (actual != null || good != null) {
    lines.push(`Made ${num((good ?? actual) as number)} packs. Measured. No plan is in the file, so the gap is not known.`);
  }
  if (out?.scrapKnown && scrap === 0) lines.push('Rejects were 0. Measured.');
  let rate = 0;
  let rateSaid = '';
  if (rateChoice) {
    rate = rateChoice.rate;
    rateSaid = rateChoice.said;
  }
  const gapSaid = planned != null && (actual != null || good != null);
  const money = rate > 0 && sigma > 0 && good != null ? moneyLine(input, rate, sigma, good, out?.scrapKnown ? scrap : 0, (planned ?? 0) > (good ?? 0), gapSaid, rateChoice?.from === 'maker') : null;
  if (rateSaid) lines.push(rateSaid);
  if (money) {
    const avail = money.report?.availableMinutes ?? sigma;
    const run = out?.run ?? null;
    if (run != null && avail > 0 && run <= avail * 1.02) {
      const a = run / avail;
      const madeCount = (good ?? 0) + (out?.scrapKnown ? scrap : 0);
      const p = out?.scrapKnown && run > 0 ? madeCount / (run * rate) : null;
      const q = out?.scrapKnown && madeCount > 0 ? (good ?? 0) / madeCount : null;
      lines.push(`Availability ${pct(a)}${p != null ? `, performance ${pct(p)}` : ''}${q != null ? `, quality ${pct(q)}` : ''}. Calculated.`);
    } else if (good != null) lines.push('Availability, performance and quality are not split. The file does not give run time apart from the shift.');
    lines.push(...money.lines);
  } else if (hasTime && !hasPacks) {
    lines.push('The output is not in this file, so the packs, the rate and the money are not said.');
  } else if (hasPacks && !(sigma > 0)) {
    lines.push('OEE needs the shift length or the run time. Neither is in the file.');
  }
  const unlock: string[] = [];
  if (!lossSheet) unlock.push('a downtime reason and its minutes');
  if (!hasPacks) unlock.push('planned and actual output');
  if (!(sigma > 0)) unlock.push('the shift length');
  if (!rate) unlock.push('a rate, or Line economics');
  if (unlock.length) lines.push(`I cannot say everything yet. ${cap(unlock[0])} would unlock the next figure${unlock.length > 1 ? `, and so would ${unlock.slice(1).join(', ')}` : ''}.`);

  const suggestions: string[] = [];
  if (money?.missing.length || !rate) suggestions.push('Set Line economics');
  if (top[0]) suggestions.push(`Start a project on ${top[0].category}`);
  else suggestions.push('Start a project on the biggest loss');
  if (!hasPacks || !(sigma > 0)) suggestions.push('Add the output and the shift length');
  else suggestions.push('Show this as a Pareto');
  const next = suggestions.slice(0, 3);
  lines.push(`Next: ${next.join(', ').replace(/, ([^,]*)$/, ', or $1')}.`);
  if (guess.fromMemory.length) lines.push(memorySaid());
  if (mapping) {
    lines.push(askSaid(mapping));
    return { text: lines.join('\n'), suggestions: mappingChips(mapping), analysable: hasTime || hasPacks, mapping: askOf(mapping), ...(guess.fromMemory.length ? { usedMemory: true } : {}) };
  }
  const chips = guess.fromMemory.length ? ['Choose the columns again', ...next].slice(0, 3) : next;
  return { text: lines.join('\n'), suggestions: chips, analysable: hasTime || hasPacks || coRows.length > 0, ...(guess.fromMemory.length ? { usedMemory: true } : {}) };
}

function outputTotals(sheet: ImmediateSheet, picked: readonly Picked[]): { sigma: number; run: number | null; good: number | null; actual: number | null; planned: number | null; scrap: number; scrapKnown: boolean; mixedLength: boolean } {
  const date = at(sheet, picked, 'date');
  const shift = at(sheet, picked, 'shift');
  const line = at(sheet, picked, 'line');
  const length = at(sheet, picked, 'shiftLength');
  const runC = at(sheet, picked, 'run');
  const plannedC = at(sheet, picked, 'planned');
  const actualC = at(sheet, picked, 'actual');
  const goodC = at(sheet, picked, 'good');
  const scrapC = at(sheet, picked, 'scrap');
  const buckets = new Map<string, number[]>();
  let run = 0;
  let runN = 0;
  let planned = 0;
  let plannedN = 0;
  let actual = 0;
  let actualN = 0;
  let good = 0;
  let goodN = 0;
  let scrap = 0;
  let scrapN = 0;
  let mixed = false;
  sheet.rows.forEach((row, i) => {
    if (isTotal(row)) return;
    const key = [date ? dayOf(row[date.index] ?? null) : '', textAt(row, shift?.index) ?? '', textAt(row, line?.index) ?? ''].join('|') || `row-${i}`;
    if (length) {
      const n = minutesOf(row[length.index] ?? null, length.name, length.duration);
      if (n != null) {
        const list = buckets.get(key) ?? [];
        list.push(n);
        buckets.set(key, list);
      }
    }
    const add = (v: number | null, into: 'run' | 'planned' | 'actual' | 'good' | 'scrap') => {
      if (v == null) return;
      if (into === 'run') { run += v; runN += 1; }
      if (into === 'planned') { planned += v; plannedN += 1; }
      if (into === 'actual') { actual += v; actualN += 1; }
      if (into === 'good') { good += v; goodN += 1; }
      if (into === 'scrap') { scrap += v; scrapN += 1; }
    };
    if (runC) add(minutesOf(row[runC.index] ?? null, runC.name, runC.duration), 'run');
    if (plannedC) add(numberOf(row[plannedC.index] ?? null), 'planned');
    if (actualC) add(numberOf(row[actualC.index] ?? null), 'actual');
    if (goodC) add(numberOf(row[goodC.index] ?? null), 'good');
    if (scrapC && numberOf(row[scrapC.index] ?? null) != null) add(numberOf(row[scrapC.index] ?? null), 'scrap');
  });
  let sigma = 0;
  for (const list of buckets.values()) {
    const uniq = new Set(list.map(n => Math.round(n * 1000) / 1000));
    if (uniq.size === 1) sigma += list[0];
    else { sigma += list.reduce((a, b) => a + b, 0); mixed = true; }
  }
  const goodPacks = goodN ? good : (actualN && scrapC ? null : (actualN ? actual : null));
  return {
    sigma, mixedLength: mixed, run: runN ? run : null,
    good: goodN ? good : goodPacks, actual: actualN ? actual : null, planned: plannedN ? planned : null,
    scrap, scrapKnown: !!scrapC && scrapN > 0 || (!!scrapC && scrap === 0 && sheet.rows.some(r => scrapC && numberOf(r[scrapC.index] ?? null) === 0)),
  };
}

function chooseRate(sheet: ImmediateSheet | undefined, picked: readonly Picked[], line: LineMoney | undefined, planned: number | null, sigma: number): { rate: number; said: string; from: 'file' | 'line' | 'maker' | 'planned' } | null {
  if (sheet) {
    const rateC = at(sheet, picked, 'rate');
    if (rateC) {
      const values = sheet.rows.map(r => numberOf(r[rateC.index] ?? null)).filter((n): n is number => n != null && n > 0);
      const one = oneOf(values.map(v => /\b(hour|hr)\b/i.test(rateC.name) ? v / 60 : v));
      if (one != null) return { rate: one, said: `The rate is ${num(one)} packs a minute, from “${rateC.name}”. ${/\b(hour|hr)\b/i.test(rateC.name) ? 'Calculated from a rate an hour.' : 'Measured.'}`, from: 'file' };
      if (values.length > 1) {
        /* fall through — a total rate is worked from the totals, and the mix is said */
      }
    }
  }
  if (line?.packsPerMin && line.packsPerMin > 0) {
    if (line.rateBasis === 'maker') {
      return { rate: line.packsPerMin, said: `The rate is ${num(line.packsPerMin)} packs a minute. It is the maker's published rate, not the factory's actual rate${line.makerTitle ? `, from “${line.makerTitle}”` : ''}.`, from: 'maker' };
    }
    return { rate: line.packsPerMin, said: `The rate is ${num(line.packsPerMin)} packs a minute, from Line economics. Assumed for this file.`, from: 'line' };
  }
  if (planned != null && planned > 0 && sigma > 0) return { rate: planned / sigma, said: `The rate is ${num(planned / sigma)} packs a minute. Estimated: planned packs divided by the shift minutes.`, from: 'planned' };
  return null;
}

/** The file itself names a rate. A maker's published rate is not offered over that column. */
export function fileCarriesRate(input: ImmediateInput): boolean {
  const sheets = reshapeForLoss(input.sheets).sheets;
  const guess = guessColumns(sheets.map(s => ({ name: s.name, columns: s.columns })), input.force, input.remembered);
  if (guess.picked.some(p => p.role === 'rate') || guess.ambiguous.some(a => a.role === 'rate')) return true;
  return sheets.some(s => shiftShape(s) && s.columns.some(c => /\brate\b/i.test(c.name)));
}

function weekTotals(rows: { day: string | null; n: number | null }[]): { key: string; n: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    if (!r.day || r.n == null) continue;
    const key = mondayOf(r.day);
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + r.n);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, n]) => ({ key, n }));
}

function labourPerHour(line?: LineMoney): number | undefined {
  if (!line?.crew || !line.wagePerHour) return undefined;
  const burden = line.burden && line.burden > 0 ? line.burden : 1;
  return perHourLabourPence(line.crew, Math.round(line.wagePerHour * 100), Math.round(burden * 1000));
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The words on a mapping card. The column named is then the one the report uses. */
export function columnChoice(text: string): { column: string; sheet: string; roleLabel: string } | null {
  const m = /^Use “(.+?)” on (.+?) as the (.+?)\.?$/.exec(text.trim());
  return m ? { column: m[1], sheet: m[2], roleLabel: m[3] } : null;
}

type Ask = Ambiguous & { fromValues?: boolean };

function askOfGuess(guess: { ambiguous: Ambiguous[]; suggestions: Suggested[] }): Ask | undefined {
  if (guess.ambiguous[0]) return guess.ambiguous[0];
  const s = guess.suggestions[0];
  if (!s) return undefined;
  return { role: s.role, roleLabel: s.roleLabel, sheet: s.sheet, columns: [...s.columns], fromValues: true };
}

const memorySaid = () => 'I have used the columns you confirmed for this layout. Say Choose the columns again to pick them once more.';
const unsure = (a: { roleLabel: string; columns: string[] }) => `I am not sure which column is the ${a.roleLabel} — ${a.columns.join(' and ')} both look like it. I have not added either up.`;
function askSaid(a: Ask): string {
  if (!a.fromValues) return unsure(a);
  if (a.columns.length === 1) return `“${a.columns[0]}” on ${a.sheet} looks like the ${a.roleLabel}, from the values. I have not added it up.`;
  return `I am not sure which column is the ${a.roleLabel} — ${a.columns.join(' and ')} both look like it from the values. I have not added either up.`;
}
const askOf = (a: Ask): MappingAsk => ({ role: a.role, roleLabel: a.roleLabel, options: a.columns.map(column => ({ column, sheet: a.sheet })) });
const mappingChips = (a: { roleLabel: string; columns: string[]; sheet: string }) => a.columns.map(column => `Use “${column}” on ${a.sheet} as the ${a.roleLabel}`);
