/* A film from an ask. A named lesson uses that lesson. OEE uses the loss engine.
 * "Of this" uses the chart already in the conversation. Nothing else is swapped in. */
import {documentFilmRequest,documentScenes} from './documentFilm';
import { uid } from '../lib/ids';
import { getStudy } from '../db';
import { outputsOfConversation } from '../capabilities/data';
import { findingOf, seriesOf, type Chart, type ChartSpec, type ConvReport, type DataResult, type Series } from '../lib/data/outputs';
import { factsOfConversation, turnsOfConversation, type ColleagueTurn } from './conversation';
import { replyChartItems } from './autoChart';
import { requestByReply } from './visualWork';
import { filmDocument } from './lessonFilmPlayer';
import { runLossEngine } from '../lib/lossEngine/runLossEngine';
import type { LossEngineReport } from '../lib/lossEngine/types';
import { methodRecords } from '../catalogue/methodIndex';
import { libraryDocument, writingRequest } from './knowledgeDocuments';
import { findKept, mediaLibrary, type KeptMedia } from './mediaLibrary';
import { findLibraryFilm } from './filmLibrary';
import { getStandingArtifact, saveHtmlArtifact, type HtmlArtifact } from './htmlArtifacts';

const command = (s: string) => s.trim().replace(/^(?:(?:hey\s+)?luna[, ]+)?(?:please[, ]+)?(?:(?:can|could|would) you\s+)?(?:please\s+)?/i, '').replace(/[.!?]+$/, '').trim();

export interface FilmAsk { document?:boolean; report?:string; subject: string; ofThis: boolean; oneChart?: boolean; turnId?: string; chartId?: string }

/** A request to make a film. A film jam on a machine is not one. */
export function filmRequest(words: string): FilmAsk | undefined {
  const input = command(words);
  if (/\b(?:film|video)\s+(?:jam|break|breaks|splice|tear|wrap|too thin)/i.test(input)) return;
  if(/^(?:turn|convert|transform|make) (?:this|that|it) (?:into|to) (?:a |an )?(?:short )?(?:training )?(?:film|video)$/i.test(input))
    return {subject:'',ofThis:true};
  if(documentFilmRequest(input))return {subject:'',ofThis:false,document:true};
  const made = /^(?:make|create|build|produce|give)\s+(?:(?:me|us)\s+)?(?:a\s+|an\s+|the\s+)?(?:short\s+)?(?:educational\s+|training\s+)?(?:film|video|movie|animation)(?:\s+(?:on|about|of|explaining|for))?\s*(.*)$/i.exec(input);
  const animated = /^animate(?:\s+(.+))?$/i.exec(input);
  if (!made && !animated) return;
  const subject = (made ? made[1] : animated?.[1] ?? 'this').replace(/^(?:me|us)\s+/i, '').trim();
  if (/^(?:this|that|these|those|it|them|all of these|(?:the |these |those |both |all (?:the )?)?(?:graphs|charts|results|findings))$/i.test(subject)) return { subject: '', ofThis: true };
  if (/^(?:(?:this|that|the)\s+)?(?:chart|graph|result|finding)$/i.test(subject)) return { subject: '', ofThis: true, oneChart: true };
  const named = /^(?:the\s+)?(?:chart|graph)\s+(.+)$|^(?:the\s+)?(.+?)\s+(?:chart|graph)$/i.exec(subject);
  if (named) return { subject: (named[1] ?? named[2]).trim(), ofThis: true, oneChart: true };
  if (animated) return;
  return { subject, ofThis: false };
}

/** A labelled example. Not a line, and not an OEE typed by hand. */
export const EXAMPLE_SHIFT = {
  sigmaMinutes: 480,
  goodPacks: 14000,
  economics: { crew: 4, wagePencePerHour: 1500, burdenThousandths: 1000, ratePerMin: 50 },
  structure: { breaksMinutes: 30, plannedChangeoverMinutes: 40, plannedCleanMinutes: 20 },
};

export function exampleShift(): LossEngineReport {
  return runLossEngine({
    sigmaMinutes: EXAMPLE_SHIFT.sigmaMinutes,
    goodPacks: EXAMPLE_SHIFT.goodPacks,
    economics: { ...EXAMPLE_SHIFT.economics },
    structure: { ...EXAMPLE_SHIFT.structure },
  });
}

const num = (n: number) => n.toLocaleString('en-GB');
const pct = (oee: number) => `${Math.round(oee * 1000) / 10}%`;

