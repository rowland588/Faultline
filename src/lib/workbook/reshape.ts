/* A WIDE SHEET, READ AS ROWS, FOR THE IMMEDIATE LOSS REPORT. Some files lay the stops out sideways: one column
 * per reason, or the dates across the top, or the field names down the side and the records across. The loss report
 * reads a long table — a row a stop, the reason and the minutes in their own columns. This turns those three layouts
 * into that table, in code, before the columns are guessed. A sheet that is already long, or that does not clear a
 * conservative bar, is handed back as the same object: a false reading is worse than a miss.
 *
 * The reader's column types are trusted (`type: 'number'` is a number). A column the reader called text, a date, or
 * mixed is not melted as minutes. Headers are matched through guessColumns, so a planned, actual, good, scrap, run,
 * shift length or rate column is never taken for a reason. */

import { guessColumns, type Role } from '../immediate/guessColumns';
import { isSummaryHeading, isTotalLabel, periodOf, textNumber } from './textCells';

export type WideCell = number | string | boolean | null;
export interface WideColumn { name: string; type?: string; duration?: boolean }
export interface WideSheet {
  name: string;
  columns: WideColumn[];
  rows: WideCell[][];
  rowCount?: number;
}

/** The bars. A sheet must clear all of them for its layout. They are tight on purpose. */
export const RESHAPE = {
  /** Numeric columns whose headers are not a known measure, before a reason matrix is read. */
  minReasonColumns: 4,
  /** Those columns, as a share of the sheet's numeric columns (totals left out). */
  reasonShare: 0.75,
  /** Date headers in one run, before dates-across is read. */
  minDateColumns: 4,
  /** Text columns to the left of a date run. More than this and the sheet is not a simple grid. */
  maxLabelColumns: 3,
  /** A cell above this is not a stop's minutes (a day is 1,440). Ninety in a hundred must sit at or under it. */
  minuteCap: 1440,
  withinShare: 0.9,
  /** The middle of the filled cells. Above six hours, the column is more like a quantity than a stop. */
  medianCap: 360,
  /** Filled cells that are fractions between 0 and 1 — a rate or a share, not minutes. */
  fractionShare: 0.5,
  /** Filled minute cells the sheet must hold, so one stray number is not a layout. */
  minPositive: 3,
  /** Known output columns (planned, actual, good, scrap, run, shift length, rate, …). Two or more and it is an output sheet. */
  productionBlock: 2,
  /** Field names down the side, and how many of them must be ones the loss report already knows. */
  minFields: 4,
  fieldShare: 0.6,
  /** Records across the top. One record is a form, and is left alone. */
  minRecords: 2,
  /** Headings that run in a series (Line 1, Line 2, Head 1) — not reasons. */
  seriesShare: 0.75,
} as const;

const ID_ROLES = new Set<Role>(['date', 'shift', 'line', 'product', 'machine', 'person']);
/** Measures a wide reason column must not be. Changeover is absent on purpose: in this layout it is a reason. */
const MEASURE_ROLES = new Set<Role>([
  'planned', 'actual', 'good', 'scrap', 'run', 'shiftLength', 'rate', 'crewSize', 'margin', 'wage',
  'downtime', 'start', 'end',
]);
const PRODUCTION_ROLES = new Set<Role>(['planned', 'actual', 'good', 'scrap', 'run', 'shiftLength', 'rate', 'crewSize', 'margin', 'wage']);
/** A transposed sheet is only worth reading when it holds something the loss report can add up. */
const USEFUL_ROLES = new Set<Role>(['downtime', 'reason', 'planned', 'actual', 'good', 'scrap', 'run', 'shiftLength', 'start', 'end', 'changeover']);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_WORD = '(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?';

export interface DateHeading { iso?: string; label: string }

const roleCache = new Map<string, Role | undefined>();

/** The role guessColumns would give this header on its own, if it clears the same bar. */
function headerRole(name: string, type?: string): Role | undefined {
  const key = `${type ?? ''}\u0000${name}`;
  if (roleCache.has(key)) return roleCache.get(key);
  const guessed = guessColumns([{ name: 's', columns: [{ name, ...(type ? { type } : {}) }] }]);
  const role = guessed.picked[0]?.role;
  roleCache.set(key, role);
  return role;
}

