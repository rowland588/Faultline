import { useAiMode } from '../colleague/aiMode';
/* THE CONTEXT BAR — where you are, and the way to anywhere else (docs/STRUCTURE.md §5.2, B2).
 *
 * It replaced the top bar's "Which project" select, which listed the control room and the projects
 * and nothing else, said "Your factory" on every line's page and "Tools" on every tool's (16 of 59
 * screens did not name the place, docs/STRUCTURE.md §15). Now the bar says the scope and the page:
 * Factory › Control room; Factory › Line 7 › Tools; Factory › Line 2 commissioning › Plan. The
 * scope's name opens its first page and Factory is the way up; the switcher — every line and every
 * project, found by typing — is its own button, Go to ▾ (27 October: the name was the switcher, and a
 * tap meant to go to the line opened a list instead). The mark is Home. */
import { PRODUCT } from '../lib/product';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { goBack, nav, parseRoute, useRoute } from '../state/useRoute';
import { previousPageHash, onTrail } from '../state/navHistory';
import type { Project, Workspace } from '../types';
import { matchScore, type Scope } from '../lib/scope';
import { LogoMark } from './Logo';
import { Icon } from './Icon';
import { RecordReturnContext } from './recordProjectReturn';
import { AccountMenu } from './AccountMenu';
import { ForYouButton } from './ForYou';
import { JumpTo } from './JumpTo';
import { GuideButton } from './GuideButton';
import { QuickSnagButton } from '../snag/QuickSnag';
import { Sheet } from './Sheet';
import { lineHref } from './rail';
import { AiDoor } from '../colleague/AiDoor';
import { ClientSwitch } from './ClientSwitch';
import { setActiveClient, useClientScope, type ClientScope } from '../lib/activeClient';
import { openChats } from '../colleague/environment';

/** Where Luna's page draws her slim Settings menu — in the environment's bar (desk and phone). */
export const LUNA_BAR_SLOT = 'nv-luna-slot';