export interface FilmScene {
  lesson?:boolean; pauseForAnswer?:boolean;
  kicker: string; title: string; figure: string; body: string; say: string;
  chart?: { spec: ChartSpec; series: Series; mainLabel: string; compareLabel?: string; source?: string };
}
type Scene = FilmScene;

function teachingScenes(report: LossEngineReport): Scene[] {
  const available = report.availableMinutes ?? report.sigmaMinutes;
  const oee = pct(report.oee);
  const rate = EXAMPLE_SHIFT.economics.ratePerMin;
  return [
    {
      kicker: 'Teaching example',
      title: 'Not your line',
      figure: 'An example shift',
      body: 'Every number on this film was calculated. None of it was typed as an OEE.',
      say: 'This is a teaching example, not your line. The figures come from the loss engine.',
    },
    {
      kicker: 'Available time',
      title: 'What the shift had',
      figure: `${num(available)} min`,
      body: `${num(EXAMPLE_SHIFT.sigmaMinutes)} minutes on the clock, less ${num(EXAMPLE_SHIFT.structure.breaksMinutes)} for breaks, ${num(EXAMPLE_SHIFT.structure.plannedChangeoverMinutes)} for a planned changeover and ${num(EXAMPLE_SHIFT.structure.plannedCleanMinutes)} for a planned clean.`,
      say: `The shift is ${num(EXAMPLE_SHIFT.sigmaMinutes)} minutes. After breaks, the planned changeover and the planned clean, ${num(available)} minutes are available.`,
    },
    {
      kicker: 'One figure',
      title: 'Good packs against what the rate allows',
      figure: oee,
      body: `${num(rate)} packs a minute over ${num(available)} minutes would make ${num(report.expectedPacks)} packs. The example made ${num(EXAMPLE_SHIFT.goodPacks)} good packs.`,
      say: `At ${num(rate)} packs a minute, the available time allows ${num(report.expectedPacks)} packs. ${num(EXAMPLE_SHIFT.goodPacks)} good packs is an OEE of ${oee}.`,
    },
    {
      kicker: 'What it does not say',
      title: 'The packs that are missing',
      figure: `${num(report.shortPacks)} short`,
      body: 'The figure says how far the good packs sit from the rate. It does not say why.',
      say: `The example is ${num(report.shortPacks)} packs short. That is where the loss sits. It is not yet a cause.`,
    },
  ];
}

interface FilmCharts { charts: readonly Chart[]; results: readonly DataResult[]; turns?: readonly ColleagueTurn[] }
type Selection = Pick<FilmAsk, 'turnId' | 'chartId' | 'oneChart'> & { subject?: string };

