/* WHERE THE LOSS SITS (6 December 2026). A manager asks which line, which day, which shift and which product
 * the minutes sit with, whether that is only on one of them, whether the later weeks moved, and whether a start
 * or a changeover is different. The combinations are worked here. A figure is a sum of the rows. A blank is not
 * zero. A rate is loss against the run those same rows recorded. Nothing here decides a cause. */

export interface PatternRow {
  dims: Record<string, string | null>;
  /** Minutes lost. Null is not recorded, and is never read as zero. */
  loss: number | null;
  /** Minutes it had in which to lose them. Null when the source has no run. */
  exposure: number | null;
  /** YYYY-MM-DD when the row names a day. */
  day: string | null;
}

export interface PatternAsk {
  /** The condition fields, in the order a sentence should say them. Weekday is already on the row when the day was known. */
  conditions: readonly string[];
  /** The recorded reason, when the source has one. */
  reason?: string;
  /** Fields that were asked for and are not on the rows. */
  missing?: readonly string[];
}

export interface Cut {
  where: { field: string; value: string }[];
  loss: number;
  exposure: number;
  per100: number | null;
  perOccasion: number;
  occasions: number;
}

export interface Pattern {
  totalLoss: number;
  sits: { field: string; value: string; loss: number } | null;
  worst: Cut | null;
  less: Cut | null;
  trend: { early: number; late: number; moved: 'higher' | 'lower' | 'flat' } | null;
  startup: { field: string; low: { value: string; per100: number | null; loss: number; exposure: number }; high: { value: string; per100: number | null; loss: number; exposure: number } } | null;
  said: string;
}

const SUPPORT = 3;
const WORSE = 1.5;
const SHARPER = 1.2;
const LESS = 2 / 3;
const ONLY = 0.7;
const MIN_RUN = 30;
const START = /start(?:\s|-)?up|\bstart\b|change-?over|set-?up/i;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The weekday of a calendar date. The date is read as that day, not as a clock time. */
export function weekdayOf(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  if (d.toISOString().slice(0, 10) !== iso) return null;
  return DAYS[d.getUTCDay()];
}

