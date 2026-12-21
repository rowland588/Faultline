/* HER WORLD — one picture of the work, and the check on where a fact belongs (6 December 2026).
 *
 * A note, a walk, a meeting and a chat are the same hearing. She is told the customer, the open note, the lines and
 * machines, the files, and the open project with its method and tools. She proposes what to write. This module accepts
 * a value only when those words are already in the note, a file the app holds, or a named page, and it refuses a figure
 * the tool works out. Nothing here deletes, and nothing is marked verified. */
import { entryById } from '../catalogue';
import { customerKey } from '../lib/customers';
import { factoryLinesOf, type JobLine } from '../lib/lineRecords';
import { methodAnswerItems, methodAnswerValues, SHEETS } from '../lib/methodSheet';
import { methodByKey, methodOfProject, toolsOfMethod, type MethodKey } from '../lib/methods';
import type { HandSnapshot } from '../capabilities/hand';
import type { ToolStudy } from '../lib/study';
import type { LunaFolderFacts } from './lunaFolder';
import { isLunaFolder } from './lunaFolder';

const fold = (s: string): string => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/** The words are already in what she holds. A one-character scrap does not count. */
export function wordsHeld(hay: string, needle: string): boolean {
  const n = fold(needle);
  if (n.length < 2) return false;
  return fold(hay).includes(n);
}

export interface Held {
  /** What the person wrote or said. A colleague reply is not in here. */
  note: string;
  files: readonly { name: string; text: string }[];
  /** The conversation so far, including a page she has already read out. */
  quoted: string;
}

export interface ProposedFill {
  instrument?: string;
  field?: string;
  value?: string;
  how?: string;
  said?: string;
  source?: string;
  sourceName?: string;
}

export interface CapacityKept {
  instrument: 'capacity';
  name: string;
  said: string;
  empty: boolean;
  source: 'plate' | 'timed' | 'reported';
  kind: 'machine' | 'people';
  from: string;
  rate?: number;
  ratePer?: 'sec' | 'min' | 'hour';
  unit?: string;
}

export interface CharterKept {
  instrument: 'charter';
  field: string;
  value: string;
  said: string;
  how: 'reported' | 'measured' | 'observed';
}

export interface MethodKept {
  instrument: 'method';
  field: string;
  label: string;
  text: string;
  said: string;
}

export type KeptFill = CapacityKept | CharterKept | MethodKept;
export interface RefusedFill { field: string; why: string }
export interface Judgement { accepted: KeptFill[]; refused: RefusedFill[] }

const CHARTER: Record<string, string> = {
  sponsor: 'sponsor', lead: 'lead', target: 'target', by: 'by', date: 'by',
  unit: 'unit', measure: 'measure', baseline: 'baseline',
  scopein: 'scopeIn', 'scope in': 'scopeIn', scopeout: 'scopeOut', 'scope out': 'scopeOut', team: 'team',
};

const DERIVED = /\b(takt|bottleneck|v-?\s*curve|cost a pack|cost per pack)\b/i;

const UNITS: { word: string; unit: string }[] = [
  { word: 'pallets', unit: 'pallets' }, { word: 'pallet', unit: 'pallets' },
  { word: 'cases', unit: 'cases' }, { word: 'case', unit: 'cases' },
  { word: 'trays', unit: 'trays' }, { word: 'tray', unit: 'trays' },
  { word: 'packs', unit: 'packs' }, { word: 'pack', unit: 'packs' },
  { word: 'bags', unit: 'bags' }, { word: 'bag', unit: 'bags' },
  { word: 'units', unit: 'units' },
];

function spokenRate(said: string): { rate: number; ratePer: 'sec' | 'min' | 'hour' } | undefined {
  const m = /(\d+(?:\.\d+)?)(?:\s+[a-z]+){0,4}\s*(?:a|per|\/)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)/i.exec(said);
  if (!m) return undefined;
  const rate = Number(m[1]);
  if (!Number.isFinite(rate) || rate < 0) return undefined;
  const u = m[2].toLowerCase();
  return { rate, ratePer: u.startsWith('s') ? 'sec' : u.startsWith('h') ? 'hour' : 'min' };
}

