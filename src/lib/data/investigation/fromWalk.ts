import {estimatedFigure,walkChecks} from './walkChecks';
/* A WALK, FILED AS FINDINGS (lib/data/investigation/model). What was said and photographed on a walk, in order, put into the model by code:
 * the stage it was said at (the last stage named — "now in mixing", "floor 4, the prover"), the line, the TIMWOODS waste its words
 * describe, each figure said with a unit as a measurement STATED on the walk (a figure Luna read from a photo as MEASURED, from that
 * photo), the person's quotes, the actions and the questions still open. Nothing is worked out here and nothing is added: no figure is
 * made, and the target picked from the walk alone is said to need confirming. Luna's extraction (lib/data/investigation/extract) adds
 * structure on top when she has read the walk; the sums are always code (lib/data/investigation/maths). Pure. */
import type { Action, Finding, Investigation, Measurement, Photo, Stage, StageIcon, Waste } from './model';

export interface WalkLine { at: number; kind: 'said' | 'photo'; text: string; blobKey?: string; read?: string; review?: string }
export interface WalkMeta { id: string; title?: string; place?: string; audience: 'out' | 'us'; by?: string }

const STAGES: readonly { id: string; name: string; icon: StageIcon; says: RegExp }[] = [
  { id: 'intake', name: 'Sack tip / intake', icon: 'sack', says: /\b(?:sack tip|intake|goods in|silos?|book(?:ed|ing)? in)\b/ },
  { id: 'weigh', name: 'Weigh-off', icon: 'scale', says: /\bweigh[- ]?off\b/ },
  { id: 'mixing', name: 'Mixing', icon: 'mixer', says: /\bmix(?:ing|er|ers|es)\b/ },
  { id: 'divider', name: 'Divider', icon: 'divider', says: /\b(?:divider|dividing|checkweigher|accurist|moulder|rounder)\b/ },
  { id: 'collection', name: 'Waste collection', icon: 'generic', says: /\b(?:skip|waste (?:bin|container|collection)|same (?:waste|load) as before|forklift (?:removal|driver))\b/ },
  { id: 'diverter', name: 'Diverter', icon: 'generic', says: /\bdiverter\b/ },
  { id: 'press', name: 'Press', icon: 'generic', says: /\b(?:dough press|press settings|presses|baker perkins)\b/ },
  { id: 'filling', name: 'Tin filling', icon: 'generic', says: /\b(?:tin filling|tin filler|deposit into tins)\b/ },
  { id: 'prover', name: 'Prover', icon: 'prover', says: /\bprov(?:er|ers|ing)\b/ },
  { id: 'oven', name: 'Oven', icon: 'oven', says: /\b(?:oven|ovens|baking)\b/ },
  { id: 'cooling', name: 'Cooling', icon: 'generic', says: /\bcool(?:er|ing)\b/ },
  { id: 'slicing', name: 'Slicing', icon: 'generic', says: /\bslic(?:er|ing)\b/ },
  { id: 'packing', name: 'Packing', icon: 'packing', says: /\b(?:packing|packer|wrapper|bagger)\b/ },
  { id: 'dispatch', name: 'Dispatch', icon: 'packing', says: /\b(?:dispatch|despatch|loading bay)\b/ },
];
const WASTE_WORDS: readonly [Waste, RegExp][] = [
  ['waiting', /\b(?:stop|stops|stopped|stoppages?|wait(?:ing)?|idle|downtime|recover(?:y)?|starved|blocked)\b/],
  ['defects', /\b(?:reject(?:s|ed)?|underweights?|overweights?|scrap|waste|giveaway|give away|rework|defects?|out of spec|deviat(?:e|es|ion|ing))\b/],
  ['motion', /\b(?:walk(?:s|ing)? (?:to|back)|reach(?:ing)?|bend(?:ing)?|search(?:ing)? for|looking for)\b/],
  ['transport', /\b(?:carry|carrying|forklift|trolleys?|transport)\b/],
  ['inventory', /\b(?:stock|wip|buffer|stockpile)\b/],
  ['overprocessing', /\b(?:paperwork|double handling|re-?weigh|re-?enter|written (?:down|up)|by hand)\b/],
  ['overproduction', /\b(?:overproduc\w*|made too many|ahead of demand)\b/],
  ['skills', /\b(?:cut(?:s|ting)? corners|not trained|no training|skipp?(?:ed|ing|s)?|don'?t use|not used|avoid(?:s|ed|ing)?)\b/],
];
const FIGURE = /(£)?(?<![\w.])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(kg|g|grams?|ppm|%|°c|degrees|min(?:ute)?s?|hours?|hrs?|seconds?|secs?|packs?|pieces?|racks?|cases?|bottles?|trays?|pallets?|units?|times|stops|shifts?|days?|people|operators?|pounds)?(?![\w])/gi;
const ACTION = /\b(?:action|actions|need(?:s)? to|we (?:will|must|should)|must|to do|follow[- ]up|chase|fix|replace|order|agreed|owner|by (?:monday|tuesday|wednesday|thursday|friday|tomorrow|next week))\b/i;
const OPEN = /\?|\b(?:not sure|don'?t know|check (?:with|whether|if)|find out|unclear|query|to be investigated|leave it (?:as )?open|open to (?:be )?investigat\w*)\b/i;
const QUOTE = /[“"]([^”"]{4,200})[”"]/g;

const unitOf = (u: string | undefined): string => {
  const s = (u ?? '').toLowerCase();
  if (!s) return '';
  if (/^grams?$/.test(s)) return 'g';
  if (/^min/.test(s)) return 'min';
  if (/^(?:hours?|hrs?)$/.test(s)) return 'h';
  if (/^(?:degrees|°c)$/.test(s)) return '°C';
  if (/^secs?$|^seconds?$/.test(s)) return 's';
  if (s === 'pounds') return '£';
  return s;
};
/** Each figure said with a unit. A bare number is not a measurement (it may be a line name or a count of things). */
export function figuresIn(text: string): { value: number; unit: string; said: string }[] {
  const out: { value: number; unit: string; said: string }[] = [];
  for (const m of text.matchAll(FIGURE)) {
    const unit = m[1] ? '£' : unitOf(m[3]);
    if (!unit) continue;
    out.push({ value: Number(m[2].replace(/,/g, '')), unit, said: m[0].trim() });
  }
  return out;
}
type Known = (typeof STAGES)[number];
export const stageIn = (text: string): Known | undefined => {
  const s = text.toLowerCase();
  let best: { st: Known; at: number } | undefined;
  for (const st of STAGES) { const m = st.says.exec(s); if (m && (!best || m.index < best.at)) best = { st, at: m.index }; }
  return best?.st;
};
export const wastesIn = (text: string): Waste[] => WASTE_WORDS.filter(([, re]) => re.test(text.toLowerCase())).map(([w]) => w);
const lineIn = (text: string) => /\bline ([a-z]|\d{1,2})\b/i.exec(text)?.[1]?.toUpperCase();
const floorIn = (text: string) => { const m = /\bfloor (\d{1,2})\b/i.exec(text); return m ? 'Floor ' + m[1] : /\bupstairs\b/i.test(text) ? 'Upstairs' : /\bdownstairs|ground floor\b/i.test(text) ? 'Ground floor' : undefined; };
const sentence = (t: string, n = 80) => { const s = t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s/)[0]; return s.length <= n ? s.replace(/[.!?]$/, '') : s.slice(0, Math.max(20, s.lastIndexOf(' ', n))) + '…'; };
const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });

