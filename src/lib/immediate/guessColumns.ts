/* WHICH COLUMN IS WHICH, ON A FILE JUST ATTACHED. Headers only, in code. A blank is not a guess.
 * Two columns that score as the same thing are left unset — the person says which. */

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
  date: ['date', 'shift date', 'production date', 'prod date', 'day'],
  shift: ['shift', 'shift name', 'shift code'],
  line: ['line', 'production line', 'line name', 'line code'],
  product: ['product', 'sku', 'product code', 'product name', 'item code', 'pack code'],
  machine: ['machine', 'asset', 'equipment', 'work centre', 'work center', 'station'],
  reason: ['stop reason', 'downtime reason', 'loss reason', 'reason', 'cause', 'fault', 'issue', 'problem'],
  downtime: ['downtime mins', 'downtime minutes', 'downtime min', 'downtime', 'lost time', 'time lost', 'lost minutes', 'lost mins', 'stop minutes', 'stop mins', 'duration', 'minutes', 'mins'],
  start: ['start time', 'started', 'start', 'from time', 'begin time'],
  end: ['end time', 'finished', 'finish time', 'end', 'to time'],
  planned: ['planned output', 'planned packs', 'planned qty', 'planned', 'target output', 'target packs', 'target qty', 'target'],
  actual: ['actual output', 'actual packs', 'total output', 'output', 'actual', 'qty', 'quantity', 'packs', 'units', 'produced', 'made'],
  good: ['good packs', 'good qty', 'good output', 'good', 'accepted'],
  scrap: ['scrap', 'rejects', 'reject', 'waste', 'rejected', 'scrap packs', 'bad qty', 'bad'],
  run: ['run time', 'run minutes', 'run mins', 'runtime', 'running time', 'uptime', 'production time'],
  changeover: ['changeover minutes', 'changeover mins', 'changeover time', 'changeover', 'change over', 'co minutes'],
  person: ['operator', 'operative', 'person', 'team', 'crew', 'team leader'],
  shiftLength: ['shift length', 'shift minutes', 'shift mins', 'available minutes', 'available mins', 'scheduled minutes', 'sigma minutes', 'sigma'],
  rate: ['ideal rate', 'target rate', 'standard rate', 'rate per min', 'packs per min', 'packs per minute', 'rate per minute', 'rate'],
  crewSize: ['crew size', 'crew count', 'headcount', 'people'],
  margin: ['contribution per pack', 'margin per pack', 'margin a pack', 'contribution a pack'],
  wage: ['hourly rate', 'labour rate', 'pay rate', 'wage', '£ hr'],
};

const PRIORITY: readonly Role[] = [
  'shiftLength', 'run', 'changeover', 'downtime', 'start', 'end', 'planned', 'actual', 'good', 'scrap',
  'rate', 'margin', 'wage', 'crewSize', 'date', 'reason', 'product', 'person', 'machine', 'line', 'shift',
];

const LOOSE = new Set(['date', 'day', 'line', 'shift', 'cause', 'reason', 'output', 'qty', 'packs', 'units', 'team', 'crew', 'end', 'start', 'sku', 'rate', 'good', 'made', 'target', 'planned', 'downtime', 'minutes', 'mins', 'duration', 'bad', 'waste']);

export interface GuessColumn { name: string; type?: string }
export interface GuessSheet { name: string; columns: readonly GuessColumn[] }
export interface Picked { role: Role; column: string; sheet: string }
export interface Ambiguous { role: Role; roleLabel: string; sheet: string; columns: string[] }
export interface ColumnGuess { picked: Picked[]; ambiguous: Ambiguous[] }

export function normHead(s: string): string {
  return s.toLowerCase().replace(/£/g, ' £ ').replace(/[_./()-]+/g, ' ').replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function scoreAlias(header: string, alias: string): number {
  if (header === alias) return 100;
  if (!` ${header} `.includes(` ${alias} `)) return 0;
  const hw = header.split(' ');
  const aw = alias.split(' ');
  if (aw.length === 1 && hw.length > 1 && LOOSE.has(alias)) return 72;
  return 88;
}

function allowed(role: Role, header: string): boolean {
  if ((role === 'line' || role === 'product' || role === 'machine' || role === 'person' || role === 'shift' || role === 'reason') && /\b(speed|rate|cost|price|min|mins|minute|minutes|hour|hours)\b/.test(header)) return false;
  if (role === 'planned' && /\brate\b/.test(header)) return false;
  if (role === 'actual' && /\b(planned|target)\b/.test(header)) return false;
  if ((role === 'start' || role === 'end') && /\bdate\b/.test(header)) return false;
  if (role === 'downtime' && /\b(shift length|run time|running time|uptime)\b/.test(header)) return false;
  if (role === 'date' && /\b(time|start|end)\b/.test(header) && !/\bdate\b/.test(header)) return false;
  return true;
}

function prefers(role: Role, type?: string): boolean {
  if (!type) return false;
  if (role === 'date') return type === 'date';
  if (role === 'start' || role === 'end') return type === 'date' || type === 'text';
  if (role === 'downtime' || role === 'planned' || role === 'actual' || role === 'good' || role === 'scrap' || role === 'run' || role === 'changeover' || role === 'shiftLength' || role === 'rate' || role === 'crewSize' || role === 'margin' || role === 'wage') return type === 'number';
  return type === 'text';
}

function scoreOf(header: string, type: string | undefined, role: Role): number {
  if (role === 'person' && type === 'number') return 0;
  if (role === 'crewSize' && type === 'number' && header === 'crew') return 100;
  if (!allowed(role, header)) return 0;
  let best = 0;
  for (const alias of ALIASES[role]) best = Math.max(best, scoreAlias(header, alias));
  if (best >= 80 && prefers(role, type)) best += 5;
  return best;
}

export function roleOfLabel(label: string): Role | undefined {
  const n = normHead(label);
  return (Object.keys(ROLE_LABEL) as Role[]).find(r => r === n || normHead(ROLE_LABEL[r]) === n);
}

/** One guess a sheet. `force` is the column the person named. */
export function guessColumns(sheets: readonly GuessSheet[], force?: { role: string; column: string; sheet: string }): ColumnGuess {
  const picked: Picked[] = [];
  const ambiguous: Ambiguous[] = [];
  const forcedRole = force ? roleOfLabel(force.role) : undefined;
  for (const sheet of sheets) {
    const taken = new Set<string>();
    const scored = sheet.columns.flatMap(col => {
      const header = normHead(col.name);
      if (!header) return [];
      return PRIORITY.map(role => ({ role, column: col.name, score: scoreOf(header, col.type, role) })).filter(x => x.score >= 80);
    });
    for (const role of PRIORITY) {
      if (forcedRole === role && force && normHead(force.sheet) === normHead(sheet.name)) {
        const col = sheet.columns.find(c => normHead(c.name) === normHead(force.column));
        if (col) {
          taken.add(col.name);
          picked.push({ role, column: col.name, sheet: sheet.name });
          continue;
        }
      }
      const list = scored.filter(x => x.role === role && !taken.has(x.column)).sort((a, b) => b.score - a.score || a.column.localeCompare(b.column));
      if (!list.length) continue;
      const top = list[0];
      const rival = list.find(x => x.column !== top.column && x.score >= top.score - 10);
      if (rival) {
        ambiguous.push({ role, roleLabel: ROLE_LABEL[role], sheet: sheet.name, columns: [top.column, rival.column] });
        continue;
      }
      taken.add(top.column);
      picked.push({ role, column: top.column, sheet: sheet.name });
    }
  }
  return { picked, ambiguous };
}
