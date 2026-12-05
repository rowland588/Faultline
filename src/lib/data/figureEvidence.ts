/** Keep a written sign with its figure, including signs on either side of a currency symbol. */
export function figureToken(text: string, match: RegExpMatchArray) {
  const number = match[0];
  const start = match.index ?? 0;
  const prefix = text.slice(Math.max(0, start - 3), start);
  const signPrefix = /(?:[+−-][£$€]?|[£$€][+−])$/.exec(prefix)?.[0] ?? '';
  const raw = signPrefix + number;
  const explicit = /[+−-]/.test(raw);
  const magnitude = Math.abs(Number(number.replace(/[,%]/g, '')));
  const value = /[−-]/.test(raw) ? -magnitude : magnitude;
  return {raw, value, explicit, start: start - signPrefix.length};
}

/** A shortfall may be described by its magnitude. An explicit sign is a claim about direction. */
export function matchesFigure(held: number, value: number, tolerance: number, explicit: boolean) {
  if (explicit && value && held && Math.sign(held) !== Math.sign(value)) return false;
  return Math.abs(held - value) <= tolerance ||
    (!explicit && Math.abs(Math.abs(held) - Math.abs(value)) <= tolerance);
}

/** Only use explicitly named units. An unlabeled workbook column does not establish a currency or unit. */
const UNITS = [
  {unit:'percent', token:/%|\b(?:per cent|percent(?:age)?)\b/i},
  {unit:'GBP', token:/£|\b(?:GBP|pounds? sterling)\b/i},
  {unit:'EUR', token:/€|\b(?:EUR|euros?)\b/i},
  {unit:'USD', token:/\bUSD\b/i},
  {unit:'$', token:/\$/},
  {unit:'minute', token:/\b(?:minutes?|mins?)\b/i},
  {unit:'hour', token:/\b(?:hours?|hrs?)\b/i},
  {unit:'second', token:/\b(?:seconds?|secs?)\b/i},
  {unit:'kg', token:/\b(?:kg|kilograms?)\b/i},
  {unit:'g', token:/\b(?:g|grams?)\b/i},
  {unit:'tonne', token:/\btonnes?\b/i},
  {unit:'pack', token:/\bpacks?\b/i},
  {unit:'celsius', token:/°\s*C\b|\bcelsius\b/i},
  {unit:'fahrenheit', token:/°\s*F\b|\bfahrenheit\b/i},
] as const;

type FigureUnit = typeof UNITS[number]['unit'];
export interface MeasuredFigure {value: number; unit: FigureUnit; derived?: boolean}

/** Keep a calculated share in percentage points, distinct from the underlying quantity. */
export function holdShare(percent: number, numbers: number[], measured: MeasuredFigure[]) {
  numbers.push(percent);
  measured.push({value:percent, unit:'percent', derived:true});
}

function labelUnit(label: string): FigureUnit | undefined {
  if (/\/|\bper\b(?! cent\b)|\bcount of\b/i.test(label)) return undefined;
  const found = UNITS.filter(u => u.token.test(label));
  return found.length === 1 ? found[0].unit : undefined;
}

export function writtenUnit(text: string, match: RegExpMatchArray): FigureUnit | undefined {
  const at = match.index ?? 0;
  if (match[0].endsWith('%') || /^\s*(?:%|per cent\b|percent(?:age)?\b)/i.test(text.slice(at + match[0].length))) return 'percent';
  const before = text.slice(Math.max(0, at - 5), at);
  const money = /(?:[£$€]|\b(?:USD|GBP|EUR))\s*[+−-]?$/.exec(before);
  if (money) return labelUnit(money[0]);
  const next = text.slice(at + match[0].length).match(/^\s*(°\s*[CF]\b|[a-z]+\b)/i);
  return next ? labelUnit(next[1]) : undefined;
}

/** A unit spoken beside the exact proposed reading cannot silently change at the recorder. */
export function conflictingReading(words: string, values: readonly number[], studyUnit: string) {
  const expected = labelUnit(studyUnit);
  if (!expected || !words || !values.length) return;
  const spoken = words.replace(/degrees?\s+(celsius|centigrade|fahrenheit|[cf])\b/gi,
    (_, scale: string) => scale.toLowerCase().startsWith('f') ? '°F' : '°C');
  for (const m of spoken.matchAll(/(?<![\p{L}\d.,])[-−+]?\d+(?:,\d{3})*(?:\.\d+)?/gu)) {
    const value = Number(m[0].replace(/,/g, '').replace('−', '-'));
    if (!values.includes(value)) continue;
    const said = writtenUnit(spoken, m);
    if (said && said !== expected) return {value, unit:said};
  }
}

export function measureFigures(measures: readonly unknown[], groups: readonly {values?: unknown[]}[], totals: unknown, out: MeasuredFigure[]) {
  for (let i = 0; i < measures.length; i++) {
    const measure = measures[i];
    const unit = typeof measure === 'string' ? labelUnit(measure) : undefined;
    if (!unit) continue;
    const keep = (n: unknown) => { if (typeof n === 'number' && Number.isFinite(n)) out.push({value:n, unit}); };
    if (Array.isArray(totals)) keep(totals[i]);
    for (const group of groups) keep(group.values?.[i]);
  }
}

/** If the only matching figures explicitly have another unit, a numerical coincidence cannot verify the claim. */
export function agreesWithUnit(unit: FigureUnit | undefined, measured: readonly MeasuredFigure[], matches: (value: number) => boolean) {
  if (!unit) return true;
  let other = false;
  for (const item of measured) {
    if (item.derived && unit !== 'percent') continue;
    if (matches(item.value)) {
      if (item.unit === unit) return true;
      other = true;
    } else if (unit === 'percent' && Math.abs(item.value) <= 1 && matches(item.value * 100)) {
      // A stated 0.3% is already in percentage points, just as 0.3 minutes is already a duration.
      other = true;
    } else if (matches(-item.value)) {
      // A derived percentage may equal the magnitude of a signed currency value.
      other = true;
    }
  }
  return !other;
}
