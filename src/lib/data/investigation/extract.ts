/* WHAT LUNA EXTRACTS, AND NOTHING MORE (lib/data/investigation/model). When she reads a walk she returns this JSON — the findings by stage,
 * each figure with its unit and its source, the inputs of the sums (stops, speeds, weights), the target, the actions — through the
 * provider's JSON or tool output, against EXTRACTION_SCHEMA. She never returns a result, a layout or a page: applyExtraction checks what
 * she gave, drops what does not fit the model, and the code works every figure (lib/data/investigation/maths). A giveaway she cannot work
 * from the readings becomes an open item that says which reading is needed. Pure. */
import type { Calc, Finding, Investigation, Measurement, Severity, Source, Waste } from './model';
import { WASTES } from './model';
import { fmt, giveawayFromMean, giveawayFromOverweights, lostFromStops, perMonth, piecesWorth, readCapability, sumCalcs } from './maths';
import { houseRulesText, type HouseRule } from './houseRules';

const SOURCES = ['measured', 'stated', 'estimated'] as const;
const SEVERITIES = ['high', 'medium', 'low', 'open'] as const;
const str = { type: 'string' } as const, num = { type: 'number' } as const;
const src = { type: 'string', enum: SOURCES } as const;

/** The JSON the model fills — inputs only. */
export const EXTRACTION_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    problem: str,
    findings: { type: 'array', items: { type: 'object', required: ['stage', 'title', 'observation', 'severity'], properties: { stage: str, line: str, waste: { type: 'array', items: { type: 'string', enum: WASTES } }, title: str, observation: str, meaning: str, severity: { type: 'string', enum: SEVERITIES }, photos: { type: 'array', items: str }, quotes: { type: 'array', items: str }, open: str } } },
    measurements: { type: 'array', items: { type: 'object', required: ['label', 'value', 'unit', 'source'], properties: { label: str, value: num, unit: str, source: src, from: str, stage: str, line: str } } },
    stops: { type: 'array', items: { type: 'object', required: ['line', 'stopsPerShift', 'minutesPerStop', 'shifts', 'ratePerMin', 'daysPerWeek'], properties: { line: str, stopsPerShift: num, minutesPerStop: num, shifts: num, ratePerMin: num, daysPerWeek: num, rateSource: src, rateFrom: str } } },
    giveaway: { type: 'array', items: { type: 'object', required: ['label', 'targetG'], properties: { label: str, targetG: num, meanG: num, count: num, overweightCount: num, overweightKg: num, source: src, from: str } } },
    capability: { type: 'array', items: { type: 'object', required: ['label', 'cp', 'cpk'], properties: { label: str, cp: num, cpk: num } } },
    target: { type: 'object', properties: { title: str, why: str, stage: str } },
    actions: { type: 'array', items: { type: 'object', required: ['text'], properties: { text: str, stage: str, owner: str, due: str } } },
    chain: { type: 'array', items: { type: 'object', required: ['stage', 'cause', 'effect'], properties: { stage: str, cause: str, effect: str } } },
    keyPoints: { type: 'array', items: str },
    openItems: { type: 'array', items: str },
  },
} as const;

export interface Extraction {
  problem?: string;
  findings?: (Omit<Finding, 'id' | 'measurements' | 'photos' | 'quotes' | 'waste'> & { photos?: string[]; quotes?: string[]; waste?: Waste[] })[];
  measurements?: Omit<Measurement, 'id'>[];
  stops?: { line: string; stopsPerShift: number; minutesPerStop: number; shifts: number; ratePerMin: number; daysPerWeek: number; rateSource?: Source; rateFrom?: string }[];
  giveaway?: { label: string; targetG: number; meanG?: number; count?: number; overweightCount?: number; overweightKg?: number; source?: Source; from?: string }[];
  capability?: { label: string; cp: number; cpk: number }[];
  target?: { title?: string; why?: string; stage?: string };
  actions?: { text: string; stage?: string; owner?: string; due?: string }[];
  chain?: { stage: string; cause: string; effect: string }[];
  keyPoints?: string[];
  openItems?: string[];
}