function isoWeek(iso: string): string | null {
  if (!weekdayOf(iso)) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

interface Acc {
  loss: number;
  exposure: number;
  exposureLoss: number;
  lossRows: number;
  days: Set<string>;
  lossDays: Set<string>;
}

const fresh = (): Acc => ({ loss: 0, exposure: 0, exposureLoss: 0, lossRows: 0, days: new Set(), lossDays: new Set() });

function add(a: Acc, row: PatternRow): void {
  if (row.loss == null || !Number.isFinite(row.loss)) return;
  a.loss += row.loss;
  a.lossRows += 1;
  if (row.day) {
    a.days.add(row.day);
    if (row.loss > 0) a.lossDays.add(row.day);
  }
  if (row.exposure != null && row.exposure > 0 && Number.isFinite(row.exposure)) {
    a.exposure += row.exposure;
    a.exposureLoss += row.loss;
  }
}

const num = (n: number): string => {
  const r = Math.round(n * 10) / 10;
  return Math.abs(r) >= 1000 ? Math.round(r).toLocaleString('en-GB') : String(r);
};

const per100 = (a: Acc): number | null => (a.exposure >= MIN_RUN ? (a.exposureLoss / a.exposure) * 100 : null);
const occasions = (a: Acc): number => (a.days.size ? a.lossDays.size : a.lossRows);
const supported = (a: Acc): boolean => occasions(a) >= SUPPORT;

function rateWords(a: Acc): string {
  const p = per100(a);
  if (p != null) return `${num(p)} minutes in every 100 run`;
  const occ = occasions(a) || 1;
  return `${num(a.loss / occ)} minutes a ${a.days.size ? 'day' : 'row'}`;
}

function cutOf(where: { field: string; value: string }[], a: Acc): Cut {
  const occ = Math.max(occasions(a), a.days.size || a.lossRows);
  return { where, loss: a.loss, exposure: a.exposure, per100: per100(a), perOccasion: a.loss / (occ || 1), occasions: occasions(a) };
}

const whereKey = (where: { field: string; value: string }[]) => where.map(w => `${w.field}=${w.value}`).join('|');
const label = (where: { field: string; value: string }[]) => where.map(w => w.value).join(', ');

function subsets(fields: readonly string[]): string[][] {
  const out: string[][] = [];
  const n = fields.length;
  for (let mask = 1; mask < (1 << n); mask += 1) {
    const one: string[] = [];
    for (let i = 0; i < n; i += 1) if (mask & (1 << i)) one.push(fields[i]);
    if (one.length <= 4) out.push(one);
  }
  return out;
}

function isStart(row: PatternRow, reason: string | undefined): boolean {
  if (!reason) return false;
  const v = row.dims[reason];
  return !!v && START.test(v);
}

interface Slice { where: { field: string; value: string }[]; acc: Acc }

function group(rows: readonly PatternRow[], fields: readonly string[]): Slice[] {
  const map = new Map<string, Slice>();
  for (const row of rows) {
    const where: { field: string; value: string }[] = [];
    let open = false;
    for (const f of fields) {
      const v = row.dims[f];
      if (!v) { open = true; break; }
      where.push({ field: f, value: v });
    }
    if (open) continue;
    const k = whereKey(where);
    let s = map.get(k);
    if (!s) { s = { where, acc: fresh() }; map.set(k, s); }
    add(s.acc, row);
  }
  return [...map.values()];
}

function score(a: Acc): number | null {
  const p = per100(a);
  if (p != null) return p;
  const occ = occasions(a);
  return occ ? a.loss / occ : null;
}

function restOf(total: Acc, part: Acc): Acc {
  const days = new Set([...total.days].filter(d => !part.days.has(d)));
  const lossDays = new Set([...total.lossDays].filter(d => !part.lossDays.has(d)));
  return {
    loss: total.loss - part.loss,
    exposure: total.exposure - part.exposure,
    exposureLoss: total.exposureLoss - part.exposureLoss,
    lossRows: total.lossRows - part.lossRows,
    days, lossDays,
  };
}

/** True when a deeper cut is actually sharper than each cut that drops one of its fields. */
function sharper(slice: Slice, byKey: Map<string, Slice>, up: boolean): boolean {
  if (slice.where.length < 2) return true;
  const mine = score(slice.acc);
  if (mine == null) return false;
  for (let i = 0; i < slice.where.length; i += 1) {
    const parent = byKey.get(whereKey(slice.where.filter((_, j) => j !== i)));
    if (!parent) continue;
    const p = score(parent.acc);
    if (p == null) continue;
    if (Math.abs(mine - p) / (Math.abs(p) || 1) < 0.05 && slice.acc.loss === parent.acc.loss) return false;
    if (up && mine < p * SHARPER) return false;
    if (!up && mine > p * 0.8) return false;
  }
  return true;
}

function worstSentence(slice: Slice, rest: Acc): string {
  const against = score(rest) == null ? '' : `, against ${rateWords(rest)} on the rest`;
  const run = slice.acc.exposure >= MIN_RUN ? ` — ${num(slice.acc.loss)} minutes in ${num(slice.acc.exposure)} run` : ` — ${num(slice.acc.loss)} minutes`;
  return `${label(slice.where)}: ${rateWords(slice.acc)}${run}${against}.`;
}

/**
 * The cuts a source can support. Rows are the source's own. `conditions` are the fields to cross.
 * A start or a changeover is taken out of those cuts and compared on its own.
 */
export function patternOf(rows: readonly PatternRow[], ask: PatternAsk): Pattern {
  const reason = ask.reason;
  const quiet: string[] = [];
  for (const name of ask.missing ?? []) quiet.push(`${cap(name)} is not on these rows, so ${name === 'product' ? 'which product' : name} cannot be said.`);
  const present = new Set<string>();
  for (const row of rows) for (const [k, v] of Object.entries(row.dims)) if (v) present.add(k);
  const conditions = ask.conditions.filter(f => {
    if (!present.has(f)) {
      if (!(ask.missing ?? []).includes(f)) quiet.push(`${cap(f)} is not on these rows, so it cannot be crossed.`);
      return false;
    }
    const values = new Set(rows.map(r => r.dims[f]).filter((v): v is string => !!v));
    if (values.size < 2) { quiet.push(`${cap(f)} is only ${[...values][0] ?? 'blank'} here.`); return false; }
    if (values.size > 40) { quiet.push(`${cap(f)} has too many values to cross.`); return false; }
    return true;
  });

  const all = fresh();
  for (const row of rows) add(all, row);
  const running = rows.filter(r => !isStart(r, reason));
  const starting = rows.filter(r => isStart(r, reason));
  const pool = fresh();
  for (const row of running) add(pool, row);

  const slices: Slice[] = [];
  for (const fields of subsets(conditions)) slices.push(...group(running, fields));
  const byKey = new Map(slices.map(s => [whereKey(s.where), s]));

  let sits: Pattern['sits'] = null;
  if (reason && present.has(reason)) {
    const reasons = group(rows, [reason]).filter(s => supported(s.acc) && all.loss > 0 && s.acc.loss / all.loss >= 0.3);
    reasons.sort((a, b) => b.acc.loss - a.acc.loss);
    const top = reasons[0];
    if (top) sits = { field: reason, value: top.where[0].value, loss: top.acc.loss };
  }
  if (!sits) {
    const ones = slices.filter(s => s.where.length === 1 && supported(s.acc) && pool.loss > 0 && s.acc.loss / pool.loss >= 0.3);
    ones.sort((a, b) => b.acc.loss - a.acc.loss);
    const top = ones[0];
    if (top) sits = { field: top.where[0].field, value: top.where[0].value, loss: top.acc.loss };
  }

  const eligible = slices.filter(s => supported(s.acc) && score(s.acc) != null && sharper(s, byKey, true));
  eligible.sort((a, b) => ((score(b.acc) ?? 0) - (score(a.acc) ?? 0)) || (b.where.length - a.where.length) || (b.acc.loss - a.acc.loss));
  let worstSlice: Slice | null = null;
  for (const s of eligible) {
    const rest = restOf(pool, s.acc);
    const mine = score(s.acc) ?? 0;
    const other = score(rest);
    if (other == null || other <= 0) continue;
    if (mine >= other * WORSE) { worstSlice = s; break; }
  }

  const lessEligible = slices.filter(s => supported(s.acc) && score(s.acc) != null && sharper(s, byKey, false));
  lessEligible.sort((a, b) => ((score(a.acc) ?? 0) - (score(b.acc) ?? 0)) || (a.where.length - b.where.length) || (b.acc.exposure - a.acc.exposure));
  let lessSlice: Slice | null = null;
  for (const s of lessEligible) {
    if (worstSlice && whereKey(s.where) === whereKey(worstSlice.where)) continue;
    const rest = restOf(pool, s.acc);
    const mine = score(s.acc) ?? 0;
    const other = score(rest);
    if (other == null || other <= 0) continue;
    if (mine <= other * LESS) { lessSlice = s; break; }
  }

  let trend: Pattern['trend'] = null;
  if (worstSlice) {
    const weeks = new Map<string, Acc>();
    for (const row of running) {
      if (!worstSlice.where.every(w => row.dims[w.field] === w.value) || !row.day) continue;
      const w = isoWeek(row.day);
      if (!w) continue;
      let a = weeks.get(w);
      if (!a) { a = fresh(); weeks.set(w, a); }
      add(a, row);
    }
    const keys = [...weeks.keys()].sort();
    if (keys.length >= 3) {
      const mid = Math.ceil(keys.length / 2);
      const early = fresh();
      const late = fresh();
      for (const k of keys.slice(0, mid)) { const part = weeks.get(k); if (part) fold(early, part); }
      for (const k of keys.slice(mid)) { const part = weeks.get(k); if (part) fold(late, part); }
      const e = score(early);
      const l = score(late);
      if (e != null && l != null && e > 0) {
        const moved = l >= e * 1.25 ? 'higher' : l <= e * 0.8 ? 'lower' : 'flat';
        trend = { early: e, late: l, moved };
      }
    }
  }

  let startup: Pattern['startup'] = null;
  const startField = conditions.find(f => f === 'product') ?? conditions[0];
  if (starting.length && startField) {
    const parts = group(starting, [startField]).filter(s => supported(s.acc) && score(s.acc) != null);
    parts.sort((a, b) => (score(a.acc) ?? 0) - (score(b.acc) ?? 0));
    if (parts.length >= 2) {
      const low = parts[0];
      const high = parts[parts.length - 1];
      startup = {
        field: startField,
        low: { value: low.where[0].value, per100: per100(low.acc), loss: low.acc.loss, exposure: low.acc.exposure },
        high: { value: high.where[0].value, per100: per100(high.acc), loss: high.acc.loss, exposure: high.acc.exposure },
      };
    }
  } else if (reason && present.has(reason)) quiet.push('No row is marked as a start or a changeover, so a start cannot be compared.');

  const said = say({ all, pool, sits, worstSlice, lessSlice, trend, startup, rows, quiet });
  return {
    totalLoss: all.loss,
    sits,
    worst: worstSlice ? cutOf(worstSlice.where, worstSlice.acc) : null,
    less: lessSlice ? cutOf(lessSlice.where, lessSlice.acc) : null,
    trend,
    startup,
    said,
  };
}

function fold(into: Acc, part: Acc): void {
  into.loss += part.loss;
  into.exposure += part.exposure;
  into.exposureLoss += part.exposureLoss;
  into.lossRows += part.lossRows;
  part.days.forEach(d => into.days.add(d));
  part.lossDays.forEach(d => into.lossDays.add(d));
}

function say(x: {
  all: Acc; pool: Acc;
  sits: Pattern['sits']; worstSlice: Slice | null; lessSlice: Slice | null;
  trend: Pattern['trend']; startup: Pattern['startup'];
  rows: readonly PatternRow[]; quiet: string[];
}): string {
  if (x.all.lossRows === 0) return 'These rows have no loss recorded, so there is nothing to compare.';
  if (occasions(x.all) < SUPPORT && x.all.days.size < SUPPORT) {
    return `Too few days are recorded to call a pattern. ${num(x.all.loss)} minutes are on ${occasions(x.all) || x.all.lossRows} ${x.all.days.size ? 'day' : 'row'}${occasions(x.all) === 1 ? '' : 's'}.`;
  }
  const parts: string[] = [];
  if (x.sits) parts.push(`The minutes sit with ${x.sits.value}: ${num(x.sits.loss)} of ${num(x.all.loss)}.`);
  else parts.push(`The minutes come to ${num(x.all.loss)}. No single recorded value holds enough of them to say where they sit.`);
  if (x.sits) parts.push(...onlyOn(x.rows, x.sits));
  if (x.worstSlice) parts.push(worstSentence(x.worstSlice, restOf(x.pool, x.worstSlice.acc)));
  else if (x.pool.loss > 0) parts.push('No cut of line, day, shift and product is clearly higher than the rest.');
  if (x.trend && x.worstSlice) {
    const how = x.trend.moved === 'flat' ? 'have no steady move' : `are ${x.trend.moved}`;
    const unit = x.worstSlice.acc.exposure >= MIN_RUN ? 'in every 100' : 'a day';
    parts.push(`On that cut the later weeks ${how}: ${num(x.trend.early)} ${unit}, then ${num(x.trend.late)}.`);
  } else if (x.worstSlice) parts.push('A move across the weeks cannot be said from the days that cut covers.');
  if (x.lessSlice) parts.push(`Less lost time on ${label(x.lessSlice.where)}: ${worstSentence(x.lessSlice, restOf(x.pool, x.lessSlice.acc)).replace(/^[^:]+: /, '')}`);
  if (x.startup) {
    const a = x.startup.low;
    const b = x.startup.high;
    parts.push(`On a start or a changeover, ${a.value} is ${a.per100 == null ? `${num(a.loss)} minutes` : `${num(a.per100)} minutes in every 100 run`} and ${b.value} is ${b.per100 == null ? `${num(b.loss)} minutes` : `${num(b.per100)} minutes in every 100 run`}.`);
  }
  if (x.quiet.length) parts.push(x.quiet.join(' '));
  return parts.join(' ');
}

function onlyOn(rows: readonly PatternRow[], sits: NonNullable<Pattern['sits']>): string[] {
  const anchorRows = rows.filter(r => r.dims[sits.field] === sits.value);
  const fields = ['shift', 'weekday', 'product', 'line', 'person'].filter(f => f !== sits.field);
  const lines: string[] = [];
  for (const f of fields) {
    const values = new Set(rows.map(r => r.dims[f]).filter((v): v is string => !!v));
    if (values.size < 2) continue;
    const by = new Map<string, Acc>();
    const anchorBy = new Map<string, number>();
    for (const v of values) { by.set(v, fresh()); anchorBy.set(v, 0); }
    for (const row of rows) {
      const v = row.dims[f];
      if (!v || !by.has(v)) continue;
      const acc = by.get(v);
      if (acc) add(acc, row);
    }
    for (const row of anchorRows) {
      const v = row.dims[f];
      if (!v || row.loss == null) continue;
      anchorBy.set(v, (anchorBy.get(v) ?? 0) + row.loss);
    }
    let top = '';
    let topLoss = 0;
    for (const [v, n] of anchorBy) if (n > topLoss) { top = v; topLoss = n; }
    if (!top || sits.loss <= 0 || topLoss / sits.loss < ONLY) continue;
    const other = [...values].filter(v => v !== top && (by.get(v)?.loss ?? 0) > 0);
    const contrast = other.find(v => {
      const acc = by.get(v);
      return !!acc && acc.loss > 0 && (anchorBy.get(v) ?? 0) / acc.loss < 0.3;
    });
    if (!contrast) continue;
    const otherAcc = by.get(contrast);
    if (!otherAcc) continue;
    const otherLoss = otherAcc.loss;
    const otherAnchor = anchorBy.get(contrast) ?? 0;
    const onOther = otherAnchor <= 0 ? `On ${contrast}, none of the ${num(otherLoss)} minutes are ${sits.value}.` : `On ${contrast}, ${sits.value} is ${num(otherAnchor)} of ${num(otherLoss)}.`;
    lines.push(`${sits.value} sits on ${top}: ${num(topLoss)} of ${num(sits.loss)} minutes. ${onOther}`);
    if (lines.length === 2) break;
  }
  return lines;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type PatternCell = number | string | boolean | null;

const LOSS_NAMES = ['downtime minutes', 'downtime (mins)', 'downtime mins', 'lost minutes', 'lost time', 'time lost', 'stop minutes', 'duration', 'minutes'];
const RUN_NAMES = ['run minutes', 'run time', 'run time (mins)', 'planned minutes'];
const REASON_NAMES = ['downtime reason', 'stop reason', 'category', 'cause', 'fault', 'reason'];
const PERSON_NAMES = ['operator', 'operative', 'person', 'team', 'crew'];
const DAY_NAMES = ['day', 'date', 'shift day'];

export interface TablePattern {
  rows: PatternRow[];
  ask: PatternAsk;
  lossName: string;
  exposureName?: string;
  notes: string[];
}

function textOf(v: PatternCell): string | null {
  if (typeof v === 'string' && v.trim() && v.trim() !== '(not recorded)') return v.trim();
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  return null;
}
function numOf(v: PatternCell): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v.trim()))) return Number(v.trim());
  return null;
}
function named(fields: { name: string }[], names: readonly string[]): string | undefined {
  for (const n of names) {
    const hit = fields.find(f => f.name.toLowerCase() === n);
    if (hit) return hit.name;
  }
  return undefined;
}

