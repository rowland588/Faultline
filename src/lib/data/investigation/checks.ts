/* CHECK BEFORE SENDING (10 December). Before a report is handed over: every finding has its evidence or is marked open; every action has
 * an owner and a date or says "to assign"; every number traces to a measurement or a worked calc; estimates are flagged; units agree; a
 * weight divided by a target is only "free pieces" when it is the excess; and nothing spills off its page. A block is a thing that would
 * make the report wrong; a flag is a thing to look at. The person can still send it — the list is said, never hidden. Pure. */
import type { Calc, Investigation } from './model';
import { fmt, roundTo } from './maths';

export interface CheckIssue { level: 'block' | 'flag'; text: string; ref?: string }

/** Numbers written in words that must trace to something worked or measured. Small counts (up to 10), years and times are left alone. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  /* a quote is someone's words, a date is a date */
  const plain = text.replace(/[“"][^”"]*[”"]/g, ' ').replace(/\b\d{1,2}(?:st|nd|rd|th)? (?:january|february|march|april|may|june|july|august|september|october|november|december)\b/gi, ' ');
  for (const m of plain.matchAll(/(?<![\d.:/])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?![\d:/])/g)) {
    const v = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(v) || (Number.isInteger(v) && v <= 10) || (v >= 1990 && v <= 2100 && Number.isInteger(v))) continue;
    out.push(v);
  }
  return out;
}
/** Every value the report holds: measurements, calc inputs and results — and their thousands ("52k"). */
export function knownValues(inv: Pick<Investigation, 'measurements' | 'calcs'>): number[] {
  const vs: number[] = [CAPABLE];
  /* a weight in the other unit too: 890 g is 0.89 kg */
  const add = (v: number, unit: string) => { vs.push(v); if (unit === 'g') vs.push(v / 1000); if (unit === 'kg') vs.push(v * 1000); };
  for (const m of inv.measurements) add(m.value, m.unit);
  for (const c of inv.calcs) { add(c.result, c.unit); vs.push(roundTo(c.result, c.dp)); for (const i of c.inputs) add(i.value, i.unit); }
  return vs;
}
/** A figure traces when it is a known value, that value rounded (0.5%), or its thousands ("52k" for 52,000). */
export const traces = (v: number, known: readonly number[]): boolean => known.some(k => k === v || (k !== 0 && Math.abs(k - v) / Math.abs(k) <= 0.005) || (Math.abs(k) >= 10_000 && Math.round(k / 1000) === v));

/** The capability every Cp and Cpk is read against (lib/data/investigation/maths readCapability). */
export const CAPABLE = 1.33;
const GIVEAWAY_FORMULA = /^\(mean − target\)|^total kg of the overweights/;

