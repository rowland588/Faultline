import { useEffect, useMemo, useRef, useState } from 'react';
import './lunaDrawer.css';
import { useProfile } from '../cloud/admin';
import { useSession } from '../cloud/session';
import { canReviewCustomers } from '../capabilities/ownerReview';
import type { Source } from '../lib/data/sources';
import { deleteStudy, getStudy, onDataChange, patchStudy, putStudy } from '../db';
import { StandingJobsPanel } from '../ui/StandingJobsPanel';
import { niceDay, todayISO } from '../lib/weeks';
import { newestFiles } from '../lib/data/sources';
import { outputsOfConversation, candidatesForRequest, rememberOwnerSource } from '../capabilities/data';
import { offerUndo } from '../ui/Undo';
import { Icon, type IconName } from '../ui/Icon';
import type { ToolStudy } from '../lib/study';
import { conversationTitle, factsOfConversation, isConversation, newConversation } from './conversation';
import { captureLabel, isNote, noteSpan } from './note';
import { useFilesInHand } from './useFilesInHand';
import type { InHand } from './keepUp';
import { setActiveClient, useClientScope } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import { displayStudies } from '../lib/displayStudies';
import { uid } from '../lib/ids';
import { deleteHtmlArtifact, downloadableArtifact, htmlArtifactsOf, liftHtmlArtifactsFromChat, renameHtmlArtifact, standingArtifacts, type StandingArtifact } from './htmlArtifacts';
import { LibraryPlayer } from './LibraryPlayer';
import { keepMedia, mediaLibrary, type KeptMedia } from './mediaLibrary';
import { FACTORY_SCIENCE } from './filmLibrary';
import { deliverBlob } from '../lib/savePdf';
import {
  chatsInFolder, customerOfChat, customerOfFolder, folderIdOf, folderSaid, folderTitle, newLunaFolder,
  standingOfNamed,
} from './lunaFolder';
import { applyMoveIntoWorkspace } from './moveIntoWorkspace';
import { customerHistory } from './WalkButtons';
import { continueLabel, walksIn, type WalkRef } from './walks';

function UnassignedHistory({count, rows}:{count:number; rows:()=>React.ReactNode}) {
  const [open,setOpen] = useState(false);
  return <details className="ai-drawer-sec" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Unassigned work ({count})</summary>
    {open && <ul className="ai-convs">{rows()}</ul>}
  </details>;
}

const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const fileWhere = (s: InHand): string => {
  const o = s.facts.origin;
  return !o ? 'Uploaded' : o.kind === 'link' ? 'From a link' : 'SharePoint or OneDrive';
};

function DrawerSummary({ icon, label }: { icon: IconName; label: string }) {
  return <summary className="luna-drawer-link"><Icon name={icon} size={19} /><span>{label}</span><Icon className="luna-drawer-chevron" name="chevron" size={14} /></summary>;
}