function speedSource(said: string): 'plate' | 'timed' | 'reported' {
  const s = fold(said);
  if (/\b(on the plate|nameplate|plate speed)\b/.test(s)) return 'plate';
  if (/\b(i timed|we timed|timed it|i measured|we measured)\b/.test(s)) return 'timed';
  return 'reported';
}

function unitOf(said: string): string | undefined {
  const s = fold(said);
  for (const u of UNITS) if (new RegExp(`\\b${u.word}\\b`).test(s)) return u.unit;
  return undefined;
}

function peopleStation(said: string): boolean {
  return /\b(people|person|operator|operators)\b/i.test(said);
}

function placeOf(fill: ProposedFill, held: Held): { text: string; from: string } | { why: string } {
  const said = (fill.said ?? '').trim();
  const source = fill.source === 'file' || fill.source === 'page' ? fill.source : 'note';
  if (said.length < 2) return { why: 'The words it came from were not given.' };
  if (source === 'note') {
    if (!wordsHeld(held.note, said)) return { why: 'Those words are not in the note.' };
    return { text: held.note, from: 'the note' };
  }
  if (source === 'file') {
    const name = (fill.sourceName ?? '').trim();
    const files = held.files.filter(f => !name || wordsHeld(f.name, name) || wordsHeld(name, f.name));
    const hit = files.find(f => wordsHeld(f.text, said));
    if (!hit) return { why: name ? `Those words are not in the file “${name}”.` : 'Those words are not in a file the app holds.' };
    return { text: hit.text, from: `the file ${hit.name}` };
  }
  const title = (fill.sourceName ?? '').trim();
  if (title.length < 2) return { why: 'A page needs its title.' };
  if (!wordsHeld(held.quoted, title) || !wordsHeld(held.quoted, said)) return { why: 'That page is not in what she already holds.' };
  return { text: held.quoted, from: `the page ${title}` };
}

function methodField(method: MethodKey | undefined, field: string): { id: string; label: string } | { why: string } {
  if (!method || !SHEETS[method]) return { why: 'The method has no sheet of questions.' };
  const want = fold(field);
  const fields = Object.values(SHEETS[method] ?? {}).flat();
  const hit = fields.filter(f => fold(f.id) === want || fold(f.label) === want || (want.length >= 6 && (fold(f.label).includes(want) || want.includes(fold(f.label)))));
  if (hit.length === 1) return { id: hit[0].id, label: hit[0].label };
  if (hit.length > 1) return { why: `“${field}” matches more than one question. Name the question.` };
  return { why: `“${field}” is not a question of this method.` };
}

