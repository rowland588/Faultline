/* WHICH COLUMN IS WHICH, ON A FILE JUST ATTACHED. Headings first, in code. A blank is not a guess.
 * Two columns that score as the same thing are left unset — the person says which.
 * A misspelling scores below an exact heading, so it never takes the column from one.
 * A column recognised from its values is returned as a suggestion, and is not used until confirmed.
 * A mapping this device already confirmed is applied first. */

import { dateHeading } from '../workbook/dateHeading';
import { periodOf } from '../workbook/textCells';
import { valueRole, type ValueColumn } from './columnValues';
import { canonTokens, tokenEdits } from './spell';

export type Role =
  | 'date' | 'shift' | 'line' | 'product' | 'machine' | 'reason'
  | 'downtime' | 'start' | 'end' | 'planned' | 'actual' | 'good' | 'scrap'
  | 'run' | 'changeover' | 'person' | 'shiftLength' | 'rate' | 'crewSize' | 'margin' | 'wage';

export const ROLE_LABEL: Record<Role, string> = {
  date: 'date',
  shift: 'shift',
  line: 'line',
  product: 'product',
  machine: 'machine',
  reason: 'stop reason',
  downtime: 'downtime minutes',
  start: 'start time',
  end: 'end time',
  planned: 'planned output',
  actual: 'actual output',
  good: 'good output',
  scrap: 'scrap',
  run: 'run time',
  changeover: 'changeover minutes',
  person: 'person',
  shiftLength: 'shift length',
  rate: 'rate',
  crewSize: 'crew size',
  margin: 'contribution per pack',
  wage: '£/hr',
};

