/* FIND A TOOL BY THE WORDS PEOPLE USE (10 December 2026 — Rowland's UI review: "5 whys", "fishbone", "Pareto", "PDCA" all said
 * "No tool name matches"). The floor's names for a method are mapped to the LUNA tool or method that does it; small typing slips are
 * forgiven. A name we know but have not built says so plainly, never a blank. Pure: the Tools page hands it the words. */

/** Where a word leads: a tool by its gallery key, or a method page by its key. */
export type ToolHit = { kind: 'tool'; key: string; why?: string } | { kind: 'method'; key: string; label: string; why?: string };

export interface ToolSearch {
  /** Tool keys to show, best first (gallery keys). */
  tools: string[];
  /** Methods to offer as a project (methods/<key>). */
  methods: { key: string; label: string; why?: string }[];
  /** Why a tool was offered for words that are not its name: "Five whys is inside 6M". */
  notes: Record<string, string>;
  /** A known name with no tool yet — said so. */
  missing?: string;
}

const T = (key: string, why?: string): ToolHit => ({ kind: 'tool', key, ...(why ? { why } : {}) });
const M = (key: string, label: string, why?: string): ToolHit => ({ kind: 'method', key, label, ...(why ? { why } : {}) });

/** The floor's words, each to what does it. Keys are written normalised (see norm). */
const SYNONYMS: Record<string, ToolHit[]> = {
  'five why': [T('sixm', 'Five whys is inside 6M — ask why on each cause')],
  'why why': [T('sixm', 'Five whys is inside 6M — ask why on each cause')],
  'root cause': [T('sixm', 'Root cause: the fishbone and five whys are inside 6M'), M('eight-d', '8D')],
  'rca': [T('sixm', 'Root cause: the fishbone and five whys are inside 6M'), M('eight-d', '8D')],
  'fishbone': [T('sixm', 'The fishbone (Ishikawa) is the front of 6M')],
  'ishikawa': [T('sixm', 'The fishbone (Ishikawa) is the front of 6M')],
  'cause and effect': [T('sixm', 'The fishbone (Ishikawa) is the front of 6M')],
  'six m': [T('sixm')],
  'pareto': [T('losses', 'Pareto of stops and losses by reason'), T('sixm', 'A 6M project ranks its problems as a Pareto')],
  'pdca': [M('pdca', 'PDCA')],
  'plan do check act': [M('pdca', 'PDCA')],
  'deming': [M('pdca', 'PDCA')],
  'dmaic': [M('dmaic', 'DMAIC')],
  'six sigma': [M('dmaic', 'DMAIC'), T('capability')],
  'a three': [M('a3', 'A3')],
  'eight d': [M('eight-d', '8D')],
  'kaizen': [M('kaizen-event', 'Kaizen event')],
  'kaizen event': [M('kaizen-event', 'Kaizen event')],
  'kata': [M('kata', 'Improvement kata')],
  'toc': [M('toc', 'Theory of constraints'), T('linebalance')],
  'theory of constraints': [M('toc', 'Theory of constraints'), T('linebalance')],
  'bottleneck': [T('linebalance'), M('toc', 'Theory of constraints')],
  'constraint': [T('linebalance'), M('toc', 'Theory of constraints')],
  'oee': [T('losses', 'OEE and where the shift went: the loss count')],
  'downtime': [T('losses'), T('reliability')],
  'stops': [T('losses'), T('workstops')],
  'changeover': [T('changeover')],
  'smed': [T('changeover')],
  'set up': [T('changeover')],
  'vsm': [T('valuestream')],
  'value stream': [T('valuestream')],
  'spc': [T('chart'), T('capability')],
  'control chart': [T('chart')],
  'cpk': [T('capability')],
  'cp': [T('capability')],
  'yamazumi': [T('linework')],
  'takt': [T('linework'), T('linebalance')],
  'line balance': [T('linework')],
  'capacity': [T('linebalance')],
  'mtbf': [T('reliability'), T('maintenance')],
  'mttr': [T('maintenance')],
  'tpm': [T('maintenance'), T('criticality')],
  'maintenance': [T('maintenance'), T('criticality')],
  'five s': [T('logs', 'The 5S audit is a check log')],
  'audit': [T('logs')],
  'haccp': [T('logs'), T('holds')],
  'fmea': [T('fmea')],
  'time study': [T('video'), T('sampling')],
  'stopwatch': [T('video'), T('workstops')],
  'kanban': [T('calc', 'Kanban sizing is a calculator')],
  'sipoc': [T('doc', 'SIPOC is a document')],
  'charter': [T('doc', 'The charter is a document')],
  'gemba': [T('talk')],
  'line walk': [T('talk')],
  'spaghetti': [T('spaghetti')],
  'ergonomics': [T('micro')],
  'giveaway': [T('capability'), T('analysis')],
  'give away': [T('capability'), T('analysis')],
  'weights': [T('capability'), T('chart')],
  'skills': [T('skills')],
  'training': [T('skills')],
};