/** Where each proposed fact belongs. A derived figure is refused. A page's rate is not written here. */
export function judgeFills(fills: readonly ProposedFill[], held: Held, method?: MethodKey): Judgement {
  const accepted: KeptFill[] = [];
  const refused: RefusedFill[] = [];
  for (const fill of fills.slice(0, 30)) {
    const field = (fill.field ?? '').trim().slice(0, 120);
    const instrument = fill.instrument;
    const label = field || instrument || 'a value';
    if (instrument !== 'capacity' && instrument !== 'charter' && instrument !== 'method') {
      refused.push({ field: label, why: 'Say whether it belongs on Line capacity, the charter, or a method question.' });
      continue;
    }
    if (instrument === 'capacity' && DERIVED.test(field)) {
      refused.push({ field: label, why: 'The tool works that out. It is not written as if it were said.' });
      continue;
    }
    const place = placeOf(fill, held);
    if ('why' in place) { refused.push({ field: label, why: place.why }); continue; }
    const said = (fill.said ?? '').trim().slice(0, 500);
    if (instrument === 'capacity') {
      if ((fill.source ?? 'note') === 'page') {
        refused.push({ field: label, why: "A figure from a page is never silently the factory's number. It becomes the line's ideal rate only on the card labelled the maker's published rate, not the factory's actual rate." });
        continue;
      }
      if (!field) { refused.push({ field: 'a station', why: 'A station needs its name.' }); continue; }
      if (!wordsHeld(place.text, field) && !wordsHeld(said, field)) {
        refused.push({ field, why: 'That station is not in those words.' });
        continue;
      }
      const rate = spokenRate(said);
      const claimsRate = /\b(?:a|per|\/)\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/i.test(said);
      if (!rate && (claimsRate || /\d/.test(fill.value ?? ''))) {
        refused.push({ field, why: 'The rate is not in those words.' });
        continue;
      }
      const known = speedSource(said);
      accepted.push({
        instrument: 'capacity', name: field, said, empty: !rate, source: known, kind: peopleStation(said) ? 'people' : 'machine', from: place.from,
        ...(rate ? { rate: rate.rate, ratePer: rate.ratePer } : {}),
        ...(unitOf(said) ? { unit: unitOf(said) } : {}),
      });
      continue;
    }
    if (instrument === 'charter') {
      const key = CHARTER[fold(field)];
      if (!key) { refused.push({ field: label, why: 'That is not a field of the charter.' }); continue; }
      if (!wordsHeld(place.text, said)) { refused.push({ field: label, why: 'Those words are not in what she holds.' }); continue; }
      const how = speedSource(said) === 'timed' ? 'measured' as const : /\bi saw\b|\bwe saw\b/i.test(said) ? 'observed' as const : 'reported' as const;
      accepted.push({ instrument: 'charter', field: key, value: said.slice(0, 300), said: said.slice(0, 300), how });
      continue;
    }
    const q = methodField(method, field);
    if ('why' in q) { refused.push({ field: label, why: q.why }); continue; }
    accepted.push({ instrument: 'method', field: q.id, label: q.label, text: said.slice(0, 4000), said: said.slice(0, 300) });
  }
  const seen = new Set<string>();
  const collapsed: KeptFill[] = [];
  for (const row of accepted) {
    const key = row.instrument === 'capacity' ? `c:${fold(row.name)}` : row.instrument === 'charter' ? `h:${row.field}` : `m:${row.field}`;
    const at = collapsed.findIndex(x => (x.instrument === 'capacity' ? `c:${fold(x.name)}` : x.instrument === 'charter' ? `h:${x.field}` : `m:${x.field}`) === key);
    if (at >= 0) collapsed[at] = row;
    else if (!seen.has(key)) { seen.add(key); collapsed.push(row); }
  }
  return { accepted: collapsed, refused };
}

export function cardOf(o: {
  name: string;
  method: string;
  line: string;
  product?: string;
  existing: boolean;
  accepted: readonly KeptFill[];
  refused: readonly RefusedFill[];
}): string {
  const head = o.existing
    ? `“${o.name}” is already a ${o.method} project on ${o.line}. Nothing new is started.`
    : `Start a ${o.method} project “${o.name}” on ${o.line}.`;
  const lines = [head];
  if (o.product) lines.push(`Product: ${o.product}.`);
  if (o.accepted.length) {
    lines.push('Write:');
    for (const row of o.accepted) {
      if (row.instrument === 'capacity') {
        const speed = row.empty ? 'no rate — left empty' : `${row.rate} a ${row.ratePer === 'hour' ? 'hour' : row.ratePer === 'sec' ? 'second' : 'minute'}, ${row.source}`;
        lines.push(`- ${row.name} on Line capacity, ${speed}, from ${row.from}: “${row.said}”.`);
      } else if (row.instrument === 'charter') lines.push(`- Charter ${row.field}, from the words: “${row.value}”.`);
      else lines.push(`- ${row.label}, from the words: “${row.text.length > 180 ? `${row.text.slice(0, 177)}…` : row.text}”.`);
    }
  } else lines.push('Nothing in what she holds fills a field.');
  if (o.refused.length) {
    lines.push('Not written:');
    for (const row of o.refused) lines.push(`- ${row.field}: ${row.why}`);
  }
  lines.push('Takt, the bottleneck and the cost a pack stay the tool’s.');
  return lines.join('\n');
}

