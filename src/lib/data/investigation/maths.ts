/* THE SUMS — deterministic, tested, never the model's (lib/data/investigation/model). Each helper returns a Calc: the inputs with their
 * sources, the formula in words, the working in figures, the result and its unit, so the report prints how every number was got.
 *
 * The two errors these exist to stop (the U3 walk, 10 December):
 *  - GIVEAWAY IS NOT THE MASS OF THE OVERWEIGHT PIECES. "149 over, 136.4 kg" at an 890 g target is the total weight of those pieces
 *    (149 × 0.89 = 132.6 kg), so 136.4 ÷ 0.89 = "153 free pieces" is wrong. Giveaway is (mean − target) × count; from an overweight count
 *    and its kg it is kg − count × target. totalMassCheck flags the confusion.
 *  - Cp GOOD WITH Cpk LOW IS OFF-CENTRE, not "very good". readCapability says which it is in plain English. Pure. */
import type { Calc, CalcInput, Source } from './model';

/** Weeks in a month, the convention printed with every month figure (52 ÷ 12). */
export const WEEKS_PER_MONTH = 4.33;

export const worstSource = (inputs: readonly Pick<CalcInput, 'source' | 'constant'>[]): Source => {
  const s = inputs.filter(i => !i.constant).map(i => i.source);
  return s.includes('estimated') ? 'estimated' : s.includes('stated') ? 'stated' : 'measured';
};
export const roundTo = (v: number, dp = 0): number => { const k = 10 ** dp; return Math.round(v * k) / k; };
/** A figure as it is printed: UK grouping, at most dp decimals. */
export const fmt = (v: number, dp = 0): string => roundTo(v, dp).toLocaleString('en-GB', { maximumFractionDigits: dp, minimumFractionDigits: 0 });
const unitSaid = (u: string) => (u ? (u === '%' ? '%' : ' ' + u) : '');
export const withUnit = (v: number, unit: string, dp = 0): string => fmt(v, dp) + unitSaid(unit);
const inputSaid = (i: CalcInput) => withUnit(i.value, i.unit, i.value % 1 ? 2 : 0);

export function makeCalc(c: Omit<Calc, 'source' | 'worked' | 'assumptions' | 'dp'> & { worked?: string; assumptions?: string[]; dp?: number }): Calc {
  if (!Number.isFinite(c.result)) throw new Error('"' + c.label + '" did not work out to a number');
  return { ...c, worked: c.worked ?? c.inputs.map(inputSaid).join(' × '), source: worstSource(c.inputs), assumptions: c.assumptions ?? [], dp: c.dp ?? 0 };
}

/** A calc as a line of the report: "50 × 1 min × 2 × 41 ppm = 4,100 packs a day". */
export const calcLine = (c: Calc): string => c.worked + ' = ' + withUnit(c.result, c.unit, c.dp);
/** A calc used as the input of another. */
export const asInput = (c: Calc, label = c.label): CalcInput => ({ label, value: c.result, unit: c.unit, source: c.source, calc: c.id });

/* ------------------------------------------------------------------ lost output from stops */
export interface StopsIn {
  id: string; line: string;
  stopsPerShift: number; minutesPerStop: number; shifts: number; ratePerMin: number; daysPerWeek: number;
  sources: { stops: Source; minutes: Source; shifts: Source; rate: Source; days: Source };
  rateFrom?: string; unit?: string;
}
/** Lost output a day and a week from stops: stops × minutes per stop × shifts × rate, then × days. Assumes one piece is one pack. */
export function lostFromStops(s: StopsIn): { minutes: Calc; day: Calc; week: Calc } {
  const unit = s.unit ?? 'packs';
  const ins = {
    stops: { label: 'stops per shift', value: s.stopsPerShift, unit: 'stops', source: s.sources.stops },
    minutes: { label: 'minutes to recover each stop', value: s.minutesPerStop, unit: 'min', source: s.sources.minutes },
    shifts: { label: 'shifts a day', value: s.shifts, unit: 'shifts', source: s.sources.shifts },
    rate: { label: 'pass speed', value: s.ratePerMin, unit: 'ppm', source: s.sources.rate, ...(s.rateFrom ? { from: s.rateFrom } : {}) },
    days: { label: 'days a week', value: s.daysPerWeek, unit: 'days', source: s.sources.days },
  } satisfies Record<string, CalcInput>;
  const minutes = makeCalc({ id: s.id + '-min', label: 'Line ' + s.line + ' minutes lost a day', inputs: [ins.stops, ins.minutes, ins.shifts], formula: 'stops per shift × minutes per stop × shifts', result: s.stopsPerShift * s.minutesPerStop * s.shifts, unit: 'min a day' });
  const day = makeCalc({ id: s.id + '-day', label: 'Line ' + s.line + ' lost a day', inputs: [ins.stops, ins.minutes, ins.shifts, ins.rate], formula: 'stops per shift × minutes per stop × shifts × pass speed', result: minutes.result * s.ratePerMin, unit: unit + ' a day', assumptions: ['One piece is one pack.'] });
  const week = makeCalc({ id: s.id + '-week', label: 'Line ' + s.line + ' lost a week', inputs: [asInput(day), ins.days], formula: 'lost a day × days a week', result: day.result * s.daysPerWeek, unit: unit + ' a week', assumptions: day.assumptions });
  return { minutes, day, week };
}