/** Names people know that LUNA has no tool for yet — said, never a blank. */
const NOT_YET: Record<string, string> = {
  'poka yoke': 'Poka-yoke (mistake-proofing)',
  'hoshin': 'Hoshin kanri',
  'gantt': 'A Gantt chart',
  'swot': 'SWOT',
  'raci': 'RACI',
  'doe': 'Design of experiments',
};

const NUM: Record<string, string> = { '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '8': 'eight' };

/** Lower case, numbers as words ("5 whys" → "five why", "a3" → "a three", "8d" → "eight d"), plurals off, punctuation gone. */
export function norm(text: string): string {
  return text.toLowerCase()
    .replace(/[’'"]/g, '')
    .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ').filter(Boolean)
    .map(w => NUM[w] ?? w)
    .map(w => (w.length > 3 && w.endsWith('ys') ? w.slice(0, -1) : w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .join(' ');
}

/** Edit distance, for one slip in a word ("fishbon", "paretto", "ishikava"). */
function distance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Whether the words say this key: the whole phrase, or close enough (one slip in five letters, two in nine). */
function says(q: string, key: string): boolean {
  if (q === key) return true;
  if (q.includes(key) && (key.length > 3 || new RegExp('(^| )' + key + '( |$)').test(q))) return true;
  if (key.length >= 5 && key.startsWith(q) && q.length >= 4) return true;
  const allowed = key.length >= 9 ? 2 : key.length >= 5 ? 1 : 0;
  return allowed > 0 && distance(q, key) <= allowed;
}

/** Find what the words mean. `tools` are the gallery's tools (key and the words of its name). */
export function searchTools(words: string, tools: readonly { key: string; label: string; name?: string }[]): ToolSearch {
  const q = norm(words);
  const out: ToolSearch = { tools: [], methods: [], notes: {} };
  if (!q) return out;
  const addTool = (key: string, why?: string) => {
    if (!tools.some(t => t.key === key)) return;
    if (!out.tools.includes(key)) out.tools.push(key);
    if (why && !out.notes[key]) out.notes[key] = why;
  };
  /* a tool's own name first */
  for (const t of tools) {
    const name = norm(`${t.label} ${t.name ?? ''}`);
    if (name.includes(q) || norm(t.label).split(' ').some(w => w.length >= 5 && distance(w, q) <= 1)) addTool(t.key);
  }
  /* then the floor's words */
  for (const [key, hits] of Object.entries(SYNONYMS)) {
    if (!says(q, key)) continue;
    for (const h of hits) {
      if (h.kind === 'tool') addTool(h.key, h.why);
      else if (!out.methods.some(m => m.key === h.key)) out.methods.push({ key: h.key, label: h.label, ...(h.why ? { why: h.why } : {}) });
    }
  }
  if (!out.tools.length && !out.methods.length) {
    const known = Object.entries(NOT_YET).find(([k]) => says(q, k));
    if (known) out.missing = known[1];
  }
  return out;
}
