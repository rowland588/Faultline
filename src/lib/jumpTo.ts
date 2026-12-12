/* JUMP TO — every place a person goes, matched by what they type
 * (docs/upgrade-plan.md F3; the brief: "command palette and keyboard
 * shortcuts for switching line, period, tool"). Lines from the factory, jobs,
 * products, the tools and the control room's pages, scored by how well the
 * typed letters match: the start of a word first, then anywhere, then the
 * letters in order. Pure. */
import { APP_TOOLS } from '../catalogue/registry';

export interface Place { kind: 'line' | 'job' | 'product' | 'tool' | 'page' | 'machine' | 'problem'; label: string; sub?: string; site?: string; href: string;
  /** A problem opens in the panel over the page (snag/ProblemPanel), its id here; href is where it lives when there is no panel. */
  problemId?: string }

export const TOOL_PLACES: Place[] = [
  { kind: 'page', label: 'Problems — every line and project', href: '#/snags' },
  { kind: 'page', label: 'Site reports', sub: 'Create or download reports for this site, its lines and projects', href: '#/room?view=reports' },
  { kind: 'page', label: 'Add a line', href: '#/factory?add=1' },
  { kind: 'page', label: 'Add an area', href: '#/factory?add=area' },
  { kind: 'page', label: 'Data connections', sub: 'Connect a file or business system', href: '#/factory/data' },
  /* the customers themselves (21 November — Rowland: "Can't find archive client?"): found here too by "archive client", "customer" */
  { kind: 'page', label: 'Customers — add, archive or continue a client', sub: 'Customer directory', href: '#/clients?customer=manage' },
  { kind: 'page', label: 'Standing briefings — weekly', sub: 'Set up', href: '#/factory?standing=1' },
  { kind: 'page', label: 'Outlook — send this email from Luna', sub: 'Data connections', href: '#/factory/data?ms=1&mail=1' },
  { kind: 'page', label: 'Luna — make a report, send it, remind me tomorrow', sub: 'Ask Luna', href: '#/ai' },
  /* the app's tools, from the catalogue (src/catalogue/registry) — one list, not a fourth copy */
  ...APP_TOOLS.map(t => ({ kind: 'tool' as const, label: t.label, sub: t.onLine ?? t.says, href: `#${t.to}` })),
];

/* letters NFD leaves whole — Ł, Ø, ß, Æ — written the plain way */
const PLAIN: Record<string, string> = { ł: 'l', ø: 'o', ß: 'ss', æ: 'ae', œ: 'oe', đ: 'd', ı: 'i' };
const norm = (s: string) => s.toLowerCase().replace(/[łøßæœđı]/g, c => PLAIN[c] ?? c).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** How well `q` matches `text` — 0 when it does not. */
export function matchScore(q: string, text: string): number {
  const a = norm(q), b = norm(text);
  if (!a) return 1;
  if (b === a) return 100;
  if (b.startsWith(a)) return 80;
  if (b.split(' ').some(w => w.startsWith(a))) return 60;
  if (b.includes(a)) return 40;
  /* every typed word starts a word of it: "li ca" → "Line capacity" */
  const qs = a.split(' '), ws = b.split(' ');
  if (qs.length > 1 && qs.every(x => ws.some(w => w.startsWith(x)))) return 50;
  /* the letters in order: "lncp" → "line capacity" */
  let i = 0;
  for (const ch of b.replace(/ /g, '')) if (ch === a.replace(/ /g, '')[i]) i++;
  return i === a.replace(/ /g, '').length ? 10 : 0;
}

export type RecordSearch = 'all' | 'lines' | 'site' | 'projects' | 'work';

/** A request for the floor lists actual line records, including lines whose names do not contain “line”. */
export function lineSearchView(q: string): 'overview' | 'setup' | 'machines' | undefined {
  const words = norm(q);
  if (/^(?:the )?(?:factory|lines|production lines|sites|factory floor)$/.test(words)) return 'overview';
  if (/^(?:edit|rename|archive|set up) (?:a |the )?line$|^line settings$/.test(words)) return 'setup';
  if (/^(?:add|manage|rename|remove) (?:a |the )?machines?$/.test(words)) return 'machines';
}

/** SEARCH ACROSS RECORDS (7 November — the enterprise basics): a problem is found by its words once something is typed, and only
 *  by a real match of them (a word start or the words inside it), never by letters scattered through a long sentence; a machine
 *  by its name or its line. The places a person goes to most still rank first on an equal match. */
export function jumpTo(q: string, places: readonly Place[], max = 12, scope: RecordSearch = 'all'): Place[] {
  const view = scope === 'site' || scope === 'projects' ? undefined : lineSearchView(q);
  if (view) { scope = 'lines'; q = ''; }
  if (scope === 'lines') places = places.filter(p => p.kind === 'line');
  if (scope === 'site') {
    const siteName = norm(q);
    const atSites = places.filter(p => p.kind === 'line' && !!p.site && norm(p.site).startsWith(siteName));
    const exact = atSites.filter(p => norm(p.site ?? '') === siteName);
    places = exact.length ? exact : atSites;
    q = '';
  }
  if (scope === 'projects') places = places.filter(p => p.kind === 'job');
  if (scope === 'work') places = places.filter(p => p.kind === 'line' || p.kind === 'job');
  const rank: Record<Place['kind'], number> = { line: 5, job: 4, page: 3, tool: 3, machine: 2.5, product: 2, problem: 1 };
  const typed = norm(q).length > 0;
  return places.map(p => ({ p, s: Math.max(matchScore(q, p.label), p.sub ? matchScore(q, p.sub) * 0.6 : 0) }))
    .filter(x => x.s > 0 && (x.p.kind !== 'problem' || (typed && matchScore(q, x.p.label) >= 40))).sort((x, y) => y.s - x.s || rank[y.p.kind] - rank[x.p.kind] || x.p.label.localeCompare(y.p.label))
    .slice(0, max).map(({ p }) => view && view !== 'overview' ? { ...p, href: `${p.href}?view=${view}` } : p);
}