function norm(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

/** A heading the reader invented, or a blank corner. Not a reason and not a field. */
function genericHeader(name: string): boolean {
  const n = norm(name).toLowerCase();
  return !n || /^column [a-z]{1,3}$/.test(n) || n === 'field' || n === 'label';
}

function isTotalHeading(name: string): boolean {
  return isSummaryHeading(name) || isTotalLabel(name);
}

function seriesMember(name: string): boolean {
  const n = norm(name).toLowerCase();
  if (/^(?:line|shift|sku|product|machine|station|head|sample|check|reading)\b/.test(n) && /\d/.test(n)) return true;
  return /^(?:line|shift)\s+[a-z]$/.test(n);
}

function monthIndex(word: string): number {
  return MONTHS.indexOf(word.slice(0, 3).toLowerCase());
}

function isoOf(day: number, month: number, explicit: number | undefined, now: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year: number;
  if (explicit != null) {
    year = explicit < 100 ? 2000 + explicit : explicit;
    if (year < 1990 || year > 2100) return null;
  } else {
    year = new Date(now).getUTCFullYear();
    const ahead = Date.UTC(year, month - 1, day);
    if (ahead > now + 31 * 86_400_000) year -= 1;
  }
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) return null;
  return back.toISOString().slice(0, 10);
}

/** A heading that is a day, a week, or a short date. Months, quarters and years are not — those grids are left alone. */
export function dateHeading(heading: string, now = Date.now()): DateHeading | null {
  const t = norm(heading);
  if (!t || t.length > 32 || isTotalHeading(t)) return null;
  const period = periodOf(t);
  if (period && (period.kind === 'date' || period.kind === 'week' || period.kind === 'day')) {
    if (period.ms != null) {
      const iso = new Date(period.ms).toISOString().slice(0, 10);
      return { iso, label: iso };
    }
    return { label: period.label };
  }
  let m = /^(\d{1,2})[/.-](\d{1,2})$/.exec(t);
  if (m) {
    let day = Number(m[1]);
    let month = Number(m[2]);
    if (month > 12 && day <= 12) { const swap = day; day = month; month = swap; }
    const iso = isoOf(day, month, undefined, now);
    return iso ? { iso, label: iso } : null;
  }
  m = new RegExp(`^${DAY_WORD}\\.?\\s+(\\d{1,2})\\s+([A-Za-z]{3,9})(?:\\s+(\\d{2,4}))?$`, 'i').exec(t);
  if (m) {
    const iso = isoOf(Number(m[1]), monthIndex(m[2]) + 1, m[3] ? Number(m[3]) : undefined, now);
    return iso ? { iso, label: iso } : null;
  }
  m = /^(\d{1,2})\s+([A-Za-z]{3,9})(?:\s+(\d{2,4}))?$/.exec(t);
  if (m && monthIndex(m[2]) >= 0) {
    const iso = isoOf(Number(m[1]), monthIndex(m[2]) + 1, m[3] ? Number(m[3]) : undefined, now);
    return iso ? { iso, label: iso } : null;
  }
  return null;
}