export interface WorldPicture {
  customer?: string;
  note?: string;
  lines?: { name: string; machines: string[] }[];
  files?: string[];
  project?: {
    name: string;
    method?: string;
    tools: string[];
    empty: string[];
    filled: string[];
    capacity?: string;
  };
}

const WORLD_CAP = 1500;

/** One picture. Empty when there is nothing to say. */
export function worldSaid(w: WorldPicture): string {
  const lines: string[] = [];
  if (w.customer) lines.push(`Customer: ${w.customer}.`);
  if (w.note?.trim()) {
    const n = w.note.trim().replace(/\s+/g, ' ');
    lines.push(`Open note: ${n.length > 500 ? `${n.slice(0, 497)}…` : n}`);
  }
  if (w.lines?.length) {
    const shown = w.lines.slice(0, 6).map(l => `${l.name}${l.machines.length ? ` (${l.machines.slice(0, 6).join(', ')})` : ' (no machines named)'}`);
    const more = w.lines.length - shown.length;
    lines.push(`Lines: ${shown.join('; ')}${more > 0 ? `; and ${more} more` : ''}.`);
  }
  if (w.files?.length) {
    const shown = w.files.slice(0, 6);
    lines.push(`Files: ${shown.join('; ')}${w.files.length > shown.length ? `; and ${w.files.length - shown.length} more` : ''}.`);
  }
  if (w.project) {
    const p = w.project;
    lines.push(`Open project: ${p.name}${p.method ? ` — ${p.method}` : ''}.`);
    if (p.tools.length) lines.push(`Tools this method uses: ${p.tools.slice(0, 8).join('; ')}${p.tools.length > 8 ? `; and ${p.tools.length - 8} more` : ''}.`);
    if (p.filled.length) lines.push(`Already written: ${p.filled.slice(0, 4).join('; ')}.`);
    if (p.empty.length) lines.push(`Still empty: ${p.empty.slice(0, 8).join('; ')}${p.empty.length > 8 ? `; and ${p.empty.length - 8} more` : ''}.`);
    if (p.capacity) lines.push(p.capacity);
  } else if (w.customer || w.note) lines.push('No method project is open.');
  if (!lines.length) return '';
  const text = ['Her world', ...lines].join('\n');
  return text.length <= WORLD_CAP ? text : `${text.slice(0, WORLD_CAP - 1).replace(/\s+\S*$/, '')}…`;
}

export function capacityPicture(stations: readonly { name: string; rate?: number; ratePer?: string; source?: string }[], sentence?: string): string {
  if (!stations.length) return 'Line capacity: no stations yet.';
  const per = (p?: string) => (p === 'hour' ? 'hour' : p === 'sec' ? 'second' : 'minute');
  const how = (s?: string) => (s === 'plate' ? 'on the plate' : s === 'timed' ? 'timed' : s === 'standard' ? 'standard time' : 'reported');
  const rows = stations.map(s => (s.rate != null ? `${s.name} ${s.rate} a ${per(s.ratePer)}, ${how(s.source)}` : `${s.name} has no rate`));
  return `Line capacity: ${rows.join('. ')}.${sentence ? ` The tool: ${sentence}` : ''}`;
}

