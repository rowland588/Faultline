/* Independent Luna artifacts — dashboards, HTML reports and generated output.
 * Chat is the birthplace only. Each file is its own talk study (`facts.lunaArtifact`),
 * listed in Artifacts, and survives the conversation that made it. Leftover copies
 * still stored on a conversation are listed until they are lifted. */
import { getStudy, listAllStudies, patchStudy, putStudy } from '../db';
import { savedFilmPreview } from './lessonFilmPlayer';
import { uid } from '../lib/ids';
import { dashboardMeasures } from '../lib/data/dashboardAnalysis';
import type { DataResult } from '../lib/data/outputs';
import type { ToolStudy } from '../lib/study';
import type { StagedDashboardFiles } from '../capabilities/workbook';
import { customerKey } from '../lib/customers';
import type { ConvReport } from '../lib/data/outputs';
import { isConversation } from './conversation';

export type HtmlArtifact = NonNullable<ToolStudy['facts']['htmlArtifacts']>[number];
export type StandingArtifact = HtmlArtifact & {
  conversationId: string;
  studyId: string;
  client?: string;
  folderId?: string;
};

export const htmlArtifactsOf = (s: Pick<ToolStudy, 'facts'>): HtmlArtifact[] => (s.facts.htmlArtifacts ?? []).filter(a => !a.deletedAt);
export const htmlArtifactBlob = (a: HtmlArtifact): Blob => new Blob([a.html], { type: 'text/html;charset=utf-8' });

export const isLunaArtifact = (s: Pick<ToolStudy, 'tool' | 'facts'>): boolean =>
  s.tool === 'talk' && (s.facts as { lunaArtifact?: unknown }).lunaArtifact === true;

const birthplaceOf = (s: Pick<ToolStudy, 'id' | 'facts'>): string =>
  (s.facts as { conversationId?: string }).conversationId ?? '';

const clientOf = (s: Pick<ToolStudy, 'facts'>): string | undefined =>
  (s.facts as { client?: string }).client;

const folderOf = (s: Pick<ToolStudy, 'facts'>): string | undefined =>
  (s.facts as { projectId?: string }).projectId ?? (s.facts as { folderId?: string }).folderId;

export function metricsFromResults(results: Iterable<DataResult>): { key: string; label: string; value: string }[] {
  const metrics = dashboardMeasures([...results]);
  return metrics.map(m => {
    const matches = metrics.filter(other => other.metric === m.metric);
    const label = matches.length === 1 ? m.metric : m.metric + ' · ' + m.source;
    const sameSource = matches.filter(other => other.source === m.source);
    return {key: m.key, label: sameSource.length > 1 ? label + ' · ' + m.title : label, value:m.value};
  });
}

function asStanding(s: ToolStudy, a: HtmlArtifact, conversationId: string): StandingArtifact {
  const client = clientOf(s);
  const folderId = folderOf(s);
  return { ...a, conversationId, studyId: s.id, ...(client ? { client } : {}), ...(folderId ? { folderId } : {}) };
}

export async function standingArtifacts(studies?: readonly ToolStudy[]): Promise<StandingArtifact[]> {
  const all = studies ?? await listAllStudies();
  const byId = new Map(all.map(s => [s.id, s]));
  const out: StandingArtifact[] = [];
  const seen = new Set<string>();
  for (const s of all) {
    if (s.deletedAt || !isLunaArtifact(s)) continue;
    for (const a of htmlArtifactsOf(s)) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      const birth = birthplaceOf(s);
      const artifact = asStanding(s, a, birth);
      const project = artifact.folderId ?? (birth ? folderOf(byId.get(birth) ?? { facts: {} }) : undefined);
      out.push(project ? { ...artifact, folderId: project } : artifact);
    }
  }
  for (const s of all) {
    if (s.deletedAt || isLunaArtifact(s) || !isConversation(s)) continue;
    for (const a of htmlArtifactsOf(s)) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      out.push(asStanding(s, a, s.id));
    }
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}

export async function getStandingArtifact(id: string): Promise<StandingArtifact | undefined> {
  return (await standingArtifacts()).find(a => a.id === id);
}

