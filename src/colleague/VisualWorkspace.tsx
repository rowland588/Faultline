import { savedFilmPreview } from './lessonFilmPlayer';
import { KpiTracker } from './RoomShowcaseMedia';
import { savedTrackerData,trackerHtml,type TrackerReadings,type Kpi } from './roomShowcase';
import { useEffect, useRef, useState } from 'react';
import type { ColleagueTurn } from './conversation';
import { dashboardDownload, illustratedHtml, type HtmlArtifact } from './htmlArtifacts';
import type { CapCtx } from '../capabilities/types';
import { onDataChange } from '../db';
import { dashboardTimes, refreshDashboard } from './dashboardTracking';
import type { DashboardView } from './dashboardView';
import { deliverBlob } from '../lib/savePdf';
import { paneSrc, WORK_PANE } from '../lib/pane';
import { ReplyCharts, ReportDocument } from './AiOutputs';
import { textDocument } from '../lib/data/outputs';
import { visualsOf, type VisualOutputs } from './visualWork';

export function ArtifactPreview({ artifact, cid, context, visible }: { artifact: HtmlArtifact; cid: string; context: () => CapCtx; visible: boolean }) {
  const storedTracker=artifact.id.startsWith('demo-') && artifact.reportId.endsWith('-tracker') ? savedTrackerData(artifact.html) : undefined;
  const [trackerEdits,setTrackerEdits]=useState<{id:string;metric:Kpi;readings:TrackerReadings}>();
  const tracker=storedTracker && (trackerEdits?.id===artifact.id?trackerEdits:storedTracker);
  const [status, setStatus] = useState('');
  const [latest, setLatest] = useState<Pick<HtmlArtifact, 'id' | 'checkedAt' | 'recalculatedAt'>>();
  const [pending, setPending] = useState<DashboardView | null | undefined>(undefined);
  const refresh = useRef<() => void>();
  const live = artifact.tracking === 'live';
  const canRegen = !!artifact.recipe;
  useEffect(() => {
    if (!canRegen || !visible) return;
    let closed = false, running = false, again = false;
    let manualPending = false;
    let timer: number | undefined;
    const queue = () => {
      if (!live || closed || document.hidden) return;
      if (running) { again = true; return; }
      if (timer === undefined) timer = window.setTimeout(() => { timer = undefined; void check(); }, 1000);
    };
    const check = async (force = false) => {
      if (closed || running || document.hidden) return;
      running = true;
      try {
        const updated = await refreshDashboard(context(), cid, artifact.id, false, force);
        if (!closed) { setLatest({ id: updated.id, checkedAt: updated.checkedAt, recalculatedAt: updated.recalculatedAt }); setStatus(''); }
      } catch (e) {
        if (!closed) setStatus('Showing the last saved data. ' + (e instanceof Error ? e.message : 'Source unavailable.'));
      } finally {
        // This effect runs one refresh at a time. A source change during a read schedules one more check.
        running = false; // eslint-disable-line require-atomic-updates
        if (manualPending && !closed) {
          manualPending = false;
          again = false;
          void check(true);
        } else if (again) { again = false; queue(); }
      }
    };
    refresh.current = () => {
      setStatus(live ? 'Checking source data…' : 'Updating figures…');
      if (running) manualPending = true;
      else void check(true);
    };
    setStatus(live ? 'Checking source data…' : 'Updating figures…');
    void check();
    if (!live) return () => { refresh.current = undefined; closed = true; };
    const unsub = onDataChange(queue);
    const interval = window.setInterval(queue, 60000);
    window.addEventListener('focus', queue);
    document.addEventListener('visibilitychange', queue);
    return () => { refresh.current = undefined; closed = true; unsub(); window.clearInterval(interval); window.clearTimeout(timer); window.removeEventListener('focus', queue); document.removeEventListener('visibilitychange', queue); };
  }, [artifact.id, artifact.tracking, canRegen, live, cid, context, visible]);

  const [preview, setPreview] = useState<{url:string; html:string; playable:boolean}>();
  const {html, reportId, reportVersion, format} = artifact;
  const hasRecipe = !!artifact.recipe;
  useEffect(() => { setPending(undefined); }, [artifact.updatedAt]);
  const view = pending === undefined ? artifact.recipe?.view : pending ?? undefined;
  const choices = artifact.recipe?.choices;
  const applyView = (patch: Partial<DashboardView>) => {
    const current = view ?? {};
    const next: DashboardView = { ...current, ...patch };
    if (!next.period) delete next.period;
    if (!next.line) delete next.line;
    const chosen = next.period || next.line ? next : null;
    setPending(chosen);
    setStatus('Updating figures…');
    void refreshDashboard(context(), cid, artifact.id, false, true, chosen).catch(e => {
      setPending(undefined);
      setStatus(e instanceof Error ? e.message : 'The dashboard could not be filtered.');
    });
  };
  const periodOptions = choices?.periods ?? [];
  const lineOptions = choices?.lines ?? [];
  const periods = view?.period && !periodOptions.some(period => period.value === view.period) ? [...periodOptions, { value: view.period, label: view.period }] : periodOptions;
  const lines = view?.line && !lineOptions.includes(view.line) ? [...lineOptions, view.line] : lineOptions;
  useEffect(() => {
    // Keep the same iframe and scroll position when focus returns to the app.
    let closed = false, url = '';
    void (async () => {
      const film = !hasRecipe && await savedFilmPreview(html, format);
      const contents = film || (hasRecipe ? html : await illustratedHtml(html, cid, reportId, reportVersion));
      if (closed) return;
      url = URL.createObjectURL(new Blob([contents], { type: 'text/html;charset=utf-8' }));
      setPreview({url, html:contents, playable: !!film});
    })();
    return () => { closed = true; if (url) URL.revokeObjectURL(url); };
  }, [html, reportId, reportVersion, cid, hasRecipe, format]);
  const times = dashboardTimes(latest?.id === artifact.id ? {
    checkedAt: Math.max(artifact.checkedAt ?? 0, latest.checkedAt ?? 0),
    recalculatedAt: Math.max(artifact.recalculatedAt ?? 0, latest.recalculatedAt ?? 0),
  } : artifact, live);
  const detail = [status, times].filter(Boolean).join(' · ');
  return <div className="luna-art-preview">
    <div className="luna-art-tools" onPointerDown={event => {
      // Returning focus from the scrolled iframe can move the toolbar before mouseup.
      if (event.pointerType === 'mouse' && event.target instanceof HTMLButtonElement) event.preventDefault();
    }}><span role="status">{live ? 'Live · ' + (detail || 'Checking source data…') : canRegen ? 'Figures from the latest data' + (detail ? ' · ' + detail : '') : 'Saved in Artifacts'}</span>{canRegen && (periods.length > 0 || lines.length > 0) && <span className="luna-art-filters">{periods.length > 0 && <label><span>Period</span><select value={view?.period ?? ''} onChange={event => applyView({ period: event.target.value || undefined })}><option value="">All periods</option>{periods.map(period => <option key={period.value} value={period.value}>{period.label}</option>)}</select></label>}{lines.length > 0 && <label><span>Line</span><select value={view?.line ?? ''} onChange={event => applyView({ line: event.target.value || undefined })}><option value="">All lines</option>{lines.map(line => <option key={line} value={line}>{line}</option>)}</select></label>}</span>}{canRegen && <button type="button" className="linkish" onClick={() => refresh.current?.()}>Refresh now</button>}<button className="linkish" type="button" onClick={() => void deliverBlob(tracker ? new Blob([trackerHtml(tracker.metric,false,tracker.readings)],{type:'text/html'}) : dashboardDownload(preview ? {...artifact,html:preview.html} : artifact, cid), artifact.title.replace(/[\\/:*?"<>|]/g, ' ') + '.html', { keep: false })}>{live ? 'Download live HTML' : 'Download HTML'}</button></div>
    {tracker ? <KpiTracker metric={tracker.metric} readings={tracker.readings} onEdit={(metric,readings)=>setTrackerEdits({id:artifact.id,metric,readings})}/> : preview && <iframe key={preview.playable ? 'film' : 'document'} title={artifact.title} sandbox={preview.playable ? 'allow-scripts' : 'allow-same-origin'} src={preview.url} data-artifact-preview={artifact.id} />}
  </div>;
}

export function VisualWorkspace({ turn, request, outs, conversationId, onDashboard, onBriefing }: {
  turn: ColleagueTurn; request: string; outs: VisualOutputs; conversationId?: string; onDashboard: (document: boolean) => void; onBriefing: () => void;
}) {
  const visual = visualsOf(turn, request, outs);
  const documentOnly = !visual.charts.length && !visual.forms.length && visual.reports.length === 1 && textDocument(visual.reports[0]);
  const [index, setIndex] = useState(0);
  const groups = [
    ...(visual.charts.length ? [{ title: 'Graphs', body: <ReplyCharts request={request} steps={turn.used ?? []} results={outs.results} charts={outs.charts} /> }] : []),
    ...visual.reports.map(report => ({ title: report.title, body: <ReportDocument report={report} results={outs.results} charts={outs.charts} conversationId={conversationId} /> })),
    ...visual.forms.map(ref => ({ title: ref.label, body: <iframe className="ai-work-f" name={WORK_PANE} src={paneSrc(ref.href)} title={ref.label} /> })),
  ];
  const active = Math.min(index, groups.length - 1);
  return <div className="luna-visual-work">
    {groups.length > 1 && <nav className="lm-graph-nav" aria-label="Choose a visual">{groups.map((g,i) => <button type="button" key={i} aria-pressed={active === i} onClick={() => setIndex(i)}>{g.title}</button>)}</nav>}
    {groups[active]?.body ?? <p>These visuals are no longer available.</p>}
    {visual.charts.length > 0 && <button type="button" className="btn" onClick={onBriefing}>Present graphs</button>}
    {(visual.charts.length > 0 || visual.reports.length > 0) && <button type="button" className="btn" onClick={() => onDashboard(documentOnly)}>{documentOnly ? 'Save HTML' : 'Make HTML dashboard'}</button>}
  </div>;
}
