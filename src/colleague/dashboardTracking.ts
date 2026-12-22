import type { CapCtx, ColleagueWorkbook } from '../capabilities/types';
import type { StagedDashboardFiles } from '../capabilities/workbook';
import { allSources, artifactsInHand, askSource, resolveId, type Asked } from '../capabilities/data';
import { sourceAccess } from '../lib/data/sourceAccess';
import { getStudy, patchStudy, getWorkspace } from '../db';
import { activeClientNow } from '../lib/activeClient';
import { chartNow, checkSection, type Chart, type ConvReport, type DataResult } from '../lib/data/outputs';
import { fileKey, sourceOf, type Source } from '../lib/data/sources';
import type { Query } from '../lib/workbook/query';
import { DEFAULT_QUERY_GROUPS, LIMIT_MAX } from '../lib/workbook/groups';
import { productionQuantity } from '../lib/data/operationsReview';
import { acceptsLine, acceptsPeriod, applyHidden, exploreSlice, explorationOn, kpiLabel, rangeHasNoData, sliceCaption, sliceChoices, tidyViewState, trackingSlice, scopedDashboardQuery, type DashboardChoices, type DashboardSlice, type DashboardView, type DashboardViewState } from './dashboardView';
import { getStandingArtifact, storeApprovedReview, metricsFromResults, patchHtmlArtifact, type HtmlArtifact, type StandingArtifact } from './htmlArtifacts';

import { applyDashboardEdits, type DashboardEdit } from './dashboardDesignEdit';
import { chooseDates, ChooseReportingDate, type DateChoice, type DateQuestion, type WorkbookEdition, applyEdition, checkReplacementDays, editionDates, type ManualSource, type UpdateKind } from './dashboardEditions';
import { validDashboardTarget, type DashboardTarget, type DashboardTargets } from '../lib/data/dashboardTargets';

import { workbookColumnFilter, type DashboardColumnFilter } from './dashboardColumnFilter';

type Binding = Pick<DataResult, 'id' | 'title' | 'source' | 'query'>;
export interface DashboardRecipe {
  pageHistory?: import('./dashboardComposition').BoardPage[][];
  pages?: import('./dashboardComposition').BoardPage[];
  report: ConvReport;
  charts: Chart[];
  queries: Binding[];
  client: string;
  manual?: Record<string, ManualSource>;
  targets?: DashboardTargets;
  columnFilters?: DashboardColumnFilter[];
  showDates?: boolean;
  /** Per-source delivery in dashboards assembled from workbooks. */
  delivery?: Record<string,'upload'|'link'|'microsoft'>;
  /** The period and line tracking follows. A custom range, hidden KPI or temporary line lives on the artifact, not here, until that look is pinned. Absent: the whole saved question. */
  view?: DashboardView;
  /** Periods and lines from an unfiltered reading, so a filtered picture does not empty the list. */
  choices?: DashboardChoices;
}

export function dashboardRecipe(report: ConvReport, charts: ReadonlyMap<string, Chart>, results: ReadonlyMap<string, DataResult>, client: string): DashboardRecipe | undefined {
  const needed = new Set<string>();
  const drawn = new Map<string, Chart>();
  for (const section of report.sections) {
    for (const id of section.evidence ?? []) needed.add(id);
    if (section.resultId) needed.add(section.resultId);
    if (!section.chartId) continue;
    const chart = charts.get(section.chartId);
    if (!chart) return undefined;
    const spec = chartNow(chart);
    drawn.set(chart.id, { ...chart, versions: [spec] });
    needed.add(spec.resultId);
    if (spec.compareResultId) needed.add(spec.compareResultId);
  }
  if (!needed.size) return undefined;
  const queries: Binding[] = [];
  for (const id of needed) {
    const result = results.get(id);
    if (!result || !Array.isArray(result.query.measures)) return undefined;
    queries.push({ id, title: result.title, source: result.source, query: result.query });
  }
  return { report, charts: [...drawn.values()], queries, client };
}

// A connected file receives a new register entry for each reading. Identity includes its customer.
// Ordinary uploads stay bound to their own file; a matching filename is never enough.
function currentSource(id: string, sources: readonly Source[]): string {
  const key = id.replace(/^file:/, '');
  const pinned = sources.find(s => s.id === key || s.facts.fileId === key);
  const family = pinned && fileKey(pinned);
  return (family && sources.find(s => fileKey(s) === family)?.id) || pinned?.id || id;
}

// Several graphs can use one linked file. Share the in-flight read and poll its remote
// version at most once every five minutes while the dashboard is visible.
interface RemoteCheck { at: number; running: boolean; read: Promise<number> }
const remoteChecks = new Map<string, RemoteCheck>();
// Bind an in-flight request to the exact workbook that authorised it.
async function linkedInput(source: Source, ctx: CapCtx) {
  const line = source.lineId && !source.facts.client?.trim() ? await getWorkspace(source.lineId) : undefined;
  const resolved = await resolveId(source.id, ctx);
  if ('why' in resolved || resolved.kind !== 'workbook' || !resolved.source ||
      sourceAccess(resolved.source) !== sourceAccess(source) || line?.archived)
    throw new Error('Source access changed. Reopen the dashboard and try again.');
  return {source, lineClient:line?.clientName?.trim() ?? ''};
}
async function checkRemote(source: Source, ctx: CapCtx, force: boolean) {
  const origin = source.facts.origin;
  if (!origin) throw new Error('This source has no file connection.');
  const expected = await linkedInput(source, ctx);
  const key = JSON.stringify([ctx.conversationId, ctx.userId, fileKey(source),expected.lineClient,source.projectId,source.facts.folderId]);
  const recheck = async () => {
    const current = await linkedInput(source,ctx);
    if (current.lineClient !== expected.lineClient) throw new Error('Source access changed. Reopen the dashboard and try again.');
  };
  const now = Date.now();
  const previous = remoteChecks.get(key);
  if (previous && (previous.running || (!force && now - previous.at < 300000))) return previous.read;
  const check = async () => {
    const { readQuietly } = await import('./readQuietly');
    let change;
    if (origin.kind === 'link') {
      const { linkNewerThan } = await import('../lib/fileLink/link');
      const result = await linkNewerThan(origin);
      await recheck();
      if (!result.newer) {
        // Upgrade historical records after their first full check. A browser timestamp is never an HTTP validator.
        if (JSON.stringify(origin.validator) !== JSON.stringify(result.origin.validator) || !!origin.privateMicrosoft !== !!result.origin.privateMicrosoft) {
          await patchStudy(source.id, cur => {
            const registered = sourceOf(cur);
            const current = registered?.facts;
            if (!registered || current?.origin?.kind !== 'link' || sourceAccess(registered) !== sourceAccess(source))
              throw new Error('Source access changed. Reopen the dashboard and try again.');
            return { facts: { ...cur.facts, source: { ...current, origin: result.origin } } };
          });
        }
        return;
      }
      change = result;
    } else {
      const { newerThan, download } = await import('../lib/microsoft/graph');
      const result = await newerThan(origin);
      await recheck();
      if (!result.newer) return;
      change = await download({ ...result.item, name: source.facts.fileName }, origin.path);
      await recheck();
    }
    const reading = await readQuietly(change.file, { origin: change.origin, versionOf: source.id, expected, client: source.facts.client, lineId: source.lineId, projectId: source.projectId });
    if (!reading) throw new Error('The linked file changed, but its new version could not be read.');
  };
  const entry: RemoteCheck = { at: now, running: true, read: check().then(() => {
    entry.at = Date.now();
    entry.running = false;
    return entry.at;
  }, error => {
    if (remoteChecks.get(key) === entry) remoteChecks.delete(key);
    throw error;
  }) };
  remoteChecks.set(key, entry);
  return entry.read;
}

