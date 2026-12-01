import { shiftComparison, type ShiftWatch } from './projectShiftWatch';
import './lunaProject.css';
import { LunaDashboardKpis } from './LunaDashboardKpis';
import { howTool, openable } from '../project/method/methodTools';
import { methodToolHref } from '../lib/methodPlacement';
import { filesInHand } from './filesInHand';
import { saysOf } from './knows';
import { onDataChange } from '../db';
import { useEffect, useState } from 'react';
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

function ProjectFindings({ id, folder }: { id: string; folder: ToolStudy }) {
  const [retry, setRetry] = useState(0);
  const [watchError, setWatchError] = useState('');
  const data = useMethodReport(id, retry);
  if (data === undefined) return <p role="status">Reading project evidence…</p>;
  if (data instanceof Error) return <button type="button" onClick={() => setRetry(n => n + 1)}>Retry project overview</button>;
  const watch = (folder.facts as LunaFolderFacts).shiftWatch;
  const shifts = data?.paper.studies.filter(s => !s.deletedAt && s.workspaceId && s.facts.recoveryLoss) ?? [];
  const comparison = watch ? shiftComparison(shifts, watch) : undefined;
  const saveWatch = async (shiftWatch?: ShiftWatch) => {
    try { await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, shiftWatch } })); setWatchError(''); }
    catch { setWatchError('Could not save OEE tracking. Try again.'); }
  };
  const selected = (folder.facts as LunaFolderFacts).toolIds ?? [];
  const saveTool = async (key: string, picked: boolean) => {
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
        const phase = data.method.sections.find(s => s.tools.includes(key));
        const match = howTool(key), tool = openable(match);
        return phase && tool && match.how !== 'unknown' ? <a key={key} href={'#' + methodToolHref(tool.to, id, { method: data.method.key, section: phase.name }, false)}>{match.entry.name}</a> : null;
      })}</div>}
      <details><summary>Choose project tools</summary>{data.method.sections.map(phase => {
        const cards = phase.tools.flatMap(key => {
          const match = howTool(key), tool = openable(match);
          if (!tool || match.how === 'unknown') return [];
          return [<label key={key}><input type="checkbox" checked={selected.includes(key)} onChange={e => void saveTool(key, e.target.checked)} />{match.entry.name}</label>];
        });
        return cards.length ? <section key={phase.name}><h3>{phase.name}</h3><div className="luna-project-tools">{cards}</div></section> : null;
      })}</details>
      {shifts.length > 0 && <label>Track shift OEE <select value={watch?.baselineId ?? ''} onChange={e => {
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

export function LunaProjectOverview({ folder }: { folder: ToolStudy }) {
  const { projects } = useProjects();
  const scope = useClientScope();
  const customer = customerKey(customerOfFolder(folder));
  const available = projects.filter(p => scope.ready && scope.project(p.id) &&
    (!customer || (scope.projectClients(p.id).length > 0 && scope.projectClients(p.id).every(c => customerKey(c) === customer))));
  const id = (folder.facts as LunaFolderFacts).faultlineProjectId;
  const access = useAccess(id ?? '');
  const [error, setError] = useState('');
  const [library, setLibrary] = useState<{ id: string; name: string; headline?: string }[]>([]);
  useEffect(() => {
    let generation = 0;
    const load = () => {
      const request = ++generation;
      void filesInHand().then(files => {
        if (request === generation) setLibrary(files.filter(f => (f.facts.projectId ?? f.facts.folderId) === folder.id)
          .map(f => ({ id: f.id, name: f.facts.fileName, headline: saysOf(f) })));
      }).catch(() => { if (request === generation) setLibrary([]); });
    };
    load(); const off = onDataChange(load);
    return () => { generation++; off(); };
  }, [folder.id]);
  const [goal, setGoal] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [saving, setSaving] = useState(false);
  const facts = folder.facts as LunaFolderFacts;
  const saveNote = async () => {
    const text = note.trim();
    if (!text || saving) return;
    const entry = { id: uid(), at: Date.now(), text };
    setSaving(true);
    try {
      await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, visitNotes: [...((cur.facts as LunaFolderFacts).visitNotes ?? []), entry] } }));
      setNote(''); setError('');
    } catch { setError('Could not save the observation. Your text is still here.'); }
    finally { setSaving(false); }
  };
  const archive = async () => {
    try {
      if (id) { if (!access.remove) return; await (facts.projectArchivedAt ? restoreProject(id) : archiveProject(id)); }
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
      if (!mayStart || !line || saving) return;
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
    {facts.dashboardWatches?.map(w => <LunaDashboardKpis key={w.artifactId} projectId={folder.id} watch={w} />)}
    {goal === null ? <section><p>{facts.goal}</p><button type="button" className="linkish" onClick={() => setGoal(facts.goal ?? '')}>{facts.goal ? 'Edit goal' : 'Set project goal'}</button></section>
      : <form onSubmit={e => {
        e.preventDefault();
        void patchStudy(folder.id, cur => ({ facts: { ...cur.facts, goal: goal.trim() } })).then(() => setGoal(null)).catch(() => setError('Could not save the goal.'));
      }}><label>Project goal<textarea value={goal} maxLength={800} onChange={e => setGoal(e.target.value)} /></label>
        <button type="submit">Save goal</button><button type="button" onClick={() => setGoal(null)}>Cancel</button></form>}
    {id && available.some(p => p.id === id) && <ProjectFindings id={id} folder={folder} />}
    {!id && mayStart && !facts.projectArchivedAt && <details><summary>Add a method</summary>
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
      <form onSubmit={e => { e.preventDefault(); void saveNote(); }}><label>What did you observe?
        <textarea maxLength={3000} value={note} onChange={e => setNote(e.target.value)} /></label>
        <button type="submit" disabled={saving || !note.trim()}>Save observation</button></form>
    </details>
    {(!id || access.remove) && <details open={window.location.hash.includes('projectView=manage') || undefined}><summary>Manage project</summary>
      {confirmArchive ? <section aria-label="Confirm project change"><p>{facts.projectArchivedAt ? 'Restore' : 'Archive'} {folder.name} in Luna?</p>
        <button type="button" onClick={() => void archive()}>Confirm</button>
        <button type="button" onClick={() => setConfirmArchive(false)}>Cancel</button></section>
        : <button type="button" onClick={() => setConfirmArchive(true)}>{facts.projectArchivedAt ? 'Restore project' : 'Archive project'}</button>}
    </details>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
