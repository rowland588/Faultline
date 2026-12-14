import { reviewCoverage } from './consultantReview';
import { ConsultantRoom } from './ConsultantRoom';
import { bindStudyPlot } from './speedPlots';
import { PdfReadyHost } from '../ui/PdfReady';
import { readObservationSheet, studyReference } from './observationSheet';
import type { DashboardColumnFilter } from './dashboardColumnFilter';
import { DashboardTargets } from './DashboardTargets';
import { DashboardFileUpdate } from './DashboardFileUpdate';
import { savedFilmPreview } from './lessonFilmPlayer';
import { KpiTracker } from './RoomShowcaseMedia';
import { savedTrackerData,trackerHtml,type TrackerReadings,type Kpi } from './roomShowcase';
import { useEffect, useRef, useState } from 'react';
import type { ColleagueTurn } from './conversation';
import { dashboardDownload, illustratedHtml, type HtmlArtifact } from './htmlArtifacts';
import type { CapCtx } from '../capabilities/types';
import { onDataChange } from '../db';
import { saveReviewEdition, editDashboardDesign, dashboardTimes, exploreDashboard, pinDashboardView, refreshDashboard, resetDashboardView } from './dashboardTracking';
import { customRange, explorationOn, kpiLabel, presetRange, RANGE_PRESETS, toggleKpi, type DashboardView, type DashboardViewState, type RangePreset } from './dashboardView';
import { deliverBlob } from '../lib/savePdf';
import { downloadBoardDocx } from './photoDocs/docx';
import { paneSrc, WORK_PANE } from '../lib/pane';
import { ReplyCharts, ReportDocument } from './AiOutputs';
import { textDocument } from '../lib/data/outputs';
import { visualsOf, type VisualOutputs } from './visualWork';

function ColumnFilter({rule,apply,title}:{rule:DashboardColumnFilter;title?:string;apply:(rule:DashboardColumnFilter)=>Promise<void>}) {
  const [kind,setKind]=useState(rule.range?'range':'exact');
  const [busy,setBusy]=useState(false);
  return <form className="luna-kpi-target-form" onSubmit={async e=>{
    e.preventDefault();const values=new FormData(e.currentTarget);
    const value=String(values.get('value') ?? '').trim();
    const changed:DashboardColumnFilter=kind==='range' ? {field:rule.field,resultId:rule.resultId,range:[Number(values.get('min')),Number(values.get('max'))]} : {field:rule.field,resultId:rule.resultId,value};
    setBusy(true);try {await apply(changed);} finally {setBusy(false);}
  }}>
    <label>{title ? title+' · '+rule.field : rule.field}<select value={kind} onChange={e=>setKind(e.target.value)}><option value="exact">Exact value</option><option value="range">Numeric range</option></select></label>
    {kind==='exact' ? <input name="value" aria-label={rule.field+' value'} defaultValue={rule.value} placeholder="All values" /> : <>
      <input name="min" aria-label={rule.field+' minimum'} type="number" step="any" required defaultValue={rule.range?.[0]} />
      <input name="max" aria-label={rule.field+' maximum'} type="number" step="any" required defaultValue={rule.range?.[1]} /></>}
    <button className="btn btn-sm" disabled={busy}>Apply filter</button>
  </form>;
}

