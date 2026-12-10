/* SET THE PROJECT UP — its lines, and the people against them.
 *
 * Four things, in the order you actually do them:
 *   1. the project    — what it is called and who leads it
 *   2. the lines      — add, rename, reorder, remove; owner and sponsor on each
 *   3. the measures   — what this business judges a line on, and its targets
 *   4. the people     — who is invited, so they see it on their own device
 *
 * Deliberately one page rather than a wizard: setting a project up is not a
 * one-off, it is something you come back to every time a line changes hands.
 *
 * Everything saves as you type (on blur). There is no Save button to forget.
 *
 * WHO MAY CHANGE WHAT (lib/access). The project itself — its name, lead, dates,
 * method — and what its lines are measured against were agreed, so they are
 * the owner's; the team reads them here and works the lines; a client reads
 * all of it. Only the owner invites, removes or puts the project away. */
import { PageHeader } from '../ui/parts';
import { Fold, openFold } from '../ui/Fold';
import { useEffect, useState } from 'react';
import { nav, useRoute } from '../state/useRoute';
import { projectLineCandidates } from '../lib/projectLines';
import { methodByKey } from '../lib/methods';
import { useClientScope } from '../lib/activeClient';
import { offerUndo } from '../ui/Undo';
import { COLORS, useProject, useProjects } from '../lib/useProjects';
import { installationProjectSurfaceInMenus } from '../lib/productStory';
import { DateWhy } from '../ui/DateWhy';
import { HANDOVER_KEY } from '../lib/story';
import { methodOf, planModel, setPlanModel, setupProjectModels, switchBack } from '../lib/planModel';
import { niceDay } from '../lib/weeks';
import type { Project } from '../types';
import type { Can } from '../lib/access';
import { useAccess } from '../cloud/access';
import { AccessNote } from '../ui/AccessNote';
import { usePaceLines } from '../lib/usePaceLines';
import { STORE_WORDS, getProject, type PaceLineRow } from '../db';
import { ignoreLineCancellation } from '../lib/factoryLineChoice';
import { projectLineWorkspace, factoryLineFor, lineKey, liveProductionLines } from '../lib/lines';
import { listInstallationDestinations, listWorkspaces, onDataChange } from '../db';
import type { Workspace } from '../types';
import { useProjectMembers, type ProjectRole } from '../cloud/members';
import { LineTidyPanel } from './LineTidyPanel';
import { MeasuresSetup } from './MeasuresSetup';
import { useMeasures } from '../lib/useMeasures';
import { displayName } from '../cloud/team';
import { supabase } from '../cloud/client';
import { DraftText as Cell } from '../ui/Draft';
import { Icon } from '../ui/Icon';
import { DateInput } from '../ui/DateInput';

/* The write-on-blur inputs are shared — see ui/Draft.tsx for why a cell owns its
   draft while it has focus. */

