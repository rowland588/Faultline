import type { CapRef } from '../capabilities/types';
import { outputsOfConversation } from '../capabilities/data';
import { getStudy } from '../db';
import type { ToolStudy } from '../lib/study';
import { chartNow, checkSection, resultLineId, seriesOf, type Chart, type ConvReport, type DataResult, type ReportSection } from '../lib/data/outputs';
import { factsOfConversation, turnsOfConversation, type ColleagueTurn } from './conversation';
import { replyChartItems } from './autoChart';
import { activeClientNow } from '../lib/activeClient';
import { dashboardRecipe } from './dashboardTracking';
import { getStandingArtifact, metricsFromResults, saveHtmlArtifact } from './htmlArtifacts';

export type WorkRef = CapRef | { kind: 'visuals' | 'artifact'; id: string; label: string; href: '' };
export interface VisualOutputs { results: ReadonlyMap<string, DataResult>; charts: ReadonlyMap<string, Chart>; reports: readonly ConvReport[]; by?: string }

/** Follow the exact chart version the person was looking at when filing its action. */
export function findingLine(refs: readonly CapRef[], outputs: VisualOutputs): string | undefined {
  const results = new Set<string>();
  for (const ref of refs) {
    const [id, version] = ref.id.split('@');
    if (ref.kind === 'result') results.add(id);
    if (ref.kind === 'chart') {
      const chart = outputs.charts.get(id);
      const spec = chart && (version ? chart.versions[Number(version)-1] : chartNow(chart));
      if (spec) {
        results.add(spec.resultId);
        if (spec.compareResultId) results.add(spec.compareResultId);
      }
    }
    if (ref.kind === 'convreport') {
      const report = outputs.reports.find(r => r.id === id && (!version || r.version === Number(version)));
      for (const section of report?.sections ?? []) for (const evidence of section.evidence ?? []) results.add(evidence);
    }
  }
  const lines = new Set([...results].map(id => {
    const result = outputs.results.get(id);
    return result && resultLineId(result);
  }));
  return lines.size === 1 ? [...lines][0] : undefined;
}

export function requestByReply(turns: readonly ColleagueTurn[]) {
  const requests = new Map<string, string>();
  let words = '';
  const operations = new Map<string, string>();
  for (const turn of turns) {
    if (turn.struck) continue;
    if (turn.kind === 'typed' || turn.kind === 'said') words = turn.text ?? turn.heard ?? '';
    if (turn.kind === 'typed' || turn.kind === 'said') operations.set(turn.id, words);
    if (turn.kind === 'reply') {
      requests.set(turn.id, turn.inReplyTo ? operations.get(turn.inReplyTo) ?? '' : words);
      words = '';
    }
  }
  return requests;
}

export function visualsOf(turn: ColleagueTurn, request: string, outs: VisualOutputs) {
  const steps = turn.used ?? [];
  const charts = replyChartItems(request, steps, outs.results, outs.charts);
  const reports = new Map<string, ConvReport>();
  const forms = new Map<string, CapRef>();
  for (const s of steps) {
    if (s.status !== 'done') continue;
    for (const ref of s.refs) {
      if (ref.kind === 'convreport') {
        const [id, version] = ref.id.split('@');
        const report = outs.reports.find(r => r.id === id && (!version || r.version === Number(version)));
        if (report?.sections.length) reports.set(report.id, report);
      }
      if (ref.kind === 'study' && /^\/(?!\/)/.test(ref.href) && (s.name === 'make_record' || s.name === 'write_document' || s.name === 'show_work')) forms.set(ref.id, ref);
    }
  }
  return { charts, reports: [...reports.values()], forms: [...forms.values()] };
}

/** Only direct conversions of existing work go to the local exporter. Bespoke analysis stays with Luna. */
export function dashboardRequest(text: string) {
  const words = text.toLowerCase().trim().replace(/^(?:hey\s+)?luna[,\s]+/, '').replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
  return /^(?:(?:please|can you|could you|would you)\s+)*(?:turn|convert|make|create|build|save|put|export)\s+(?:(?:me|us)\s+)?(?:(?:these|those|the|this|that|my|our|all the|all these|all those)\s+(?:graphs?|charts?|diagrams?|visuals?|figures?|results?|report|presentation)|them|it|this|that)?\s*(?:(?:as|into|in|to)\s+)?(?:a |an |the )?(?:interactive |animated )?(?:html\s+)?dashboard(?:\s+(?:of|from|with|for)\s+(?:these|those|the|this|that)(?:\s+(?:graphs?|charts?|diagrams?|visuals?|figures?|results?|report|presentation))?)?(?:\s+(?:in|to) artifacts)?(?:,? please)?$/i.test(words);
}