function StudyDownload({artifact}:{artifact:HtmlArtifact}) {
  const [link,setLink] = useState<{html:string;url?:string;error?:string}>();
  const [attempt,retry] = useState(0);
  useEffect(() => {
    const html = artifact.html;
    const sheet = readObservationSheet(html);
    if (!sheet) return;
    let closed = false;
    let url = '';
    void import('./studyWorkbook').then(module => module.studyWorkbook(sheet)).then(blob => {
      if (closed) return;
      url = URL.createObjectURL(blob);
      setLink({html,url});
    }).catch(error => {
      if (!closed) setLink({html,error:error instanceof Error ? error.message : 'Could not make the workbook.'});
    });
    return () => { closed = true; if (url) URL.revokeObjectURL(url); };
  },[artifact.html,attempt]);
  if (link?.html !== artifact.html) return <span role="status">Preparing plots…</span>;
  if (link.error) return <span role="alert">{link.error} <button type="button" className="linkish" onClick={()=>{setLink(undefined);retry(n=>n+1);}}>Try again</button></span>;
  return <a className="linkish" href={link.url} download={artifact.title.replace(/[\\/:*?"<>|]/g,' ') + '.xlsx'}>Download plotting workbook</a>;
}

export function ArtifactPreview({ artifact, cid, context, visible, onMeasure, onTalk, talking, updating, onAddSource }: { artifact: HtmlArtifact; cid: string; context: () => CapCtx; visible: boolean; onMeasure?: (result?: string, measure?: number) => void; onTalk?: () => void; talking?: boolean; updating?: boolean; onAddSource?: () => void }) {
  const storedTracker=artifact.id.startsWith('demo-') && artifact.reportId.endsWith('-tracker') ? savedTrackerData(artifact.html) : undefined;
  const [trackerEdits,setTrackerEdits]=useState<{id:string;metric:Kpi;readings:TrackerReadings}>();
  const tracker=storedTracker && (trackerEdits?.id===artifact.id?trackerEdits:storedTracker);
  const [status, setStatus] = useState('');
  const [sourceUnavailable, setSourceUnavailable] = useState(false);
  const [latest, setLatest] = useState<Pick<HtmlArtifact, 'id' | 'checkedAt' | 'recalculatedAt'>>();
  const [pending, setPending] = useState<DashboardView | null | undefined>(undefined);
  const activeTopic = useRef<{artifact:string;key:string}>();
  useEffect(()=>{
    const select=(event:Event)=>{
      const detail=(event as CustomEvent<{artifact:string;key:string}>).detail;
      if(detail?.artifact===artifact.id) activeTopic.current=detail;
    };
    window.addEventListener('luna-board-view',select);
    return ()=>window.removeEventListener('luna-board-view',select);
  },[artifact.id]);
  const refresh = useRef<() => void>();
  const exploreAt = useRef({ html: artifact.viewHtml, at: artifact.recalculatedAt });
  exploreAt.current = { html: artifact.viewHtml, at: artifact.recalculatedAt };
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
    let seenRecalc = exploreAt.current.html ? exploreAt.current.at : undefined;
    const check = async (force = false) => {
      if (closed || running || document.hidden) return;
      running = true;
      try {
        const updated = await refreshDashboard(context(), cid, artifact.id, false, force);
        if (!closed) { setSourceUnavailable(false); setLatest({ id: updated.id, checkedAt: updated.checkedAt, recalculatedAt: updated.recalculatedAt }); setStatus(''); }
        if (!closed && explorationOn(updated.viewState) && (updated.recalculatedAt !== seenRecalc || !updated.viewHtml)) {
          seenRecalc = updated.recalculatedAt;
          try { await exploreDashboard(context(), cid, artifact.id); }
          catch (e) { if (!closed && !(e instanceof Error && /changed during this check/.test(e.message))) setStatus(e instanceof Error ? e.message : 'The dashboard could not be filtered.'); }
        }
      } catch (e) {
        if (!closed) {
          setSourceUnavailable(true);
          setStatus(e instanceof Error ? e.message : 'Source unavailable.');
        }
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
  const [draftFrom, setDraftFrom] = useState<string | undefined>(undefined);
  const [draftTo, setDraftTo] = useState<string | undefined>(undefined);
  const {html, reportId, reportVersion, format} = artifact;
  const hasRecipe = !!artifact.recipe;
  const shown = explorationOn(artifact.viewState) && artifact.viewHtml ? artifact.viewHtml : html;
  useEffect(() => { setPending(undefined); }, [artifact.updatedAt]);
  useEffect(() => { setDraftFrom(undefined); setDraftTo(undefined); }, [artifact.id]);
  const view = pending === undefined ? artifact.recipe?.view : pending ?? undefined;
  const choices = artifact.recipe?.choices;
  const fail = (e: unknown) => setStatus(e instanceof Error ? e.message : 'The dashboard could not be filtered.');
  const applyPeriod = (period?: string) => {
    const current = view ?? {};
    const next: DashboardView = { ...current };
    if (period) next.period = period;
    else delete next.period;
    if (!next.line) delete next.line;
    const chosen = next.period || next.line ? next : null;
    setPending(chosen);
    setStatus('Updating figures…');
    void refreshDashboard(context(), cid, artifact.id, false, true, chosen).then(updated => {
      if (explorationOn(updated.viewState)) return exploreDashboard(context(), cid, artifact.id);
    }).catch(e => { setPending(undefined); fail(e); });
  };
  const saveLook = (next: DashboardViewState) => {
    setStatus('Updating figures…');
    void exploreDashboard(context(), cid, artifact.id, next).catch(fail);
  };
  const applyLine = (line: string) => {
    const look = artifact.viewState;
    const temporary = explorationOn(look) || !!look?.pinned || look?.line !== undefined;
    if (!temporary) {
      const current = view ?? {};
      const next: DashboardView = { ...current };
      if (line) next.line = line;
      else delete next.line;
      if (!next.period) delete next.period;
      const chosen = next.period || next.line ? next : null;
      setPending(chosen);
      setStatus('Updating figures…');
      void refreshDashboard(context(), cid, artifact.id, false, true, chosen).catch(e => { setPending(undefined); fail(e); });
      return;
    }
    const trackingLine = artifact.recipe?.view?.line;
    const chosen = line ? line : null;
    const same = (chosen ?? undefined) === trackingLine;
    const base: DashboardViewState = { ...(look ?? {}), pinned: false };
    if (same) delete base.line;
    else base.line = chosen;
    saveLook(base);
  };
  const applyDates = (from: string, to: string) => {
    if (from && to && !customRange(from, to)) { setStatus('The end date is before the start.'); return; }
    if ((from && !to) || (!from && to)) return;
    const base: DashboardViewState = { ...(artifact.viewState ?? {}), pinned: false };
    delete base.from; delete base.to; delete base.preset;
    saveLook(from && to ? { ...base, from, to, preset: 'custom' } : base);
  };
  const applyPreset = (preset: RangePreset) => {
    const range = presetRange(preset, context().now);
    if (!range) return;
    setDraftFrom(undefined);
    setDraftTo(undefined);
    saveLook({ ...(artifact.viewState ?? {}), ...range, preset, pinned: false });
  };
  const kpiIds = artifact.recipe?.report.sections.map(section => section.id) ?? [];
  const hidden = new Set(artifact.viewState?.hiddenKpis ?? []);
  const visibleKpis = kpiIds.filter(id => !hidden.has(id));
  const periodOptions = choices?.periods ?? [];
  const lineOptions = choices?.lines ?? [];
  const periods = view?.period && !periodOptions.some(period => period.value === view.period) ? [...periodOptions, { value: view.period, label: view.period }] : periodOptions;
  const lineValue = artifact.viewState && artifact.viewState.line !== undefined ? (artifact.viewState.line ?? '') : (artifact.recipe?.view?.line ?? '');
  const lines = lineValue && !lineOptions.includes(lineValue) ? [...lineOptions, lineValue] : lineOptions;
  const fromValue = draftFrom ?? artifact.viewState?.from ?? '';
  const toValue = draftTo ?? artifact.viewState?.to ?? '';
  const exploring = explorationOn(artifact.viewState);
  const pinned = !!artifact.viewState?.pinned;
  useEffect(() => {
    // Keep the same iframe and scroll position when focus returns to the app.
    let closed = false, url = '';
    void (async () => {
      const film = !hasRecipe && await savedFilmPreview(html, format);
      const contents = film || (hasRecipe ? shown : await illustratedHtml(html, cid, reportId, reportVersion));
      if (closed) return;
      url = URL.createObjectURL(new Blob([contents], { type: 'text/html;charset=utf-8' }));
      setPreview({url, html:contents, playable: !!film});
    })();
    return () => { closed = true; if (url) URL.revokeObjectURL(url); };
  }, [shown, html, reportId, reportVersion, cid, hasRecipe, format]);
  const times = dashboardTimes(latest?.id === artifact.id ? {
    checkedAt: Math.max(artifact.checkedAt ?? 0, latest.checkedAt ?? 0),
    recalculatedAt: Math.max(artifact.recalculatedAt ?? 0, latest.recalculatedAt ?? 0),
  } : artifact, live);
  const lookNote = pinned ? 'Pinned for tracking' : exploring ? 'Not pinned' : '';
  const detail = [status, times, lookNote].filter(Boolean).join(' · ');
  const sourceStatus = artifact.approvedReview ? 'Approved copy · fixed figures. Check the dashboard for later changes.' : sourceUnavailable ? ['Showing the last saved data.', detail].filter(Boolean).join(' ')
    : live ? 'Live · ' + (detail || 'Checking source data…')
    : canRegen ? 'Figures from the latest data' + (detail ? ' · ' + detail : '') : 'Saved in Artifacts';
  const periodLabel = artifact.viewState?.from && artifact.viewState.to ? artifact.viewState.from + ' – ' + artifact.viewState.to : periods.find(p => p.value === view?.period)?.label;
  const selectedScope = [lineValue,periodLabel].filter(Boolean).join(' · ');
  const dated = periods.filter(p=>/^\d{4}(?:$|[-W])/.test(p.value));
  const recorded = dated.length ? dated[0].label + (dated.length > 1 ? ' – ' + dated[dated.length - 1].label : '') : '';
  const coverage=reviewCoverage(artifact);
  const reviewPeriod=coverage.slice.from && coverage.slice.to ? coverage.slice.from+' – '+coverage.slice.to
    : coverage.slice.period || recorded;
  const showFilters = canRegen && (periods.length > 0 || lines.length > 0 || kpiIds.length > 0);
  return <div className="luna-art-preview" data-study-open={visible && artifact.format === "observation-sheet" ? true : undefined} data-dashboard-open={visible && hasRecipe ? true : undefined}>
    <div className="luna-art-tools" onPointerDown={event => {
      // Returning focus from the scrolled iframe can move the toolbar before mouseup.
      if (event.pointerType === 'mouse' && event.target instanceof HTMLButtonElement) event.preventDefault();
    }}>
      <span role="status" aria-busy={!!updating}>{updating ? <><span className="luna-art-spinner" aria-hidden="true"/>Updating dashboard…</> : sourceStatus}</span>
      {visible && artifact.recipe && shown.includes('data-operations-review') && <ConsultantRoom
        key={artifact.id} html={shown} customer={artifact.recipe.client} period={reviewPeriod}
        notice={coverage.notice} save={async (copy,detail)=>{await saveReviewEdition({...context(),conversationId:cid},artifact,copy,detail);}}
        at={artifact.recalculatedAt ?? artifact.updatedAt} blocked={!!(talking || updating || latest?.id!==artifact.id || sourceUnavailable || pending !== undefined || (explorationOn(artifact.viewState) && !artifact.viewHtml))} />}
      {canRegen && onTalk && <button className="btn btn-sm" type="button" aria-pressed={!!talking} onClick={onTalk}>{talking ? 'End voice conversation' : 'Talk about this dashboard'}</button>}
      {artifact.recipe?.showDates && <span>{periodLabel || (recorded ? 'Recorded periods · ' + recorded : 'Date coverage unavailable')}</span>}
      {showFilters && <details className="luna-filter-menu"><summary>{selectedScope || 'Filter view'}</summary><span className="luna-art-filters">
        {periods.length > 0 && <label><span>Period</span><select aria-label="Period" value={view?.period ?? ''} onChange={event => applyPeriod(event.target.value || undefined)}><option value="">All periods</option>{periods.map(period => <option key={period.value} value={period.value}>{period.label}</option>)}</select></label>}
        {lines.length > 0 && <label><span>Line</span><select aria-label="Line" value={lineValue} onChange={event => applyLine(event.target.value)}><option value="">All lines</option>{lines.map(line => <option key={line} value={line}>{line}</option>)}</select></label>}
        {periods.length > 0 && <span className="luna-art-range">
          <label><span>From</span><input type="date" value={fromValue} onChange={event => { const from = event.target.value; setDraftFrom(from); applyDates(from, toValue); }} /></label>
          <label><span>To</span><input type="date" value={toValue} onChange={event => { const to = event.target.value; setDraftTo(to); applyDates(fromValue, to); }} /></label>
          <span className="luna-art-presets" role="group" aria-label="Date range">{RANGE_PRESETS.map(preset => <button type="button" key={preset.id} aria-pressed={artifact.viewState?.preset === preset.id} onClick={() => applyPreset(preset.id)}>{preset.label}</button>)}</span>
        </span>}
        {kpiIds.length > 0 && <fieldset className="luna-art-kpis"><legend>KPIs</legend>{artifact.recipe?.report.sections.map(section => {
          const off = visibleKpis.length > 0 && hidden.has(section.id);
          const only = !off && (visibleKpis.length || kpiIds.length) <= 1;
          return <label key={section.id}><input type="checkbox" checked={!off} disabled={only} onChange={() => { const next = toggleKpi(visibleKpis.length ? (artifact.viewState?.hiddenKpis ?? []) : [], section.id, kpiIds); if (next.join('|') !== (artifact.viewState?.hiddenKpis ?? []).join('|')) saveLook({ ...(artifact.viewState ?? {}), hiddenKpis: next, pinned: false }); }} />{kpiLabel(section)}</label>;
        })}</fieldset>}
        {exploring && <button type="button" className="linkish" onClick={() => { setStatus('Updating figures…'); void pinDashboardView(context(), cid, artifact.id).catch(fail); }}>Pin this view for tracking</button>}
        {(exploring || pinned) && <button type="button" className="linkish" onClick={() => { setDraftFrom(undefined); setDraftTo(undefined); setStatus('Updating figures…'); void resetDashboardView(context(), cid, artifact.id).catch(fail); }}>Reset to latest</button>}
      </span></details>}
      {canRegen && !!artifact.recipe?.columnFilters?.length && <details className="luna-target-menu"><summary>Workbook filters</summary>
        {artifact.recipe.columnFilters.map(rule=><ColumnFilter key={JSON.stringify(rule)} rule={rule} title={artifact.recipe?.queries.find(q=>q.id===rule.resultId)?.title} apply={async update=>{
          try {await editDashboardDesign(context(),cid,artifact.id,'',{column:update});setStatus('Filter updated.');}catch(e){fail(e);}
        }}/>)}</details>}
      {canRegen && <DashboardTargets artifact={artifact} cid={cid} context={context} />}
      {canRegen && onAddSource && <button type="button" className="btn btn-sm" onClick={onAddSource}>Add data</button>}
      {canRegen && <DashboardFileUpdate artifact={artifact} cid={cid} context={context} />}
      {canRegen && <button type="button" className="linkish" onClick={() => refresh.current?.()}>Refresh now</button>}
      <button className="linkish" type="button" onClick={() => void deliverBlob(tracker ? new Blob([trackerHtml(tracker.metric,false,tracker.readings)],{type:'text/html'}) : dashboardDownload(preview ? {...artifact,html:preview.html} : artifact, cid), artifact.title.replace(/[\\/:*?"<>|]/g, ' ') + '.html', { keep: false })}>{live ? 'Download live HTML' : 'Download HTML'}</button>
      {artifact.format === 'observation-sheet' && readObservationSheet(artifact.html)?.output !== 'excel' && <button className="linkish" type="button" onClick={async () => {
        const { paperObservationPdf } = await import('./observationSheet');
        const sheet = readObservationSheet(artifact.html);
        if (sheet) await deliverBlob(await paperObservationPdf(sheet, studyReference(artifact)), artifact.title.replace(/[\\/:*?"<>|]/g, ' ') + '.pdf', { keep: false });
      }}>Download printable PDF</button>}
      {artifact.format === 'observation-sheet' && <StudyDownload artifact={artifact}/>}
      {artifact.html.includes('data-photo-doc="1"') && <button className="linkish" type="button" onClick={() => void downloadBoardDocx(cid, artifact.id, artifact.title)}>Download Word</button>}
    </div>
    {visible && artifact.format === 'observation-sheet' && <PdfReadyHost />}
    {tracker ? <KpiTracker metric={tracker.metric} readings={tracker.readings} onEdit={(metric,readings)=>setTrackerEdits({id:artifact.id,metric,readings})}/> : preview && <iframe allowFullScreen key={preview.playable ? 'film' : 'document'} title={artifact.title} sandbox={preview.playable ? 'allow-scripts' : 'allow-same-origin'} src={preview.url} onLoad={event => {
      if (artifact.format==='observation-sheet' && !preview.playable && event.currentTarget.contentDocument)
        bindStudyPlot(event.currentTarget.contentDocument);
      if (!hasRecipe || preview.playable) return;
      const doc = event.currentTarget.contentDocument;
      if (!doc) return;
      const choices=Array.from(doc.querySelectorAll<HTMLInputElement>('.dashboard-views input[data-view-key]'));
      const restored=choices.find(choice=>activeTopic.current?.artifact===artifact.id && choice.dataset.viewKey===activeTopic.current.key);
      if (restored) restored.checked=true;
      choices.forEach(choice=>choice.addEventListener('change',()=>{
        activeTopic.current={artifact:artifact.id,key:choice.dataset.viewKey ?? 'overview'};
        onMeasure?.();
      }));
      if (!onMeasure) return;
      onMeasure();
      doc?.addEventListener('toggle', event => {
        const card = (event.target as Element | null)?.closest<HTMLDetailsElement>('details.metric-drill');
        if (card?.open) onMeasure(card.dataset.result, Number(card.dataset.measure));
        else if (card && !doc.querySelector('details.metric-drill[open]')) onMeasure();
      }, true);
    }} data-artifact-preview={artifact.id} />}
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