const ALIASES: Record<Role, readonly string[]> = {
  date: ['date', 'shift date', 'production date', 'prod date', 'day', 'mfg date', 'manufacture date', 'manufacturing date', 'transaction date', 'calendar date', 'work date', 'run date', 'pack date', 'start date', 'end date', 'date of production', 'produced date'],
  shift: ['shift', 'shift name', 'shift code', 'shift no', 'shift number', 'shift id', 'shift pattern', 'shift type'],
  line: ['line', 'production line', 'line name', 'line code', 'line no', 'line number', 'line id', 'line ref', 'prod line', 'packing line', 'ln'],
  product: ['product', 'sku', 'product code', 'product name', 'item code', 'pack code', 'item', 'item number', 'item no', 'item name', 'material', 'material code', 'material number', 'material no', 'article', 'article number', 'article code', 'article no', 'article name', 'recipe', 'recipe code', 'recipe name', 'recipe no', 'batch', 'batch code', 'batch number', 'batch no', 'batch id', 'sku code', 'sku number', 'fg code', 'finished good', 'finished goods'],
  machine: ['machine', 'asset', 'equipment', 'work centre', 'work center', 'station', 'filler', 'packer', 'cell', 'work cell', 'packing cell', 'production cell', 'resource', 'resource code', 'resource name', 'asset code', 'asset number', 'equipment code', 'equipment name', 'machine code', 'machine name', 'machine no', 'machine number', 'mc', 'workstation', 'work station', 'filler name', 'packer name'],
  reason: ['stop reason', 'downtime reason', 'loss reason', 'reason', 'cause', 'fault', 'issue', 'problem', 'stop code', 'reason code', 'fault code', 'fault description', 'dt code', 'dt reason', 'stoppage reason', 'stop description', 'loss code', 'loss description', 'category', 'failure', 'failure code', 'failure mode', 'alarm', 'alarm text', 'alarm description', 'alarm code', 'stoppage code', 'reason description', 'fault text', 'defect', 'defect code', 'downtime code', 'down code'],
  downtime: ['downtime mins', 'downtime minutes', 'downtime min', 'downtime', 'lost time', 'time lost', 'lost minutes', 'lost mins', 'stop minutes', 'stop mins', 'duration', 'minutes', 'mins', 'stoppage', 'stoppages', 'dt', 'dt mins', 'dt min', 'dt minutes', 'dt hrs', 'dt hours', 'down mins', 'down min', 'down minutes', 'down hrs', 'down hours', 'down time', 'loss mins', 'loss minutes', 'loss hrs', 'loss hours', 'event duration', 'event time', 'stop duration', 'stoppage mins', 'stoppage minutes', 'stoppage min', 'downtime hrs', 'downtime hours', 'lost hrs', 'lost hours', 'time down', 'breakdown mins', 'breakdown minutes', 'breakdown time', 'breakdown hrs', 'unplanned mins', 'unplanned minutes', 'delay mins', 'delay minutes', 'delay time', 'downtime duration', 'lost min', 'down time mins', 'stoppage hrs'],
  start: ['start time', 'started', 'start', 'from time', 'begin time', 'started at', 'start datetime', 'time start', 'start clock'],
  end: ['end time', 'finished', 'finish time', 'end', 'to time', 'finished at', 'end datetime', 'time end', 'end clock'],
  planned: ['planned output', 'planned packs', 'planned qty', 'planned', 'target output', 'target packs', 'target qty', 'target', 'planned quantity', 'schedule qty', 'scheduled qty', 'schedule quantity', 'scheduled quantity', 'order qty', 'order quantity', 'planned cases', 'target cases', 'planned units', 'target units', 'budget qty', 'budget quantity', 'plan qty', 'std qty', 'standard qty', 'planned cases qty'],
  actual: ['actual output', 'actual packs', 'total output', 'output', 'actual', 'qty', 'quantity', 'packs', 'units', 'produced', 'made', 'qty produced', 'quantity produced', 'units produced', 'cases produced', 'output qty', 'made qty', 'actual qty', 'actual quantity', 'actual cases', 'actual units', 'packs produced', 'cases', 'units made', 'qty made', 'produced qty', 'produced quantity', 'total qty', 'total quantity', 'total packs', 'total cases', 'total units', 'cases made'],
  good: ['good packs', 'good qty', 'good output', 'good', 'accepted', 'good units', 'good cases', 'good quantity', 'accepted qty', 'accepted units', 'accepted quantity', 'qty good', 'units good', 'good count', 'saleable', 'saleable qty', 'saleable units'],
  scrap: ['scrap', 'rejects', 'reject', 'waste', 'rejected', 'scrap packs', 'bad qty', 'bad', 'rejects qty', 'reject qty', 'rejected qty', 'scrap qty', 'waste qty', 'bad units', 'reject count', 'rejects count', 'giveaway', 'give away', 'yield loss', 'yield losses', 'scrap units', 'waste units', 'damaged', 'damaged qty', 'reject units'],
  run: ['run time', 'run minutes', 'run mins', 'runtime', 'running time', 'uptime', 'production time', 'run hrs', 'run hours', 'running hrs', 'running hours', 'runtime hrs', 'runtime hours', 'uptime hrs', 'uptime hours', 'production hrs', 'production hours'],
  changeover: ['changeover minutes', 'changeover mins', 'changeover time', 'changeover', 'change over', 'co minutes', 'co mins', 'co min', 'co hrs', 'co hours', 'changeover hrs', 'changeover hours', 'changeover duration', 'setup minutes', 'set up minutes', 'setup mins', 'set up mins', 'setup time', 'set up time', 'change over time', 'change over mins', 'c o time', 'c o mins', 'co time'],
  person: ['operator', 'operative', 'person', 'team', 'crew', 'team leader', 'shift team', 'team name', 'crew name', 'operator name', 'operative name', 'op name', 'op', 'employee', 'staff', 'team member', 'crew leader', 'operator id', 'operative id', 'shift crew'],
  shiftLength: ['shift length', 'shift minutes', 'shift mins', 'available minutes', 'available mins', 'scheduled minutes', 'sigma minutes', 'sigma', 'shift hrs', 'shift hours', 'available hrs', 'available hours', 'scheduled hrs', 'scheduled hours', 'shift time', 'available time', 'scheduled time', 'paid hours', 'paid hrs', 'shift duration', 'available min', 'scheduled min'],
  rate: ['ideal rate', 'target rate', 'standard rate', 'rate per min', 'packs per min', 'packs per minute', 'rate per minute', 'rate', 'packs per hour', 'units per min', 'units per minute', 'cases per min', 'cases per minute', 'rated speed', 'standard speed', 'ideal speed', 'rate per hour', 'units per hour', 'cases per hour'],
  crewSize: ['crew size', 'crew count', 'headcount', 'people', 'head count', 'number of people', 'no of people', 'crew on shift', 'crew no', 'number of operators', 'no of operators', 'heads'],
  margin: ['contribution per pack', 'margin per pack', 'margin a pack', 'contribution a pack', 'contribution per case', 'contribution per unit', 'margin per unit', 'margin per case'],
  wage: ['hourly rate', 'labour rate', 'pay rate', 'wage', '£ hr', 'hourly wage', 'wage per hour', '£ per hour', 'gbp per hour', 'pay per hour', 'labour per hour'],
};