export function galleryRef(id: string, label = 'Visuals'): WorkRef { return { kind: 'visuals', id, label, href: '' }; }
export function artifactRef(id: string, label: string): WorkRef { return { kind: 'artifact', id, label, href: '' }; }

// Only pass a late upload acknowledgement when the immediately preceding
// answer already used every one of its files. Never search older analyses by name.
export function dashboardReply(turns: readonly ColleagueTurn[], results: ReadonlyMap<string, Pick<DataResult,'source'>>) {
  let index = turns.length-1;
  while (index>=0 && turns[index].kind!=='reply') index--;
  const latest = turns[index];
  if (!latest?.uploadReceipt || latest.answering) return latest;
  const receipts = [];
  while (index>=0) {
    const t = turns[index];
    if (t.kind!=='reply' || !t.workbookReceipt || !t.uploadReceipt?.fileIds.length) break;
    receipts.push(t.uploadReceipt);
    index--;
  }
  const prior = turns[index];
  if (prior?.kind!=='reply' || prior.answering || prior.struck || prior.artifactId) return latest;
  const used = new Set<string>();
  for (const step of prior.used ?? []) {
    if (step.status!=='done') continue;
    for (const ref of step.refs) {
      const src = ref.kind==='result' && results.get(ref.id)?.source;
      if (src && src.kind==='workbook') used.add(src.id);
    }
  }
  return receipts.every(r=>r.started<=prior.at && r.fileIds.every(id=>used.has(id))) ? prior : latest;
}

export class MissingVisualEvidence extends Error {}