export function ContextBar({ destinationsReady, scope, page, tool, toolTo, toolId, projects, lines, projectId, onLines, env = false, workspace, clientScope }: {
  workspace?: 'Tools' | 'Actions'; clientScope?: Scope;
  /** THE ENVIRONMENT's bar (docs/LUNAR-ENVIRONMENT.md): ☰ (left drawer — chats, Projects, Library), Settings, you — Factory tools in the drawer foot; no Everything, no crumbs, no Go to. */
  env?: boolean;
  scope: Scope;
  /** The page of the scope you are on — the rail's line that is on. */
  page?: string;
  /** On a tool's page: the tool's name, after the page. */
  tool?: string;
  /** On one of a tool's records: its list in this scope — the tool's name is the way back to it. */
  toolTo?: string;
  /** The tool's catalogue number — its guide opens from the bar (ui/GuideButton). */
  toolId?: string;
  destinationsReady: boolean;
  projects: Project[];
  lines: Workspace[];
  /** The project the Problem button takes a problem for. */
  projectId?: string;
  /** In a project, the lines it is on — said after its name, each one tap to the line. */
  onLines?: { label: string; to: string }[];
}) {
  const recordReturn = useContext(RecordReturnContext);
  const chatEnabled = useAiMode();
  const siteContext = !workspace && !recordReturn && (scope.kind === 'home' || scope.kind === 'factory');
  /* the one business in the app is named, never "Site"; with several the switch beside the mark names it (UI review, 10 December) */
  const cs = useClientScope();
  const ready = destinationsReady && cs.ready;
  const name = workspace ?? (scope.kind === 'home' || scope.kind === 'factory' ? (!cs.several && cs.clients.length === 1 ? cs.clients[0] : 'Site')
    : scope.kind === 'line' ? lines.find(l => l.id === scope.wsId)?.name ?? 'A line'
      : projects.find(p => p.id === scope.projectId)?.name ?? 'A project');
  /* where the place's name goes — its own first page */
  const home = workspace === 'Actions' ? '/actions' : workspace === 'Tools' ? '/tools' : scope.kind === 'line' ? lineHref(scope.wsId) : scope.kind === 'project' ? `/project/${scope.projectId}` : '/';
  const [open, setOpen] = useState(false);
  const under = scope.kind === 'line' || scope.kind === 'project';
  const route = useRoute();
  const previous = usePreviousPage();
  const back = !!previous;
  const lunaHome = (route.name === 'home' || route.name === 'ai')
    && !['c', 'line', 'project', 'folder', 'work'].some(key => route.query.get(key));
  const previousRoute = previous && parseRoute(previous).name;
  const previousWasHub = previousRoute === 'room' || previousRoute === 'factory' || previousRoute === 'overview' || previousRoute === 'story';
  const toLunaHome = previousWasHub || !back;
  const backLabel = toLunaHome ? 'Luna home' : 'Back — to the page you were on';
  /* THE CLIENT YOU ARE IN (lib/activeClient, docs/CONSULTANT-WORKSPACE.md C1) — named and switched beside the mark when the lines name
     more than one; Go to ▾ offers that client's lines and projects only */
  /* A PAGE OF ANOTHER CLIENT'S opens as normal — a deep link still works — and the bar follows it, so it never says one business over
     another's page: inside a line or a project of a client other than the one chosen, that client becomes the active one */
  const at = clientScope ?? scope;
  const placeClients = !cs.ready ? [] : at.kind === 'line' ? [cs.lineClient(at.wsId)].filter(Boolean) : at.kind === 'project' ? cs.projectClients(at.projectId) : [];
  const follow = cs.filtering && placeClients.length > 0 && !placeClients.includes(cs.client) ? placeClients[0] : '';
  /* …followed when the PAGE changes, never when the client is changed on it (a client chosen there goes to its own Lines tab) */
  const placeKey = cs.ready ? `${at.kind}:${at.kind === 'line' ? at.wsId : at.kind === 'project' ? at.projectId : ''}` : '';
  useEffect(() => { if (follow) setActiveClient(follow); }, [placeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const showLunaMenu = () => {
    if (['home', 'ai', 'aiConversation'].includes(route.name)) return openChats();
    const folder = route.query.get('folder');
    const query = new URLSearchParams({ drawer: 'chats' });
    if (folder) query.set('folder', folder);
    nav('/ai?' + query.toString());
  };
  if (env) return (
    <header className="nv-top is-env">
      {/* ☰ first — ChatGPT hamburger (24 November): left drawer of chats, Projects and Library; the same list is the page’s sidebar on a desk */}
      {chatEnabled && <button type="button" className="nv-luna-chats" onClick={showLunaMenu} aria-label="Notes and chats" title="Notes and chats" data-ai-list-b data-ai-chats>
        <Icon name="menu" size={20} />
      </button>}
      <ClientSwitch always cs={cs} here={placeClients} />
      {/* Subpages return to their work. The Luna home screen has no parent page. */}
      {!lunaHome && <button type="button" className="nv-back" onClick={() => toLunaHome ? nav('/') : goBack('/')} aria-label={backLabel} title={backLabel} data-env-back><Icon name="chevronLeft" size={16} /><span className="nv-back-l">Back</span></button>}
      <span className="nv-gap" aria-hidden />
      <span className="nv-luna-slot" id={LUNA_BAR_SLOT} />
      <JumpTo showButton={false} />
      <AccountMenu />
      {open && !ready && <Sheet open onClose={() => setOpen(false)} title="Go to"><p role="status">Loading lines and projects…</p></Sheet>}
      {open && ready && <Switcher scope={scope} projects={projects.filter(p => cs.project(p.id))} lines={lines.filter(l => cs.line(l.id))} cs={cs} onClose={() => setOpen(false)} />}
    </header>
  );
  return (
    <header className="nv-top">
      <button type="button" className="nv-mark" onClick={() => nav('/')} aria-label={`${PRODUCT.name} — home`}>
        <LogoMark size={28} id="nv" />
      </button>
      <ClientSwitch cs={cs} here={placeClients} onGoTo={() => setOpen(true)} />
      {/* BACK — to the page you were on (9 November, state/navHistory): shown whenever this session has one to go back to;
          ‹ Factory / ‹ Projects beside it still go UP to the scope's top */}
      {back && <button type="button" className="nv-back" onClick={() => goBack(home)} aria-label="Back — to the page you were on" title="Back to the page you were on"><Icon name="chevronLeft" size={16} /><span className="nv-back-l">Back</span></button>}
      <nav className="nv-ctx" aria-label="You are in">
        {/* THE WAY BACK, ALWAYS SAID (23 October): ‹ Factory from a line, ‹ Projects from a project */}
        {under && <><button type="button" className="nv-crumb nv-up" onClick={() => nav(scope.kind === 'project' ? '/projects' : '/')} aria-label={scope.kind === 'project' ? 'Back to Projects' : 'Back to Luna'}><Icon name="chevronLeft" size={14} /><span className="nv-up-l">{scope.kind === 'project' ? 'Projects' : 'Luna'}</span></button><span className="nv-sep" aria-hidden>›</span></>}
        {/* THE PLACE, A CRUMB YOU CAN TAP (Rowland, 27 October: "Where is factory? Pick a line. I didn't pick a
            line") — its name opens its first page; picking another line or project is Go to ▾, said so */}
        {siteContext ? <span className="nv-here"><span className="nv-job-l">{name}</span></span> : <button type="button" className={'nv-here' + (under ? '' : ' is-factory')} onClick={() => nav(recordReturn?.to ?? home)} aria-label={recordReturn?.label ?? `${name} — its first page`} title={recordReturn?.label}>
          <span className="nv-job-l">{recordReturn?.short ?? name}</span>
        </button>}
        {onLines && onLines.length > 0 && onLines.length <= 2 && (
          <span className="nv-on">on {onLines.map((l, i) => <span key={l.to}>{i > 0 && ', '}<button type="button" className="nv-crumb nv-on-line" onClick={() => nav(l.to)} aria-label={`${l.label} — the line this project is on`}>{l.label}</button></span>)}</span>
        )}
        {page && <><span className="nv-sep" aria-hidden>›</span><span className={'nv-crumb nv-page' + (tool ? '' : ' is-last')}>{page}</span></>}
        {tool && <><span className="nv-sep" aria-hidden>›</span>{toolTo
          ? <button type="button" className="nv-crumb nv-page is-last" onClick={() => nav(toolTo)} aria-label={`${tool} — every one here`}>{tool}</button>
          : <span className="nv-crumb nv-page is-last">{tool}</span>}</>}
      </nav>
      <button type="button" className="nv-job nv-goto" disabled={!ready} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} aria-label="Go to another line or project">
        <span className="nv-goto-l">{ready ? 'Go to' : 'Loading…'}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      <span className="nv-gap" aria-hidden />
      {toolId && <GuideButton toolId={toolId} />}
      <JumpTo />
      {/* AI MODE's door (src/colleague, 8 November): Ask Luna, carrying where you are */}
      <AiDoor scope={scope} />
      <QuickSnagButton projectId={projectId} />
      <ForYouButton />
      <AccountMenu />
      {open && !ready && <Sheet open onClose={() => setOpen(false)} title="Go to"><p role="status">Loading lines and projects…</p></Sheet>}
      {open && ready && <Switcher scope={scope} projects={projects.filter(p => cs.project(p.id))} lines={lines.filter(l => cs.line(l.id))} cs={cs} onClose={() => setOpen(false)} />}
    </header>
  );
}

/** The rows that match what was typed, the best first (lib/scope matchScore); all, as they are, when nothing is. */
function ranked<T>(rows: T[], name: (r: T) => string, words: string): T[] {
  if (!words) return rows;
  return rows.map((r, i) => ({ r, i, s: matchScore(name(r), words) })).filter(x => x.s < 3).sort((a, b) => a.s - b.s || a.i - b.i).map(x => x.r);
}

/** EVERY LINE AND PROJECT, ONE TAP AWAY — found by typing a few letters (docs/STRUCTURE.md §5.2, §18:
 *  any line or project in three keystrokes at 30 lines and 50 projects). */
function Switcher({ scope, projects, lines, cs, onClose }: { scope: Scope; projects: Project[]; lines: Workspace[]; cs: ClientScope; onClose: () => void }) {
  const [q, setQ] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const words = q.trim().toLowerCase();
  /* the best match first: a name that starts with what was typed, then a word in it that does, then
     anywhere in it — so "pac" is Line 7 pace before Line 2A — capacity */
  const shownLines = useMemo(() => ranked(lines, l => `${l.name} ${l.lineType ?? ''}`, words), [lines, words]);
  const shownProjects = useMemo(() => ranked(projects, p => p.name, words), [projects, words]);
  const best = useMemo(() => {
    const l = shownLines[0], p = shownProjects[0];
    if (!l) return p ? `/project/${p.id}` : null;
    if (!p) return lineHref(l.id);
    return matchScore(p.name, words) < matchScore(`${l.name} ${l.lineType ?? ''}`, words) ? `/project/${p.id}` : lineHref(l.id);
  }, [shownLines, shownProjects, words]);
  const go = (to: string) => { onClose(); nav(to); };
  return (
    <Sheet open onClose={onClose} title="Go to">
      <div className="nv-sw">
        <input ref={box} className="text-input nv-sw-q" value={q} onChange={e => setQ(e.target.value)} placeholder="A line or a project — type a few letters" aria-label="Find a line or a project"
          onKeyDown={e => { if (e.key === 'Enter' && best) go(best); }} />
        {shownLines.length > 0 && <p className="nv-sw-h">Lines</p>}
        <div className="nv-sw-g">
          {shownLines.map(l => (
            <button key={l.id} type="button" className={'nv-sw-i' + (scope.kind === 'line' && scope.wsId === l.id ? ' is-on' : '')} onClick={() => go(lineHref(l.id))}>
              <b>{l.name}</b>{(cs.all ? [cs.lineClient(l.id), l.lineType] : [l.lineType]).filter(Boolean).length > 0 && <span>{(cs.all ? [cs.lineClient(l.id), l.lineType] : [l.lineType]).filter(Boolean).join(' · ')}</span>}
            </button>
          ))}
        </div>
        {shownProjects.length > 0 && <p className="nv-sw-h">Projects</p>}
        <div className="nv-sw-g">
          {shownProjects.map(p => (
            <button key={p.id} type="button" className={'nv-sw-i' + (scope.kind === 'project' && scope.projectId === p.id ? ' is-on' : '')} onClick={() => go(`/project/${p.id}`)}>
              <b>{p.name}</b>{cs.all && cs.whose({ projectId: p.id }) && <span>{cs.whose({ projectId: p.id })}</span>}
            </button>
          ))}
        </div>
        {words && !shownLines.length && !shownProjects.length && <p className="sub">No line or project has “{q.trim()}” in its name.</p>}
      </div>
    </Sheet>
  );
}

/** Whether this session has a page to go back to — follows the trail as the page moves (state/navHistory). */
function usePreviousPage(): string | undefined {
  const [previous, setPrevious] = useState(previousPageHash);
  useEffect(() => onTrail(() => setPrevious(previousPageHash())), []);
  return previous;
}