const PRIORITY: readonly Role[] = [
  'shiftLength', 'run', 'changeover', 'downtime', 'start', 'end', 'planned', 'actual', 'good', 'scrap',
  'rate', 'margin', 'wage', 'crewSize', 'date', 'reason', 'product', 'person', 'machine', 'line', 'shift',
];

/* A single everyday word inside a longer heading is not enough — "total minutes" is not the
 * minutes column on its own. The heading that IS the word still matches. */
const LOOSE = new Set(['date', 'day', 'line', 'shift', 'cause', 'reason', 'output', 'qty', 'packs', 'units', 'team', 'crew', 'end', 'start', 'sku', 'rate', 'good', 'made', 'target', 'planned', 'downtime', 'minutes', 'mins', 'duration', 'bad', 'waste', 'dt', 'co', 'ln', 'mc', 'op', 'cell', 'batch', 'cases', 'category', 'alarm', 'item', 'fault', 'issue', 'problem', 'failure', 'reject', 'rejects', 'scrap', 'produced', 'accepted', 'people', 'station', 'asset', 'equipment', 'defect', 'staff', 'employee']);

/* A generic word the factories use for more than one thing. It loses to a heading that names
 * the role in full ("Category" beside "Stop reason" is the stop reason). */
const WEAK_EXACT = new Set(['category', 'alarm', 'failure', 'defect', 'giveaway']);

export interface GuessColumn extends ValueColumn { name: string; type?: string }
export interface GuessSheet { name: string; columns: readonly GuessColumn[] }
export interface Picked { role: Role; column: string; sheet: string }
export interface Ambiguous { role: Role; roleLabel: string; sheet: string; columns: string[] }
export interface Suggested { role: Role; roleLabel: string; sheet: string; columns: string[]; why: string }
export interface ColumnGuess { picked: Picked[]; ambiguous: Ambiguous[]; suggestions: Suggested[]; fromMemory: Picked[] }
export interface RememberedColumn { role: string; column: string; sheet: string }