export function LunaDrawer({ all, folders, openId, viewFolder, newChatPending, onOverview, onPick, onNewNote, onWorkspace, onDashboards, onTools, onReports, onStartWalk, onResumeWalk, onArtifact, onOpenFolder, onGone }: {
  all: ToolStudy[] | null;
  folders: ToolStudy[] | null;
  openId?: string;
  /** The Luna work folder the drawer is showing — undefined is the root. */
  viewFolder?: string;
  onOverview: (folder: ToolStudy) => void;
  newChatPending?: boolean;
  onPick: (id?: string) => void;
  onNewNote: () => void;
  /** Start a walk: a note, with Luna's voice, asking where you are. */
  onStartWalk: () => void;
  onWorkspace?: () => string | void;
  onDashboards?: () => void;
  onReports: () => void;
  onTools: () => void;
  /** Open a saved walk in voice, where it was left. */
  onResumeWalk: (w: WalkRef) => void;
  onArtifact: (conversationId: string, id: string) => void;
  onOpenFolder: (id?: string) => void;
  onGone: (id: string) => void;
}) {
  const cs = useClientScope();
  const { profile } = useProfile();
  const { session } = useSession();
  const userId = session?.user.id;
  const [archive, setArchive] = useState('');
  const [archiveResult, setArchiveResult] = useState<{ customer: string; userId: string; files: Source[] }>();
  const owner = !!userId && profile?.id === userId && profile.is_super;
  const customer = owner ? cs.archived.find(c => c.name === archive)?.name : undefined;
  useEffect(() => {
    if (!customer || !userId) return;
    let live = true;
    const ctx = { userId, now: Date.now() };
    void (async () => {
      if (!await canReviewCustomers(ctx)) throw new Error('Sign in again to open archived files.');
      const found = await candidatesForRequest(ctx, { client: customer });
      if (live) setArchiveResult({ customer, userId, files: newestFiles(found, found.length, 0) });
    })().catch(() => { if (live) { setArchive(''); setNotice('Could not read archived files. Check your connection and try again.'); } });
    return () => { live = false; };
  }, [customer, userId]);
  const openArchived = async (source: Source) => {
    const ctx = { userId, now: Date.now() };
    if (!await canReviewCustomers(ctx)) { setNotice('Sign in again to open this file.'); return; }
    const saved = source.facts.conversationId ? await getStudy(source.facts.conversationId) : undefined;
    const original = saved && !saved.deletedAt && isConversation(saved) ? saved : undefined;
    const chat = original ?? newConversation({ id: uid(), at: ctx.now, name: source.facts.name, ownerId: userId, client: customer });
    if (!original) await putStudy(chat);
    if (await rememberOwnerSource({ ...ctx, conversationId: chat.id }, source)) onPick(chat.id);
    else setNotice('Could not open this file. Check your connection and try again.');
  };
  const [menu, setMenu] = useState<string | null>(null);
  const [naming, setNaming] = useState<{ id: string; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [allChats, setAllChats] = useState(false);
  const [allNotes, setAllNotes] = useState(false);
  const [projectsExpanded, setProjectsExpanded] = useState(false);
  const drawer = useRef<HTMLDivElement>(null);
  const focusFolder = useRef<string>();
  const [newProject, setNewProject] = useState<string | null>(null);
  const [projectClient, setProjectClient] = useState('');
  const mine = useFilesInHand();
  const files = useMemo(() => mine && newestFiles(mine, mine.length, 0), [mine]);
  const [standing, setStanding] = useState<StandingArtifact[]>([]);
  const [shelf, setShelf] = useState<KeptMedia[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);
  const [keeping, setKeeping] = useState<{ title: string; about: string; file?: File }>({ title: '', about: '' });
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    let request = 0;
    const load = () => {
      const thisRequest = ++request;
      void displayStudies().then(standingArtifacts).then(arts => { if (live && thisRequest === request) setStanding(arts); })
        .catch(() => { if (live && thisRequest === request) setStanding([]); });
      void mediaLibrary().then(rows => { if (live && thisRequest === request) setShelf(rows); })
        .catch(() => { if (live && thisRequest === request) setShelf([]); });
    };
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [cs.client, userId]);
  const ac = useMemo(() => ({
    client: cs.filtering ? cs.client : '',
    archived: new Set(cs.archived.map(c => customerKey(c.name))),
    clients: cs.clients,
  }), [cs.filtering, cs.client, cs.archived, cs.clients]);
  const inHand = (customer: string): boolean => cs.ready && !(customer && cs.filtering && !cs.client) && standingOfNamed(customer, ac, customerKey).in;
  const chats = (all ?? []).filter(s => inHand(customerOfChat(s, cs.lineClient)));
  const projects = (folders ?? []).filter(s => !s.deletedAt && !(cs.filtering && !cs.client && customerOfFolder(s)) && !ac.archived.has(customerKey(customerOfFolder(s))));
  const archivedProjects = projects.filter(s => (s.facts as { projectArchivedAt?: number }).projectArchivedAt);
  const currentProjects = projects.filter(s => !archivedProjects.includes(s));
  const moveTargets = currentProjects.filter(s => inHand(customerOfFolder(s)));
  const open = viewFolder ? projects.find(p => p.id === viewFolder && inHand(customerOfFolder(p))) : undefined;
  const enterProject = (project: ToolStudy) => {
    const client = customerOfFolder(project);
    if (client && cs.filtering && customerKey(cs.client) !== customerKey(client)) setActiveClient(client);
    focusFolder.current = 'back';
    onOpenFolder(project.id);
  };
  const history = customerHistory(all,cs,open?.id);
  const listedChats = history.filter(s => (s.facts as { archivedChat?: boolean }).archivedChat !== true);
  const walks = walksIn(listedChats);
  const unassigned = cs.client && !open && !query.trim()
    ? chats.filter(s => !folderIdOf(s) && !customerOfChat(s,cs.lineClient) && !(s.facts as {archivedChat?:boolean}).archivedChat)
    : [];
  const projectChats = open ? chatsInFolder(listedChats, open.id) : [];
  const recent = open ? projectChats : listedChats.filter(c => !folderIdOf(c) || moveTargets.some(p => p.id === folderIdOf(c)));
  const search = query.trim().toLocaleLowerCase();
  const matching = search ? recent.filter(c => {
    const project = moveTargets.find(p => p.id === folderIdOf(c));
    return [conversationTitle(factsOfConversation(c), c.name), project ? folderTitle(project) : ''].some(name => name.toLocaleLowerCase().includes(search));
  }) : recent;
  const notes = matching.filter(c => isNote(factsOfConversation(c)));
  const talkChats = matching.filter(c => !isNote(factsOfConversation(c)));
  // Offer the microphone on the actual saved row. A meeting never takes over
  // the latest walk, and a search or project never offers an out-of-scope walk.
  const walkById = new Map(walks.map(w => [w.id, w]));
  const latestWalk = notes.find(note => walkById.has(note.id));
  const visibleNotes = search || allNotes ? notes : notes.slice(0, 8);
  if (latestWalk && !visibleNotes.includes(latestWalk)) visibleNotes[7] = latestWalk;
  const visibleChats = search || allChats ? talkChats : talkChats.slice(0, 8);
  useEffect(() => {
    setQuery(''); setAllChats(false); setAllNotes(false); setMenu(null); setNaming(null); setNotice('');
    const target = focusFolder.current;
    focusFolder.current = undefined;
    if (target === 'back') drawer.current?.querySelector<HTMLButtonElement>('[data-luna-folder-back]')?.focus();
    else if (target) Array.from(drawer.current?.querySelectorAll<HTMLButtonElement>('[data-project-id]') ?? []).find(b => b.dataset.projectId === target)?.focus();
  }, [open?.id, cs.client]);
  const artifacts = standing.filter(a => {
    const home = a.folderId ? (folders ?? []).find(f => f.id === a.folderId) : (folders ?? []).find(f => f.id === folderIdOf(chats.find(c => c.id === a.conversationId) ?? { facts: {} }));
    const customer = a.client || customerOfChat(chats.find(c => c.id === a.conversationId) ?? { facts: {} }, cs.lineClient) || (home ? customerOfFolder(home) : '');
    if (!(customer ? inHand(customer) : cs.clients.length <= 1)) return false;
    if (open) return a.folderId === open.id || chatsInFolder(chats, open.id).some(c => c.id === a.conversationId);
    return !a.folderId && !home;
  });
  /* a project's library is that project's files; at the root, only files not in a project — never another project's */
  const library = (files ?? []).filter(s => inHand(s.whose) && (open ? s.facts.folderId === open.id : !s.facts.folderId));
  const fileCount = (id: string) => (files ?? []).filter(s => inHand(s.whose) && s.facts.folderId === id).length;
  const rename = async (id: string, text: string) => {
    setNaming(null);
    const name = text.trim().slice(0, 80);
    await patchStudy(id, cur => ({ name: name || cur.name, facts: { ...cur.facts, named: name || undefined } as ToolStudy['facts'] }));
  };
  const remove = async (s: ToolStudy, title: string) => {
    setMenu(null);
    const hasArtifacts = htmlArtifactsOf(s).length > 0 || standing.some(a => a.conversationId === s.id);
    if (!window.confirm(hasArtifacts
      ? `Delete the conversation “${title}”? Its saved HTML stays in Artifacts.`
      : `Delete the conversation “${title}”? What was said in it goes with it — any linked project records stay where they are.`)) return;
    await liftHtmlArtifactsFromChat(s.id);
    const undo = await deleteStudy(s.id);
    onGone(s.id);
    offerUndo(`Conversation “${title}” deleted`, undo);
  };
  const [arrived, setArrived] = useState('');
  useEffect(() => {
    const saved = (event: Event) => setArrived((event as CustomEvent<string>).detail);
    window.addEventListener('luna-artifact-saved', saved);
    return () => window.removeEventListener('luna-artifact-saved', saved);
  }, []);
  const removeArtifact = async (a: (typeof artifacts)[number]) => {
    setMenu(null);
    if (!window.confirm(`Delete the HTML artifact “${a.title}”?`)) return;
    const undo = await deleteHtmlArtifact(a.conversationId, a.id);
    offerUndo(`HTML artifact “${a.title}” deleted`, undo);
  };
  const startProject = async (text: string) => {
    const name = text.trim().slice(0, 80);
    setNewProject(null);
    if (!name) return;
    const s = newLunaFolder({ id: uid(), at: Date.now(), name, client: projectClient, ownerId: userId });
    await putStudy(s);
    enterProject(s);
  };
  const moveChat = async (s: ToolStudy, folderId: string) => {
    const r = await applyMoveIntoWorkspace({
      conversationId: s.id, now: Date.now(),
      ...(folderId ? { folderId } : { out: true }),
      ...(userId ? { ownerId: userId } : {}),
    });
    if (!r.ok) { setNotice(r.why); return; }
    setMenu(null); setNotice(r.says);
    onOpenFolder(r.folderId);
  };
  const moveFile = async (s: InHand, folderId: string) => {
    const r = await applyMoveIntoWorkspace({
      sourceId: s.id, now: Date.now(),
      ...(folderId ? { folderId } : { out: true }),
      ...(userId ? { ownerId: userId } : {}),
    });
    if (!r.ok) { setNotice(r.why); return; }
    setMenu(null); setNotice(r.says);
    onOpenFolder(r.folderId);
  };
  const chatRow = (s: ToolStudy) => {
    const f = factsOfConversation(s);
    const title = conversationTitle(f, s.name);
    const walk = walkById.get(s.id);
    const chatProject = !open && moveTargets.find(p => p.id === folderIdOf(s));
    if (naming?.id === s.id) {
      return (
        <li key={s.id} className="ai-conv-row">
          <form className="ai-conv-name" onSubmit={e => { e.preventDefault(); void rename(s.id, naming.text); }}>
            <input autoFocus aria-label="The conversation's name" value={naming.text} maxLength={80} onChange={e => setNaming({ id: s.id, text: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') setNaming(null); }} />
            <button type="submit" className="btn btn-primary">Save</button>
            <button type="button" className="btn" onClick={() => setNaming(null)}>Cancel</button>
          </form>
        </li>
      );
    }
    return (
      <li key={s.id} className="ai-conv-row">
        <button type="button" className={'ai-conv' + (s.id === openId ? ' is-on' : '')} aria-current={s.id === openId ? 'true' : undefined} data-conv={s.id} title={title} onClick={() => onPick(s.id)}>
          <b>{title}</b>
          {cs.all && !open && <span className="luna-chat-project">{customerOfChat(s, cs.lineClient) || 'Unassigned'}</span>}
          {isNote(f) && <span className="luna-chat-project">{[captureLabel(f), noteSpan(f.turns)].filter(Boolean).join(' · ')}</span>}
          {chatProject && <span className="luna-chat-project">{folderTitle(chatProject)}</span>}
        </button>
        {walk && <button type="button" className="note-resume" data-walk-resume={s.id}
          data-walk-continue-last={s.id === latestWalk?.id ? '' : undefined}
          aria-label={'Resume · '+continueLabel(walk)} onClick={() => onResumeWalk(walk)}>Resume</button>}
        <button type="button" className="ai-conv-more" aria-label={`Options for “${title}”`} aria-haspopup="menu" aria-expanded={menu === s.id} data-conv-more={s.id} onClick={() => setMenu(m => (m === s.id ? null : s.id))}>⋯</button>
        {menu === s.id && (
          <div className="ai-conv-menu" role="menu" aria-label={`Options for “${title}”`} onKeyDown={e => { if (e.key === 'Escape') setMenu(null); }}>

            <button type="button" role="menuitem" onClick={() => { setMenu(null); setNaming({ id: s.id, text: title }); }}>Rename</button>
            <label className="ai-conv-move">Move to project<select aria-label={`Move “${title}” to project`} value={folderIdOf(s) ?? ''} onChange={e => void moveChat(s, e.target.value)}>
              <option value="">No project</option>{moveTargets.map(p => <option key={p.id} value={p.id}>{folderTitle(p)}</option>)}
            </select></label>
            <button type="button" role="menuitem" className="is-danger" data-conv-delete={s.id} onClick={() => void remove(s, title)}>Delete</button>
          </div>
        )}
      </li>
    );
  };
  const keepFile = async () => {
    if (!keeping.file) return;
    try {
      await keepMedia(keeping.file, { title: keeping.title, about: keeping.about });
      setKeeping({ title: '', about: '' });
      setShelf(await mediaLibrary());
      setNotice('');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'That file could not be kept.');
    }
  };
  const shelfBlock = (
    <details className="luna-drawer-sub" data-luna-media><summary>Pictures and videos</summary>
      {shelf.length > 0 && (
        <ul className="ai-convs">{shelf.map(item => (
          <li key={item.id} className="ai-conv-row">
            <button type="button" className="ai-conv" onClick={() => setPlaying(playing === item.id ? null : item.id)}>
              <b>{item.title}</b>
              <span>{item.kind === 'video' ? 'Video file' : 'Picture file'} · {item.about}</span>
            </button>
            {playing === item.id && <LibraryPlayer item={item} onClose={() => setPlaying(null)} />}
          </li>
        ))}</ul>
      )}
      <details className="luna-drawer-sub"><summary>Add media</summary>
      <form className="ai-conv-name" onSubmit={e => { e.preventDefault(); void keepFile(); }}>
        <input aria-label="What to call this file" placeholder="Name" value={keeping.title} maxLength={80} onChange={e => setKeeping(k => ({ ...k, title: e.target.value }))} />
        <input aria-label="What this file is" placeholder="What it is" value={keeping.about} maxLength={240} onChange={e => setKeeping(k => ({ ...k, about: e.target.value }))} />
        <input aria-label="A picture or a video" type="file" accept="image/*,video/*" onChange={e => setKeeping(k => ({ ...k, file: e.target.files?.[0] }))} />
        <button type="submit" className="btn" disabled={!keeping.file || !keeping.title.trim() || !keeping.about.trim()}>Keep the file</button>
      </form></details>
      <details className="luna-drawer-sub">
        <summary>Factory Science · {FACTORY_SCIENCE.length} films</summary>
        <ul className="ai-convs">{FACTORY_SCIENCE.map(film => (
          <li key={film.id} className="ai-conv-row">
            <button type="button" className="ai-conv" onClick={() => setPlaying(playing === film.id ? null : film.id)}>
              <b>{film.title}</b>
              <span>Video file</span>
            </button>
            {playing === film.id && <LibraryPlayer item={film} onClose={() => setPlaying(null)} />}
          </li>
        ))}</ul>
      </details>
    </details>
  );
  const fileRow = (s: InHand) => (
    <li key={s.id} className="ai-conv-row">
      <button type="button" className="ai-conv" data-luna-file={s.facts.name} onClick={() => { if (s.facts.conversationId) onPick(s.facts.conversationId); }}>
        <b>{s.facts.name}</b>
        <span>{fileWhere(s)}{s.whose ? ` · ${s.whose}` : ''}</span>
      </button>
      <button type="button" className="ai-conv-more" aria-label={`Options for file “${s.facts.name}”`} aria-expanded={menu === s.id} onClick={() => setMenu(m => m === s.id ? null : s.id)}>⋯</button>
      {menu === s.id && <div className="ai-conv-menu" role="menu" aria-label={`Options for file “${s.facts.name}”`}>
        <label className="ai-conv-move">Move to project<select aria-label={`Move file “${s.facts.name}” to project`} value={s.facts.folderId ?? ''} onChange={e => void moveFile(s, e.target.value)}>
          <option value="">No project</option>{moveTargets.map(p => <option key={p.id} value={p.id}>{folderTitle(p)}</option>)}
        </select></label>
      </div>}
    </li>
  );
  const artifactSection = <section className="ai-drawer-sec" data-luna-artifacts aria-label="Artifacts">
    <details><DrawerSummary label="Artifacts" icon="board" />
      {artifacts.length ? <ul className="ai-convs">{artifacts.map(a => <li key={`${a.conversationId}:${a.id}`} className="ai-conv-row" data-html-artifact={a.id} data-arrived={arrived === a.id || undefined} onAnimationEnd={() => { if (arrived === a.id) setArrived(''); }}>
        {naming?.id === a.id ? <form className="ai-conv-name" onSubmit={e => { e.preventDefault(); setNaming(null); void renameHtmlArtifact(a.conversationId, a.id, naming.text); }}>
          <input autoFocus aria-label="The HTML artifact's name" value={naming.text} maxLength={80} onChange={e => setNaming({ id: a.id, text: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') setNaming(null); }} />
          <button type="submit" className="btn btn-primary">Save</button><button type="button" className="btn" onClick={() => setNaming(null)}>Cancel</button>
        </form> : <><button type="button" className="ai-conv" aria-label={`Open HTML artifact “${a.title}”`} onClick={() => onArtifact(a.conversationId, a.id)}><b>{a.title}</b><span>Made {niceDay(todayISO(new Date(a.at)))} · {hhmm(a.at)}</span>{(a.metrics ?? []).slice(0, 3).length > 0 && <span className="luna-art-metrics">{(a.metrics ?? []).slice(0, 3).map(m => `${m.label} ${m.value}`).join(' · ')}</span>}</button>
          <button type="button" className="ai-conv-more" aria-label={`Options for HTML artifact “${a.title}”`} aria-expanded={menu === a.id} onClick={() => setMenu(m => m === a.id ? null : a.id)}>⋯</button>
          {menu === a.id && <div className="ai-conv-menu" role="menu" aria-label={`Options for HTML artifact “${a.title}”`}>

            <button type="button" role="menuitem" onClick={() => { setMenu(null); setNaming({ id: a.id, text: a.title }); }}>Rename</button>
            <button type="button" role="menuitem" onClick={async () => { setMenu(null); void deliverBlob(await downloadableArtifact(a, a.conversationId), `${a.title.replace(/[^a-z0-9 -]+/gi, '').trim() || 'Luna artifact'}.html`, { keep: false }); }}>Download</button>
            <button type="button" role="menuitem" className="is-danger" onClick={() => void removeArtifact(a)}>Delete</button>
          </div>}</>}
      </li>)}</ul> : <p className="sub ai-list-none">No saved HTML yet.</p>}
    </details>
  </section>;

  return (
    <div ref={drawer} className="ai-drawer luna-drawer" data-luna-drawer>
      <div className="luna-drawer-primary">
        <button type="button" className="luna-drawer-link" data-ai-new disabled={newChatPending} aria-busy={newChatPending} onClick={() => { setQuery(''); onPick(); }}>
          <Icon name="pencil" size={19} />New chat
        </button>
        {onWorkspace && <button type="button" className="luna-drawer-link mw-open" onClick={()=>setNotice(onWorkspace()||'')} aria-haspopup="dialog"><Icon name="case" size={19}/><span>Client workspace</span></button>}
        {onDashboards && <button type="button" className="luna-drawer-link" onClick={onDashboards}><Icon name="board" size={19}/>Dashboards</button>}
        {!open && <button type="button" className="luna-drawer-link" onClick={onTools}><Icon name="study" size={19}/>Tools</button>}
      </div>
      <div className="ai-drawer-body">
        {open ? <div className="luna-drawer-project">
          <button type="button" className="ai-drawer-back" data-luna-folder-back onClick={() => {
            focusFolder.current = open.id; setProjectsExpanded(true); onOpenFolder();
          }}><Icon name="chevronLeft" size={16} />Projects</button>
          <h2 className="ai-drawer-h" data-luna-folder-name>{folderTitle(open)}</h2>
          <button type="button" className="luna-drawer-link" onClick={() => onOverview(open)}><Icon name="case" size={19} />Project overview</button>
        </div> : (
            <section className="ai-drawer-sec" data-luna-projects aria-label="Projects">
              <details open={projectsExpanded} onToggle={e => setProjectsExpanded(e.currentTarget.open)}><DrawerSummary icon="case" label="Projects" />
              {folders === null && all === null ? <p className="sub ai-list-none">Reading…</p> : projects.length === 0 && newProject === null ? (
                <p className="sub ai-list-none">No projects yet.</p>
              ) : (
                <ul className="ai-convs">
                  {currentProjects.map(p => (
                    <li key={p.id} className="ai-conv-row">
                      <button type="button" className={'ai-conv' + (p.id === viewFolder ? ' is-on' : '')} data-project-id={p.id} data-luna-project={folderTitle(p)} onClick={() => enterProject(p)}>
                        <b>{folderTitle(p)}</b>{customerOfFolder(p) && <small>{customerOfFolder(p)}</small>}
                        <span>{folderSaid(chatsInFolder(listedChats, p.id).length, fileCount(p.id))}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!!archivedProjects.length && <details><summary>Archived projects</summary>{archivedProjects.map(p =>
                <button type="button" className="ai-conv" key={p.id} onClick={() => onOverview(p)}>{folderTitle(p)}</button>)}</details>}
              {newProject !== null ? (
                <form className="ai-conv-name" data-luna-new-project-form onSubmit={e => { e.preventDefault(); void startProject(newProject); }}>
                  <input autoFocus aria-label="The project's name" placeholder="Name this project" value={newProject} maxLength={80} onChange={e => setNewProject(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setNewProject(null); }} />
                  {cs.clients.length > 0 && <label>Customer (optional)
                    <select value={projectClient} onChange={e => setProjectClient(e.target.value)}>
                      <option value="">Personal project</option>
                      {cs.clients.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </label>}
                  <button type="submit" className="btn btn-primary">Start</button>
                  <button type="button" className="btn" onClick={() => setNewProject(null)}>Cancel</button>
                </form>
              ) : (
                <button type="button" className="btn ai-drawer-add" data-luna-new-project onClick={() => { setProjectClient(''); setNewProject(''); }}><Icon name="plus" size="1.05em" />New project</button>
              )}
              </details>
            </section>
        )}
        <section className="ai-drawer-sec luna-drawer-notes" data-luna-notes aria-label="Notes">
          <div className="luna-note-actions">
            <button type="button" className="luna-drawer-link" data-walk-start onClick={onStartWalk}><Icon name="wave" size={19} />Start line walk</button>
            <button type="button" className="luna-drawer-link" data-luna-new-note onClick={onNewNote}><Icon name="pencil" size={19} />New note</button>
          </div>
          {all === null ? <p className="sub ai-list-none">Loading notes…</p> : visibleNotes.length > 0 ? <>
            <h2 className="luna-drawer-label">Notes</h2>
            <ul className="ai-convs">{visibleNotes.map(chatRow)}</ul>
          </> : search ? <p className="sub ai-list-none" role="status">No matching notes.</p> : null}
          {!search && notes.length > 8 && <button type="button" className="luna-drawer-more" aria-expanded={allNotes} onClick={() => setAllNotes(v => !v)}>{allNotes ? 'Show recent notes' : 'Show all notes'}</button>}
        </section>
        {!!unassigned.length && <UnassignedHistory key={cs.client} count={unassigned.length} rows={()=>unassigned.map(chatRow)}/>}
        {artifactSection}
        <section className="ai-drawer-sec" data-luna-library aria-label="Library">
          <details><DrawerSummary icon="document" label="Library" />
          {files === null ? <p className="sub ai-list-none">Reading…</p> : library.length === 0 ? (
            <p className="sub ai-list-none">No files yet.</p>
          ) : <ul className="ai-convs">{library.map(fileRow)}</ul>}
          {!open && owner && cs.archived.length > 0 && <details>
            <summary>Archived customer files</summary>
            <label>Customer <select value={customer ?? ''} onChange={e => { setArchiveResult(undefined); setArchive(e.target.value); }}>
              <option value="">Choose a customer</option>
              {cs.archived.map(c => <option key={c.name}>{c.name}</option>)}
            </select></label>
            {customer && (archiveResult?.customer !== customer || archiveResult.userId !== userId ? <p role="status">Loading files…</p> :
              archiveResult.files.length ? <ul className="ai-convs">{archiveResult.files.map(s => <li key={s.id}>
                <button type="button" className="ai-conv" onClick={() => void openArchived(s).catch(() => setNotice('Could not open this file. Try again.'))}>
                  <b>{s.facts.name}</b><span>{s.facts.fileName}</span>
                </button>
              </li>)}</ul> : <p>No saved files for {customer}.</p>)}
          </details>}
          <button type="button" className="ai-drawer-all" onClick={onReports} data-luna-reports-link>All reports ›</button>
          {shelfBlock}
          </details>
        </section>
            {projectChats.some(c => outputsOfConversation(c).reports.length > 0) && <details className="luna-drawer-sub"><summary>Reports and presentations</summary>
              {projectChats.flatMap(c => outputsOfConversation(c).reports.map(r => <a key={c.id + r.id} className="ai-conv"
                href={`#/ai?c=${encodeURIComponent(c.id)}&work=convreport:${encodeURIComponent(r.id)}`} onClick={() => onPick(c.id)}>{r.title}</a>))}
            </details>}
        <section className="ai-drawer-sec luna-drawer-recents" data-luna-chats aria-label="Chats">
          <div className="luna-chat-heading">
            <h2 className="luna-drawer-label">{open ? 'Project chats' : 'Recent chats'}</h2>
          </div>
          <label className="luna-drawer-search"><Icon name="search" size={16} /><input type="search" aria-label="Search chats" placeholder="Search chats" value={query} onChange={e => setQuery(e.target.value)} /></label>
          {all === null ? <p className="sub ai-list-none">Loading chats…</p> : !visibleChats.length ? <p className="sub ai-list-none" role="status">{search ? 'No matching chats.' : 'No chats yet.'}</p> :
            <ul className="ai-convs">{visibleChats.map(chatRow)}</ul>}
          {!search && talkChats.length > 8 && <button type="button" className="luna-drawer-more" aria-expanded={allChats} onClick={() => setAllChats(v => !v)}>{allChats ? 'Show recent chats' : 'Show all chats'}</button>}
        </section>
        <div className="luna-drawer-secondary">
          {!open && <section className="ai-drawer-sec" data-luna-schedules aria-label="Schedules"><details><DrawerSummary icon="time" label="Schedules" /><StandingJobsPanel home /></details></section>}
        </div>
      </div>
      {notice && <p className="sub ai-drawer-notice" role="status">{notice}</p>}
    </div>
  );
}