async function writeStanding(artifact: HtmlArtifact, extra: { conversationId?: string; client?: string; folderId?: string } = {}): Promise<void> {
  const existing = await getStudy(artifact.id);
  const keep = existing && isLunaArtifact(existing) ? existing : undefined;
  const conversationId = extra.conversationId || birthplaceOf(keep ?? { id: artifact.id, facts: {} });
  const client = extra.client || (keep ? clientOf(keep) : undefined);
  const folderId = extra.folderId || (keep ? folderOf(keep) : undefined);
  const t = Date.now();
  await putStudy({
    id: artifact.id,
    tool: 'talk',
    name: artifact.title,
    facts: {
      ...(keep?.facts ?? {}),
      lunaArtifact: true,
      ...(conversationId ? { conversationId } : {}),
      ...(client ? { client } : {}),
      ...(folderId ? { folderId, projectId: folderId } : {}),
      htmlArtifacts: [artifact],
    } as ToolStudy['facts'],
    uses: keep?.uses ?? [],
    startedAt: keep?.startedAt ?? artifact.at,
    createdAt: keep?.createdAt ?? artifact.at,
    updatedAt: t,
  });
}

// An approved extract is independent of the live recipe. The internal
// parent reference stays out of the downloadable HTML.
export async function storeApprovedReview(parent:StandingArtifact, sourceIds:string[], html:string, detail:boolean) {
  const id=uid(), now=Date.now();
  const date=new Date(now).toLocaleString('en-GB',{timeZone:'UTC',hour12:false});
  const title='Approved review · '+(detail?'Line detail':'Summary')+' · '+date+' UTC';
  const approvedReview={dashboardId:parent.id,dashboardUpdatedAt:parent.updatedAt,sourceIds};
  await writeStanding({id,reportId:id,reportVersion:1,title,html,at:now,updatedAt:now,approvedReview},
    {conversationId:parent.conversationId,client:parent.client || parent.recipe?.client,folderId:parent.folderId});
  const saved=await getStandingArtifact(id);
  if(saved?.html!==html || saved.approvedReview?.dashboardId!==parent.id)
    throw Error('Could not confirm the saved copy. Check Artifacts before trying again.');
  return saved;
}

export async function patchHtmlArtifact(id: string, change: (a: HtmlArtifact) => HtmlArtifact, staged?: StagedDashboardFiles): Promise<HtmlArtifact | undefined> {
  const found = await getStandingArtifact(id);
  if (!found) return undefined;
  let next: HtmlArtifact | undefined;
  // Read and mutate the current edition in the same IndexedDB transaction.
  // This also works for older artifacts still stored inside a conversation.
  await patchStudy(found.studyId, current => {
    const saved = htmlArtifactsOf(current).find(a => a.id === id);
    if (staged) {
      const birth = isLunaArtifact(current) ? birthplaceOf(current) : current.id;
      const client = clientOf(current), folder = folderOf(current);
      if (!saved || (birth && birth !== staged.id) || (folder && folder !== staged.folderId)
        || (client && customerKey(client) !== customerKey(staged.client)))
        throw new Error('The dashboard changed during this check. Open it again.');
    }
    if (!saved) return {};
    const changed = change(saved);
    if (changed === saved) { next = saved; return {}; }
    const edition = { ...changed, updatedAt: Math.max(changed.updatedAt, saved.updatedAt + 1) };
    next = edition;
    return {
      ...(isLunaArtifact(current) ? { name: edition.title } : {}),
      facts: { ...current.facts, htmlArtifacts: (current.facts.htmlArtifacts ?? []).map(a => a.id === id ? edition : a) },
    };
  }, staged);
  return next;
}

/** Lift leftover conversation copies onto independent records, then tombstone the copies. */
export async function liftHtmlArtifactsFromChat(conversationId: string): Promise<void> {
  const s = await getStudy(conversationId);
  if (!s) return;
  const arts = htmlArtifactsOf(s);
  if (!arts.length) return;
  for (const a of arts) {
    await writeStanding(a, { conversationId, client: clientOf(s), folderId: folderOf(s) });
  }
  const at = Date.now();
  await patchStudy(conversationId, cur => ({
    facts: {
      ...cur.facts,
      htmlArtifacts: (cur.facts.htmlArtifacts ?? []).map(a => a.deletedAt ? a : { ...a, deletedAt: at, updatedAt: at }),
    },
  }));
}