export function chartFilmPlan(outs: FilmCharts, pick: Selection = {}): { title: string; scenes: FilmScene[] } | { why: string } {
  const charts = new Map(outs.charts.map(chart => [chart.id, chart]));
  const results = new Map(outs.results.map(result => [result.id, result]));
  const turns = (outs.turns ?? []).filter(turn => !turn.struck);
  const requests = requestByReply(turns);
  const visible = (turn: ColleagueTurn) => replyChartItems(requests.get(turn.id) ?? '', turn.used ?? [], results, charts);
  type View = { chart: Chart; version: number };
  let views: View[] = [];
  if (pick.chartId) {
    const [id, revision] = pick.chartId.split('@');
    const chart = charts.get(id);
    const version = revision === undefined ? chart?.versions.length ?? 0 : Number(revision);
    if (!chart || !Number.isInteger(version) || !chart.versions[version - 1]) return { why: 'That chart version is no longer available in this conversation.' };
    views = [{ chart, version }];
  } else {
    const replies = turns.filter(t => t.kind === 'reply');
    const reply = pick.turnId ? replies.find(t => t.id === pick.turnId) : [...replies].reverse().find(t =>
      t.used?.some(step => step.status === 'done' && step.refs.some(ref => ref.kind === 'chart')) || visible(t).length > 0);
    if (reply) {
      const unavailable = reply.used?.some(step => step.status === 'done' && step.refs.some(ref => {
        if (ref.kind !== 'chart') return false;
        const [id, v] = ref.id.split('@');
        const chart = charts.get(id);
        return !chart?.versions[(v ? Number(v) : chart.versions.length) - 1];
      }));
      if (unavailable) return { why: 'A chart version shown in that reply is no longer available. Select a remaining chart to film it.' };
      views = visible(reply);
    }
    if (pick.turnId && !views.length) return { why: 'That reply contains no available charts.' };
    const name = pick.subject?.trim().toLowerCase();
    if (name) {
      const matches = (v: View) => v.chart.id.toLowerCase() === name || v.chart.versions[v.version - 1]?.title.toLowerCase() === name;
      const selected = views.filter(matches);
      views = selected.length || pick.turnId ? selected : outs.charts.map(chart => ({ chart, version: chart.versions.length })).filter(matches);
      if (!views.length) return { why: 'I could not find a chart with that title in this conversation.' };
    } else if (!views.length) {
      if (outs.charts.length === 1) views = [{ chart: outs.charts[0], version: outs.charts[0].versions.length }];
      else if (outs.charts.length > 1) return { why: 'There are several charts in this conversation. Open a chart or name its title so I can film the right one.' };
    }
  }
  if (!views.length) return { why: 'There is no chart here to film. Ask for the figures first or name a lesson.' };
  if (pick.oneChart && views.length > 1) return { why: 'Which chart should I film? ' + views.map(v => v.chart.versions[v.version - 1].title).join(' · ') + '. Open the chart or ask to animate these charts together.' };
  const scenes: FilmScene[] = [];
  for (const { chart, version } of views) {
    const spec = chart.versions[version - 1];
    if (!spec) return { why: 'The requested chart version is unavailable.' };
    const series = seriesOf(spec, results);
    if ('why' in series) return { why: spec.title + ' — ' + series.why };
    const main = results.get(spec.resultId);
    const compared = spec.compareResultId ? results.get(spec.compareResultId) : undefined;
    if (spec.type === 'pareto' && series.values.some(v => v !== null && v < 0)) {
      const signed = findingOf({ ...spec, type: 'bar' }, series);
      const partial = main && main.result.groupsTotal > main.result.groups.length;
      series.finding = signed && (partial ? `Among the ${main.result.groups.length} of ${main.result.groupsTotal} saved groups shown: ` : '') + signed.text;
      series.mark = signed?.mark;
    }
    const mainLabel = main?.title ?? series.measure;
    const compareLabel = spec.compareLabel ?? compared?.title;
    const source = [...new Set([main, compared].flatMap(result => result ? [[result.source.name,result.source.sheet].filter(Boolean).join(' › ')] : []))].join(' · ');
    const finding = series.finding ?? (series.values.some(v => v !== null) ? 'The recorded values are shown in the chart.' : 'No values were recorded for these categories.');
    scenes.push({ kicker: `Chart ${scenes.length + 1} of ${views.length} · Version ${version}`, title: spec.title, figure: '', body: '', say: finding,
      chart: { spec, series, mainLabel, compareLabel, source } });
  }
  return { title: views.length === 1 ? ('Film · ' + scenes[0].title).slice(0, 80) : 'Film · ' + views.length + ' charts', scenes };
}

