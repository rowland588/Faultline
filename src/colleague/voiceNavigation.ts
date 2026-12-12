/* Short, explicit navigation instructions. Both the voice transcript and the typed composer
 * use this path; the destination still comes from the app's scoped find capability.
 *
 * 10 December (Rowland — "the app has multiple lenses … manual, voice … connected to data"): every main page of the app can be named
 * loosely ("Luna, can you take me to the library please", "bring up my actions", "show this line's machines") and is opened, so the
 * voice lens reaches whatever the manual lens can. A page in the app's own words, never a guess at a record: a line or a project is
 * still found by the find capability. Walks are not here (the Notes page owns "continue our walk in …"). */
import type { CapRef } from '../capabilities/types';

export type NavigationIntent = { kind: 'show-current'; target: 'line' | 'project' } | { kind: 'section'; label: string; href: string } | { kind: 'project' | 'line'; name: string } | { kind: 'lines' | 'site'; query: string };
/** Where the person is when they speak — "this line", "this project" read from it. */
export interface NavigationHere { lineId?: string; projectId?: string }

type Section = { label: string; href: string };
const SECTIONS: Record<string, Section> = {
  projects: { label: 'Projects', href: '/projects' }, tools: { label: 'Tools', href: '/tools' },
  actions: { label: 'Actions', href: '/actions' }, problems: { label: 'Problems', href: '/snags' },
};
/** Every main page by the words people use for it — the page words alone, "the" and "page" already taken off. */
const PAGES: { words: RegExp; page: Section }[] = [
  { words: /^(?:conversation mode|hands ?free(?: mode)?|full ?screen (?:conversation|voice)|voice mode)$/, page: { label: 'Conversation mode', href: '/ai/conversation' } },
  { words: /^(?:luna s )?(?:chats?|conversations?)$/, page: { label: 'Luna', href: '/ai' } },
  { words: /^(?:home|luna|luna home|start)$/, page: { label: 'Home', href: '/' } },
  { words: /^(?:today|today s(?: page| briefing)?|day|briefing|morning briefing)$/, page: { label: 'Today', href: '/today' } },
  { words: /^(?:all |every )?projects?$/, page: SECTIONS.projects },
  { words: /^(?:all )?(?:tools?|toolbox|tool library|methods)$/, page: SECTIONS.tools },
  { words: /^(?:all |every )?(?:actions?|action list|to ?do list|to ?dos?)$/, page: SECTIONS.actions },
  { words: /^(?:all |every )?(?:problems?|snags?|quick snags?|issues)$/, page: SECTIONS.problems },
  { words: /^(?:all |every )?(?:machines|equipment|assets|factory machines)$/, page: { label: 'Machines', href: '/machines' } },
  { words: /^(?:saved reports|my reports|luna s reports|luna reports|reports page)$/, page: { label: 'Reports', href: '/ai/reports' } },
  { words: /^(?:saved |workbook )?dashboards$/, page:{label:'Dashboards',href:'/ai/dashboards'} },
  { words: /^(?:walk notes|walks|my walks|line walks|walk list)$/, page: { label: 'Walk notes', href: '/ai/walks' } },
  { words: /^(?:library|documents|papers|files|reports library|reports)$/, page: { label: 'Library', href: '/library' } },
  { words: /^(?:customers?|clients?|set ?up|customer list|client list)$/, page: { label: 'Set up — Customers', href: '/factory?customer=manage' } },
  { words: /^(?:story|client update)$/, page: { label: 'Story', href: '/story' } },
  { words: /^(?:factory overview|overview)$/, page: { label: 'Overview', href: '/overview' } },
  { words: /^templates$/, page: { label: 'My templates', href: '/templates' } },
  { words: /^(?:email |mail )?(?:contacts|address book)$/, page: { label: 'Contacts', href: '/ai/contacts' } },
  { words: /^(?:ai |luna )?usage$/, page: { label: 'AI usage', href: '/ai/usage' } },
  { words: /^(?:data connections?|connections|data sources?)$/, page: { label: 'Data connections', href: '/factory/data' } },
  { words: /^(?:all )?(?:check )?logs$/, page: { label: 'Logs', href: '/logs' } },
  { words: /^(?:business|people|team|business people)$/, page: { label: 'Business and people', href: '/business' } },
  { words: /^(?:line )?programs$/, page: { label: 'Programs', href: '/programs' } },
];
/** A line's own tabs (ProductionLineScreen's views), said as "this line's …" or "… for this line". */
const LINE_TABS: Record<string, string> = {
  overview: 'overview', machines: 'machines', equipment: 'machines', actions: 'actions', tools: 'tools', reports: 'reports',
  projects: 'projects', setup: 'setup', 'set up': 'setup', logs: 'logs', performance: 'performance', figures: 'performance', kpis: 'performance',
};
const PROJECT_TABS: Record<string, string> = {
  actions: 'actions', machines: 'machines', tools: 'tools', report: 'report', 'customer report': 'report', journey: 'journey',
  plan: 'plan', overview: '', 'front page': '', materials: 'materials',
};
const clean = (s: string) => s.trim().replace(/^[“"']|[”"']$/g, '').replace(/[.!?]+$/, '').trim();
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** The polite and filler words around a request, taken off so "Luna, can you take me to the library please" reads "take me to the library". */
export function plainRequest(words: string): string {
  let s = clean(words.replace(/^(?:(?:hey|ok|okay|right|so)[,\s]+)?luna[,\s]+/i, ''));
  for (let i = 0; i < 3; i++) {
    s = s.replace(/^(?:please|(?:can|could|would|will) you(?: please)?|let'?s|lets|i (?:want|need|would like|'d like) (?:you )?to|i wanna|just|now)[,\s]+/i, '');
    s = clean(s.replace(/[,\s]+(?:please|for me|now|thanks|thank you|luna)$/i, ''));
  }
  return s;
}
const LEAD = '(?:open(?: up)?|go(?: back)? to|show(?: me)?|take me(?: back)? to|bring up|pull up|navigate to|jump to|switch to|head to|get me to)';
const strip = (t: string) => t.replace(/^(?:(?:the|my|our|all|every|of)\s+)+/, '').replace(/\s+(?:page|screen|tab|view|list)$/, '').trim();

function pageNamed(words: string): Section | undefined {
  const t = strip(norm(words));
  return PAGES.find(p => p.words.test(t))?.page;
}

/** "this line's machines", "the machines for this line", "machines on this line" — the tab word and whose it is. */
function scopedTab(words: string): { whose: 'line' | 'project'; tab: string } | null {
  const t = strip(norm(words));
  const own = /^this (line|project)(?: s)? (.+)$/.exec(t);
  if (own) return { whose: own[1] as 'line' | 'project', tab: strip(own[2]) };
  const of = /^(.+?) (?:for|on|of|in) (?:this|the) (line|project)$/.exec(t);
  if (of) return { whose: of[2] as 'line' | 'project', tab: strip(of[1]) };
  return null;
}
const title = (v: string) => (v === 'setup' ? 'Set up' : v[0].toUpperCase() + v.slice(1));

export function navigationIntent(words: string, onProjectsPage = false, here: NavigationHere = {}): NavigationIntent | null {
  const said = plainRequest(words);
  if (/\bwalk\b(?! notes)/i.test(said)) return null;
  if (/^go home$/i.test(said)) return { kind: 'section', label: 'Home', href: '/' };
  const lead = LEAD;
  const current = /^(?:show(?: me)?|put|bring up|display) (?:this|the|our|my|the current) (line|project)(?: on (?:the )?screen)?$/i.exec(said);
  if (current) return { kind: 'show-current', target: current[1].toLowerCase() === 'line' ? 'line' : 'project' };
  const directory = new RegExp(String.raw`^${lead}\s+(?:the\s+)?(?:factory(?: floor)?|(?:production )?lines|sites)(?:\s+(?:page|list))?$`, 'i');
  if (directory.test(said)) return { kind: 'lines', query: '' };
  /* a tab of the line or project beside her, said as "this line's …" */
  const asked = new RegExp(String.raw`^${lead}\s+(.+)$`, 'i').exec(said);
  const scoped = asked ? scopedTab(asked[1]) : null;
  if (scoped?.whose === 'line' && here.lineId) {
    const id = encodeURIComponent(here.lineId);
    if (scoped.tab === 'report' || scoped.tab === 'line report') return { kind: 'section', label: 'The line report', href: `/lines/${id}/report` };
    const v = LINE_TABS[scoped.tab];
    if (v) return { kind: 'section', label: `This line — ${title(v)}`, href: v === 'overview' ? `/lines/${id}` : `/lines/${id}?view=${v}` };
  }
  if (scoped?.whose === 'project' && here.projectId) {
    const id = encodeURIComponent(here.projectId);
    const v = PROJECT_TABS[scoped.tab];
    if (v !== undefined) return { kind: 'section', label: `This project — ${v ? title(v) : 'Front page'}`, href: v ? `/project/${id}/${v}` : `/project/${id}` };
  }
  const site = new RegExp(String.raw`^${lead}\s+(?:the\s+)?site\s+(?:(?:called|named)\s+)?(.+)$`, 'i').exec(said);
  if (site) return { kind: 'site', query: clean(site[1]) };
  const line = new RegExp(String.raw`^${lead}\s+(?:the\s+)?(?:production\s+)?line\s+(?:(?:called|named)\s+)?(.+)$`, 'i').exec(said);
  // From Projects, “go to Line 2 commissioning, open it” names a project.
  const projectFollowUp = onProjectsPage && /(?:,|\s)(?:and\s+)?open\s+it$/i.test(said);
  if (line && !projectFollowUp && !/^(?:page|list|report)$/i.test(line[1])) return { kind: 'line', name: clean(line[1]) };
  const section = new RegExp(String.raw`^${lead}\s+(?:the\s+)?(projects|tools|actions|problems)(?:\s+(?:page|list))?$`, 'i').exec(said)?.[1]?.toLowerCase();
  if (section && SECTIONS[section]) return { kind: 'section', ...SECTIONS[section] };
  /* any other main page, named loosely — only the whole request, never a page word inside a question */
  const page = asked && !scoped ? pageNamed(asked[1]) : undefined;
  if (page) return { kind: 'section', ...page };
  const via = new RegExp(String.raw`^${lead}\s+(?:the\s+)?projects?(?:\s+page)?[,\s]+(?:then\s+|and\s+)?(?:go to|find|open|show|select)\s+(.+?)(?:[,\s]+(?:and\s+)?open\s+it)?$`, 'i').exec(said);
  const direct = new RegExp(String.raw`^${lead}\s+(?:the\s+)?project\s+(?:called\s+|named\s+)?(.+)$`, 'i').exec(said);
  const follow = onProjectsPage ? /^(?:go to|find|open|select)\s+(.+?)(?:[,\s]+(?:and\s+)?open\s+it)?$/i.exec(said) : null;
  const name = clean(via?.[1] ?? direct?.[1] ?? follow?.[1] ?? '');
  if (name && norm(name) !== 'list' && norm(name) !== 'page') return { kind: 'project', name };
  return null;
}

export function recordMatches(kind: 'project' | 'line', name: string, refs: readonly CapRef[]): CapRef[] {
  const records = refs.filter(r => r.kind === kind && !!r.href);
  const exact = records.filter(r => norm(r.label) === norm(name));
  if (exact.length) return exact;
  if (kind === 'line') {
    const numbered = records.filter(r => norm(r.label) === `line ${norm(name)}`);
    if (numbered.length) return numbered;
  }
  return records.filter(r => norm(r.label).includes(norm(name)));
}