export async function saveHtmlArtifact(conversationId: string, report: ConvReport, html: string, recipe?: HtmlArtifact['recipe'], metrics?: HtmlArtifact['metrics'], format?: HtmlArtifact['format'], startTracking = false): Promise<HtmlArtifact> {
  const birth = await getStudy(conversationId);
  const existing = (await standingArtifacts()).find(a => a.reportId === report.id && a.conversationId === conversationId)
    ?? htmlArtifactsOf(birth ?? { facts: {} }).find(a => a.reportId === report.id);
  if (existing?.tracking === 'live' && recipe) return existing;
  const now = Date.now();
  const saved: HtmlArtifact = existing ? {
    ...existing,
    ...(format ? { format } : {}),
    ...(recipe ? { recipe } : {}),
    ...(metrics ? { metrics } : existing.metrics ? { metrics: existing.metrics } : {}),
    html,
    reportVersion: report.version,
    updatedAt: now,
  } : {
    id: uid(),
    ...(format ? { format } : {}),
    ...(recipe ? { recipe } : {}),
    ...(metrics ? { metrics } : {}),
    ...(startTracking ? {tracking:'live' as const} : {}),
    reportId: report.id,
    reportVersion: report.version,
    title: report.title.slice(0, 80),
    html,
    at: now,
    updatedAt: now,
  };
  await writeStanding(saved, { conversationId, client: birth ? clientOf(birth) : undefined, folderId: birth ? folderOf(birth) : undefined });
  if (birth) {
    await patchStudy(conversationId, cur => {
      const all = cur.facts.htmlArtifacts ?? [];
      if (!all.some(a => a.id === saved.id && !a.deletedAt)) return {};
      return { facts: { ...cur.facts, htmlArtifacts: all.map(a => a.id === saved.id ? { ...a, deletedAt: now, updatedAt: now } : a) } };
    });
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('luna-artifact-saved', { detail: saved.id }));
  return saved;
}

export async function renameHtmlArtifact(_conversationId: string, id: string, title: string): Promise<void> {
  const name = title.trim().slice(0, 80);
  if (!name) return;
  await patchHtmlArtifact(id, a => ({ ...a, title: name, updatedAt: Date.now() }));
}

export async function deleteHtmlArtifact(_conversationId: string, id: string): Promise<() => Promise<void>> {
  const found = await getStandingArtifact(id);
  if (!found) return async () => { /* already gone */ };
  const at = Date.now();
  const study = await getStudy(found.studyId);
  if (study && isLunaArtifact(study)) {
    await writeStanding({ ...found, deletedAt: at, updatedAt: at }, found);
    return async () => { await writeStanding({ ...found, deletedAt: undefined, updatedAt: Date.now() }, found); };
  }
  await patchStudy(found.conversationId, cur => ({
    facts: { ...cur.facts, htmlArtifacts: (cur.facts.htmlArtifacts ?? []).map(a => a.id === id ? { ...a, deletedAt: at, updatedAt: at } : a) },
  }));
  return async () => {
    await patchStudy(found.conversationId, cur => ({
      facts: { ...cur.facts, htmlArtifacts: (cur.facts.htmlArtifacts ?? []).map(a => a.id === id ? { ...a, deletedAt: undefined, updatedAt: Date.now() } : a) },
    }));
  };
}

/* Keep the saved edition, date and words of an earlier Luna guide. Add its figure only when
 * the owning conversation still contains exactly the edition used to make the file. */