export function normHead(s: string): string {
  return s.toLowerCase().replace(/£/g, ' £ ').replace(/[_./()-]+/g, ' ').replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function scoreAlias(header: string, alias: string): number {
  if (header === alias) return WEAK_EXACT.has(alias) ? 86 : 100;
  if (!` ${header} `.includes(` ${alias} `)) return 0;
  const hw = header.split(' ');
  const aw = alias.split(' ');
  if (aw.length === 1 && hw.length > 1 && LOOSE.has(alias)) return 72;
  return 88;
}

function bestAlias(header: string, role: Role): number {
  let best = 0;
  for (const alias of ALIASES[role]) best = Math.max(best, scoreAlias(header, alias));
  return best;
}

function allowed(role: Role, header: string): boolean {
  if ((role === 'line' || role === 'product' || role === 'machine' || role === 'person' || role === 'shift' || role === 'reason') && /\b(speed|rate|cost|price|min|mins|minute|minutes|hour|hours|hrs)\b/.test(header)) return false;
  if (role === 'reason' && /\b(time|qty|quantity)\b/.test(header)) return false;
  if (role === 'product' && /\b(loss|scrap|waste|reject|giveaway|downtime)\b/.test(header)) return false;
  if (role === 'machine' && /\b(reason|fault|alarm|operator|operative)\b/.test(header)) return false;
  if (role === 'planned' && /\brate\b/.test(header)) return false;
  if ((role === 'actual' || role === 'good' || role === 'planned' || role === 'scrap') && /\b(per|rate|speed)\b/.test(header)) return false;
  if (role === 'actual' && /\b(planned|target|schedule|scheduled|order|good|reject|scrap)\b/.test(header)) return false;
  if (role === 'good' && /\b(planned|target|reject|scrap|waste)\b/.test(header)) return false;
  if ((role === 'start' || role === 'end') && /\bdate\b/.test(header)) return false;
  if (role === 'downtime' && /\b(shift length|shift hrs|shift hours|run time|running time|running hrs|running hours|run hrs|run hours|uptime|available minutes|available mins|available hrs|available hours|available time|scheduled minutes|scheduled mins|scheduled hrs|scheduled hours|scheduled time)\b/.test(header)) return false;
  if (role === 'downtime' && /\b(code|reason|description|desc|category|cause|fault|name)\b/.test(header) && !/\b(min|mins|minute|minutes|hour|hours|hrs|duration|time)\b/.test(header)) return false;
  if (role === 'date' && /\b(time|start|end)\b/.test(header) && !/\bdate\b/.test(header)) return false;
  if (role === 'run' && /\b(downtime|down time|stoppage|lost)\b/.test(header)) return false;
  if (role === 'shiftLength' && /\b(downtime|down time|stoppage|lost|run time|running)\b/.test(header)) return false;
  return true;
}

function prefers(role: Role, type?: string): boolean {
  if (!type) return false;
  if (role === 'date') return type === 'date';
  if (role === 'start' || role === 'end') return type === 'date' || type === 'text';
  if (role === 'downtime' || role === 'planned' || role === 'actual' || role === 'good' || role === 'scrap' || role === 'run' || role === 'changeover' || role === 'shiftLength' || role === 'rate' || role === 'crewSize' || role === 'margin' || role === 'wage') return type === 'number';
  return type === 'text';
}

/** A heading misspelt against an alias. One edit at least, so an exact word stays on the higher tier. */
function typoHits(header: string, role: Role): boolean {
  const tokens = canonTokens(header);
  for (const alias of ALIASES[role]) {
    const at = canonTokens(alias);
    if (!at.length || at.length > tokens.length) continue;
    for (let i = 0; i + at.length <= tokens.length; i++) {
      let edits = 0;
      let ok = true;
      for (let k = 0; k < at.length; k++) {
        const n = tokenEdits(tokens[i + k], at[k]);
        if (n == null) { ok = false; break; }
        edits += n;
      }
      if (ok && edits > 0) return true;
    }
  }
  return false;
}

function scoreOf(header: string, type: string | undefined, role: Role): { score: number; tier: 1 | 2 | 3 } {
  if (role === 'person' && type === 'number') return { score: 0, tier: 1 };
  if (role === 'crewSize' && type === 'number' && header === 'crew') return { score: 100, tier: 1 };
  if (!allowed(role, header)) return { score: 0, tier: 1 };
  const raw = bestAlias(header, role);
  if (raw >= 80) return { score: prefers(role, type) ? raw + 5 : raw, tier: 1 };
  const expanded = canonTokens(header).join(' ');
  if (expanded !== header && allowed(role, expanded)) {
    const ex = bestAlias(expanded, role);
    if (ex >= 80) return { score: ex >= 100 ? 84 : 82, tier: 2 };
  }
  if (typoHits(header, role)) return { score: 81, tier: 3 };
  return { score: 0, tier: 1 };
}

export function roleOfLabel(label: string): Role | undefined {
  const n = normHead(label);
  return (Object.keys(ROLE_LABEL) as Role[]).find(r => r === n || normHead(ROLE_LABEL[r]) === n);
}

function columnOn(sheet: GuessSheet, column: string, taken: Set<string>): GuessColumn | undefined {
  return sheet.columns.find(c => normHead(c.name) === normHead(column) && !taken.has(c.name));
}

/** One guess a sheet. `force` is the column the person named. `remembered` is a map this device already confirmed. */
export function guessColumns(sheets: readonly GuessSheet[], force?: { role: string; column: string; sheet: string }, remembered?: readonly RememberedColumn[]): ColumnGuess {
  const picked: Picked[] = [];
  const ambiguous: Ambiguous[] = [];
  const suggestions: Suggested[] = [];
  const fromMemory: Picked[] = [];
  const forcedRole = force ? roleOfLabel(force.role) : undefined;
  const memory = remembered ?? [];
  for (const input of sheets) {
    // In a calendar matrix the header is the period. Values beneath it describe that period.
    const sheet = { ...input, columns: input.columns.filter(col => !dateHeading(col.name) && !periodOf(col.name)) };
    const taken = new Set<string>();
    const scoredAll = sheet.columns.flatMap(col => {
      const header = normHead(col.name);
      if (!header) return [];
      return PRIORITY.map(role => ({ role, column: col.name, ...scoreOf(header, col.type, role) })).filter(x => x.score >= 80);
    });
    /* A heading that matches exactly is not beaten by a misspelling or an abbreviation on the same column. */
    const exactCols = new Set(scoredAll.filter(x => x.tier === 1).map(x => x.column));
    const scored = scoredAll.filter(x => x.tier === 1 || !exactCols.has(x.column));
    for (const role of PRIORITY) {
      if (forcedRole === role && force && normHead(force.sheet) === normHead(sheet.name)) {
        const col = columnOn(sheet, force.column, taken);
        if (col) {
          taken.add(col.name);
          picked.push({ role, column: col.name, sheet: sheet.name });
          continue;
        }
      }
      const saved = memory.find(p => roleOfLabel(p.role) === role && normHead(p.sheet) === normHead(sheet.name));
      if (saved) {
        const col = columnOn(sheet, saved.column, taken);
        if (col) {
          taken.add(col.name);
          const row = { role, column: col.name, sheet: sheet.name };
          picked.push(row);
          fromMemory.push(row);
          continue;
        }
      }
      const list = scored.filter(x => x.role === role && !taken.has(x.column));
      if (!list.length) continue;
      const bestTier = Math.min(...list.map(x => x.tier));
      const pool = list.filter(x => x.tier === bestTier).sort((a, b) => b.score - a.score || a.column.localeCompare(b.column));
      const top = pool[0];
      const rival = pool.find(x => x.column !== top.column && x.score >= top.score - 10);
      if (rival) {
        ambiguous.push({ role, roleLabel: ROLE_LABEL[role], sheet: sheet.name, columns: [top.column, rival.column] });
        continue;
      }
      taken.add(top.column);
      picked.push({ role, column: top.column, sheet: sheet.name });
    }
    suggest(sheet, taken, picked, ambiguous, suggestions);
  }
  return { picked, ambiguous, suggestions, fromMemory };
}

function suggest(sheet: GuessSheet, taken: Set<string>, picked: readonly Picked[], ambiguous: readonly Ambiguous[], suggestions: Suggested[]): void {
  const have = new Set(picked.filter(p => p.sheet === sheet.name).map(p => p.role));
  const waiting = new Set(ambiguous.filter(a => a.sheet === sheet.name).map(a => a.role));
  const clocks: string[] = [];
  const grouped = new Map<Role, { columns: string[]; why: string }>();
  for (const col of sheet.columns) {
    if (taken.has(col.name) || !normHead(col.name)) continue;
    const hit = valueRole(col);
    if (!hit || have.has(hit.role) || waiting.has(hit.role)) continue;
    if (hit.role === 'start') {
      if (!have.has('start') && !waiting.has('start')) clocks.push(col.name);
      else if (!have.has('end') && !waiting.has('end')) addGroup(grouped, 'end', col.name, 'the values read as times of day');
      continue;
    }
    addGroup(grouped, hit.role, col.name, hit.why);
  }
  if (clocks.length) addGroup(grouped, 'start', clocks[0], 'the values read as times of day');
  if (clocks.length > 1) addGroup(grouped, 'start', clocks[1], 'the values read as times of day');
  for (const role of PRIORITY) {
    const g = grouped.get(role);
    if (!g) continue;
    suggestions.push({ role, roleLabel: ROLE_LABEL[role], sheet: sheet.name, columns: g.columns.slice(0, 3), why: g.why });
  }
}

function addGroup(grouped: Map<Role, { columns: string[]; why: string }>, role: Role, column: string, why: string): void {
  const cur = grouped.get(role);
  if (!cur) grouped.set(role, { columns: [column], why });
  else if (!cur.columns.includes(column)) cur.columns.push(column);
}