/** The sum of like calcs ("Lines A and C, measured speeds"). Every part must be in the same unit. */
export function sumCalcs(id: string, label: string, parts: readonly Calc[]): Calc {
  if (!parts.length) throw new Error('nothing to add up for "' + label + '"');
  const unit = parts[0].unit;
  const odd = parts.find(p => p.unit !== unit);
  if (odd) throw new Error('"' + label + '" adds ' + unit + ' to ' + odd.unit);
  return makeCalc({ id, label, inputs: parts.map(p => asInput(p)), formula: parts.map(p => p.label).join(' + '), worked: parts.map(p => fmt(p.result, p.dp)).join(' + ') + unitSaid(unit), result: parts.reduce((n, p) => n + p.result, 0), unit, assumptions: [...new Set(parts.flatMap(p => p.assumptions))] });
}

/** A week figure as a month, the factor said: × 4.33 weeks a month. */
export function perMonth(week: Calc, id = week.id.replace(/-week$/, '') + '-month', factor = WEEKS_PER_MONTH): Calc {
  const unit = week.unit.replace(/ a week$/, ' a month');
  return makeCalc({
    id, label: week.label.replace(/\ba week\b/, 'a month').replace(/\bper week\b/, 'per month'), unit,
    inputs: [asInput(week), { label: 'weeks a month', value: factor, unit: 'weeks', source: 'stated', constant: true }],
    formula: 'a week × ' + factor + ' weeks a month', worked: fmt(week.result, week.dp) + unitSaid(week.unit.replace(/ a week$/, '')) + ' × ' + factor,
    result: week.result * factor, assumptions: [...week.assumptions, factor + ' weeks a month (52 ÷ 12).'],
  });
}

/* ------------------------------------------------------------------ capability */
export interface CapabilityRead { cp: number; cpk: number; verdict: 'capable' | 'off-centre' | 'spread' | 'spread-and-off-centre'; title: string; plain: string }
/** Cp and Cpk read together, in plain English. Cp is the spread against the limits; Cpk adds where the mean sits. */
export function readCapability(cp: number, cpk: number, target = 1.33): CapabilityRead {
  const centred = cp > 0 && cpk / cp >= 0.85;
  if (cp >= target && cpk >= target) return { cp, cpk, verdict: 'capable', title: 'Capable and centred', plain: 'Cp ' + cp + ' and Cpk ' + cpk + ' are both at or above ' + target + ': the spread fits the limits and the weights sit on target.' };
  if (cp >= 1 && !centred) return { cp, cpk, verdict: 'off-centre', title: 'Off-centre — a setting problem', plain: 'Cp ' + cp + ' says the spread would fit the limits, but Cpk ' + cpk + ' says the weights sit well off target. This is a centring problem, not a good result: re-centre the mean on target.' };
  if (centred) return { cp, cpk, verdict: 'spread', title: 'Too much variation', plain: 'Cp ' + cp + ' and Cpk ' + cpk + ' are close together and well below ' + target + ': the mean is roughly central but the spread is too wide for the limits, so even centred, pieces fall outside. The weight is not being held.' };
  return { cp, cpk, verdict: 'spread-and-off-centre', title: 'Too much variation, and off-centre', plain: 'Cp ' + cp + ' is below 1, so the spread is too wide for the limits, and Cpk ' + cpk + ' is lower still, so the mean is off target as well. Both need fixing.' };
}
/** Cp and Cpk from the mean, the standard deviation and the limits. */
export function cpCpk(a: { mean: number; sd: number; lsl: number; usl: number }): { cp: number; cpk: number } {
  if (!(a.sd > 0) || !(a.usl > a.lsl)) throw new Error('Cp needs a standard deviation above 0 and an upper limit above the lower');
  return { cp: (a.usl - a.lsl) / (6 * a.sd), cpk: Math.min(a.usl - a.mean, a.mean - a.lsl) / (3 * a.sd) };
}
/** Does a screen's Cp and Cpk agree with its own mean, SD and limits? A check on the reading, not on the machine. */
export function capabilityAgrees(screen: { cp: number; cpk: number }, a: { mean: number; sd: number; lsl: number; usl: number }, tol = 0.03): boolean {
  const c = cpCpk(a);
  return Math.abs(c.cp - screen.cp) <= tol && Math.abs(c.cpk - screen.cpk) <= tol;
}