export async function illustratedHtml(html: string, cid: string, reportId: string, version: number): Promise<string> {
  if (!html.includes('<body class="document">') || html.includes('data-guide-layout="5"') || !html.includes('class="contents"')) return html;
  try {
    const study = await getStudy(cid);
    if (!study || study.deletedAt) return html;
    const { outputsOfConversation } = await import('../capabilities/data');
    const report = outputsOfConversation(study).reports.find(r => r.id === reportId && r.version === version);
    if (!report) return html;
    const { guideFigure, guideFigureHtml, guideSectionFigure } = await import('../lib/data/guideFigures');
    const lead = guideFigure(report);
    const { default: styles } = await import('../lib/data/guideFigures.css?inline');
    const parsed = new DOMParser().parseFromString(html,'text/html');
    const main = parsed.querySelector('main.wrap'), nav = main?.querySelector(':scope > nav.contents');
    if (!main || !nav) return html;
    const edition = main.getAttribute('data-guide-layout');
    if (edition && !['2','3','4'].includes(edition)) return html;
    main.querySelector(':scope > figure[data-guide-figure]')?.remove();
    if (lead) nav.insertAdjacentHTML('beforebegin',guideFigureHtml(lead));
    const { lessonReading } = await import('../lib/data/learningMap');
    report.sections.forEach((s,index)=>{
      const inset=guideSectionFigure(report,s), body=main.querySelector('#s'+(index+1)+' > .slide-body');
      if (!body) return;
      if (inset && !body.querySelector('[data-guide-figure="'+inset.kind+'"]')) body.insertAdjacentHTML('afterbegin',guideFigureHtml(inset));
      const reading=lessonReading(report,s), first=body.querySelector(':scope > p');
      if (!reading || !first || first.children.length || !first.textContent?.startsWith(reading.lead) || body.querySelector('.lg-reading')) return;
      const extra=first.textContent.slice(reading.lead.length).trim();
      first.textContent=reading.lead;
      body.prepend(first);
      const details=parsed.createElement('details'), summary=parsed.createElement('summary');
      details.className='lg-reading'; summary.textContent='Detail and examples'; details.append(summary);
      if (extra) {const p=parsed.createElement('p');p.textContent=extra;details.append(p);}
      for (const node of body.querySelectorAll(':scope > p,:scope > ul,:scope > ol')) if(node!==first && !node.className) details.append(node);
      if(details.childElementCount>1) body.append(details);
    });
    const sheet = parsed.createElement('style');
    sheet.textContent=styles;
    parsed.head.append(sheet);
    main.setAttribute('data-guide-layout','5');
    return '<!doctype html>'+parsed.documentElement.outerHTML;
  } catch { return html; }
}

export async function illustratedArtifact(artifact: HtmlArtifact, cid: string): Promise<HtmlArtifact> {
  const film = !artifact.recipe && await savedFilmPreview(artifact.html, artifact.format);
  const html = film || (artifact.recipe ? artifact.html : await illustratedHtml(artifact.html, cid, artifact.reportId, artifact.reportVersion));
  return html === artifact.html ? artifact : { ...artifact, html };
}

export async function downloadableArtifact(artifact: HtmlArtifact, cid: string) {
  return dashboardDownload(await illustratedArtifact(artifact, cid), cid);
}

/** A live download opens the same authenticated dashboard and reruns its tracked queries on that device. */
export function dashboardDownload(artifact: HtmlArtifact, _cid?: string): Blob {
  if (artifact.tracking !== 'live') return htmlArtifactBlob(artifact);
  const link = new URL(window.location.pathname, window.location.origin);
  link.hash = '/ai?' + new URLSearchParams({ work: 'artifact:' + artifact.id });
  const url = link.href.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return new Blob([`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${url}"><title>Live dashboard · Luna</title></head><body><p><a href="${url}">Open your live dashboard in Luna</a></p><p>Sign in to view the latest available source data.</p></body></html>`], { type: 'text/html;charset=utf-8' });
}

/** Audience demos own their artifacts independently of the operator's active customer and chat. */
export async function saveRoomArtifact(report: ConvReport, html: string, format?: HtmlArtifact['format']) {
  const id = 'demo-' + report.id;
  await writeStanding({ id, ...(format ? { format } : {}), reportId:report.id, reportVersion:report.version, title:report.title, html, at:report.at, updatedAt:report.updated });
}
