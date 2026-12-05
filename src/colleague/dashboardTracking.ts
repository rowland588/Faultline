import type { CapCtx } from '../capabilities/types';
import { allSources, askSource, resolveId } from '../capabilities/data';
import { getStudy, patchStudy } from '../db';
import { activeClientNow } from '../lib/activeClient';
import { chartNow, checkSection, type Chart, type ConvReport, type DataResult } from '../lib/data/outputs';
import { fileKey, sourceOf, type Source } from '../lib/data/sources';
import type { Query } from '../lib/workbook/query';
import { acceptsLine, acceptsPeriod, sliceChoices, withView, type DashboardChoices, type DashboardView } from './dashboardView';
import { getStandingArtifact, metricsFromResults, patchHtmlArtifact, type HtmlArtifact } from './htmlArtifacts';

type Binding = Pick<DataResult, 'id' | 'title' | 'source' | 'query'>;
export interface DashboardRecipe {
  report: ConvReport;
  charts: Chart[];
  queries: Binding[];
  client: string;
  /** The period and line last applied. Absent: the whole saved question. */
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
async function checkRemote(source: Source, ctx: CapCtx, force: boolean) {
  const origin = source.facts.origin;
  if (!origin) throw new Error('This source has no file connection.');
  const resolved = await resolveId(source.id, ctx);
  if ('why' in resolved) throw new Error(resolved.why);
  const key = JSON.stringify([ctx.conversationId, ctx.userId, fileKey(source)]);
  const now = Date.now();
  const previous = remoteChecks.get(key);
  if (previous && (previous.running || (!force && now - previous.at < 300000))) return previous.read;
  const check = async () => {
    const { readQuietly } = await import('./readQuietly');
    let change;
    if (origin.kind === 'link') {
      const { linkNewerThan } = await import('../lib/fileLink/link');
      const result = await linkNewerThan(origin);
      if (!result.newer) {
        // Upgrade historical records after their first full check. A browser timestamp is never an HTTP validator.
        if (JSON.stringify(origin.validator) !== JSON.stringify(result.origin.validator) || !!origin.privateMicrosoft !== !!result.origin.privateMicrosoft) {
          await patchStudy(source.id, cur => {
            const current = sourceOf(cur)?.facts;
            if (current?.origin?.kind !== 'link' || current.origin.url !== origin.url || current.origin.hash !== origin.hash) return {};
            return { facts: { ...cur.facts, source: { ...current, origin: result.origin } } };
          });
        }
        return;
      }
      change = result;
    } else {
      const { newerThan, download } = await import('../lib/microsoft/graph');
      const result = await newerThan(origin);
      if (!result.newer) return;
      change = await download({ ...result.item, name: source.facts.fileName }, origin.path);
    }
    const reading = await readQuietly(change.file, { origin: change.origin, versionOf: source.id, client: source.facts.client, lineId: source.lineId, projectId: source.projectId });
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
  const data = new TextEncoder().encode(JSON.stringify([1, title, recipe, versions]));
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

export class DashboardLinkNeeded extends Error {
  constructor(readonly binding: string, name: string) {
    super('I have an uploaded copy of “' + name + '”. Paste a link to the original Excel workbook here so I can track its changes.');
  }
}

async function requireDashboardWorkspace(client: string) {
  if ((await activeClientNow()).client !== client) throw new Error('Open the customer workspace where this dashboard was created.');
}

function requireSameEdition(current: HtmlArtifact, original: HtmlArtifact) {
  if (current.updatedAt !== original.updatedAt) throw new Error('The dashboard changed during this check. Open it again to see its latest version.');
}

export async function refreshDashboard(ctx: CapCtx, cid: string, id: string, enable = false, force = false, view?: DashboardView | null): Promise<HtmlArtifact> {
  const saved = await getStandingArtifact(id);
  if (!saved?.recipe) throw new Error('This dashboard has no data connection to regenerate from.');
  const recipe = saved.recipe;
  await requireDashboardWorkspace(recipe.client);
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
  if (revision && revision === saved.workbookRevision && saved.tracking === 'live' && saved.recalculatedAt) {
    if ((saved.checkedAt ?? 0) >= checkedAt) return saved;
    const updated = await patchHtmlArtifact(id, a => a.updatedAt === saved.updatedAt && a.workbookRevision === revision && (a.checkedAt ?? 0) < checkedAt ? { ...a, checkedAt } : a);
    if (!updated) throw new Error('This dashboard is no longer available.');
    return updated;
  }
  const askedView = view === undefined ? recipe.view : view === null ? undefined : view;
  const nextView: DashboardView | undefined = askedView && (askedView.period || askedView.line)
    ? { ...(askedView.period ? { period: askedView.period } : {}), ...(askedView.line ? { line: askedView.line } : {}) }
    : undefined;
  const queries = recipe.queries.map(q => ({ ...q, query: q.query as Partial<Query> }));
  if (nextView?.period && !queries.some(q => acceptsPeriod(q.query, nextView.period ?? ''))) {
    throw new Error(queries.some(q => q.query.time?.column) ? 'That period is not in this data.' : 'This data has no period to filter.');
  }
  if (nextView?.line && !queries.some(q => acceptsLine(q.query))) throw new Error('This data is not split by line.');
  const ask = async (useView: DashboardView | undefined) => {
    const found = new Map<string, DataResult>();
    for (const query of recipe.queries) {
      const { sheet, ...params } = withView(query.query as Partial<Query>, useView, ctx.now);
      const question = { ...params, ...(params.lookups ? { lookups: params.lookups.map(l => l.source ? { ...l, source: currentSource(l.source, sources) } : l) } : {}) } as Omit<Query, 'sheet'>;
      const sourceId = query.source.sourceId ?? query.source.id;
      const source = currentSource(sourceId, sources);
      if ((enable || saved.tracking === 'live') && query.source.kind === 'workbook' && !sources.find(s => s.id === source)?.facts.origin) throw new DashboardLinkNeeded(sourceId, query.source.name);
      const answer = await askSource({ ...askCtx, now: Date.now() }, source, sheet ?? query.source.sheet, question);
      if (!answer.ok) throw new Error(query.source.name + ' — ' + (answer.why === 'cannot' ? 'a required column is missing.' : answer.why));
      found.set(query.id, { ...query, at: ctx.now, result: answer.result, source: { ...query.source, id: answer.id, name: answer.name } });
    }
    return found;
  };
  const needChoices = view !== undefined || force || enable || !recipe.choices;
  const plain = needChoices ? await ask(undefined) : undefined;
  const choices = plain ? sliceChoices(queries, plain) : recipe.choices;
  const results = nextView && plain ? await ask(nextView) : plain ?? await ask(nextView);
  const charts = new Map(recipe.charts.map(c => [c.id, c]));
  const sections = recipe.report.sections.map(s => {
    const checked = checkSection(s, results, charts, false);
    if (!checked.ok) throw new Error(checked.why);
    return checked.s;
  });
  const report = { ...recipe.report, title: saved.title, sections };
  const [{ reportHtml }, { studyPictures }] = await Promise.all([import('../lib/data/reportHtml'), import('../lib/data/studyPicture')]);
  const html = await reportHtml({ dashboard: true, report, charts, results, pictures: await studyPictures(report), printed: new Date().toLocaleDateString('en-GB') }).text();
  const metrics = metricsFromResults(results.values());
  const tracking = enable || saved.tracking === 'live' ? 'live' as const : saved.tracking;
  await requireDashboardWorkspace(recipe.client);
  const recipeNext: DashboardRecipe = { ...recipe, ...(choices ? { choices } : {}) };
  if (nextView) recipeNext.view = nextView;
  else delete recipeNext.view;
  const revisionNext = live ? await workbookRevision(recipeNext, saved.title, sources) : undefined;
  const sameRecipe = JSON.stringify(recipe.view ?? null) === JSON.stringify(recipeNext.view ?? null) && JSON.stringify(recipe.choices ?? null) === JSON.stringify(recipeNext.choices ?? null);
  const recalculatedAt = Date.now();
  const changed = saved.html !== html || saved.tracking !== tracking || !sameRecipe || JSON.stringify(saved.metrics ?? []) !== JSON.stringify(metrics);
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
    return { ...a, html, recipe: kept, ...(tracking ? { tracking } : {}), metrics, workbookRevision: revisionNext, ...(live ? { checkedAt } : {}), recalculatedAt, updatedAt: Date.now(), refreshedAt: Date.now() };
  });
  if (!next) throw new Error('This dashboard is no longer available.');
  return next;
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
  const file = await fetchLink(url);
  const original = (await allSources()).find(s => s.id === binding || s.facts.fileId === binding);
  const birth = artifact.conversationId || cid;
  const linked = await readQuietly(file.file, { origin: file.origin, conversationId: birth, client: original?.facts.client ?? artifact.recipe.client, lineId: original?.lineId, projectId: original?.projectId });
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
