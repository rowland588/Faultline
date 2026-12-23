import { shiftComparison, type ShiftWatch } from './projectShiftWatch';
import './lunaProject.css';
import { LunaDashboardKpis } from './LunaDashboardKpis';
import { howTool, openable, openAt } from '../project/method/methodTools';
import { methodToolHref } from '../lib/methodPlacement';
import { useFilesInHand } from './useFilesInHand';
import { saysOf } from './knows';
import { useMemo, useState } from 'react';
import { useSession } from '../cloud/session';
import { useAccess, useCanStartProjects } from '../cloud/access';
import { useFactoryLines } from '../lib/useFactoryLines';
import { METHODS, type MethodKey } from '../lib/methods';
import { modelOfMethod } from '../lib/newProject';
import { archiveProject, restoreProject, createProject } from '../db';
import { uid } from '../lib/ids';
import { patchStudy } from '../db';
import { useProjects } from '../lib/useProjects';
import { useClientScope } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import type { ToolStudy } from '../lib/study';
import { useMethodReport } from '../project/method/reportData';
import { customerOfFolder, type LunaFolderFacts } from './lunaFolder';

function ProjectFindings({ id, folder, editable, openTool }: { id: string; folder: ToolStudy; editable: boolean; openTool: (href: string) => void }) {
  const [retry, setRetry] = useState(0);
  const [watchError, setWatchError] = useState('');
  const data = useMethodReport(id, retry);
  if (data === undefined) return <p role="status">Reading project evidence…</p>;
  if (data instanceof Error) return <button type="button" onClick={() => setRetry(n => n + 1)}>Retry project overview</button>;
  const watch = (folder.facts as LunaFolderFacts).shiftWatch;
  const shifts = data?.paper.studies.filter(s => !s.deletedAt && s.workspaceId && s.facts.recoveryLoss) ?? [];
  const comparison = watch ? shiftComparison(shifts, watch) : undefined;
  const saveWatch = async (shiftWatch?: ShiftWatch) => {
    if (!editable) return;
    try { await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, shiftWatch } })); setWatchError(''); }
    catch { setWatchError('Could not save OEE tracking. Try again.'); }
  };
  const selected = (folder.facts as LunaFolderFacts).toolIds ?? [];
  const saveTool = async (key: string, picked: boolean) => {
    if (!editable) return;
    try {
      await patchStudy(folder.id, cur => {
        const ids = new Set((cur.facts as LunaFolderFacts).toolIds ?? []);
        if (picked) ids.add(key); else ids.delete(key);
        return { facts: { ...cur.facts, toolIds: [...ids] } };
      });
      setWatchError('');
    } catch { setWatchError('Could not save the tool set. Try again.'); }
  };
  const href = '#/project/' + encodeURIComponent(id);
  return <section aria-label="Project dashboard">
    <a href={href}>{data?.projectName ?? 'Open project tools'}</a>
    {data && <>
      <p>{data.report.dash.says}</p>
      {selected.length > 0 && <div className="luna-project-tools" aria-label="Selected tools">{selected.map(key => {
        const phases = data.method.sections.filter(s => s.tools.includes(key));
        const match = howTool(key), tool = openable(match);
        if (!tool || match.how === 'unknown') return null;
        const own = openAt(match) ?? tool.to;
        if (!phases.length) return <button className="luna-tool-card" key={key} type="button" onClick={() => openTool(methodToolHref(own, id))}>{match.entry.name}</button>;
        const launch = (section: string) => openTool(methodToolHref(tool.to, id, { method: data.method.key, section }, false));
        if (phases.length === 1) return <button className="luna-tool-card" key={key} type="button" onClick={() => launch(phases[0].name)}>{match.entry.name}</button>;
        return <details key={key} className="luna-tool-phases"><summary className="luna-tool-card">{match.entry.name}</summary>
          <div aria-label={match.entry.name + ' project phases'}>{phases.map(phase =>
            <button key={phase.name} type="button" className="luna-tool-card" onClick={() => launch(phase.name)}>{phase.name}</button>)}</div>
        </details>;
      })}</div>}
      {editable && <details><summary>Choose project tools</summary>{data.method.sections.map(phase => {
        const cards = phase.tools.flatMap(key => {
          const match = howTool(key), tool = openable(match);
          if (!tool || match.how === 'unknown') return [];
          return [<label key={key}><input type="checkbox" checked={selected.includes(key)} onChange={e => void saveTool(key, e.target.checked)} />{match.entry.name}</label>];
        });
        return cards.length ? <section key={phase.name}><h3>{phase.name}</h3><div className="luna-project-tools">{cards}</div></section> : null;
      })}</details>}
      {editable && shifts.length > 0 && <label>Track shift OEE <select value={watch?.baselineId ?? ''} onChange={e => {
        const run = shifts.find(s => s.id === e.target.value);
        void saveWatch(run?.workspaceId ? { baselineId: run.id, lineId: run.workspaceId } : undefined);
      }}><option value="">Choose baseline shift</option>{shifts.map(s => <option key={s.id} value={s.id}>{s.facts.recoveryLoss?.fileName}</option>)}</select></label>}
      {comparison && <p>Baseline {comparison.baseline.value.toFixed(2)}% ({comparison.baseline.source}) · Latest saved shift {comparison.latest.value.toFixed(2)}% ({comparison.latest.source})</p>}
      {watchError && <p role="alert">{watchError}</p>}
      {watch && !comparison && <p>The baseline shift is unavailable.</p>}
      {data.report.dash.findings.length ? <ul>{data.report.dash.findings.map(f =>
        <li key={f.id}><a href={'#' + f.href}>{f.title}</a><p>{f.says}</p></li>)}</ul> : <p>Project tool findings appear here when recorded.</p>}
      <a href={href + '/method-report'}>Open customer report</a>
    </>}
  </section>;
}