interface Bucket { said: WalkLine[]; photos: string[]; line?: string; measures: string[]; quotes: string[]; open: string[] }

/** The walk as an investigation: stages in the order walked, one finding per stage, its photos side by side. */
export function investigationFromWalk(lines: readonly WalkLine[], meta: WalkMeta): Investigation {
  const stages: Stage[] = [];
  const byStage = new Map<string, Bucket>();
  const photos: Photo[] = []; const measurements: Measurement[] = []; const actions: Action[] = []; const openItems: string[] = [];
  const fallback: Stage = { id: 'walk', name: meta.place || 'The walk', icon: 'generic' };
  let cur: Stage | undefined;
  const bucket = (st: Stage): Bucket => { let b = byStage.get(st.id); if (!b) { b = { said: [], photos: [], measures: [], quotes: [], open: [] }; byStage.set(st.id, b); } return b; };
  const enter = (text: string): Stage => {
    const found = stageIn(text);
    const floor = floorIn(text);
    if (found) {
      let st = stages.find(s => s.id === found.id);
      if (!st) { st = { id: found.id, name: found.name, icon: found.icon, ...(floor ? { floor } : {}) }; stages.push(st); }
      else if (floor && !st.floor) st.floor = floor;
      cur = st;
    } else if (floor && cur && !cur.floor) cur.floor = floor;
    if (!cur) { cur = fallback; if (!stages.includes(fallback)) stages.push(fallback); }
    return cur;
  };
  for (const l of lines) {
    if (l.kind === 'photo') {
      const st = enter(l.text || '');
      const id = 'p' + (photos.length + 1);
      photos.push({ id, caption: l.text.trim() || 'Photo', at: l.at, stage: st.id, ...(l.blobKey ? { blobKey: l.blobKey } : {}), ...(l.read ? { read: l.read } : {}) });
      const b = bucket(st); b.photos.push(id);
      for (const fig of figuresIn(l.read ?? '')) {
        const mid = 'm' + (measurements.length + 1);
        measurements.push({ id: mid, label: fig.said, value: fig.value, unit: fig.unit, source: estimatedFigure(l.read??'',fig.said)?'estimated':l.read?.startsWith('Visual review ·')?'stated':'measured', from: 'Read from photo ' + photos.length + ' — check against the photo', stage: st.id });
        b.measures.push(mid);
      }
      continue;
    }
    const text = l.text.trim();
    if (!text) continue;
    const st = enter(text);
    const b = bucket(st);
    b.said.push(l);
    if (l.review) { b.open.push(l.review); openItems.push(st.name + ": " + l.review); continue; }
    b.line ??= lineIn(text);
    for (const q of text.matchAll(QUOTE)) b.quotes.push(q[1].trim());
    for (const fig of figuresIn(text)) {
      const mid = 'm' + (measurements.length + 1);
      const line = lineIn(text);
      measurements.push({ id: mid, label: fig.said, value: fig.value, unit: fig.unit, source: estimatedFigure(text,fig.said)?'estimated':'stated', from: 'Said at ' + clock(l.at), stage: st.id, ...(line ? { line } : {}) });
      b.measures.push(mid);
    }
    if (ACTION.test(text)) actions.push({ id: 'a' + (actions.length + 1), text: sentence(text, 160), stage: st.id });
    if (OPEN.test(text)) { b.open.push(sentence(text, 160)); openItems.push(st.name + ': ' + sentence(text, 160)); }
  }
  openItems.push(...walkChecks(lines.filter(l=>!l.review).map(l=>[l.text,l.read].filter(Boolean).join(' '))));
  const findings: Finding[] = stages.flatMap((st): Finding[] => {
    const b = byStage.get(st.id);
    if (!b || (!b.said.length && !b.photos.length)) return [];
    const words = b.said.map(l => l.text.trim()).join(' ');
    const waste = wastesIn(b.said.filter(l=>!l.review).map(l=>l.text).join(" "));
    const allOpen = b.said.length > 0 && b.said.every(l => !!l.review || OPEN.test(l.text));
    const severity: Finding['severity'] = allOpen ? 'open' : (waste.includes('defects') || waste.includes('waiting')) && b.measures.length ? 'high' : waste.length ? 'medium' : 'low';
    return [{
      id: 'f-' + st.id, stage: st.id, ...(b.line ? { line: b.line } : {}), waste,
      title: b.said.length ? sentence(b.said[0].text) : st.name + ': photos taken', observation: words || 'Photographed; nothing was said.', severity,
      photos: b.photos, measurements: b.measures, quotes: [...new Set(b.quotes)], ...(b.open.length ? { open: b.open.join(' ') } : {}),
    }];
  });
  const first = lines.length ? Math.min(...lines.map(l => l.at)) : 0;
  const date = first ? new Date(first).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }) : '';
  const area = meta.place || 'Line walk';
  const worst = findings.find(f => f.severity === 'high') ?? findings.find(f => f.severity === 'medium') ?? findings[0];
  const worstStage = worst ? stages.find(s => s.id === worst.stage) : undefined;
  const n = (k: number, w: string) => k + ' ' + w + (k === 1 ? '' : 's');
  return {
    id: meta.id, title: meta.title || 'Walk report — ' + area, area, date, flowLine: stages.map(s => s.name).join(' → '), audience: meta.audience, ...(meta.by ? { preparedBy: meta.by } : {}),
    problem: findings.length
      ? 'Walk at ' + area + (date ? ' on ' + date : '') + ': findings at ' + n(findings.length, 'stage') + ', ' + n(photos.length, 'photo') + ' and ' + n(actions.length, 'action') + '.' + (worst ? ' The most serious: ' + worst.title + '.' : '')
      : 'Nothing was recorded on this walk yet.',
    stages, findings, photos, measurements, calcs: [], headline: [], comparisons: [], chain: [],
    target: worst && worstStage
      ? { title: worstStage.name + ': ' + worst.title, why: 'The most serious finding on the walk' + (worst.waste.length ? ' (' + worst.waste.join(', ') + ')' : '') + '. Confirm it as the target before this goes out.', stage: worstStage.id, expected: [] }
      : { title: 'To agree', why: 'No finding stands out enough to pick a target from the walk alone.', expected: [] },
    actions, keyPoints: findings.filter(f => f.severity !== 'low').map(f => (stages.find(s => s.id === f.stage)?.name ?? '') + ': ' + f.title), openItems,
    assumptions: [], moneyNote: 'No money figure: no cost per pack or per kg was given, so none is worked. Say it and the impact is costed.',
  };
}