export function preHandoverChecks(inv: Investigation, o: { overflow?: readonly string[]; images?: ReadonlySet<string> } = {}): CheckIssue[] {
  const out: CheckIssue[] = [];
  const photoIds = new Set(inv.photos.map(p => p.id));
  const calcIds = new Set(inv.calcs.map(c => c.id));
  /* evidence */
  for (const f of inv.findings) {
    const missing = f.photos.filter(id => !photoIds.has(id));
    if (missing.length) out.push({ level: 'block', text: '“' + f.title + '” points at a photo that is not in the report.', ref: f.id });
    if (!f.photos.length && !f.measurements.length && !f.quotes.length && !f.open && f.severity !== 'open') out.push({ level: 'flag', text: '“' + f.title + '” has no photo, figure or quote — add one, or mark it open.', ref: f.id });
  }
  if (o.images) {
    const have = o.images;
    const away = inv.photos.filter(p => !have.has(p.id)).length;
    if (away) out.push({ level: 'flag', text: away + ' photo' + (away === 1 ? ' is' : 's are') + ' not on this device, so ' + (away === 1 ? 'it is' : 'they are') + ' named but not shown.' });
  }
  if (!inv.findings.length) out.push({ level: 'block', text: 'There are no findings yet.' });
  /* actions */
  if (!inv.actions.length) out.push({ level: 'flag', text: 'No actions yet — “Where we attack” has nothing to hand out.' });
  const unowned = inv.actions.filter(a => !a.owner?.trim() || !a.due?.trim()).length;
  if (unowned) out.push({ level: 'flag', text: unowned + ' of ' + inv.actions.length + ' action' + (inv.actions.length === 1 ? '' : 's') + ' ha' + (unowned === 1 ? 's' : 've') + ' no owner or date — printed as “to assign”.' });
  /* numbers trace */
  for (const id of [...inv.headline, ...inv.target.expected]) if (!calcIds.has(id)) out.push({ level: 'block', text: 'The summary names a figure that is not worked (' + id + ').', ref: id });
  for (const c of inv.calcs) {
    if (!c.inputs.length) out.push({ level: 'block', text: '“' + c.label + '” has no inputs, so it cannot be traced.', ref: c.id });
    for (const i of c.inputs) {
      if (!i.unit.trim()) out.push({ level: 'block', text: '“' + c.label + '”: the input “' + i.label + '” has no unit.', ref: c.id });
      if (i.calc && !calcIds.has(i.calc)) out.push({ level: 'block', text: '“' + c.label + '” rests on a calculation that is not in the report.', ref: c.id });
    }
    if (!c.unit.trim()) out.push({ level: 'block', text: '“' + c.label + '” has no unit.', ref: c.id });
    if (c.unit === 'pieces' && /÷ target/.test(c.formula)) {
      const kg = c.inputs.find(i => i.unit === 'kg');
      const from = kg?.calc ? inv.calcs.find(x => x.id === kg.calc) : undefined;
      if (!from || !GIVEAWAY_FORMULA.test(from.formula)) out.push({ level: 'block', text: '“' + c.label + '” divides a weight by the target, but the weight is not worked as giveaway (mean − target, or overweight kg − pieces × target). A total weight ÷ target is just the count again.', ref: c.id });
    }
  }
  for (const m of inv.measurements) if (!m.unit.trim() && !/\bcpk?\b/i.test(m.label)) out.push({ level: 'flag', text: 'The measurement “' + m.label + '” has no unit.', ref: m.id });
  const known = knownValues(inv);
  const texts: [string, string][] = [['the problem', inv.problem], ['the primary target', inv.target.why], ...inv.keyPoints.map((k, j) => ['key point ' + (j + 1), k] as [string, string]), ...inv.findings.map(f => ['“' + f.title + '”', [f.observation, f.meaning ?? ''].join(' ')] as [string, string]), ...(inv.target.expectedText ?? []).map(t => ['the expected result', t] as [string, string])];
  for (const [where, t] of texts) {
    const loose = [...new Set(numbersIn(t).filter(v => !traces(v, known)))];
    if (loose.length) out.push({ level: 'flag', text: fmtList(loose) + ' in ' + where + ' ' + (loose.length === 1 ? 'is' : 'are') + ' not a measurement or a worked figure — add the source or take it out.' });
  }
  /* estimates in plain sight */
  const estimates = (ids: readonly string[]) => ids.map(id => inv.calcs.find(c => c.id === id)).filter((c): c is Calc => !!c && c.source === 'estimated');
  const est = [...new Set([...estimates(inv.headline), ...estimates(inv.target.expected)])];
  if (est.length) out.push({ level: 'flag', text: est.map(c => '“' + c.label + '”').join(', ') + (est.length === 1 ? ' is an ESTIMATE' : ' are ESTIMATES') + ' on the summary — printed in amber; confirm before sending.' });
  /* page fit */
  for (const t of o.overflow ?? []) out.push({ level: 'block', text: t });
  return [...out.filter(i => i.level === 'block'), ...out.filter(i => i.level === 'flag')];
}
const fmtList = (vs: number[]) => vs.slice(0, 3).map(v => fmt(v, 2)).join(', ') + (vs.length > 3 ? ' and ' + (vs.length - 3) + ' more' : '');

/** In a sentence, for the words she says when it is handed over. */
export function checksSaid(issues: readonly CheckIssue[]): string {
  if (!issues.length) return 'Checked before sending: every finding has its evidence, every number is worked, and every page fits.';
  const b = issues.filter(i => i.level === 'block').length, f = issues.length - b;
  return 'Check before sending: ' + [b ? b + ' to fix' : '', f ? f + ' to look at' : ''].filter(Boolean).join(' and ') + ' — ' + issues.slice(0, 3).map(i => i.text).join(' ') + (issues.length > 3 ? ' (and ' + (issues.length - 3) + ' more)' : '');
}