/** The instructions sent with the walk: extract into the schema, never write a layout or a result. */
export function extractionPrompt(rules: readonly HouseRule[] = []): string {
  return [
    'READ THE WALK INTO THE INVESTIGATION SCHEMA. Return JSON only, matching the schema. You fill the model; the app lays out the report and works every sum.',
    'Stages are where things were seen, in the order walked. Each finding: the stage, the line if said, the TIMWOODS wastes, a short title (under ten words), what was seen and said, what it means for the line, its severity, the ids of its photos, the operator\'s or the person\'s own words as quotes, and what is still open.',
    'Every figure goes in measurements with its unit and its source: measured (read from a screen, scale or count — say which photo), stated (said on the walk), estimated (not measured — only when the person said it was a guess). Never work out a result, never round, never invent a figure.',
    'Stops: one entry per line with stops per shift, minutes to recover each, shifts a day, the pass speed (ppm) and days a week. A speed not read from that line is estimated.',
    'Giveaway: the target in grams and the mean weight and count when the screen shows them. If only an overweight count and its kg are shown, give those as overweightCount and overweightKg — that kg is the total weight of those pieces, not the giveaway.',
    'Capability: Cp and Cpk exactly as the screen shows them.',
    'Actions with the owner and the date only when said; otherwise leave them out.',
    houseRulesText(rules),
  ].filter(Boolean).join('\n');
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const srcOf = (v: unknown, d: Source): Source => ((SOURCES as readonly string[]).includes(v as string) ? v as Source : d);

/** What the model sent, read defensively: anything that does not fit is dropped, never guessed into shape. */
export function readExtraction(v: unknown): Extraction {
  const o = rec(v);
  const out: Extraction = {};
  if (isStr(o.problem)) out.problem = o.problem.trim();
  out.findings = arr(o.findings).map(rec).filter(f => isStr(f.stage) && isStr(f.title) && isStr(f.observation)).map(f => ({
    stage: (f.stage as string).trim(), title: (f.title as string).trim(), observation: (f.observation as string).trim(),
    severity: (SEVERITIES as readonly string[]).includes(f.severity as string) ? f.severity as Severity : 'medium',
    ...(isStr(f.line) ? { line: f.line.trim() } : {}), ...(isStr(f.meaning) ? { meaning: f.meaning.trim() } : {}), ...(isStr(f.open) ? { open: f.open.trim() } : {}),
    waste: arr(f.waste).filter((w): w is Waste => (WASTES as string[]).includes(w as string)), photos: arr(f.photos).filter(isStr), quotes: arr(f.quotes).filter(isStr),
  }));
  out.measurements = arr(o.measurements).map(rec).filter(m => isStr(m.label) && isNum(m.value) && typeof m.unit === 'string').map(m => ({
    label: (m.label as string).trim(), value: m.value as number, unit: (m.unit as string).trim(), source: srcOf(m.source, 'stated'),
    ...(isStr(m.from) ? { from: m.from } : {}), ...(isStr(m.stage) ? { stage: m.stage } : {}), ...(isStr(m.line) ? { line: m.line } : {}),
  }));
  out.stops = arr(o.stops).map(rec).filter(s => isStr(s.line) && ['stopsPerShift', 'minutesPerStop', 'shifts', 'ratePerMin', 'daysPerWeek'].every(k => isNum(s[k]) && (s[k] as number) >= 0)).map(s => ({
    line: s.line as string, stopsPerShift: s.stopsPerShift as number, minutesPerStop: s.minutesPerStop as number, shifts: s.shifts as number, ratePerMin: s.ratePerMin as number, daysPerWeek: s.daysPerWeek as number,
    rateSource: srcOf(s.rateSource, 'estimated'), ...(isStr(s.rateFrom) ? { rateFrom: s.rateFrom } : {}),
  }));
  out.giveaway = arr(o.giveaway).map(rec).filter(g => isStr(g.label) && isNum(g.targetG) && (g.targetG as number) > 0).map(g => ({
    label: g.label as string, targetG: g.targetG as number, source: srcOf(g.source, 'measured'),
    ...(isNum(g.meanG) ? { meanG: g.meanG } : {}), ...(isNum(g.count) ? { count: g.count } : {}), ...(isNum(g.overweightCount) ? { overweightCount: g.overweightCount } : {}), ...(isNum(g.overweightKg) ? { overweightKg: g.overweightKg } : {}), ...(isStr(g.from) ? { from: g.from } : {}),
  }));
  out.capability = arr(o.capability).map(rec).filter(c => isStr(c.label) && isNum(c.cp) && isNum(c.cpk)).map(c => ({ label: c.label as string, cp: c.cp as number, cpk: c.cpk as number }));
  const t = rec(o.target);
  if (isStr(t.title)) out.target = { title: t.title, ...(isStr(t.why) ? { why: t.why } : {}), ...(isStr(t.stage) ? { stage: t.stage } : {}) };
  out.actions = arr(o.actions).map(rec).filter(a => isStr(a.text)).map(a => ({ text: a.text as string, ...(isStr(a.stage) ? { stage: a.stage } : {}), ...(isStr(a.owner) ? { owner: a.owner } : {}), ...(isStr(a.due) ? { due: a.due } : {}) }));
  out.chain = arr(o.chain).map(rec).filter(c => isStr(c.stage) && isStr(c.cause) && isStr(c.effect)).map(c => ({ stage: c.stage as string, cause: c.cause as string, effect: c.effect as string }));
  out.keyPoints = arr(o.keyPoints).filter(isStr);
  out.openItems = arr(o.openItems).filter(isStr);
  return out;
}

/** The extraction applied over the walk's own filing: what she structured replaces the plain filing; every sum is worked here. */
export function applyExtraction(base: Investigation, ex: Extraction): Investigation {
  const inv: Investigation = structuredClone(base);
  const stageId = (s?: string) => (s ? inv.stages.find(x => x.id === s || x.name.toLowerCase() === s.toLowerCase())?.id ?? inv.stages.find(x => x.name.toLowerCase().includes(s.toLowerCase()))?.id : undefined);
  const photoIds = new Set(inv.photos.map(p => p.id));
  if (ex.problem) inv.problem = ex.problem;
  const added = (ex.measurements ?? []).map((m, i) => ({ ...m, id: 'x' + (i + 1), ...(stageId(m.stage) ? { stage: stageId(m.stage) } : {}) }));
  inv.measurements = [...inv.measurements, ...added];
  if (ex.findings?.length) {
    inv.findings = ex.findings.map((f, i) => {
      const st = stageId(f.stage) ?? inv.stages[0]?.id ?? 'walk';
      return { id: 'xf' + (i + 1), stage: st, title: f.title, observation: f.observation, severity: f.severity, waste: f.waste ?? [], photos: (f.photos ?? []).filter(p => photoIds.has(p)), quotes: f.quotes ?? [], measurements: added.filter(m => m.stage === st && (f.line ? m.line === f.line : !m.line)).map(m => m.id), ...(f.line ? { line: f.line } : {}), ...(f.meaning ? { meaning: f.meaning } : {}), ...(f.open ? { open: f.open } : {}) };
    });
  }
  const calcs: Calc[] = [];
  const weeks: Calc[] = [];
  for (const s of ex.stops ?? []) {
    const id = 'stops-' + s.line.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const r = lostFromStops({ id, line: s.line, stopsPerShift: s.stopsPerShift, minutesPerStop: s.minutesPerStop, shifts: s.shifts, ratePerMin: s.ratePerMin, daysPerWeek: s.daysPerWeek, sources: { stops: 'stated', minutes: 'stated', shifts: 'stated', rate: s.rateSource ?? 'estimated', days: 'stated' }, ...(s.rateFrom ? { rateFrom: s.rateFrom } : {}) });
    calcs.push(r.day, r.week); weeks.push(r.week);
  }
  const headline: string[] = [];
  if (weeks.length) {
    const measured = weeks.filter(w => w.source !== 'estimated');
    if (measured.length && measured.length < weeks.length) {
      const m = sumCalcs('stops-measured-week', 'Lost a week, lines ' + measured.map(w => w.label.replace(/^Line (\S+).*/, '$1')).join(' and ') + ' (speeds read)', measured);
      calcs.push(m, perMonth(m)); headline.push(m.id, m.id.replace(/-week$/, '-month'));
    }
    const all = sumCalcs('stops-all-week', 'Lost a week, all ' + weeks.length + ' lines', weeks);
    calcs.push(all, perMonth(all)); headline.push(all.id, all.id.replace(/-week$/, '-month'));
  }
  for (const [i, g] of (ex.giveaway ?? []).entries()) {
    const id = 'give-' + (i + 1);
    const from = g.from;
    if (isNum(g.meanG) && isNum(g.count)) {
      const kg = giveawayFromMean({ id, label: g.label, meanG: g.meanG, targetG: g.targetG, count: g.count, sources: { mean: g.source ?? 'measured', target: g.source ?? 'measured', count: g.source ?? 'measured' }, ...(from ? { from } : {}) });
      calcs.push(kg, piecesWorth(id + '-pieces', g.label + ', in pieces', kg, g.targetG, g.source ?? 'measured'));
    } else if (isNum(g.overweightCount) && isNum(g.overweightKg)) {
      calcs.push(giveawayFromOverweights({ id, label: g.label + ' (on the overweight pieces only)', count: g.overweightCount, totalKg: g.overweightKg, targetG: g.targetG, source: g.source ?? 'measured', ...(from ? { from } : {}) }));
      inv.openItems.push(g.label + ': the giveaway on the accepted pieces needs the mean weight and the count from the checkweigher (or its giveaway figure).');
    } else {
      inv.openItems.push(g.label + ': giveaway cannot be worked — read the mean weight and the count, or the giveaway figure, from the checkweigher.');
    }
  }
  if (ex.capability?.length) {
    /* the readings themselves, so every Cp and Cpk in the words traces to one */
    ex.capability.forEach((c, i) => inv.measurements.push({ id: 'cap' + (i + 1) + 'p', label: c.label + ' Cp', value: c.cp, unit: '', source: 'measured' }, { id: 'cap' + (i + 1) + 'k', label: c.label + ' Cpk', value: c.cpk, unit: '', source: 'measured' }));
    inv.comparisons.push({ id: 'capability', title: 'Capability, read in plain English', columns: ['Cp', 'Cpk', 'What it says'], rows: ex.capability.map(c => { const r = readCapability(c.cp, c.cpk); return { label: c.label, cells: [fmt(c.cp, 2), fmt(c.cpk, 2), r.title] }; }), note: ex.capability.map(c => c.label + ': ' + readCapability(c.cp, c.cpk).plain).join('\n') });
  }
  inv.calcs = [...inv.calcs, ...calcs];
  if (headline.length) inv.headline = headline;
  if (ex.target?.title) inv.target = { ...inv.target, title: ex.target.title, why: ex.target.why ?? inv.target.why, ...(stageId(ex.target.stage) ? { stage: stageId(ex.target.stage) } : {}), expected: headline.length ? headline.slice(0, 2) : inv.target.expected };
  if (ex.actions?.length) inv.actions = ex.actions.map((a, i) => ({ id: 'xa' + (i + 1), text: a.text, ...(stageId(a.stage) ? { stage: stageId(a.stage) } : {}), ...(a.owner ? { owner: a.owner } : {}), ...(a.due ? { due: a.due } : {}) }));
  if (ex.chain?.length) inv.chain = ex.chain;
  if (ex.keyPoints?.length) inv.keyPoints = ex.keyPoints;
  /* her open items replace the plain filing's; the ones the sums raised (a giveaway that needs a reading) stay */
  if (ex.openItems?.length) inv.openItems = [...new Set([...inv.openItems.slice(base.openItems.length), ...ex.openItems])];
  inv.assumptions = [...new Set([...inv.assumptions, ...calcs.flatMap(c => c.assumptions)])];
  return inv;
}