export async function makeVisualDashboard(study: ToolStudy, sourceTurn?: string, briefing = false) {
  const turns = turnsOfConversation(factsOfConversation(study)).filter(t => !t.struck);
  const requests = requestByReply(turns);
  const outputs = outputsOfConversation(study);
  const outs = { results: new Map(outputs.results.map(r => [r.id, r])), charts: new Map(outputs.charts.map(c => [c.id, c])), reports: outputs.reports };
  let turn = sourceTurn ? turns.find(t=>t.kind==='reply' && t.id===sourceTurn) : dashboardReply(turns,outs.results);
  if (!turn || (turn.answering && turn.id !== sourceTurn)) return null;
  // A saved-file receipt refers to the reply used to build that file, even if the
  // person chose an older reply. Do not borrow figures from another analysis.
  if (!sourceTurn && turn.artifactId) {
    const artifact = await getStandingArtifact(turn.artifactId);
    const origin = artifact?.conversationId === study.id && /^(?:dashboard|briefing)-(.+)$/.exec(artifact.reportId);
    if (origin) turn = turns.find(t => t.kind === 'reply' && t.id === origin[1]);
  }
  if (!turn) return null;
  const visual = visualsOf(turn, requests.get(turn.id) ?? '', outs);
  // A spoken answer may contain a grouped result without a chart. The export
  // request is enough to plot those saved figures without querying again.
  if (!visual.charts.length && !visual.reports.length) {
    visual.charts = replyChartItems('Show charts', turn.used ?? [], outs.results, outs.charts);
    if (briefing && !visual.charts.length) return null;
  }
  const charts = new Map(outs.charts);
  const sections: ReportSection[] = [];
  for (const report of visual.reports) sections.push(...report.sections);
  const included = new Set(sections.map(s => s.chartId));
  for (const { chart, spec, version, label } of visual.charts) {
    if (included.has(chart.id) && version === chart.versions.length) continue;
    const chartId = 'view-' + sections.length;
    charts.set(chartId, { ...chart, id: chartId, versions: [spec] });
    sections.push({ id: chartId, kind: 'chart', chartId, heading: label, evidence: [spec.resultId] });
  }
  if (!briefing) {
    const covered = new Set(sections.flatMap(s => [s.resultId, ...(s.evidence ?? [])]));
    for (const section of sections) {
      const chart = section.chartId && charts.get(section.chartId);
      if (chart) {
        const spec = chartNow(chart);
        covered.add(spec.resultId);
        if (spec.compareResultId) covered.add(spec.compareResultId);
      }
    }
    for (const step of turn.used ?? []) {
      if (step.status !== 'done') continue;
      for (const ref of step.refs) {
        const result = ref.kind === 'result' && outs.results.get(ref.id);
        if (!result || covered.has(result.id)) continue;
        covered.add(result.id);
        sections.push({id:'result-' + result.id, kind:'table', heading:result.title, resultId:result.id, evidence:[result.id]});
      }
    }
  }
  if (!sections.length) return null;
  const verified = sections.map(section => {
    if (section.kind !== 'chart' && section.kind !== 'table') return section;
    const checked = checkSection(section, outs.results, charts);
    if (!checked.ok) throw new MissingVisualEvidence(checked.why);
    return checked.s;
  });
  const now = Date.now();
  const first = visual.charts[0];
  const measure = first && outs.results.get(first.spec.resultId)?.result.measures[first.spec.measure];
  const fileIds = new Set(sections.flatMap(s => s.evidence ?? []).map(id => outs.results.get(id)?.source).flatMap(source => source ? [source.sourceId ?? source.id] : []));
  const subject = visual.reports[0]?.title ?? (!briefing && fileIds.size > 1 ? 'Operations' : undefined) ?? measure?.replace(/^sum of /i, '') ?? first?.spec.title ?? sections[0]?.heading ?? 'Analysis';
  const title = (subject.length > 6 && subject === subject.toUpperCase() ? subject[0] + subject.slice(1).toLowerCase() : subject) + (briefing ? ' briefing' : ' dashboard');
  const report: ConvReport = { id: (briefing ? 'briefing-' : 'dashboard-') + turn.id, title, form: briefing ? 'presentation' : 'report', at: now, updated: now, version: 1, sections: verified };
  const [{ reportHtml }, { studyPictures }] = await Promise.all([import('../lib/data/reportHtml'), import('../lib/data/studyPicture')]);
  const html = await reportHtml({ report, charts, results: outs.results, pictures: await studyPictures(report), printed: new Date(now).toLocaleDateString('en-GB'), dashboard: !briefing }).text();
  const recipe = briefing ? undefined : dashboardRecipe(report, charts, outs.results, (await activeClientNow()).client);
  const used = recipe ? recipe.queries.map(q => outs.results.get(q.id)).filter((r): r is NonNullable<typeof r> => !!r) : [];
  const artifact = await saveHtmlArtifact(study.id, report, html, recipe, metricsFromResults(used));
  const names = sections.filter(s => ['chart','process','table'].includes(s.kind)).map(s => s.heading);
  const reportChart = charts.get(sections.find(s => s.chartId)?.chartId ?? '');
  const firstSpec = first?.spec ?? (reportChart && chartNow(reportChart));
  const series = firstSpec && seriesOf(firstSpec, outs.results);
  const finding = series && !('why' in series) ? series.finding : undefined;
  return { artifact, names, finding };
}

export async function dashboardFromChat(cid: string, sourceTurn?: string, briefing = false) {
  const study = await getStudy(cid);
  if (!study || study.deletedAt) throw new Error('This conversation is unavailable.');
  return makeVisualDashboard(study, sourceTurn, briefing);
}

export function savedDashboardWords(saved: NonNullable<Awaited<ReturnType<typeof makeVisualDashboard>>>) {
  if (saved.artifact.tracking === 'live') return `“${saved.artifact.title}” is already tracking its source in Artifacts. Open it for the latest figures.`;
  const names = saved.names.slice(0, 3).join(', ');
  return `I saved “${saved.artifact.title}” in Artifacts. ${names ? 'Explore ' + names + (saved.names.length > 3 ? ' and the other views' : '') + '.' : 'Open it to explore the saved report.'}${saved.finding ? ' ' + saved.finding : ''}${saved.artifact.recipe && !saved.artifact.tracking ? ' Do you want this dashboard to track changes in its source data?' : ''}`;
}