/** Rows the pattern can read, from a table's own columns. A blank loss stays blank. */
export function rowsOfTable(fields: { name: string; type?: string }[], cells: PatternCell[][], opt: { loss?: string; exposure?: string; from?: string; to?: string }): TablePattern | { why: string } {
  const lossName = opt.loss?.trim() || named(fields, LOSS_NAMES);
  if (!lossName) {
    const numbers = fields.filter(f => f.type === 'number').map(f => f.name);
    return { why: numbers.length ? `Say which number to add up. These rows hold ${numbers.join(', ')}.` : 'These rows have no number to add up, so the loss cannot be compared.' };
  }
  const lossField = fields.find(f => f.name.toLowerCase() === lossName.toLowerCase());
  if (!lossField) return { why: `There is no field “${lossName}”. The fields are ${fields.map(f => f.name).join(', ')}.` };
  if (lossField.type === 'text' || lossField.type === 'date') return { why: `${lossField.name} is not a number to add up.` };
  const exposureName = opt.exposure?.trim() || named(fields, RUN_NAMES);
  const exposureField = exposureName ? fields.find(f => f.name.toLowerCase() === exposureName.toLowerCase()) : undefined;
  if (opt.exposure?.trim() && !exposureField) return { why: `There is no field “${opt.exposure.trim()}” to set the run against.` };
  const dayName = named(fields, DAY_NAMES);
  const reasonName = named(fields, REASON_NAMES);
  const lineName = named(fields, ['line', 'production line']);
  const productName = named(fields, ['product', 'sku', 'product code', 'product name']);
  const personField = fields.find(f => PERSON_NAMES.includes(f.name.toLowerCase()) && f.type !== 'number' && f.type !== 'date');
  const shiftSaid = named(fields, ['shift']);
  const clockName = named(fields, ['clock shift']);
  const at = (name: string | undefined) => (name ? fields.findIndex(f => f.name === name) : -1);
  const lossAt = at(lossField.name);
  const runAt = at(exposureField?.name);
  const dayAt = at(dayName);
  const reasonAt = at(reasonName);
  const lineAt = at(lineName);
  const productAt = at(productName);
  const personAt = at(personField?.name);
  const shiftAt = at(shiftSaid);
  const clockAt = at(clockName);
  const shiftFilled = shiftAt >= 0 && cells.some(r => textOf(r[shiftAt] ?? null));
  const useClock = !shiftFilled && clockAt >= 0;
  const notes: string[] = [];
  if (useClock) notes.push('Shift is by the clock, from the line’s own shift times, not a shift someone typed.');
  const capRows = cells.length > 8000 ? cells.slice(0, 8000) : cells;
  if (cells.length > 8000) notes.push(`The first 8,000 of ${cells.length.toLocaleString('en-GB')} rows were read.`);
  const rows: PatternRow[] = [];
  for (const r of capRows) {
    const day = dayAt >= 0 ? textOf(r[dayAt] ?? null) : null;
    if (opt.from && opt.to && day && (day < opt.from || day > opt.to)) continue;
    if (opt.from && opt.to && !day) continue;
    const dims: Record<string, string | null> = {};
    if (lineAt >= 0) dims.line = textOf(r[lineAt] ?? null);
    if (day) dims.weekday = weekdayOf(day);
    if (shiftFilled && shiftAt >= 0) dims.shift = textOf(r[shiftAt] ?? null);
    else if (useClock) dims.shift = textOf(r[clockAt] ?? null);
    if (productAt >= 0) dims.product = textOf(r[productAt] ?? null);
    if (personAt >= 0) dims.person = textOf(r[personAt] ?? null);
    if (reasonAt >= 0) dims.reason = textOf(r[reasonAt] ?? null);
    rows.push({ dims, loss: numOf(r[lossAt] ?? null), exposure: runAt >= 0 ? numOf(r[runAt] ?? null) : null, day });
  }
  const ask: PatternAsk = {
    conditions: ['line', 'weekday', 'shift', 'product', ...(personAt >= 0 ? ['person'] : [])],
    ...(reasonAt >= 0 ? { reason: 'reason' } : {}),
  };
  return { rows, ask, lossName: lossField.name, ...(exposureField ? { exposureName: exposureField.name } : {}), notes };
}