function ProjectInstructions({ folder, editable }: { folder: ToolStudy; editable: boolean }) {
  const saved = (folder.facts as LunaFolderFacts).instructions ?? '';
  const [edit, setEdit] = useState<{ original: string; text: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const save = async () => {
    if (!edit || !editable || busy) return;
    setBusy(true);
    setError('');
    const instructions = edit.text.trim();
    try {
      let applied = false;
      await patchStudy(folder.id, current => {
        const facts = current.facts as LunaFolderFacts;
        if (!facts.lunaFolder || facts.projectArchivedAt || current.ownerId !== folder.ownerId ||
          customerOfFolder(current) !== customerOfFolder(folder) || (facts.instructions ?? '') !== edit.original) {
          throw Error('Project changed');
        }
        applied = true;
        return { facts: { ...current.facts, instructions } };
      });
      if (!applied) throw Error('Project unavailable');
      setEdit(undefined);
      setNotice('Instructions saved');
    } catch {
      setError('Instructions were not saved. Your draft is here. Check the latest project before trying again.');
    } finally {
      setBusy(false);
    }
  };
  return <details className="project-instructions">
    <summary>Project instructions</summary>
    <p>Tell Luna how to work with you in these chats. Anyone with project access may read this. The overview PDF leaves it out.</p>
    {edit && editable ? <form onSubmit={e => { e.preventDefault(); void save(); }}>
      <label>Instructions for Luna<textarea maxLength={1000} rows={4} disabled={busy} value={edit.text}
        placeholder="Challenge the rollout assumptions. Separate proposals from agreed decisions."
        onChange={e => setEdit({ ...edit, text: e.target.value })} /></label>
      <button type="submit" disabled={busy || edit.text.trim() === edit.original}>Save instructions</button>
      <button type="button" disabled={busy} onClick={() => { setEdit(undefined); setError(''); }}>Cancel</button>
      {error && <p role="alert">{error}</p>}
    </form> : <>
      {saved && <p className="project-instructions-text">{saved}</p>}
      {editable && <button type="button" onClick={() => { setNotice(''); setEdit({ original: saved, text: saved }); }}>
        {saved ? 'Edit instructions' : 'Add instructions'}
      </button>}
      {notice && <span role="status">{notice}</span>}
    </>}
  </details>;
}

export function LunaProjectOverview({ folder, openTool }: { folder: ToolStudy; openTool: (href: string) => void }) {
  const { projects } = useProjects();
  const { session } = useSession();
  const [exporting, setExporting] = useState(false);
  const scope = useClientScope();
  const customer = customerKey(customerOfFolder(folder));
  const available = projects.filter(p => scope.ready && scope.project(p.id) &&
    (!customer || (scope.projectClients(p.id).length > 0 && scope.projectClients(p.id).every(c => customerKey(c) === customer))));
  const id = (folder.facts as LunaFolderFacts).faultlineProjectId;
  const access = useAccess(id ?? folder.id, folder.ownerId);
  const [error, setError] = useState('');
  const files = useFilesInHand();
  const library = useMemo(() => (files ?? []).filter(f => (f.facts.projectId ?? f.facts.folderId) === folder.id)
    .map(f => ({ id: f.id, name: f.facts.fileName, headline: saysOf(f) })), [files, folder.id]);
  const [goal, setGoal] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [saving, setSaving] = useState(false);
  const facts = folder.facts as LunaFolderFacts;
  const editable = access.edit && !facts.projectArchivedAt;
  const saveNote = async () => {
    const text = note.trim();
    if (!editable || !text || saving) return;
    const entry = { id: uid(), at: Date.now(), text };
    setSaving(true);
    try {
      await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, visitNotes: [...((cur.facts as LunaFolderFacts).visitNotes ?? []), entry] } }));
      setNote(''); setError('');
    } catch { setError('Could not save the observation. Your text is still here.'); }
    finally { setSaving(false); }
  };
  const archive = async () => {
    if (!access.remove) return;
    try {
      if (id) { await (facts.projectArchivedAt ? restoreProject(id) : archiveProject(id)); }
      else await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, projectArchivedAt: facts.projectArchivedAt ? undefined : Date.now() } }));
      setConfirmArchive(false); setError('');
    } catch { setError('Could not update the project. Try again.'); }
  };
  const factory = useFactoryLines();
  const mayStart = useCanStartProjects();
  const [method, setMethod] = useState<MethodKey | 'line-recovery'>('line-recovery');
  const [line, setLine] = useState('');
  const beginMethod = async () => {
    setError('');
    try {
      if (!editable || !access.agree || !mayStart || !line || saving) return;
      setSaving(true);
      const key = method === 'line-recovery' ? 'dmaic' : method;
      await createProject(folder.name, '#167a82', undefined, undefined, modelOfMethod(key), key,
        method === 'line-recovery' ? 'line-recovery' : undefined, { engagementId: folder.id, lineIds: [line] });
    } catch { setError('Could not start the method. Check the selected line and try again.'); }
    finally { setSaving(false); }
  };
  if (!scope.ready) return <p role="status">Opening project…</p>;
  if (customer && (scope.archived.some(c => customerKey(c.name) === customer) || (scope.filtering && customerKey(scope.client) !== customer))) {
    return <p>This project belongs to {customerOfFolder(folder)}. Open it from Projects to switch customer.</p>;
  }
  return <section className="ai-drawer-sec">
    {!facts.projectArchivedAt && <button type="button" disabled={exporting} onClick={async () => {
      setExporting(true); setError('');
      try {
        const { saveProjectOverview } = await import('./projectOverviewPaper');
        await saveProjectOverview(folder.id, { now: Date.now(), userId: session?.user.id, email: session?.user.email });
      } catch { setError('Could not prepare the project overview. Try again.'); }
      finally { setExporting(false); }
    }}>{exporting ? 'Preparing PDF…' : 'Download overview'}</button>}
    {facts.dashboardWatches?.map(w => <LunaDashboardKpis key={w.artifactId} projectId={folder.id} watch={w} />)}
    {goal === null || !editable ? <section><p>{facts.goal}</p>{editable && <button type="button" className="linkish" onClick={() => setGoal(facts.goal ?? '')}>{facts.goal ? 'Edit goal' : 'Set project goal'}</button>}</section>
      : <form onSubmit={e => {
        e.preventDefault();
        if (!editable) return;
        void patchStudy(folder.id, cur => ({ facts: { ...cur.facts, goal: goal.trim() } })).then(() => setGoal(null)).catch(() => setError('Could not save the goal.'));
      }}><label>Project goal<textarea value={goal} maxLength={800} onChange={e => setGoal(e.target.value)} /></label>
        <button type="submit">Save goal</button><button type="button" onClick={() => setGoal(null)}>Cancel</button></form>}
    {session?.user.id && (!folder.ownerId || folder.ownerId === session.user.id) && !facts.projectArchivedAt &&
      <ProjectInstructions folder={folder} editable={editable} />}
    {id && available.some(p => p.id === id) && <ProjectFindings id={id} folder={folder} editable={editable} openTool={openTool} />}
    {!id && mayStart && access.agree && editable && <details><summary>Add a method</summary>
      <label>Method <select value={method} onChange={e => setMethod(e.target.value as typeof method)}>
        <option value="line-recovery">Line Recovery · DMAIC</option>{METHODS.map(m => <option key={m.key} value={m.key}>{m.name}</option>)}
      </select></label>
      <label>Production line <select value={line} onChange={e => setLine(e.target.value)}>
        <option value="">Choose a line</option>{factory.filter(l => scope.line(l.id) && (!customer || customerKey(l.clientName ?? '') === customer)).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select></label>
      <button type="button" disabled={!line || saving} onClick={() => void beginMethod()}>Start method</button>
    </details>}
    {!!library.length && <details><summary>What the files show</summary>{library.map(f =>
      <p key={f.id}><strong>{f.name}</strong>{f.headline && <> · {f.headline}</>}</p>)}</details>}
    <details><summary>Visit observations</summary>
      {(facts.visitNotes ?? []).map(n => <p key={n.id}><time>{new Date(n.at).toLocaleDateString()}</time> · {n.text}</p>)}
      {editable && <form onSubmit={e => { e.preventDefault(); void saveNote(); }}><label>What did you observe?
        <textarea maxLength={3000} value={note} onChange={e => setNote(e.target.value)} /></label>
        <button type="submit" disabled={saving || !note.trim()}>Save observation</button></form>}
    </details>
    {access.remove && <details open={window.location.hash.includes('projectView=manage') || undefined}><summary>Manage project</summary>
      {confirmArchive ? <section aria-label="Confirm project change"><p>{facts.projectArchivedAt ? 'Restore' : 'Archive'} {folder.name} in Luna?</p>
        <button type="button" onClick={() => void archive()}>Confirm</button>
        <button type="button" onClick={() => setConfirmArchive(false)}>Cancel</button></section>
        : <button type="button" onClick={() => setConfirmArchive(true)}>{facts.projectArchivedAt ? 'Restore project' : 'Archive project'}</button>}
    </details>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
