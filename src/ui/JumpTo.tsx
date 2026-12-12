/* JUMP TO — ⌘K / Ctrl-K, or the button in the top bar on a phone: type two
 * letters, Enter, you are there (docs/upgrade-plan.md F3; lib/jumpTo). The
 * factory's lines, the jobs, the products on each line, the tools and the
 * control room's pages — one list, nothing to set up. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { allPaceLines, listAllAssets, listAllSnags, listAllStandards, listAllStudies, listWorkspaces, projectWalkIds } from '../db';
import { openProblem } from '../snag/ProblemPanel';
import { placesOf } from '../lib/jumpPlaces';
import { jumpTo, TOOL_PLACES, type Place, type RecordSearch } from '../lib/jumpTo';
import { useProjects } from '../lib/useProjects';
import { useClientScope } from '../lib/activeClient';
import { nav, navReplace, useRoute } from '../state/useRoute';
import { toolsHref } from '../lib/toolWorkspace';
import { Icon } from './Icon';

const KIND: Record<Place['kind'], string> = { line: 'Line', job: 'Project', product: 'Product', tool: 'Tool', page: '', machine: 'Machine', problem: 'Problem' };

const SEARCH_COPY: Record<RecordSearch, { label: string; placeholder: string }> = {
  all: { label: 'Jump to', placeholder: 'A line, a machine, a problem, a project or a tool…' },
  lines: { label: 'Choose a line', placeholder: 'Find a line by name, site or area…' },
  site: { label: 'Choose a line at a site', placeholder: 'Find a site by name…' },
  projects: { label: 'Choose a project', placeholder: 'Find a project by name…' },
  work: { label: 'Choose a line or project', placeholder: 'Find a line, site or project…' },
};

export const OPEN_SEARCH = 'faultline:open-search';
export const openSearch = (scope: RecordSearch = 'all', query = '') => window.dispatchEvent(new CustomEvent(OPEN_SEARCH, { detail: { scope, query } }));

export function JumpTo({ showButton = true }: { showButton?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<RecordSearch>('all');
  const route = useRoute();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [places, setPlaces] = useState<Place[]>(TOOL_PLACES);
  const [loadedFor, setLoadedFor] = useState<string>();
  const [loadError, setLoadError] = useState(false);
  const { projects } = useProjects();
  /* the active client's places only (lib/activeClient, docs/CONSULTANT-WORKSPACE.md C1); under All customers each says whose */
  const cs = useClientScope();
  // While the same list refreshes, a chat save must not remove the row under a finger.
  // A change of customer or archive visibility invalidates the old list immediately.
  const visibility = JSON.stringify([cs.client, cs.clients, cs.archived.map(c => c.name)]);
  const input = useRef<HTMLInputElement>(null);

  // A switch away from another client's open record mounts a fresh header on Luna.
  useEffect(() => {
    if (route.name !== 'ai' || route.query.get('find') !== 'work') return;
    setOpen(true); setScope('work'); setQ(''); setAt(0);
    const query = new URLSearchParams(route.query); query.delete('find');
    navReplace('/ai' + (query.size ? `?${query}` : ''));
  }, [route]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setScope('all'); setQ(''); setAt(0); setOpen(o => !o); }
      else if (e.key === 'Escape') setOpen(false);
    };
    const requested = (e: Event) => {
      const request = (e as CustomEvent<{ scope?: RecordSearch; query?: string }>).detail;
      setScope(request?.scope ?? 'all'); setQ(request?.query ?? ''); setAt(0); setOpen(true);
    };
    window.addEventListener(OPEN_SEARCH, requested);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener(OPEN_SEARCH, requested); };
  }, []);
  useEffect(() => {
    if (!open || !cs.ready) { setLoadedFor(undefined); return; }
    let active = true;
    setLoadError(false);
    void (async () => {
      const [ws, std, snags, assets, jobLines, studies, walkIds] = await Promise.all([listWorkspaces(), listAllStandards(), listAllSnags(), listAllAssets(), allPaceLines(), listAllStudies(), projectWalkIds()]);
      if (!active) return;
      setPlaces(placesOf({ walkIds, ws: ws.filter(w => cs.line(w.id)), std: std.filter(s => cs.record(s)), snags: snags.filter(s => cs.record(s)), assets, jobLines, studies: studies.filter(s => cs.record(s)),
        projects: projects.filter(p => cs.project(p.id)), ...(cs.all ? { whose: { line: cs.lineClient, project: (id: string) => cs.whose({ projectId: id }) } } : {}) }));
    })().catch(() => {
      if (active) { setPlaces(TOOL_PLACES); setLoadError(true); }
    }).finally(() => { if (active) setLoadedFor(visibility); });
    return () => { active = false; };
  }, [open, projects, cs, visibility]);

  const reading = !cs.ready || loadedFor !== visibility;
  const hits = useMemo(() => reading ? [] : jumpTo(q, places, scope === 'all' ? 12 : places.length, scope), [q, places, scope, reading]);
  const go = (p?: Place) => { if (!p) return; setOpen(false); if (p.problemId) openProblem(p.problemId); else nav(p.kind === 'tool' || p.kind === 'product' ? toolsHref(p.href) : p.href); };

  const { label, placeholder } = SEARCH_COPY[scope];
  return (
    <>
      {showButton && <button type="button" className="nv-jump" onClick={() => openSearch()} aria-label="Search lines, machines, problems, projects and tools (Ctrl K)">
        <Icon name="search" size="1.05em" /><span className="nv-jump-l">Search lines, machines, problems, projects and tools</span><kbd className="nv-jump-k">⌘K</kbd>
      </button>}
      {open && (
        <div className="jt-scrim" onClick={() => setOpen(false)}>
          <div className="jt" role="dialog" aria-modal="true" aria-label={label} onClick={e => e.stopPropagation()}>
            <input ref={input} autoFocus className="jt-in" value={q} placeholder={placeholder} aria-label={label}
              onChange={e => { setQ(e.target.value); setAt(0); }}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setAt(i => Math.min(hits.length - 1, i + 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(0, i - 1)); }
                else if (e.key === 'Enter') { e.preventDefault(); go(hits[at]); }
              }} />
            <ul className="jt-list" role="listbox" aria-label="Places">
              {reading && <li className="sub jt-none" role="status">Loading saved work…</li>}
              {loadError && <li className="sub jt-none" role="status">Saved work could not be loaded. Close search and try again.</li>}
              {hits.map((p, i) => (
                <li key={`${p.kind}:${p.href}`} role="option" aria-selected={i === at}>
                  <button type="button" className={'jt-row' + (i === at ? ' on' : '')} onMouseEnter={() => setAt(i)} onClick={() => go(p)}>
                    <span className="jt-l">{p.label}</span>
                    {p.sub && <span className="jt-s">{p.sub}</span>}
                    {KIND[p.kind] && <span className="jt-k">{KIND[p.kind]}</span>}
                  </button>
                </li>
              ))}
              {!reading && !loadError && !hits.length && <li className="sub jt-none">{scope === 'all' ? 'No matching records or tools.' : 'No matching work in this business.'}</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