function speakable(text: string): string {
  const plain = text
    .split('\n')
    .filter(line => line.trim() && !line.trim().startsWith('|'))
    .join(' ')
    .replace(/[#*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentence = plain.split(/(?<=[.!?])\s/)[0] ?? plain;
  return sentence.slice(0, 320);
}

function lessonDraft(subject: string) {
  const phrases = [`Make a lesson on ${subject}`, `Make a training guide on ${subject}`, `Make a presentation explaining ${subject}`];
  for (const phrase of phrases) {
    const request = writingRequest(phrase);
    const draft = request && libraryDocument(request);
    if (draft?.sections.length) return draft;
  }
  const wanted = subject.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!wanted) return;
  const hits = methodRecords().filter(record => {
    const names = [record.name.split(' — ')[0], ...record.aka];
    return names.some(name => {
      const key = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (key.length < 3) return false;
      return key === wanted || key.includes(wanted);
    });
  });
  if (hits.length !== 1) return;
  const request = writingRequest(`Make a lesson on ${hits[0].name.split(' — ')[0]}`);
  return request && libraryDocument(request);
}

function lessonScenes(subject: string): Scene[] | undefined {
  const draft = lessonDraft(subject);
  if (!draft) return;
  const taught = draft.sections.slice(0, 6).flatMap((section, index) => {
    const say = speakable(section.text ?? '');
    if (!say) return [];
    return [{
      kicker: `Lesson · ${String(index + 1).padStart(2, '0')}`,
      title: section.heading || draft.title,
      figure: section.heading || draft.title,
      body: say,
      say,
    }];
  });
  if (!taught.length) return;
  return [
    {
      kicker: 'Teaching film',
      title: draft.title,
      figure: 'Not your line',
      body: 'A lesson from the method library. It is not a finding about your line, and it does not use your figures.',
      say: `This is a lesson about ${draft.title}. It is not your line, and it is not a finding from your figures.`,
    },
    ...taught,
  ];
}

/** What the film will show. Undefined when she has no lesson for that subject. */
export function filmPlan(ask: FilmAsk): { title: string; scenes: Scene[] } | undefined {
  if (ask.ofThis) return;
  if (!ask.subject || /oee|overall equipment effectiveness|example shift/i.test(ask.subject)) {
    return { title: 'Teaching film · an example shift', scenes: teachingScenes(exampleShift()) };
  }
  const scenes = lessonScenes(ask.subject);
  if (!scenes) return;
  return { title: `Film · ${scenes[0]?.title ?? ask.subject}`.slice(0, 80), scenes };
}

export const filmHtml = filmDocument;

export async function makeLessonFilm(conversationId: string, ask: FilmAsk): Promise<{ words: string; artifact?: HtmlArtifact; kept?: KeptMedia; film?: import('./filmLibrary').LibraryFilm }> {
  const study = await getStudy(conversationId);
  let title = 'Teaching film · an example shift';
  let scenes: Scene[] | undefined;
  let calculated = false;
  if(ask.document){
    const report=study&&!study.deletedAt&&outputsOfConversation(study).reports.find(r=>r.id+'@'+r.version===ask.report);
    if(!report)return {words:'I can’t verify that edition. Open the document you want me to use.'};
    const lesson=documentScenes(report);
    if(!lesson)return {words:'I can’t carry every part of that document into a narrated lesson safely. Can we use a short text version that includes the essential checks?'};
    const name=('Training film · '+report.title).slice(0,100);
    const at=Date.now();
    const film:ConvReport={id:uid(),title:name,version:1,at,updated:at,sections:[],form:'presentation'};
    const artifact=await saveHtmlArtifact(conversationId,film,filmHtml(name,lesson),undefined,undefined,'lesson-film');
    const saved=await getStandingArtifact(artifact.id);
    if(!saved||saved.deletedAt||saved.conversationId!==conversationId||saved.format!=='lesson-film'||saved.html!==artifact.html)
      return {words:'I couldn’t verify the saved film. The original document is unchanged.'};
    return {artifact,words:'I saved a playable HTML lesson in Artifacts from “'+report.title+'”, edition '+report.version+'. It has captions and optional device narration. The original is unchanged.'};
  }
  if (ask.ofThis) {
    const outs = study ? outputsOfConversation(study) : { results: [], charts: [] };
    const plan = chartFilmPlan({ charts: outs.charts, results: outs.results, turns: study ? turnsOfConversation(factsOfConversation(study)) : [] }, ask);
    if ('why' in plan) return { words: plan.why };
    title = plan.title;
    scenes = plan.scenes;
    calculated = true;
  } else {
    const kept = ask.subject ? findKept(await mediaLibrary(), ask.subject) : undefined;
    if (kept) return { kept, words: `I have that in the library. It is “${kept.title}”. ${kept.about} The file is on this device.` };
    const known = ask.subject ? findLibraryFilm(ask.subject) : undefined;
    if (known) return { film: known, words: `I have that film. “${known.title}”. It is the Factory Science file, and I am playing it.` };
    const plan = filmPlan(ask);
    if (!plan) return { words: `I don’t have a lesson called “${ask.subject}”, so I haven’t made a film and I haven’t invented figures. Ask for a method I teach, such as 5S or the theory of constraints, or say make a film of this once a chart is in the conversation.` };
    title = plan.title;
    scenes = plan.scenes;
    calculated = !ask.subject || /oee|overall equipment effectiveness|example shift/i.test(ask.subject);
  }
  const at = Date.now();
  const savedReport: ConvReport = {
    id: uid(),
    title,
    form: 'presentation',
    version: 1,
    at,
    updated: at,
    sections: [],
    sourceNote: ask.ofThis ? 'Charts from the selected conversation records.' : calculated ? 'A film made from calculated figures. A teaching example is not a finding about a line.' : 'A lesson filmed from the method library. Not a finding about a line.',
  };
  const artifact = await saveHtmlArtifact(conversationId, savedReport, filmHtml(title, scenes), undefined, undefined, 'lesson-film');
  const opening = scenes[0]?.say ?? '';
  return {
    artifact,
    words: ask.ofThis ? `I made “${artifact.title}” with the saved chart values. Press Play or step through the scenes.` : calculated
      ? `I made “${artifact.title}”. ${opening} Press Play. The caption is the line I say, and the figures are the ones just calculated.`
      : `I made “${artifact.title}”. ${opening} Press Play. The caption is the lesson, not a figure from your line.`,
  };
}