/** Workbook readings are immutable. Include joined workbooks, the recipe and title before reusing calculated figures.
 * App datasets can change in place and always take the normal query path. */
async function workbookRevision(recipe: DashboardRecipe, title: string, sources: readonly Source[]): Promise<string | undefined> {
  const versions: string[][] = [];
  for (const binding of recipe.queries) {
    if (binding.source.kind !== 'workbook') return;
    const ids = [binding.source.sourceId ?? binding.source.id, ...((binding.query as Partial<Query>).lookups ?? []).flatMap(l => l.source ? [l.source] : [])];
    for (const id of ids) {
      const current = currentSource(id, sources);
      const source = sources.find(s => s.id === current);
      const origin = source?.facts.origin;
      if (!source || !origin) return;
      versions.push([source.id, source.facts.fileId, source.facts.name, origin.kind === 'link' ? origin.hash : origin.eTag ?? String(origin.modifiedAt)]);
    }
  }
  const data = new TextEncoder().encode(JSON.stringify([2, title, recipe, versions]));
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

export class DashboardLinkNeeded extends Error {
  constructor(readonly binding: string, name: string) {
    super('I have an uploaded copy of “' + name + '”. Paste a link to the original Excel workbook for automatic refresh, or use Update files under Data sources for weekly deliveries.');
  }
}

// Revalidate the requested edition and the active input files, including
// replacement weeks, before creating an independent customer extract.
export async function checkedReviewEdition(ctx:CapCtx, expected:HtmlArtifact) {
  const recipe=expected.recipe;
  if(!recipe)throw Error('Open the original dashboard.');
  await requireDashboardWorkspace(recipe.client);
  const parent=(await artifactsInHand(ctx)).find(a=>a.id===expected.id);
  const changed='The dashboard changed. Reopen it and review the latest figures.';
  if(!parent || parent.updatedAt!==expected.updatedAt || parent.recipe?.client!==recipe.client ||
      (parent.client && parent.client!==recipe.client))throw Error(changed);
  const ask={...ctx,conversationId:parent.conversationId || ctx.conversationId};
  const ids=new Set<string>();
  const sources=await allSources();
  for(const q of recipe.queries){
    const key=q.source.sourceId ?? q.source.id;
    const editions=recipe.manual?.[key]?.active;
    if(editions?.length)for(const e of editions)ids.add(e.sourceId);
    else ids.add(currentSource(key,sources));
    for(const lookup of (q.query as Partial<Query>).lookups??[])if(lookup.source)ids.add(currentSource(lookup.source,sources));
  }
  for(const id of ids){
    if('why' in await resolveId(id,ask))throw Error('Source access changed. Reopen the dashboard before saving.');
  }
  const fresh=await getStandingArtifact(parent.id);
  if(!fresh || fresh.client!==parent.client || fresh.folderId!==parent.folderId || fresh.conversationId!==parent.conversationId ||
     fresh.updatedAt!==parent.updatedAt || fresh.html!==expected.html || fresh.viewHtml!==expected.viewHtml ||
     JSON.stringify(fresh.viewState)!==JSON.stringify(expected.viewState))throw Error(changed);
  await requireDashboardWorkspace(recipe.client);
  return {fresh,ids:[...ids]};
}

export async function saveReviewEdition(ctx:CapCtx, expected:HtmlArtifact, html:string, detail:boolean) {
  const {fresh,ids}=await checkedReviewEdition(ctx,expected);
  return storeApprovedReview(fresh,ids,html,detail);
}

async function requireDashboardWorkspace(client: string) {
  if ((await activeClientNow()).client !== client) throw new Error('Open the customer workspace where this dashboard was created.');
}

class DashboardChanged extends Error {}

function requireSameEdition(current: HtmlArtifact, original: HtmlArtifact) {
  if (current.updatedAt !== original.updatedAt) throw new DashboardChanged('The dashboard changed during this check. Open it again to see its latest version.');
}

export interface DashboardRefreshOpts {
  /** Rebuild the HTML even when the linked file has not changed. */
  repaint?: boolean;
  /** The saved look becomes what tracking refreshes. */
  pin?: boolean;
  /** Drop the look and paint the tracking period and line. */
  clearExplore?: boolean;
}

function sliceActive(slice: DashboardSlice | undefined): boolean {
  return !!(slice?.period || slice?.line || slice?.from || slice?.to);
}

/** Undefined when the HTML is the plain tracking picture, so older artifacts gain no new field. */
function paintKeyFor(slice: DashboardSlice, hidden: readonly string[], tracking: DashboardView | undefined): string | undefined {
  const plain = !slice.from && !slice.to && !hidden.length
    && (slice.period ?? '') === (tracking?.period ?? '')
    && (slice.line ?? '') === (tracking?.line ?? '');
  if (plain) return undefined;
  return JSON.stringify({ from: slice.from ?? '', to: slice.to ?? '', period: slice.period ?? '', line: slice.line ?? '', hidden: [...hidden] });
}

async function askAll(recipe: DashboardRecipe, sources: readonly Source[], askCtx: CapCtx, slice: DashboardSlice | undefined, liveCheck: boolean, staged?: StagedDashboardFiles): Promise<Map<string, DataResult>> {
  const found = new Map<string, DataResult>();
  for (const query of recipe.queries) {
    const sourceId = query.source.sourceId ?? query.source.id;
    const editions = recipe.manual?.[sourceId]?.active;
    const source = editions?.[0]?.sourceId ?? currentSource(sourceId, sources);
    const name = String(query.query.sheet ?? query.source.sheet ?? '');
    let schema: {columns:{name:string; type:string}[]} | undefined = sources.find(s => s.id === source)?.facts.sheets?.find(s => s.name === name);
    if ((sliceActive(slice) || recipe.columnFilters?.length) && !schema && query.source.kind === 'workbook') {
      const resolved = await resolveId(source, askCtx, staged);
      if (resolved && !('why' in resolved) && resolved.kind === 'workbook') {
        const profile = await (await import('../lib/workbook/carry')).profileHere(resolved.fileId,resolved.name);
        schema = profile.sheets.find(s => s.name === name);
      }
    }
    const { sheet, ...params } = scopedDashboardQuery(query.query as Partial<Query>, slice, askCtx.now, schema?.columns ?? [], query.title);
    const question = { ...params, ...(params.lookups ? { lookups: params.lookups.map(l => l.source ? { ...l, source: currentSource(l.source, sources) } : l) } : {}) } as Omit<Query, 'sheet'>;
    const activeRules=(recipe.columnFilters ?? []).filter(rule=>!rule.resultId || rule.resultId===query.id);
    for(const rule of activeRules) {
      const filter=workbookColumnFilter(rule,schema?.columns ?? [],query.source.name+' › '+name);
      if(filter) question.filters=[...(question.filters ?? []),filter];
    }
    // Comparing actual and plan across files needs the complete set of site/line/period keys.
    // The conversational read keeps a short display list. Preserve short lists and explicit rankings.
    if ((question.limit ?? DEFAULT_QUERY_GROUPS) >= DEFAULT_QUERY_GROUPS && !question.top && !question.having && question.time
      && question.measures.some(m => m.op === 'sum' && m.column && productionQuantity(m.column))) {
      question.limit = LIMIT_MAX;
    }
    if (liveCheck && !editions?.length && !(recipe.delivery?.[sourceId] === 'upload' && Object.values(recipe.delivery).some(method=>method !== 'upload')) && query.source.kind === 'workbook' && !sources.find(s => s.id === source)?.facts.origin) throw new DashboardLinkNeeded(sourceId, query.source.name);
    const answer = await askSource({ ...askCtx, now: Date.now() }, source, sheet ?? query.source.sheet, question, editions?.slice(1).map(e => e.sourceId), staged);
    if (!answer.ok) throw new Error(query.source.name + ' — ' + (answer.why === 'cannot' ? 'a required column is missing.' : answer.why));
    found.set(query.id, { ...query, ...(activeRules.length ? {query:{...query.query,filters:question.filters}} : {}), at: askCtx.now, result: answer.result, source: { ...query.source, id: answer.id, name: editions?.length ? editions.map(e => e.name).join(' + ') : answer.name } });
  }
  return found;
}

/** Let a follow-up use the active source editions and view with a fresh measure or grouping. */
export async function askDashboardSource(ctx: CapCtx, handle: string, sheet: string | undefined, question: Omit<Query,'sheet'>): Promise<Asked> {
  const [,aid,resultId] = handle.split(':');
  const {artifactsInHand} = await import('../capabilities/data');
  const saved = (await artifactsInHand(ctx)).find(a=>a.id === aid);
  const recipe = saved?.recipe;
  const binding = recipe?.queries.find(q=>q.id === resultId);
  if (!saved || !recipe || !binding || (binding.source.sourceId ?? binding.source.id).startsWith('dashboard:'))
    return {ok:false,why:'This dashboard source is unavailable here.'};
  const name = String(binding.query.sheet ?? binding.source.sheet ?? '');
  if (sheet && sheet !== name) return {ok:false,why:'This measure is bound to ' + name + '.'};
  const base = binding.query as Partial<Query>;
  const query = {...question, sheet:name, filters:[...(base.filters ?? []),...(question.filters ?? [])]};
  const asking = {...recipe,queries:[{...binding,query}]};
  const slice = saved.viewState && explorationOn(saved.viewState) ? exploreSlice(recipe.view,saved.viewState) : trackingSlice(recipe.view,saved.viewState);
  try {
    await requireDashboardWorkspace(recipe.client);
    const answers = await askAll(asking,await allSources(),{...ctx,conversationId:saved.conversationId || ctx.conversationId},slice,false);
    const found = answers.get(resultId);
    if (!found) return {ok:false,why:'The workbook did not return a result.'};
    return {ok:true,result:found.result,name:found.source.name,sheet:name,id:handle,sourceId:handle,kind:found.source.kind,limits:[]};
  } catch (error) { return {ok:false,why:error instanceof Error ? error.message : 'The dashboard source could not be read.'}; }
}

async function htmlFor(recipe: DashboardRecipe, title: string, results: Map<string, DataResult>, hiddenIds: readonly string[] | undefined, slice: DashboardSlice | undefined): Promise<{ html: string; metrics: HtmlArtifact['metrics']; headings: string[] }> {
  const charts = new Map(recipe.charts.map(c => [c.id, c]));
  const picked = applyHidden(recipe.report.sections, hiddenIds);
  const sections = picked.sections.map(s => {
    const checked = checkSection(s, results, charts, false);
    if (!checked.ok) throw new Error(checked.why);
    return checked.s;
  });
  const report = { ...recipe.report, title, sections };
  const [{ reportHtml }, { studyPictures }] = await Promise.all([import('../lib/data/reportHtml'), import('../lib/data/studyPicture')]);
  const fields=(recipe.columnFilters ?? []).filter(f=>f.value || f.range).map(f=>(f.resultId ? (recipe.queries.find(q=>q.id===f.resultId)?.title ?? 'Selected figure')+' · ' : '')+f.field+' · '+(f.range ? f.range.join(' – ') : f.value));
  const caption = [sliceCaption({ from: slice?.from, to: slice?.to, hidden: picked.hidden.map(kpiLabel) }),...fields].filter(Boolean).join(' · ');
  const empty = !!(slice?.from && slice?.to) && rangeHasNoData(results.values());
  const sliceNote = caption || empty ? { ...(caption ? { caption } : {}), ...(empty ? { empty: true as const } : {}) } : undefined;
  const html = await reportHtml({ dashboard: true, targets:recipe.targets ?? {}, pages:recipe.pages, report, charts, results, pictures: await studyPictures(report), printed: new Date().toLocaleDateString('en-GB'), ...(sliceNote ? { slice: sliceNote } : {}) }).text();
  return { html, metrics: metricsFromResults(results.values()), headings: sections.map(s => s.heading) };
}

function paintOf(tracking: DashboardView | undefined, state: DashboardViewState | undefined, view: DashboardView | null | undefined, sections: { id: string }[]): { slice: DashboardSlice; hidden: string[]; key: string | undefined } {
  if (view !== undefined) {
    const chosen = view && (view.period || view.line) ? view : undefined;
    const slice: DashboardSlice = { ...(chosen?.period ? { period: chosen.period } : {}), ...(chosen?.line ? { line: chosen.line } : {}) };
    return { slice, hidden: [], key: paintKeyFor(slice, [], chosen) };
  }
  const slice = trackingSlice(tracking, state);
  const hidden = state?.pinned ? applyHidden(sections, state.hiddenKpis).hidden.map(section => section.id) : [];
  return { slice, hidden, key: paintKeyFor(slice, hidden, tracking) };
}

export async function refreshDashboard(ctx: CapCtx, cid: string, id: string, enable = false, force = false, view?: DashboardView | null, opts?: DashboardRefreshOpts): Promise<HtmlArtifact> {
  const saved = await getStandingArtifact(id);
  if (!saved?.recipe) throw new Error('This dashboard has no data connection to regenerate from.');
  const recipe = saved.recipe;
  await requireDashboardWorkspace(recipe.client);
  if (opts?.pin) {
    const sectionIds = recipe.report.sections.map(section => section.id);
    if (!saved.viewState || !explorationOn({ ...saved.viewState, pinned: false })) throw new Error('Choose a range, a line or which KPIs to show before pinning this view.');
    const tidy = tidyViewState({ ...saved.viewState, pinned: true }, sectionIds);
    if (!tidy?.from && !tidy?.hiddenKpis?.length && tidy?.line === undefined) throw new Error('Choose a range, a line or which KPIs to show before pinning this view.');
  }
  const birth = saved.conversationId || cid;
  const birthStudy = birth ? await getStudy(birth) : undefined;
  const askCtx: CapCtx = { ...ctx, ...(birthStudy ? { conversationId: birthStudy.id } : {}) };
  const originalSources = await allSources();
  const linked = new Set<Source>();
  for (const binding of recipe.queries) {
    const lookups = (binding.query as Partial<Query>).lookups ?? [];
    for (const sid of [binding.source.sourceId ?? binding.source.id, ...lookups.map(l => l.source).filter((x): x is string => !!x)]) {
      const current = currentSource(sid, originalSources);
      const source = originalSources.find(s => s.id === current);
      if (source?.facts.origin) linked.add(source);
    }
  }
  /* Remote fetch only while live tracking (or when enabling it). Opening still regenerates from data Luna already has. */
  const live = enable || saved.tracking === 'live';
  const checks: number[] = [];
  if (live) {
    for (const source of linked) checks.push(await checkRemote(source, askCtx, enable || force));
  }
  const sources = linked.size && live ? await allSources() : originalSources;
  const checkedAt = checks.length ? Math.min(...checks) : Date.now();
  const revision = live ? await workbookRevision(recipe, saved.title, sources) : undefined;
  const sectionIds = recipe.report.sections.map(section => section.id);
  let look = opts?.clearExplore ? undefined : saved.viewState;
  if (opts?.pin) {
    if (!saved.viewState || !explorationOn({ ...saved.viewState, pinned: false })) throw new Error('Choose a range, a line or which KPIs to show before pinning this view.');
    const tidy = tidyViewState({ ...saved.viewState, pinned: true }, sectionIds);
    if (!tidy?.from && !tidy?.hiddenKpis?.length && tidy?.line === undefined) throw new Error('Choose a range, a line or which KPIs to show before pinning this view.');
    look = tidy;
  } else if (view !== undefined && saved.viewState?.pinned) {
    look = tidyViewState({ ...saved.viewState, pinned: false }, sectionIds);
  }
  const askedView = view === undefined ? recipe.view : view === null ? undefined : view;
  const nextView: DashboardView | undefined = askedView && (askedView.period || askedView.line)
    ? { ...(askedView.period ? { period: askedView.period } : {}), ...(askedView.line ? { line: askedView.line } : {}) }
    : undefined;
  const paint = paintOf(recipe.view, look, view, recipe.report.sections);
  const skipCache = view !== undefined || !!opts?.repaint || !!opts?.pin || !!opts?.clearExplore || paint.key !== (saved.paintKey ?? undefined);
  if (!skipCache && revision && revision === saved.workbookRevision && saved.tracking === 'live' && saved.recalculatedAt) {
    if ((saved.checkedAt ?? 0) >= checkedAt) return saved;
    const updated = await patchHtmlArtifact(id, a => a.updatedAt === saved.updatedAt && a.workbookRevision === revision && (a.checkedAt ?? 0) < checkedAt ? { ...a, checkedAt } : a);
    if (!updated) throw new Error('This dashboard is no longer available.');
    return updated;
  }
  const queries = recipe.queries.map(q => ({ ...q, query: q.query as Partial<Query> }));
  if (nextView?.period && !queries.some(q => acceptsPeriod(q.query, nextView.period ?? ''))) {
    throw new Error(queries.some(q => q.query.time?.column) ? 'That period is not in this data.' : 'This data has no period to filter.');
  }
  if ((paint.slice.from || paint.slice.to) && !queries.some(q => q.query.time?.column)) throw new Error('This data has no period to filter.');
  if ((nextView?.line || paint.slice.line) && !queries.some(q => acceptsLine(q.query))) throw new Error('This data is not split by line.');
  const liveCheck = enable || saved.tracking === 'live';
  const ask = (slice: DashboardSlice | undefined) => askAll(recipe, sources, askCtx, slice, liveCheck);
  const needChoices = view !== undefined || force || enable || !recipe.choices;
  const plain = needChoices ? await ask(undefined) : undefined;
  const choices = plain ? sliceChoices(queries, plain) : recipe.choices;
  const filtering = sliceActive(paint.slice);
  const results = filtering && plain ? await ask(paint.slice) : plain ?? await ask(filtering ? paint.slice : undefined);
  const { html, metrics } = await htmlFor(recipe, saved.title, results, paint.hidden, paint.slice);
  const tracking = enable || saved.tracking === 'live' ? 'live' as const : saved.tracking;
  await requireDashboardWorkspace(recipe.client);
  const recipeNext: DashboardRecipe = { ...recipe, ...(choices ? { choices } : {}) };
  if (nextView) recipeNext.view = nextView;
  else delete recipeNext.view;
  const viewStateNext = opts?.clearExplore ? undefined : look;
  const revisionNext = live ? await workbookRevision(recipeNext, saved.title, sources) : undefined;
  const sameRecipe = JSON.stringify(recipe.view ?? null) === JSON.stringify(recipeNext.view ?? null) && JSON.stringify(recipe.choices ?? null) === JSON.stringify(recipeNext.choices ?? null);
  const recalculatedAt = Date.now();
  const viewStateChanged = JSON.stringify(saved.viewState ?? null) !== JSON.stringify(viewStateNext ?? null);
  const paintChanged = (saved.paintKey ?? undefined) !== paint.key;
  const changed = saved.html !== html || saved.tracking !== tracking || !sameRecipe || JSON.stringify(saved.metrics ?? []) !== JSON.stringify(metrics ?? []) || viewStateChanged || paintChanged || (!!opts?.clearExplore && !!saved.viewHtml);
  // Local datasets are queried on data-change signals, including our own write. Only checkpoint unchanged
  // local results periodically or on a manual check. The open view still sees the actual calculation time.
  if (!changed && !revision && !enable && !force && saved.recalculatedAt && recalculatedAt - saved.recalculatedAt < 300000) {
    return { ...saved, ...(live ? { checkedAt } : {}), recalculatedAt };
  }
  if (!changed) {
    const current = await getStandingArtifact(id);
    if (!current) throw new Error('The dashboard is no longer available.');
    requireSameEdition(current, saved);
    if (live && (current.checkedAt ?? 0) < checkedAt) {
      const stamped = await patchHtmlArtifact(id, a => {
        requireSameEdition(a, saved);
        return { ...a, checkedAt, ...(revision ? { workbookRevision: revision } : {}), recalculatedAt };
      });
      if (!stamped) throw new Error('The dashboard is no longer available.');
      return stamped;
    }
    return { ...current, ...(live ? { checkedAt } : {}), recalculatedAt };
  }
  const next = await patchHtmlArtifact(id, a => {
    requireSameEdition(a, saved);
    if (!a.recipe) throw new Error('This dashboard no longer has a data connection.');
    const kept: DashboardRecipe = { ...a.recipe, ...(choices ? { choices } : {}) };
    if (nextView) kept.view = nextView;
    else delete kept.view;
    const edition: HtmlArtifact = { ...a, html, recipe: kept, ...(tracking ? { tracking } : {}), metrics, workbookRevision: revisionNext, ...(live ? { checkedAt } : {}), recalculatedAt, updatedAt: Date.now(), refreshedAt: Date.now() };
    if (opts?.clearExplore) {
      delete edition.viewState;
      delete edition.viewHtml;
    } else if (viewStateChanged && viewStateNext) edition.viewState = viewStateNext;
    else if (viewStateChanged) delete edition.viewState;
    if (opts?.pin || opts?.clearExplore) delete edition.viewHtml;
    if (paint.key) edition.paintKey = paint.key;
    else delete edition.paintKey;
    return edition;
  });
  if (!next) throw new Error('This dashboard is no longer available.');
  return next;
}

/** The picture being looked at. Tracking's HTML and its period and line stay as they are. */
export async function exploreDashboard(ctx: CapCtx, cid: string, id: string, state?: DashboardViewState): Promise<HtmlArtifact> {
  const saved = await getStandingArtifact(id);
  if (!saved?.recipe) throw new Error('This dashboard has no data connection to regenerate from.');
  await requireDashboardWorkspace(saved.recipe.client);
  const incoming = state ?? saved.viewState;
  if (!incoming) return saved;
  const tidy = tidyViewState({ ...incoming, pinned: false }, saved.recipe.report.sections.map(section => section.id));
  if (!tidy) return refreshDashboard(ctx, cid, id, false, false, undefined, { repaint: true, clearExplore: true });
  const slice = exploreSlice(saved.recipe.view, tidy);
  const queries = saved.recipe.queries.map(q => ({ ...q, query: q.query as Partial<Query> }));
  if ((slice.from || slice.to) && !queries.some(q => q.query.time?.column)) throw new Error('This data has no period to filter.');
  if (slice.line && !queries.some(q => acceptsLine(q.query))) throw new Error('This data is not split by line.');
  const birth = saved.conversationId || cid;
  const birthStudy = birth ? await getStudy(birth) : undefined;
  const askCtx: CapCtx = { ...ctx, ...(birthStudy ? { conversationId: birthStudy.id } : {}) };
  const sources = await allSources();
  const results = await askAll(saved.recipe, sources, askCtx, slice, saved.tracking === 'live');
  const hidden = applyHidden(saved.recipe.report.sections, tidy.hiddenKpis).hidden.map(section => section.id);
  const { html } = await htmlFor(saved.recipe, saved.title, results, hidden, slice);
  const next = await patchHtmlArtifact(id, a => {
    requireSameEdition(a, saved);
    if (!a.recipe) throw new Error('This dashboard no longer has a data connection.');
    return { ...a, viewState: tidy, viewHtml: html, updatedAt: Date.now() };
  });
  if (!next) throw new Error('This dashboard is no longer available.');
  return next;
}

export function pinDashboardView(ctx: CapCtx, cid: string, id: string) {
  return refreshDashboard(ctx, cid, id, false, false, undefined, { repaint: true, pin: true });
}

export function resetDashboardView(ctx: CapCtx, cid: string, id: string) {
  return refreshDashboard(ctx, cid, id, false, false, undefined, { repaint: true, clearExplore: true });
}

export async function freezeDashboard(_cid: string, id: string) {
  const saved = await getStandingArtifact(id);
  if (!saved?.recipe) throw new Error('There is no connected dashboard to update.');
  await requireDashboardWorkspace(saved.recipe.client);
  const next = await patchHtmlArtifact(id, a => {
    requireSameEdition(a, saved);
    return { ...a, tracking: 'snapshot', updatedAt: Date.now() };
  });
  if (!next) throw new Error('The dashboard is no longer available.');
}

// Opening the dashboard can finish recalculating while a weekly file is
// being profiled. Only a recalculation of the same design may be retried.
export function sameUploadDestination(a: StandingArtifact, b: StandingArtifact) {
  if (!a.recipe || !b.recipe || !b.refreshedAt || b.refreshedAt === a.refreshedAt) return false;
  const design = (s: StandingArtifact) => JSON.stringify([
    s.id, s.studyId, s.conversationId, s.client, s.folderId, s.title, s.tracking, s.viewState,
    { ...s.recipe, choices: undefined },
  ]);
  return design(a) === design(b);
}

/** Stage the selected batch before publishing any part of the new view. */
export async function updateDashboardFiles(ctx: CapCtx, cid: string, aid: string, updates: {binding:string; file:File; mode:UpdateKind; reporting?:DateChoice[]}[]) {
  const saved = await getStandingArtifact(aid);
  if (!saved?.recipe || !updates.length) throw new Error('Open a workbook dashboard before updating its files.');
  const manual = {...saved.recipe.manual};
  const recipe: DashboardRecipe = {...saved.recipe, manual};
  const birth = saved.conversationId || cid;
  const askCtx = {...ctx,conversationId:birth};
  await requireDashboardWorkspace(recipe.client);
  const {artifactsInHand} = await import('../capabilities/data');
  if (!(await artifactsInHand(askCtx)).some(a => a.id === aid)) throw new Error('Open the dashboard in its original conversation.');
  const {workbooks} = await import('../lib/workbook/client');
  const {profileHere} = await import('../lib/workbook/carry');
  const {stageDashboardFiles, withWorkbookRead} = await import('../capabilities/workbook');
  const {workbookDigest} = await import('../lib/workbook/contentDigest');
  const {fromBlob} = await import('../lib/workbook/zip');
  const staged: ColleagueWorkbook[] = [];
  const batch = stageDashboardFiles(birth,recipe.client,saved.folderId,staged);
  const missing:DateQuestion[] = [];
  for (const {binding,file,mode,reporting=[]} of updates) {
    if (missing.some(q => q.binding === binding)) continue;
    const bound = recipe.queries.filter(q => (q.source.sourceId ?? q.source.id) === binding && q.source.kind === 'workbook');
    if (!bound.length) throw new Error('That workbook is no longer on the dashboard.');
    const original = await resolveId(binding, askCtx, batch);
    if ('why' in original || original.kind !== 'workbook') throw new Error('The original workbook is unavailable.');
    if (original.source?.facts.origin) throw new Error('This file is already connected. Refresh its original connection.');
    const names = [...new Set(bound.map(q => String(q.query.sheet ?? q.source.sheet ?? '')))];
    let previous = recipe.manual?.[binding];
    if (!previous) {
      const initial = await profileHere(original.fileId,original.name);
      previous = {active:[{sourceId:binding,name:initial.name,hash:initial.contentDigest,...editionDates(initial,names)}],retired:[]};
    }
    const readPrior = async (e:WorkbookEdition) => {
      const prior = await resolveId(e.sourceId,askCtx,batch);
      if ('why' in prior || prior.kind !== 'workbook' || (e.sourceId === binding && prior.fileId !== original.fileId))
        throw new Error('Source access changed. Reopen the dashboard and try again.');
      return profileHere(prior.fileId,e.name);
    };
    const hash = await workbookDigest(fromBlob(file));
    const fileId = 'wb-week-' + aid + '-' + hash;
    if (previous.active.some(e => e.hash === hash)) continue;
    const profile = await withWorkbookRead(fileId, async () => {
      try { return await workbooks().profile(fileId); } catch { return workbooks().read(fileId,file.name,file); }
    });
    if (profile.status !== 'ready' || names.some(name => !profile.sheets.some(s => s.read && s.name === name))) throw new Error(file.name + ' does not supply every sheet used by this dashboard source.');
    // Older full replacements may have no period. Ask about the active
    // sheet, never a retired original or a same-named adjacent workbook.
    const active = previous.active[0];
    if (previous.active.length === 1 && !active.from && !previous.reporting) {
      const prior = await readPrior(active);
      let selected:DateChoice[];
      try { selected = chooseDates(binding,prior,names,reporting); }
      catch (error) {
        if (!(error instanceof ChooseReportingDate)) throw error;
        missing.push(...error.questions);
        continue;
      }
      if (selected.length) previous = {...previous, reporting:selected,
        active:[{...active,...editionDates(prior,names,selected)}]};
    }
    const edition = {sourceId:fileId,name:file.name,hash,...editionDates(profile,names,previous.reporting)};
    const family = applyEdition(previous,edition,mode);
    const priorEditions = mode === 'append' ? previous.active : family.retired.slice(previous.retired.length);
    await checkReplacementDays(priorEditions, profile, names,
      readPrior, (id, sheet, fields, heading) => workbooks().recordedDays(id, sheet, fields, heading),
      mode, bound, previous.reporting);
    staged.push({id:fileId,name:file.name,at:Date.now(),bytes:file.size,status:'ready',conversationOnly:true});
    manual[binding] = family;
  }
  if (missing.length) throw new ChooseReportingDate(missing);
  if (!staged.length) return {artifact:saved,changed:false};
  const publish = async (base: StandingArtifact) => ({
    artifact: await publishDashboardEdition(base, recipe, askCtx, false, batch), changed: true,
  });
  try { return await publish(saved); }
  catch (error) {
    if (!(error instanceof DashboardChanged)) throw error;
    const current = await getStandingArtifact(aid);
    if (!current || !sameUploadDestination(saved, current)) throw error;
    await requireDashboardWorkspace(recipe.client);
    if (!(await artifactsInHand(askCtx)).some(a => a.id === aid)) throw error;
    // Recalculate from the current sources and check the edition again at commit.
    return publish(current);
  }
}

export async function setDashboardTarget(ctx:CapCtx,cid:string,aid:string,key:string,target:DashboardTarget | undefined) {
  const saved=await getStandingArtifact(aid);
  if (!saved?.recipe || !saved.metrics?.some(m=>m.key===key)) throw new Error('This KPI is unavailable.');
  await requireDashboardWorkspace(saved.recipe.client);
  if(target && !validDashboardTarget(target)) throw new Error('The warning must fall outside the on-target range.');
  const targets={...saved.recipe.targets};
  if(target) targets[key]=target;
  else delete targets[key];
  return publishDashboardEdition(saved,{...saved.recipe,targets},{...ctx,conversationId:saved.conversationId || cid});
}

export async function editDashboardDesign(ctx:CapCtx, cid:string, aid:string, words:string, edit:DashboardEdit, selectedResult?:string) {
  return editDashboardBatch(ctx,cid,aid,[{words,edit,selectedResult}]);
}

export async function editDashboardBatch(ctx:CapCtx, cid:string, aid:string, changes:readonly {words:string;edit:DashboardEdit;selectedResult?:string}[]) {
  if (ctx.level==='client') throw new Error('This account has read-only dashboard access.');
  const {artifactsInHand} = await import('../capabilities/data');
  const load=async()=>{
    const board=(await artifactsInHand({...ctx,conversationId:cid})).find(a=>a.id===aid);
    if (!board?.recipe) throw new Error('Open the original dashboard to change its design.');
    await requireDashboardWorkspace(board.recipe.client);
    return {...board,recipe:board.recipe};
  };
  const publish=(board:Awaited<ReturnType<typeof load>>)=>publishDashboardEdition(board,
    applyDashboardEdits(board.recipe,changes),{...ctx,conversationId:board.conversationId || cid});
  const saved=await load();
  let next:HtmlArtifact;
  try { next=await publish(saved); }
  catch (error) {
    if (!(error instanceof DashboardChanged)) throw error;
    const current=await load();
    // A refresh can publish between the edit and its save. Repeat on the fresh
    // data only when the underlying recipe is still the one the person edited.
    const design=(r:DashboardRecipe)=>JSON.stringify({...r,choices:undefined});
    if (design(current.recipe)!==design(saved.recipe) || current.title!==saved.title) throw error;
    next=await publish(current);
  }
  const last=changes[changes.length-1]?.edit.board;
  if(last && typeof window!=='undefined') {
    const name=last.op==='rename' ? last.subject : last.page;
    const page=next.recipe?.pages?.find(p=>p.name.toLowerCase()===name.toLowerCase());
    window.dispatchEvent(new CustomEvent('luna-board-view',{detail:{artifact:aid,key:page ? 'page:'+page.name : 'overview'}}));
  }
  return next;
}

export async function dashboardWithSources(ctx:CapCtx, client:string, added:{
  id:string; title:string; sections:ConvReport['sections']; charts:Chart[]; queries:Binding[]; methods:NonNullable<DashboardRecipe['delivery']>;
}, saved?:HtmlArtifact) {
  await requireDashboardWorkspace(client);
  const original = saved?.recipe;
  const delivery = {...original?.delivery,...added.methods};
  const sources = await allSources();
  for (const q of original?.queries ?? []) {
    const id = q.source.sourceId ?? q.source.id;
    if (q.source.kind !== 'workbook' || delivery[id]) continue;
    const origin = sources.find(s=>s.id===id || s.facts.fileId===id)?.facts.origin;
    delivery[id] = origin ? origin.kind === 'link' ? 'link' : 'microsoft' : 'upload';
  }
  const report:ConvReport = original ? {...original.report,sections:[...original.report.sections,...added.sections]} :
    {id:added.id,title:added.title,form:'report',sections:added.sections,at:ctx.now,updated:ctx.now,version:1};
  const recipe:DashboardRecipe = {...original,client,report,delivery,charts:[...(original?.charts ?? []),...added.charts],queries:[...(original?.queries ?? []),...added.queries]};
  const connected = Object.values(added.methods).some(method=>method !== 'upload');
  if (saved) return publishDashboardEdition(saved,recipe,ctx,connected);
  const results = await askAll(recipe,sources,ctx,undefined,false);
  recipe.choices = sliceChoices(recipe.queries,results);
  const rendered = await htmlFor(recipe,report.title,results,undefined,undefined);
  await requireDashboardWorkspace(client);
  const {saveHtmlArtifact} = await import('./htmlArtifacts');
  if (!ctx.conversationId) throw new Error('Open a conversation to save this dashboard.');
  return saveHtmlArtifact(ctx.conversationId,report,rendered.html,recipe,rendered.metrics,undefined,connected);
}

async function publishDashboardEdition(saved:HtmlArtifact, recipe:DashboardRecipe, askCtx:CapCtx, startTracking = false, staged?: StagedDashboardFiles) {
  const sources = await allSources();
  const plain = await askAll(recipe,sources,askCtx,undefined,false,staged);
  recipe.choices = sliceChoices(recipe.queries,plain);
  for (const chart of recipe.charts) {
    const spec = chartNow(chart);
    if (spec.type !== 'pie') continue;
    const result = plain.get(spec.resultId)?.result;
    if (!result || result.groupsTotal !== result.groups.length || spec.compareResultId || (spec.measures?.length ?? 0) > 1 || result.groups.some(g=>Number(g.values[spec.measure]) < 0))
      throw new Error('A pie needs comparable non-negative parts of one whole. Keep this comparison as bars or select one suitable measure.');
  }
  const render = async (state: DashboardViewState | undefined) => {
    const slice = state && explorationOn(state) ? exploreSlice(recipe.view,state) : trackingSlice(recipe.view,state);
    const answers = sliceActive(slice) ? await askAll(recipe,sources,askCtx,slice,false,staged) : plain;
    return htmlFor(recipe,saved.title,answers,state?.hiddenKpis,slice);
  };
  const main = await render(saved.viewState?.pinned ? saved.viewState : undefined);
  const view = explorationOn(saved.viewState) ? await render(saved.viewState) : undefined;
  await requireDashboardWorkspace(recipe.client);
  const next = await patchHtmlArtifact(saved.id, a => {
    requireSameEdition(a,saved);
    return {...a,...(startTracking ? {tracking:'live' as const} : {}),recipe,html:main.html,metrics:main.metrics,viewHtml:view?.html,workbookRevision:undefined,updatedAt:Date.now(),recalculatedAt:Date.now()};
  }, staged);
  if (!next) throw new Error('The dashboard is no longer available.');
  return next;
}

/** They asked for the dashboard to keep updating, not for a one-off picture. */
export function wantsLiveTracking(words: string): boolean {
  return /\b(?:continuous(?:ly)?|keep tracking|live tracking|ongoing|track(?:ing)? changes|as (?:it|the data|the file) changes)\b/i.test(words)
    || (/\btrack\b/i.test(words) && /\b(?:kpis?|dashboard)\b/i.test(words));
}

export function dashboardTimes(artifact: Pick<HtmlArtifact, 'checkedAt' | 'recalculatedAt'>, live = true): string {
  const when = (n: number) => new Date(n).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [live && artifact.checkedAt ? 'Checked ' + when(artifact.checkedAt) : '', artifact.recalculatedAt ? 'Recalculated ' + when(artifact.recalculatedAt) : ''].filter(Boolean).join(' · ');
}

export function trackingAnswer(words: string, pending: boolean): boolean | undefined {
  const said = words.trim().toLowerCase().replace(/^(?:hey )?luna[, ]+/, '').replace(/[.!?]+$/, '').trim();
  if (/^(?:(?:yes[, ]+|please )?(?:track (?:it|this|changes|this dashboard)|(?:make|keep) (?:it|this dashboard) live|turn (?:on )?tracking(?: on)?))(?: please)?$/.test(said)) return true;
  if (/^(?:stop tracking(?: it| this dashboard)?|keep (?:a |the |this )?snapshot|keep it (?:static|as a snapshot))$/.test(said)) return false;
  if (pending && /^(?:yes|yep|yeah|sure|please do|yes[, ]+please)$/.test(said)) return true;
  if (pending && /^(?:no|nope|no[, ]+thanks|no[, ]+thank you)$/.test(said)) return false;
  return undefined;
}

/** The person explicitly supplies the original URL for an uploaded workbook. Validate every bound query
 * against that workbook before changing the file's recipe. Other artifacts and source records keep their bindings. */
export async function connectDashboardWorkbook(ctx: CapCtx, cid: string, aid: string, binding: string, url: string) {
  const artifact = await getStandingArtifact(aid);
  if (!artifact?.recipe || (await activeClientNow()).client !== artifact.recipe.client) throw new Error('Open the original customer workspace to link this workbook.');
  const bound = artifact.recipe.queries.filter(q => (q.source.sourceId ?? q.source.id) === binding);
  if (!bound.length) throw new Error('This workbook is no longer used by the dashboard.');
  const { fetchLink } = await import('../lib/fileLink/link');
  const { readQuietly } = await import('./readQuietly');
  const original = (await allSources()).find(s => s.id === binding || s.facts.fileId === binding);
  const birth = artifact.conversationId || cid;
  const expected = original ? await linkedInput(original,{...ctx,conversationId:birth}) : undefined;
  const file = await fetchLink(url);
  const linked = await readQuietly(file.file, { expected, origin: file.origin, conversationId: birth, client: original?.facts.client ?? artifact.recipe.client, lineId: original?.lineId, projectId: original?.projectId });
  if (!linked) throw new Error('I could not read that Excel workbook.');
  for (const b of bound) {
    const { sheet, ...q } = b.query as Partial<Query>;
    const result = await askSource({ ...ctx, conversationId: birth }, linked.sourceId, sheet ?? b.source.sheet, q as Omit<Query, 'sheet'>);
    if (!result.ok) throw new Error('The linked workbook does not supply the data used for “' + b.title + '”. Check the file, sheet and column names.');
  }
  await requireDashboardWorkspace(artifact.recipe.client);
  const next = await patchHtmlArtifact(aid, a => {
    requireSameEdition(a, artifact);
    if (!a.recipe) throw new Error('This dashboard no longer has a data connection.');
    return { ...a, updatedAt: Date.now(), recipe: { ...a.recipe, queries: a.recipe.queries.map(q =>
      (q.source.sourceId ?? q.source.id) === binding ? { ...q, source: { ...q.source, sourceId: linked.sourceId } } : q) } };
  });
  if (!next?.recipe?.queries.some(q => q.source.sourceId === linked.sourceId)) throw new Error('The dashboard changed during this check. Open it again to see its latest version.');
  return refreshDashboard(ctx, cid, aid, true);
}