/* ------------------------------------------------------------------ giveaway */
/** Giveaway from the mean: (mean − target) × pieces, in kg. The honest figure. */
export function giveawayFromMean(a: { id: string; label: string; meanG: number; targetG: number; count: number; sources: { mean: Source; target: Source; count: Source }; from?: string }): Calc {
  return makeCalc({
    id: a.id, label: a.label, unit: 'kg', dp: 1,
    inputs: [
      { label: 'mean weight', value: a.meanG, unit: 'g', source: a.sources.mean, ...(a.from ? { from: a.from } : {}) },
      { label: 'target', value: a.targetG, unit: 'g', source: a.sources.target, ...(a.from ? { from: a.from } : {}) },
      { label: 'pieces', value: a.count, unit: 'pieces', source: a.sources.count, ...(a.from ? { from: a.from } : {}) },
    ],
    formula: '(mean − target) × pieces ÷ 1,000', worked: '(' + fmt(a.meanG, 1) + ' g − ' + fmt(a.targetG, 1) + ' g) × ' + fmt(a.count) + ' ÷ 1,000',
    result: (a.meanG - a.targetG) * a.count / 1000,
  });
}
/** Giveaway carried by the overweight pieces alone, when only their count and total kg are known: kg − count × target. */
export function giveawayFromOverweights(a: { id: string; label: string; count: number; totalKg: number; targetG: number; source: Source; from?: string }): Calc {
  const f = a.from ? { from: a.from } : {};
  return makeCalc({
    id: a.id, label: a.label, unit: 'kg', dp: 1,
    inputs: [
      { label: 'overweight pieces', value: a.count, unit: 'pieces', source: a.source, ...f },
      { label: 'their total weight', value: a.totalKg, unit: 'kg', source: a.source, ...f },
      { label: 'target', value: a.targetG, unit: 'g', source: a.source, ...f },
    ],
    formula: 'total kg of the overweights − pieces × target', worked: fmt(a.totalKg, 1) + ' kg − ' + fmt(a.count) + ' × ' + fmt(a.targetG / 1000, 3) + ' kg',
    result: a.totalKg - a.count * a.targetG / 1000,
  });
}
/** How many target pieces a weight is worth. */
export function piecesWorth(id: string, label: string, kg: Calc, targetG: number, targetSource: Source): Calc {
  return makeCalc({ id, label, unit: 'pieces', dp: 0, inputs: [asInput(kg), { label: 'target', value: targetG, unit: 'g', source: targetSource }], formula: 'kg ÷ target', worked: fmt(kg.result, 1) + ' kg ÷ ' + fmt(targetG / 1000, 3) + ' kg', result: kg.result * 1000 / targetG });
}

export interface MassCheck { totalMass: boolean; expectedTotalKg: number; message: string }
/** Is a "kg overweight" figure really the total mass of the pieces? If it is close to count × target, it is — and dividing it by the
 *  target to get "free pieces" just gives back the count. */
export function totalMassCheck(a: { count: number; kg: number; targetG: number }, tol = 0.15): MassCheck {
  const expected = a.count * a.targetG / 1000;
  const totalMass = expected > 0 && Math.abs(a.kg - expected) / expected <= tol;
  return {
    totalMass, expectedTotalKg: expected,
    message: totalMass
      ? fmt(a.kg, 1) + ' kg for ' + fmt(a.count) + ' pieces is their total weight (' + fmt(a.count) + ' × ' + fmt(a.targetG / 1000, 3) + ' kg = ' + fmt(expected, 1) + ' kg), not the dough given away. Giveaway is ' + fmt(a.kg, 1) + ' − ' + fmt(expected, 1) + ' = ' + fmt(a.kg - expected, 1) + ' kg on those pieces.'
      : fmt(a.kg, 1) + ' kg is not close to ' + fmt(a.count) + ' × target, so it may be the excess itself.',
  };
}

/** A plain-English line for an extrapolation, so the factor is never hidden. */
export const factorSaid = (c: Calc): string => c.assumptions.join(' ');
