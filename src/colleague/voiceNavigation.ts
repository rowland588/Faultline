/* Short, explicit navigation instructions. Both the voice transcript and the typed composer
 * use this path; the destination still comes from the app's scoped find capability. */
import type { CapRef } from '../capabilities/types';

export type NavigationIntent = { kind: 'section'; label: string; href: string } | { kind: 'project' | 'line'; name: string } | { kind: 'lines' | 'site'; query: string };
const SECTIONS: Record<string, { label: string; href: string }> = {
  projects: { label: 'Projects', href: '/projects' }, tools: { label: 'Tools', href: '/tools' },
  actions: { label: 'Actions', href: '/actions' }, problems: { label: 'Problems', href: '/snags' },
};
const clean = (s: string) => s.trim().replace(/^[“"']|[”"']$/g, '').replace(/[.!?]+$/, '').trim();
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function navigationIntent(words: string, onProjectsPage = false): NavigationIntent | null {
  const said = clean(words.replace(/^luna[,\s]+/i, ''));
  const lead = '(?:open|go to|show|take me to)';
  const directory = new RegExp(`^${lead}\\s+(?:the\\s+)?(?:factory(?: floor)?|(?:production )?lines|sites)(?:\\s+(?:page|list))?$`, 'i');
  if (directory.test(said)) return { kind: 'lines', query: '' };
  const site = new RegExp(`^${lead}\\s+(?:the\\s+)?site\\s+(?:(?:called|named)\\s+)?(.+)$`, 'i').exec(said);
  if (site) return { kind: 'site', query: clean(site[1]) };
  const line = new RegExp(`^${lead}\\s+(?:the\\s+)?(?:production\\s+)?line\\s+(?:(?:called|named)\\s+)?(.+)$`, 'i').exec(said);
  // From Projects, “go to Line 2 commissioning, open it” names a project.
  const projectFollowUp = onProjectsPage && /(?:,|\s)(?:and\s+)?open\s+it$/i.test(said);
  if (line && !projectFollowUp && !/^(?:page|list)$/i.test(line[1])) return { kind: 'line', name: clean(line[1]) };
  const section = new RegExp(`^${lead}\\s+(?:the\\s+)?(projects|tools|actions|problems)(?:\\s+(?:page|list))?$`, 'i').exec(said)?.[1]?.toLowerCase();
  if (section && SECTIONS[section]) return { kind: 'section', ...SECTIONS[section] };
  const via = new RegExp(`^${lead}\\s+(?:the\\s+)?projects?(?:\\s+page)?[,\\s]+(?:then\\s+|and\\s+)?(?:go to|find|open|show|select)\\s+(.+?)(?:[,\\s]+(?:and\\s+)?open\\s+it)?$`, 'i').exec(said);
  const direct = new RegExp(`^${lead}\\s+(?:the\\s+)?project\\s+(?:called\\s+|named\\s+)?(.+)$`, 'i').exec(said);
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