function InstallationHandover({ project }: { project: Project }) {
  const { releaseToLine } = useProjects();
  const [lines, setLines] = useState<Workspace[]>([]);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => { void listInstallationDestinations(project.id)
      .then(rows => { if (live) setLines(rows); })
      .catch(() => { if (live) setError('The project lines could not be read.'); }); };
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [project.id]);
  const destination = lines.length === 1 ? lines[0] : lines.find(line => line.id === selected);
  const release = async () => {
    if (!destination || busy || !confirm(`Hand over the installation to ${destination.name} and archive “${project.name}”?`)) return;
    setBusy(true); setError('');
    try {
      const result = await releaseToLine(project.id, destination.id);
      nav(`/programs?line=${encodeURIComponent(result.workspaceId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The installation could not be handed over.');
    } finally { setBusy(false); }
  };
  return <section className="pace-sec proj-release-line">
    <h2 className="pace-sec-title">Hand over the installation</h2>
    <p className="pace-sec-sub">Keep the programs, tests and machines on their production lines, then archive this project.</p>
    {lines.length > 1 && <label className="proj-field">Line for work without an assigned line
      <select className="text-input" value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">Choose a project line…</option>
        {lines.map(line => <option key={line.id} value={line.id}>{[line.name, line.siteName, line.clientName].filter(Boolean).join(' · ')}</option>)}
      </select>
    </label>}
    {lines.length ? <button type="button" className="btn" disabled={!destination || busy} onClick={() => void release()}>
      {busy ? 'Handing over…' : destination ? `Hand over to ${destination.name}` : 'Hand over'}
    </button> : <p className="sub">Add a factory line to this project to hand it over.</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

/** Who is against a line, as a real person rather than a word.
 *
 * The list is the project's own members, so picking one records their ACCOUNT
 * (the email) alongside the name that prints. That is what turns "the word Lee
 * is written on Line 7" into "Lee owns Line 7" — the same person the invite
 * went to, the same person whose device the line's pack syncs to.
 *
 * Free text stays, because the person who runs a line is often not in the app
 * yet — and a line with a name on it and no account is still better than a line
 * with nothing. Such a name is kept and simply carries no email. */
function PersonPicker({ name, email, members, onChange }: {
  name: string; email: string;
  members: { email: string }[];
  onChange: (name: string, email: string) => void;
}) {
  const OTHER = '\u0000other';
  // A name typed by hand (or one whose person has since left the project) has
  // no matching option, so the control opens on the text field rather than
  // silently showing "nobody".
  const known = email && members.some(m => m.email === email);
  const [typing, setTyping] = useState(!!name && !known);

  if (typing || members.length === 0) {
    return (
      <div className="pset-person">
        {/* Editing the NAME keeps whatever account is already against the line.
            "Rowland Glew" reads better on a report than "rowlandglew35", and
            correcting how somebody's name prints should never quietly unassign
            them. Choosing "Someone not in the app" is what clears the account,
            because that is the one case where it means a different person. */}
        <Cell value={name} placeholder="Who runs it"
          onSave={v => onChange(v, email)} />
        {members.length > 0 && (
          <button className="pset-swap" type="button" onClick={() => setTyping(false)}
            title="Pick someone on this project instead">pick</button>
        )}
      </div>
    );
  }

  return (
    <div className="pset-person">
      <select
        className="pset-cell pset-pick"
        value={known ? email : (name ? OTHER : '')}
        onChange={e => {
          const v = e.target.value;
          // A different person, so the account against the line goes with it.
          if (v === OTHER) { onChange(name, ''); setTyping(true); return; }
          if (!v) { onChange('', ''); return; }
          // The name defaults to the email's local part; "rename" below fixes
          // it to how the person is actually called without unassigning them.
          onChange(displayName(v), v);
        }}
      >
        <option value="">— nobody yet —</option>
        {members.map(m => <option key={m.email} value={m.email}>{displayName(m.email)}</option>)}
        <option value={OTHER}>Someone not in the app…</option>
      </select>
      {known && (
        <button className="pset-swap" type="button" onClick={() => setTyping(true)}
          title="Write their name the way it should print, keeping the assignment">rename</button>
      )}
    </div>
  );
}

function LineRow({ line, first, last, state, projectId, members, can }: {
  line: PaceLineRow; first: boolean; last: boolean; projectId: string;
  state: ReturnType<typeof usePaceLines>;
  members: { email: string }[];
  can: Can;
}) {
  const [busy, setBusy] = useState(false);

  /* The line's own workspace — its snag list, its captures, its reports. Made
   * on first use, not on first view, so a line nobody has walked yet does not
   * litter the workspace list. */
  const openWorkspace = async () => {
    if (line.workspaceId) { nav(`/w/${line.workspaceId}/capture`); return; }
    setBusy(true);
    try {
      /* the factory's line of that name, never a second one (lib/lines) */
      const ws = await projectLineWorkspace(projectId, line.id).catch(ignoreLineCancellation);
      if (ws) nav(`/w/${ws}/capture`);
    } finally { setBusy(false); }
  };

  const remove = () => {
    if (!window.confirm(
      `Remove ${line.name} from this project?\n\nIts readings and targets go with it. Anything captured on it — stops, walks, evidence — stays where it is.`
    )) return;
    void state.removeLine(line.id).then(back => { if (back) offerUndo(`Removed ${line.name}`, back); });
  };

  return (
    <tr className="pset-row">
      <td className="pset-order">
        {can.edit && <>
          <button className="pset-move" disabled={first} aria-label={`Move ${line.name} up`}
            onClick={() => void state.moveLine(line.id, -1)}><Icon name="arrowUp" size="1.1em" /></button>
          <button className="pset-move" disabled={last} aria-label={`Move ${line.name} down`}
            onClick={() => void state.moveLine(line.id, 1)}><Icon name="arrowDown" size="1.1em" /></button>
        </>}
      </td>
      <td><span className="pset-key">{line.key}</span></td>
      {/* A client reads the line; the team and the owner work it. */}
      {can.edit ? <>
        <td><Cell value={line.name} placeholder="Line name" wide
          onSave={v => void state.editLine(line.id, { name: v || line.key })} /></td>
        <td><PersonPicker name={line.owner ?? ''} email={line.ownerEmail ?? ''} members={members}
          onChange={(n, e) => void state.editLine(line.id, { owner: n || undefined, ownerEmail: e || undefined })} /></td>
        <td><PersonPicker name={line.sponsor ?? ''} email={line.sponsorEmail ?? ''} members={members}
          onChange={(n, e) => void state.editLine(line.id, { sponsor: n || undefined, sponsorEmail: e || undefined })} /></td>
      </> : <>
        <td>{line.name}</td>
        <td>{line.owner || <span className="sub">nobody yet</span>}</td>
        <td>{line.sponsor || <span className="sub">nobody yet</span>}</td>
      </>}
      <td className="pset-actions">
        {/* The pack is where this line's owner actually works, so it leads. The
            workspace is inside it too, but a direct way in is worth keeping for
            somebody heading straight for the camera. */}
        <button className="btn btn-ghost pset-ws" onClick={() => nav(`/project/${projectId}/line/${line.id}`)}>
          Open pack
        </button>
        {/* THE LINE IN YOUR FACTORY — its own page, its problems and tools,
            every job on it (13 October) */}
        {line.workspaceId && (
          <button className="btn btn-ghost pset-ws" onClick={() => nav(`/lines/${line.workspaceId}`)}>In your factory ›</button>
        )}
        {can.edit && (
          <button className="btn btn-ghost pset-ws" disabled={busy} onClick={() => void openWorkspace()}>
            {/* NAMED FOR WHAT IT OPENS — the line's stopwatch and its filmed
                walk. "Workspace +" was the old container's name (HUNT 29). */}
            {busy ? 'Opening…' : 'Time & film'}
          </button>
        )}
        {can.remove && <button className="pset-x" onClick={remove} aria-label={`Remove ${line.name}`}><Icon name="close" size="0.85em" /></button>}
      </td>
    </tr>
  );
}

/* ADD A LINE — FROM YOUR FACTORY (Rowland, 13 October: "a factory setup
   before the new projects ... assign everything to a production line"). The
   lines the factory has and the project has not are offered first; picking
   one fills its name and short key, both still typed over. "A line not in
   the factory yet" keeps the boxes as they were, and the line is added to
   the factory as it is added here — so a project's line is always one of the
   factory's, never a second of the same name. */
const NEW = '__new__';
function AddLine({ state, recovery }: { state: ReturnType<typeof usePaceLines>; recovery: boolean }) {
  const scope = useClientScope();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [note, setNote] = useState('');
  const [factory, setFactory] = useState<Workspace[]>([]);
  const [pick, setPick] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => void listWorkspaces().then(liveProductionLines).then(ls => { if (live) setFactory(ls); });
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, []);
  const taken = new Set(state.lines.map(l => l.workspaceId).filter(Boolean));
  const firstLine = factory.find(w => taken.has(w.id));
  const available = projectLineCandidates(factory.filter(w => scope.line(w.id)), firstLine);
  const offered = available.filter(w => !taken.has(w.id));
  const choose = (v: string) => {
    setPick(v); setNote('');
    const w = factory.find(x => x.id === v);
    if (w) { setName(w.name); setKey(lineKey(w.name)); } else { setName(''); setKey(''); }
  };

  const add = async () => {
    const k = key.trim();
    if (!k) return;
    const picked = offered.find(x => x.id === pick);
    if (!picked && (recovery || (pick && pick !== NEW))) return;
    if (state.lines.some(l => l.key.toLowerCase() === k.toLowerCase() && (!picked || !l.workspaceId || l.workspaceId === picked.id))) {
      setNote(`This project already has a line ${k}.`);
      return;
    }
    /* a line not in the factory yet goes into it now (lib/lines) */
    const ws = picked ?? await factoryLineFor(name.trim() || `Line ${k}`, 'food-packing', firstLine ? firstLine.clientName ?? '' : scope.client || undefined).catch(ignoreLineCancellation);
    if (!ws) return;
    await state.addLine({ key: k, name: name.trim() || ws.name, owner: owner.trim() || undefined, sponsor: sponsor.trim() || undefined, workspaceId: ws.id });
    setKey(''); setName(''); setOwner(''); setSponsor(''); setNote(''); setPick('');
  };

  return (
    <div className="pset-add">
      <div className="field-label">Add a line</div>
      <label className="proj-field pset-from">
        <span className="field-label">From your factory</span>
        <select className="text-input" value={pick} aria-label="Which line of your factory" onChange={e => choose(e.target.value)}>
          <option value="">{offered.length ? 'Pick a line…' : recovery ? 'No more lines available for this recovery' : factory.length ? 'Every line of your factory is on this project' : 'The factory has no lines yet'}</option>
          {offered.map(w => <option key={w.id} value={w.id}>{w.name}{w.siteName ? ` · ${w.siteName}` : ''}{w.lineType ? ` · ${w.lineType}` : ''}</option>)}
          {!recovery && <option value={NEW}>A line not in the factory yet…</option>}
        </select>
      </label>
      {recovery ? <button className="btn" disabled={!offered.some(w => w.id === pick)} onClick={() => void add()}>Add line</button> : <div className="pset-add-grid">
        <label className="proj-field">
          <span className="field-label">Line</span>
          <input className="text-input" value={key} placeholder="2A" maxLength={12}
            onChange={e => { setKey(e.target.value); setNote(''); }}
            onKeyDown={e => { if (e.key === 'Enter') void add(); }} />
        </label>
        <label className="proj-field">
          <span className="field-label">Name</span>
          <input className="text-input" value={name} placeholder="Line 2A" maxLength={80}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void add(); }} />
        </label>
        <label className="proj-field">
          <span className="field-label">Owner</span>
          <input className="text-input" value={owner} placeholder="Who runs it" maxLength={80}
            onChange={e => setOwner(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void add(); }} />
        </label>
        <label className="proj-field">
          <span className="field-label">Sponsor</span>
          <input className="text-input" value={sponsor} placeholder="Who sponsors it" maxLength={80}
            onChange={e => setSponsor(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void add(); }} />
        </label>
        <button className="btn btn-primary pset-add-btn" disabled={!key.trim()} onClick={() => void add()}>Add line</button>
      </div>}
      {!recovery && (!pick || pick === NEW) && key.trim() && <p className="chip-hint">Not picked from your factory — it is added to the factory as it is added here.</p>}
      {note && <p className="chip-note">{note}</p>}
    </div>
  );
}

/* ONE CHOICE PER PERSON: what they may do and why they are here, picked
   together (lib/access). The role still prints on the report; the access is
   what the app and the database let them do. A line owner is on the team. */
type Access = 'team' | 'client';
const KINDS: { id: string; label: string; role: ProjectRole; access: Access }[] = [
  { id: 'team', label: 'Team — does the work', role: 'member', access: 'team' },
  { id: 'owner', label: 'Line owner — does the work', role: 'owner', access: 'team' },
  { id: 'client', label: 'Client — reads it and takes the reports', role: 'sponsor', access: 'client' },
];

/** What somebody on the project is, in words: "team", "line owner", "client".
 *  A row from before the access levels has none, and is on the team. */
const whatTheyAre = (m: { role: ProjectRole; access?: Access }): string =>
  m.access === 'client' ? 'client'
    : m.role === 'owner' ? 'line owner'
    : m.role === 'member' ? 'team'
    : `${m.role} · team`;

function ProjectPeople({ lead, people, can }: { lead?: string; people: ReturnType<typeof useProjectMembers>; can: Can }) {
  const { members, loaded, myEmail, error, add, remove, setAccess } = people;
  const [text, setText] = useState('');
  const [kind, setKind] = useState(KINDS[0].id);
  const [note, setNote] = useState('');

  // One invite at a time: a double tap sent two (found by the UI audit).
  const [sending, setSending] = useState(false);
  const doAdd = async () => {
    const t = text.trim().toLowerCase();
    if (!t || sending) return;
    if (members.some(m => m.email === t)) { setNote(`${t} is already on this project`); setText(''); return; }
    setSending(true);
    try {
      const k = KINDS.find(x => x.id === kind) ?? KINDS[0];
      const r = await add(t, k.role, k.access);
      setText('');
      // The invite is the add (supabase/OWNER_INVITES.sql): somebody with an
      // account hears nothing new; somebody without can create one now. On a
      // database without that file the front door is still the
      // administrator's, and the screen says so rather than promising.
      setNote(!r.invited
        ? `${t} is on the project. If they have no account yet, inviting them from here needs OWNER_INVITES.sql run in Supabase; until then the administrator invites them.`
        : r.registered ? ''
        : `${t} can sign up now — tell them to open Luna and create an account with that address. This project will be waiting for them.`);
    }
    catch (e) { setNote(e instanceof Error ? e.message : 'Couldn’t add them — are you online?'); }
    finally { setSending(false); }
  };

  if (!supabase) {
    return <p className="sub">Sharing needs the cloud — sign in to invite people to this project.</p>;
  }

  return (
    <>
      <p className="sub" style={{ margin: '4px 0 8px' }}>
        Everyone here sees the project: its lines, the numbers, the next steps and the report.
        {lead && <> <b>{lead}</b> leads it.</>}
      </p>
      {error && <p className="chip-note">{error}</p>}
      <div className="chip-row">
        {members.map(m => (
          <span key={m.email} className={'chip' + (can.people ? ' chip-editable' : '')} title={m.email}>
            <span className="chip-label">
              {m.email === myEmail ? 'You' : displayName(m.email)}
              <span className="pset-role is-access"> · {whatTheyAre(m)}</span>
            </span>
            {/* Inviting, moving between team and client, and removing are the
                owner's (lib/access). The words beside the name say what they
                are; this says the one other thing they could be. */}
            {can.people && (
              <button className="cw-link" style={{ padding: '9px 2px' }}
                onClick={() => {
                  const toClient = m.access !== 'client';
                  void setAccess(m.email, toClient ? 'client' : 'team', toClient ? 'sponsor' : 'member')
                    .catch(() => setNote('Couldn’t change that — are you online?'));
                }}>
                {m.access === 'client' ? 'make team' : 'make client'}
              </button>
            )}
            {can.people && (
              <button className="chip-x" onClick={() => { void remove(m.email).catch(() => setNote('Couldn’t remove them — are you online?')); }}
                aria-label={`Remove ${m.email}`}><Icon name="close" size="0.85em" /></button>
            )}
          </span>
        ))}
        {loaded && members.length === 0 && !error && <span className="sub">Nobody else yet.</span>}
      </div>
      {note && <p className="chip-note">{note}</p>}
      {can.people && <>
        <div className="row-inline" style={{ marginTop: 10 }}>
          <input className="text-input" type="email" value={text} placeholder="Invite by email…" maxLength={120}
            onChange={e => { setText(e.target.value); setNote(''); }}
            onKeyDown={e => { if (e.key === 'Enter') void doAdd(); }} />
          <select className="text-input pset-role-pick" value={kind} aria-label="What they are on this project"
            onChange={e => setKind(e.target.value)}>
            {KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <button className="btn" onClick={() => void doAdd()} disabled={!text.trim() || sending}>{sending ? 'Inviting…' : 'Invite'}</button>
        </div>
        <p className="chip-hint">
          The team and line owners do the work — steps, tests, fixes, findings, photos. What was agreed
          (the dates, the stages, what a test must show) and deleting stay with you. A client reads it and
          takes the reports, and changes nothing. They’ll see this project the next time the app syncs.
        </p>
      </>}
    </>
  );
}

export function ProjectSetupScreen({ projectId }: { projectId: string }) {
  /* ARRIVING FOR ONE PART (?part=pset-lines, from a step of "Getting it
     running"): that card is opened before the cards are drawn, and the page
     goes to it once it is there — not the top of a long form. */
  const part = useRoute().query.get('part');
  if (part) openFold(part);
  const { loading, project } = useProject(projectId);
  const { archive, purge, contents } = useProjects();
  /* DELETE, asked on the job itself: what it would take, counted first. */
  const [deleting, setDeleting] = useState<{ store: string; count: number }[] | null>(null);
  const [gone, setGone] = useState(false);
  /* ?delete=1 — a project's More ▾ lands here with what it would take already counted and the red button asked */
  const askDelete = useRoute().query.get('delete') === '1';
  useEffect(() => { if (askDelete && project) void contents(project.id).then(setDeleting); }, [askDelete, project?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const lines = usePaceLines(projectId);
  /* The numbers on the peers row come from lib/standing.ts, the same call the
     dashboard and the customer report make — a row that said something different
     from the page under it would be the whole problem back again. */
  /* Measures and targets belong to an improvement initiative, not to a handover.
     A commissioning job's rate is agreed once, per pack, and either proved or
     not — asking it for a quarterly target is asking a question the job has no
     answer to. */
  const paced = !!project && (planModel(project) === 'board' || planModel(project) === 'tree');
  // One people list, read by the invite box AND by the owner/sponsor pickers on
  // every line — so the moment somebody is invited they are assignable.
  const people = useProjectMembers(projectId);
  const can = useAccess(projectId);
  // The project's owner does not appear in project_members — they are the owner
  // — but they are very often the one running a line, so they are pickable too.
  const assignable = people.myEmail && !people.members.some(m => m.email === people.myEmail)
    ? [{ email: people.myEmail }, ...people.members]
    : people.members;

  /* Go to the asked-for card once it is drawn — the measures card loads its
     own data, so look again for a moment rather than once. */
  useEffect(() => {
    if (!part || loading || lines.loading) return;
    let tries = 0;
    const id = window.setInterval(() => {
      const el = document.querySelector(`[data-fold="${part}"]`);
      if (el || ++tries > 20) { window.clearInterval(id); el?.scrollIntoView({ block: 'start' }); }
    }, 100);
    return () => window.clearInterval(id);
  }, [part, loading, lines.loading]);
  if (loading || lines.loading) return <div className="wrap pace"><p className="sub">Loading…</p></div>;
  if (!project) {
    return (
      <div className="wrap pace">
        <p className="sub" style={{ marginTop: 24 }}>That project isn’t here any more.</p>
        <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => nav('/room')}>Back to the control room</button>
      </div>
    );
  }

  const commissioning = planModel(project) === 'commissioning';
  const linesSection = (
      <Fold id="pset-lines" title="Lines" need={lines.lines.length === 0}
        says={lines.lines.length === 0 ? 'none yet' : `${lines.lines.length} line${lines.lines.length === 1 ? '' : 's'} · ${lines.lines.filter(l => l.owner).length} with an owner`}>

        {lines.lines.length === 0
          ? <p className="sub">{can.edit ? 'No lines yet — add the first one below.' : 'No lines yet.'}</p>
          : (
            <div className="pset-table-wrap">
              <table className="pset-table">
                <thead>
                  <tr>
                    <th className="pset-order"><span className="sr-only">Order</span></th>
                    <th>Line</th><th>Name</th><th>Owner</th><th>Sponsor</th>
                    <th className="pset-actions">Its work</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.lines.map((l, i) => (
                    <LineRow key={l.id} line={l} state={lines} projectId={project.id} members={assignable} can={can}
                      first={i === 0} last={i === lines.lines.length - 1} />
                  ))}
                </tbody>
              </table>
            </div>
          )}

        {can.edit && <AddLine state={lines} recovery={project.programKey === 'line-recovery'} />}

        {/* Work written before lines had packs of their own — offered for
            placing, once, and gone from the page as soon as it is placed. */}
        {can.edit && <LineTidyPanel projectId={project.id} lines={lines.lines} planModel={planModel(project)} />}
      </Fold>
  );

  return (
    <div className="wrap pace project-setup">
      {/* THE PAGE HEADER (docs/STRUCTURE.md §5.4, B3) */}
      <PageHeader title={commissioning ? 'Project details' : 'Lines & people'}
        says={commissioning
          ? 'What it is called, who leads it, the two dates it is judged on, and who is invited to see it.'
          : 'The lines this project runs, who owns each one, and who is invited to see it.'} />
      <AccessNote can={can} owner={project.lead} />

      {/* FOLDS. Project, lines, measures and people were all open at once —
          2,900px on a phone. Each is a line until it is the one being worked on. */}
      <Fold id="pset-project" title={commissioning ? 'The project' : 'The project'} says={`${project.name} · led by ${project.lead || 'nobody yet'}`}>
        {can.agree ? <ProjectIdentity projectId={projectId} /> : <ProjectIdentityRead project={project} />}
      </Fold>

      {/* WHERE THE MACHINES ARE. A stage-gate job's machines, who supplied
          them and their stage lists live on Install, the first gate — the
          grid they are worked on. Details does not hold them, and said nothing
          about where they were. */}
      {commissioning && installationProjectSurfaceInMenus && (
        <button className="why-door" onClick={() => nav(`/project/${project.id}/install`)}>
          <span className="why-door-t">Machines, who supplied them, and their stage lists</span>
          <span className="why-door-s">They are kept on Install, the first gate, where each one is worked through its stages ›</span>
        </button>
      )}

      {linesSection}
      {commissioning && can.remove && <InstallationHandover project={project} />}

      {/* WHAT THIS BUSINESS MEASURES. Only on a project that runs a plan — a
          commissioning job proves a rate once, per pack, and has no periods to
          set targets across. */}
      {/* The measures and their targets are what the lines were agreed to be
          judged on, so they are the owner's: anyone else reads them, the
          controls shown but switched off (MeasuresSetup has no read-only of
          its own). */}
      {paced && (can.agree
        ? <MeasuresSetup projectId={project.id} lines={lines.lines} fold />
        : <MeasuresRead projectId={project.id} lines={lines.lines} />)}

      <Fold id="pset-people" title="People" start={false}
        says={people.members.length ? peopleSays(people.members) : people.error ? 'not reached — shows once online' : can.people ? 'nobody else yet — invite by email' : 'nobody else yet'}>
        <div className="card">
          <ProjectPeople lead={project.lead} people={people} can={can} />
        </div>
      </Fold>

      {/* PUT IT AWAY, OR DELETE IT. Rowland: "you removed the archive and
          delete system for projects" — archive came here, on the job. And, 9
          October: "I open it up and I can't delete it. It's just there. Give
          me the ability to delete projects fully." Deleting was only inside the
          archive on the All projects page, two doors from the job. It is here
          now, beside Archive: one tap opens what it would take — counted, in
          words — and what stays (the line's walks and snags); a second, red,
          deletes it and everything it owns on every device (db purgeProject).
          Archive stays the quiet first choice: nothing is lost. */}
      {/* Both are the owner's (lib/access) — the database refuses anyone else. */}
      {can.remove && <section className="pace-sec">
        <div className="pace-sec-head">
          <h2 className="pace-sec-title">Archive or delete this project</h2>
          <p className="pace-sec-sub">Archive takes it off Home and the list and loses nothing · Delete takes it and everything in it, for good</p>
        </div>
        <div className="card" style={{ display: 'grid', gap: 10 }}>
          {!deleting ? (
            <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn" onClick={() => {
                if (!confirm(`Archive “${project.name}”?\n\nIt leaves Home and the list and loses nothing. You can restore it whenever you like.`)) return;
                void archive(project.id).then(() => nav('/projects?view=archive'));
              }}>Archive this project</button>
              <button className="btn proj-del" onClick={() => void contents(project.id).then(setDeleting)}>Delete this project…</button>
            </span>
          ) : (
            <div className="proj-del-ask" role="alertdialog" aria-label={`Delete ${project.name}`}>
              <p><b>Delete “{project.name}” for ever?</b></p>
              <p>{deleting.length
                ? <>It goes with everything in it: {deleting.map(c => `${c.count} ${STORE_WORDS[c.store] ?? c.store}`).join(' · ')}.</>
                : <>It is empty — only the project goes.</>}</p>
              <p className="sub">The filmed walks, their videos and the problems stay with their lines. This cannot be undone, on any device.</p>
              <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn proj-del is-go" disabled={gone} onClick={() => void (async () => {
                  setGone(true);
                  await purge(project.id);
                  nav('/room');
                })()}>{gone ? 'Deleting…' : 'Delete for ever'}</button>
                <button className="btn btn-ghost" disabled={gone} onClick={() => setDeleting(null)}>Keep it</button>
              </span>
            </div>
          )}
        </div>
      </section>}
    </div>
  );
}

/** "3 invited — 2 team · 1 client": who is here, by what they may do. */
function peopleSays(members: { access?: Access }[]): string {
  const client = members.filter(m => m.access === 'client').length;
  const team = members.length - client;
  return `${members.length} invited — ${[team && `${team} team`, client && `${client} client${client === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}`;
}

/** The project as agreed, for anyone who is not its owner: the same facts the
 *  owner's form holds, as words — not a form that refuses to save. */
function ProjectIdentityRead({ project }: { project: Project }) {
  const paced = planModel(project) === 'board' || planModel(project) === 'tree';
  const m = methodOf(project);
  const named = project.method && methodByKey(project.method);
  return (
    <section className="card pset-identity">
      <dl className="proj-model-dl pset-read">
        <dt>Project</dt><dd>{project.name}</dd>
        <dt>Lead</dt><dd>{project.lead || 'nobody named yet'}</dd>
        {project.description && <><dt>What it is</dt><dd>{project.description}</dd></>}
        {!paced && <>
          <dt>Handover agreed</dt><dd>{project.plannedAt ? niceDay(project.plannedAt, { year: true }) : 'not agreed yet'}</dd>
          <dt>Now expected</dt><dd>{project.expectedAt ? niceDay(project.expectedAt, { year: true }) : 'not set yet'}</dd>
        </>}
        <dt>How it runs</dt><dd>{named ? `${named.name} · ${named.sections.map(section => section.name).join(' → ')}` : `${m.label} — ${m.blurb}`}</dd>
        {paced && project.pareto && <><dt>Extra tools</dt><dd>Pareto</dd></>}
      </dl>
    </section>
  );
}

/** The measures, read-only: the owner's own panel inside a disabled fieldset,
 *  under the same fold the owner sees. */
function MeasuresRead({ projectId, lines }: { projectId: string; lines: PaceLineRow[] }) {
  const { loading, measures, periods } = useMeasures(projectId);
  if (loading) return null;
  const n = measures.length, k = periods.length;
  return (
    <Fold id="pset-measures" title="What this project measures" start={false}
      says={n === 0 ? 'none set yet' : `${n} measure${n === 1 ? '' : 's'} · ${k} period${k === 1 ? '' : 's'} · set by the owner`}>
      <fieldset className="pset-ro" disabled>
        <MeasuresSetup projectId={projectId} lines={lines} />
      </fieldset>
    </Fold>
  );
}

/** Name, lead and one line of description — the project's own identity, kept
 *  apart from the lines so it is obvious which is which. */
function ProjectIdentity({ projectId }: { projectId: string }) {
  const { project } = useProject(projectId);
  const { rename } = useProjects();
  if (!project) return null;
  const paced = planModel(project) !== 'commissioning';
  return (
    <section className="card pset-identity">
      <div className="pset-identity-grid">
        <label className="proj-field">
          <span className="field-label">Project</span>
          <Cell value={project.name} placeholder="Project name" wide
            onSave={v => void rename(project, { name: v || project.name })} />
        </label>
        <label className="proj-field">
          <span className="field-label">Lead — one person, accountable</span>
          <Cell value={project.lead ?? ''} placeholder="Rowland Glew" wide
            onSave={v => void rename(project, { lead: v || undefined })} />
        </label>
        <label className="proj-field pset-identity-desc">
          <span className="field-label">What it is</span>
          <Cell value={project.description ?? ''} placeholder="Line 2 — new flow wrapper and checkweigher, handed over by Ilapak" wide
            onSave={v => void rename(project, { description: v || undefined })} />
        </label>
        {/* THE TWO DATES, HERE AS WELL. They were only behind "Dates" on the
            Testing screen, which is not where anybody looks to change what a
            project is. Same two fields — both doors write them. */}
        {/* ITS COLOUR, chosen. The all-jobs board draws each job in its own,
            and the app picked it — with no way to change it, two jobs could
            end up the same blue. */}
        <div className="proj-field pset-identity-desc">
          <span className="field-label">Its colour — on the home board and the reports</span>
          <span className="pset-swatches" role="radiogroup" aria-label="Project colour">
            {COLORS.map(c => (
              <button key={c} type="button" role="radio" aria-checked={project.color === c} aria-label={c}
                className={'pset-swatch' + (project.color === c ? ' on' : '')} style={{ background: c }}
                onClick={() => void rename(project, { color: c })} />
            ))}
          </span>
        </div>
        {!paced && (
          <>
            <label className="proj-field">
              <span className="field-label">Handover agreed</span>
              <DateInput className="pset-cell is-wide" value={project.plannedAt ?? ''}
                onCommit={v => void rename(project, { plannedAt: v || undefined })} />
            </label>
            <div className="proj-field">
              <span className="field-label">Now expected</span>
              {/* Later than it was? Asks why — the handover slip a client asks about first. */}
              <DateWhy className="pset-cell is-wide" ariaLabel="Handover now expected" value={project.expectedAt}
                projectId={project.id} storyKey={HANDOVER_KEY} what="Handover"
                onChange={v => rename(project, { expectedAt: v })} />
            </div>
          </>
        )}
      </div>

      {/* THE PLAN MODEL — the same choice offered when the project was started
          (see ProjectsScreen), kept changeable here for a project that turns
          out to need the other one. Two buttons, not two checkboxes: a project
          runs ONE plan, not zero or both, so this is a switch and not a pair of
          independent opt-ins. */}
      {project.method ? <div className="pset-tools">
        <p className="field-label">Project method</p>
        <a href={`#/project/${project.id}/${project.programKey === 'line-recovery' ? 'recovery' : 'method'}`}>{methodByKey(project.method)?.name ?? project.method}</a>
      </div> : <div className="pset-tools">
          <p className="field-label">How this project runs</p>
          <div className="proj-model-grid">
            {setupProjectModels(project).map(m => (
              <button key={m.id} type="button"
                className={'proj-model-opt' + (planModel(project) === m.id ? ' on' : '')}
                onClick={() => {
                  /* ASKED, NOT ASSUMED. One tap reshaped every screen and the
                     customer report, and a lever tree vanished behind the new
                     method with nothing said. It says what the job becomes, and
                     that nothing is deleted — switch back and it is all there. */
                  const now = methodOf(project);
                  if (now.id === m.id) return;
                  if (!window.confirm(
                    `Run ${project.name} as ${m.label} instead of ${now.label}?\n\n`
                    + `${m.label}: ${m.organised}. Every screen and the customer report change to it.\n\n`
                    + `Nothing is deleted. What belongs to ${now.label} is kept out of sight, and comes back if you switch back.`,
                  )) return;
                  /* AND IT CAN BE TAKEN BACK (HUNT 31). Asking first stops the
                     slip of a finger; Undo catches the "no, not that one" that
                     comes a second after OK. It puts back the method it ran
                     before, onto the project as it is by then. Only whoever
                     could switch sees this: the switch is behind can.agree. */
                  const back = switchBack(project);
                  void rename(project, setPlanModel(m.id)).then(() => {
                    offerUndo(`${project.name} now runs as ${m.label}`, async () => {
                      const fresh = await getProject(project.id);
                      if (fresh) await rename(fresh, back);
                    });
                  });
                }}>
                <span className="proj-model-t">{m.label}</span>
                <span className="proj-model-s">{m.blurb}</span>
              </button>
            ))}
          </div>
        </div>}

      {/* AN EXTRA TOOL, NOT PART OF THE MODEL CHOICE. The Pareto sits beside
          whichever plan the project runs — it does not replace either one, so
          it stays a plain opt-in rather than a third slot in the switch above.
          It is drawn from the stops timed on the project's lines in the app
          (lib/paretoFromLog) — no workbook. Offered on 3P and lever tree
          jobs, which are the ones run on a line's losses. */}
      {paced && (
      <div className="pset-tools">
        <p className="field-label">Extra tools</p>
        <label className="pset-tool">
          <input type="checkbox" checked={!!project.pareto}
            onChange={e => void rename(project, { pareto: e.target.checked || undefined })} />
          <span className="pset-tool-m">
            <b>Pareto</b>
            <span className="sub">
              Where the time is actually going, ranked, from the stops timed on each line in the app.
              At the start of a project it says where to aim; four weeks on, the same ranking is
              evidence of whether the category you went after got smaller.
            </span>
          </span>
        </label>
      </div>
      )}
    </section>
  );
}