function cellText(v: WideCell | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Minutes in a cell. A blank is nothing. A percentage is not minutes. Hours and seconds are turned into minutes. */
function asMinutes(v: WideCell | undefined): number | null {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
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
  const parsed = textNumber(t);
  if (!parsed || parsed.percent) return null;
  if (/^h/i.test(parsed.unit)) return parsed.value * 60;
  if (/^s/i.test(parsed.unit)) return parsed.value / 60;
  return parsed.value;
}

function isTotalRow(row: readonly WideCell[]): boolean {
  return row.some(c => typeof c === 'string' && isTotalLabel(c));
}

function dataRows(sheet: WideSheet): readonly (readonly WideCell[])[] {
  return sheet.rows.filter(r => !isTotalRow(r));
}

/** The reader said this column is numbers, or nearly every filled cell reads as one. Mixed is not trusted. */
function numericBody(sheet: WideSheet, index: number): boolean {
  const col = sheet.columns[index];
  if (col?.type === 'number') return true;
  if (col?.type) return false;
  let seen = 0;
  let nums = 0;
  for (const row of sheet.rows) {
    const v = row[index];
    if (v == null || v === '') continue;
    seen += 1;
    if (asMinutes(v) != null) nums += 1;
  }
  return seen > 0 && nums / seen >= 0.8;
}

function minuteLike(values: readonly number[]): boolean {
  if (values.length < RESHAPE.minPositive) return false;
  const within = values.filter(v => v <= RESHAPE.minuteCap).length;
  if (within / values.length < RESHAPE.withinShare) return false;
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  if (median > RESHAPE.medianCap) return false;
  const fractions = values.filter(v => v > 0 && v < 1).length;
  if (fractions / values.length >= RESHAPE.fractionShare) return false;
  return true;
}

function lineLike(values: readonly string[]): boolean {
  const filled = values.filter(Boolean);
  if (filled.length < 2) return false;
  return filled.filter(v => /^line\b/i.test(v)).length / filled.length >= 0.6;
}

interface Hit { sheet: WideSheet; kind: 'reasons' | 'dates' | 'sideways'; count: number }

function columnOf(name: string, type: string): WideColumn {
  return { name, type };
}

function alreadyLong(sheet: WideSheet, roles: readonly (Role | undefined)[]): boolean {
  if (!roles.includes('reason')) return false;
  if (roles.includes('downtime') || sheet.columns.some(c => c.duration)) return true;
  return roles.includes('start') && roles.includes('end');
}

/** One column per stop reason, beside a date, a shift, a line, a product, a machine or a person.
 * A text column already named as the reason means the sheet is long, so it is left. A numeric column
 * whose heading is a reason word ("Failure", "Alarm") is still one of the reason columns. */
function tryReasons(sheet: WideSheet, roles: readonly (Role | undefined)[]): Hit | null {
  if (roles.some((role, i) => role === 'reason' && !numericBody(sheet, i))) return null;
  if (roles.filter(r => r && PRODUCTION_ROLES.has(r)).length >= RESHAPE.productionBlock) return null;
  const data = dataRows(sheet);
  if (!data.length) return null;
  const carry: number[] = [];
  const candidates: { index: number; name: string }[] = [];
  let numeric = 0;
  for (let i = 0; i < sheet.columns.length; i += 1) {
    const col = sheet.columns[i];
    const role = roles[i];
    if (isTotalHeading(col.name)) continue;
    const identity = (!!role && ID_ROLES.has(role)) || col.type === 'date';
    if (identity && !genericHeader(col.name)) { carry.push(i); continue; }
    if (!numericBody(sheet, i)) {
      if (!genericHeader(col.name) && !role) carry.push(i);
      continue;
    }
    if (genericHeader(col.name)) continue;
    numeric += 1;
    if (role && MEASURE_ROLES.has(role)) continue;
    if (dateHeading(col.name) || periodOf(norm(col.name))) continue;
    const name = norm(col.name);
    if (name.length > 48 || !/[a-z]/i.test(name)) continue;
    candidates.push({ index: i, name });
  }
  const hasId = carry.some(i => (!!roles[i] && ID_ROLES.has(roles[i] as Role)) || sheet.columns[i].type === 'date');
  if (!hasId) return null;
  if (candidates.length < RESHAPE.minReasonColumns) return null;
  if (numeric === 0 || candidates.length / numeric < RESHAPE.reasonShare) return null;
  if (candidates.filter(c => seriesMember(c.name)).length / candidates.length >= RESHAPE.seriesShare) return null;
  const positives: number[] = [];
  for (const row of data) {
    for (const c of candidates) {
      const n = asMinutes(row[c.index]);
      if (n != null && n > 0) positives.push(n);
    }
  }
  if (!minuteLike(positives)) return null;
  const rows: WideCell[][] = [];
  for (const row of data) {
    const kept = carry.map(i => row[i] ?? null);
    for (const c of candidates) {
      const n = asMinutes(row[c.index]);
      if (n == null || n <= 0) continue;
      rows.push([...kept, c.name, n]);
    }
  }
  if (!rows.length) return null;
  const columns: WideColumn[] = [
    ...carry.map(i => {
      const src = sheet.columns[i];
      return { name: src.name, ...(src.type ? { type: src.type } : {}), ...(src.duration ? { duration: true } : {}) };
    }),
    columnOf('Stop reason', 'text'),
    columnOf('Downtime minutes', 'number'),
  ];
  return { kind: 'reasons', count: candidates.length, sheet: { name: sheet.name, columns, rows, rowCount: rows.length } };
}

/** Dates, weeks or weekdays across the top. The rows are reasons or lines. The cells are minutes. */
function tryDates(sheet: WideSheet): Hit | null {
  const marked = sheet.columns.map((c, index) => ({ c, index, date: dateHeading(c.name), total: isTotalHeading(c.name) }));
  const body = marked.filter(x => !x.total);
  const firstDate = body.findIndex(x => x.date);
  if (firstDate <= 0) return null;
  const labels = body.slice(0, firstDate);
  const dates = body.slice(firstDate);
  if (labels.length > RESHAPE.maxLabelColumns || dates.length < RESHAPE.minDateColumns) return null;
  if (!dates.every(x => x.date && numericBody(sheet, x.index))) return null;
  const data = dataRows(sheet);
  if (!data.length) return null;
  const primary = labels.map(l => data.map(r => cellText(r[l.index])).filter(Boolean));
  const fieldish = primary[0] ?? [];
  const matched = fieldish.filter(v => headerRole(v)).length;
  if (fieldish.length >= 2 && matched / fieldish.length >= 0.5) return null;
  const positives: number[] = [];
  for (const row of data) {
    for (const d of dates) {
      const n = asMinutes(row[d.index]);
      if (n != null && n > 0) positives.push(n);
    }
  }
  if (!minuteLike(positives)) return null;

  const reasonLabel = labels.find(l => headerRole(l.c.name, l.c.type) === 'reason') ?? labels[labels.length - 1];
  const reasonRole = headerRole(reasonLabel.c.name, reasonLabel.c.type);
  const reasonName = reasonRole === 'reason' && !genericHeader(reasonLabel.c.name) ? reasonLabel.c.name : 'Stop reason';
  const specs: { name: string; type: string; index: number }[] = [];
  const seen = new Set<string>();
  const add = (name: string, type: string, index: number) => {
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    specs.push({ name, type, index });
  };
  for (const l of labels) {
    const role = headerRole(l.c.name, l.c.type);
    const values = data.map(r => cellText(r[l.index]));
    if (l.index === reasonLabel.index) {
      add(reasonName, 'text', l.index);
      if (role && ID_ROLES.has(role) && reasonName !== l.c.name) add(l.c.name, l.c.type ?? 'text', l.index);
      else if (reasonName === 'Stop reason' && lineLike(values)) add(role === 'line' && !genericHeader(l.c.name) ? l.c.name : 'Line', 'text', l.index);
      continue;
    }
    if (role && ID_ROLES.has(role)) add(l.c.name, l.c.type ?? 'text', l.index);
  }
  const dated = dates.every(d => d.date?.iso);
  const columns: WideColumn[] = [...specs.map(s => columnOf(s.name, s.type)), columnOf('Date', dated ? 'date' : 'text'), columnOf('Downtime minutes', 'number')];
  const rows: WideCell[][] = [];
  for (const row of data) {
    for (const d of dates) {
      const n = asMinutes(row[d.index]);
      if (n == null || n <= 0) continue;
      const head = d.date as DateHeading;
      rows.push([...specs.map(s => row[s.index] ?? null), head.iso ?? head.label, n]);
    }
  }
  if (!rows.length) return null;
  return { kind: 'dates', count: dates.length, sheet: { name: sheet.name, columns, rows, rowCount: rows.length } };
}

function inferType(values: readonly WideCell[]): string {
  const filled = values.filter(v => v != null && v !== '');
  if (!filled.length) return 'text';
  if (filled.every(v => asMinutes(v) != null && typeof v !== 'boolean')) return 'number';
  if (filled.every(v => typeof v === 'string' && (/^\d{4}-\d{2}-\d{2}/.test(v.trim()) || dateHeading(v)?.iso))) return 'date';
  return 'text';
}

/** Field names down the first column, one record a column. */
function trySideways(sheet: WideSheet): Hit | null {
  if (sheet.columns.length < RESHAPE.minRecords + 1) return null;
  const first = sheet.columns[0];
  if (first.type === 'number' || first.type === 'date') return null;
  const data = dataRows(sheet);
  const labels = data.map(row => cellText(row[0]));
  const filled = labels.filter(Boolean);
  if (filled.length < RESHAPE.minFields || filled.length < data.length * 0.8) return null;
  if (new Set(filled.map(v => v.toLowerCase())).size < filled.length * 0.8) return null;
  const roles = filled.map(v => headerRole(v));
  const known = roles.filter((r): r is Role => !!r);
  if (known.length < RESHAPE.minFields || known.length / filled.length < RESHAPE.fieldShare) return null;
  if (!known.some(r => USEFUL_ROLES.has(r))) return null;
  const records = sheet.columns.map((c, index) => ({ c, index })).filter(x => x.index > 0 && !isTotalHeading(x.c.name));
  if (records.length < RESHAPE.minRecords) return null;
  const kept = records.filter(rec => data.some(row => {
    const v = row[rec.index];
    return v != null && v !== '';
  }));
  if (kept.length < RESHAPE.minRecords) return null;
  const fields = data.map((row, i) => ({ label: labels[i], row })).filter(f => f.label && !isTotalHeading(f.label));
  const hasDate = fields.some(f => headerRole(f.label) === 'date');
  const heads = kept.map(rec => dateHeading(rec.c.name));
  const headDates = !hasDate && heads.every(h => h);
  const columns: WideColumn[] = [];
  if (headDates) columns.push(columnOf('Date', heads.every(h => h?.iso) ? 'date' : 'text'));
  for (const f of fields) {
    const values = kept.map(rec => f.row[rec.index] ?? null);
    columns.push(columnOf(f.label, inferType(values)));
  }
  const rows: WideCell[][] = kept.map((rec, r) => {
    const cells: WideCell[] = [];
    if (headDates) {
      const head = heads[r] as DateHeading;
      cells.push(head.iso ?? head.label);
    }
    for (const f of fields) cells.push(f.row[rec.index] ?? null);
    return cells;
  });
  if (!rows.length) return null;
  return { kind: 'sideways', count: rows.length, sheet: { name: sheet.name, columns, rows, rowCount: rows.length } };
}

function reshapeSheet(sheet: WideSheet): Hit | null {
  if (sheet.columns.length < 3 || sheet.rows.length < 1) return null;
  const roles = sheet.columns.map(c => headerRole(c.name, c.type));
  if (alreadyLong(sheet, roles)) return null;
  return trySideways(sheet) ?? tryReasons(sheet, roles) ?? tryDates(sheet);
}

function sentence(hit: Hit, many: boolean): string {
  const on = many ? ` on “${hit.sheet.name}”` : '';
  if (hit.kind === 'reasons') return `Read ${hit.count} reason columns${on} across the top as stop reasons.`;
  if (hit.kind === 'dates') return `Read ${hit.count} date columns${on} across the top as stop days.`;
  return many ? `Read “${hit.sheet.name}” sideways, with the field names down the side.` : 'Read the sheet sideways, with the field names down the side.';
}

/**
 * The sheets the loss report should read. When nothing is wide, `sheets` is the same array that came in
 * and `note` is null. Otherwise the wide sheets are replaced and `note` is one line for the message.
 */
export function reshapeForLoss(sheets: readonly WideSheet[]): { sheets: readonly WideSheet[]; note: string | null } {
  const hits = sheets.map(reshapeSheet);
  if (hits.every(h => !h)) return { sheets, note: null };
  const many = sheets.length > 1;
  const note = hits.filter((h): h is Hit => !!h).map(h => sentence(h, many)).join(' ');
  return {
    note,
    sheets: sheets.map((s, i) => hits[i]?.sheet ?? s),
  };
}