/** The picture for this turn, from the records. Another customer's lines stay out. */
export async function worldNow(input: {
  customer?: string;
  note?: string;
  files?: readonly string[];
  studies?: readonly ToolStudy[];
  snapshot?: HandSnapshot;
  folder?: ToolStudy;
}): Promise<string> {
  const customer = input.customer?.trim() ?? '';
  const key = customer ? customerKey(customer) : '';
  const folderFacts = input.folder && isLunaFolder(input.folder) ? input.folder.facts as LunaFolderFacts : undefined;
  const linkedProject = folderFacts?.faultlineProjectId;
  if (!key && !linkedProject) {
    return worldSaid({ note: input.note, files: input.files && [...input.files] });
  }
  const [db, { allPaceLines }, { analyse }] = await Promise.all([
    import('../db'), import('../db/pace'), import('../tools/linebalance/capacity'),
  ]);
  const studies = linkedProject ? [] : input.snapshot?.studies ?? input.studies ?? await db.listAllStudies();
  let projectId = linkedProject;
  if (!projectId && key) {
    const folders = studies.filter(s => isLunaFolder(s) && !s.deletedAt && !(s.facts as LunaFolderFacts).projectArchivedAt && customerKey((s.facts as LunaFolderFacts).client ?? '') === key && (s.facts as LunaFolderFacts).faultlineProjectId);
    const newest = folders.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0];
    projectId = newest ? (newest.facts as LunaFolderFacts).faultlineProjectId : undefined;
  }
  const [workspaces, projects, pace] = await Promise.all([input.snapshot?.lines ?? db.listWorkspaces(), db.allProjects(), input.snapshot?.jobLines ?? allPaceLines()]);
  const jobLines: JobLine[] = pace.map(r => ({ id: r.id, projectId: r.projectId, workspaceId: r.workspaceId, deletedAt: r.deletedAt }));
  if (!projectId && key) {
    const mine = new Set(workspaces.filter(w => !w.archived && customerKey(w.clientName ?? '') === key).map(w => w.id));
    const open = projects.filter(p => !p.deletedAt && !p.archivedAt && p.method && factoryLinesOf(p.id, jobLines).some(id => mine.has(id)));
    projectId = open.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]?.id;
  }
  const project = projectId ? projects.find(p => p.id === projectId && !p.deletedAt) ?? await db.getProject(projectId) : undefined;
  const projectLines = project ? factoryLinesOf(project.id, jobLines) : [];
  const lines = workspaces.filter(w => !w.archived && (key ? customerKey(w.clientName ?? '') === key : projectLines.includes(w.id))).slice(0, 8);
  let pictureProject: WorldPicture['project'];
  if (project && !project.deletedAt && !project.archivedAt) {
    const method = methodOfProject(project);
    const spec = method ? methodByKey(method) : undefined;
    const tools = (spec ? toolsOfMethod(spec) : []).map(id => { const e = entryById(id); const name = e?.name.split('—')[0]?.trim() || e?.name || id; return e ? `${e.id} ${name}` : id; });
    const fields = method && SHEETS[method] ? Object.values(SHEETS[method]).flat() : [];
    const [items, standards] = await Promise.all([method ? db.listTestItems(project.id) : [], db.listStandards(project.id)]);
    const answers = method ? methodAnswerValues(methodAnswerItems(items, project.id, method)) : {};
    const withStations = standards.find(s => (s.capacity?.stations.length ?? 0) > 0) ?? standards[0];
    const stations = withStations?.capacity?.stations ?? [];
    const sentence = stations.length && withStations?.capacity ? analyse(withStations.capacity).sentence : undefined;
    pictureProject = {
      name: project.name,
      ...(spec ? { method: spec.name } : method ? { method } : {}),
      tools,
      empty: fields.filter(f => !answers[f.id]?.trim()).map(f => f.label),
      filled: fields.filter(f => answers[f.id]?.trim()).map(f => `${f.label} — ${answers[f.id].trim().slice(0, 80)}`),
      ...(withStations ? { capacity: capacityPicture(stations, sentence) } : {}),
    };
  }
  return worldSaid({
    ...(customer ? { customer } : {}),
    ...(input.note?.trim() ? { note: input.note } : {}),
    ...(lines.length ? { lines: lines.map(l => ({ name: l.name, machines: (l.assets ?? []).filter(Boolean).slice(0, 8) })) } : {}),
    ...(input.files?.length ? { files: [...input.files] } : {}),
    ...(pictureProject ? { project: pictureProject } : {}),
  });
}
