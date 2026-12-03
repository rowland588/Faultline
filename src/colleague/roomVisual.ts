import { reportHtml } from '../lib/data/reportHtml';
import type { ConvReport } from '../lib/data/outputs';
import type { RoomDemo } from './roomDemo';
import { capacityView, lossView } from './demoLive';
import { lessonAt } from './roomTutorial';
import { chartFilmPlan, filmHtml } from './lessonFilm';
import { saveRoomArtifact } from './htmlArtifacts';
import { roomOutcome } from './roomOutcome';

export async function demoVisual(state: RoomDemo, film: boolean, subject?: string): Promise<RoomDemo> {
  const lesson = state.view === 'tutorial' ? lessonAt(state.lesson).id : undefined;
  const source = state.view === 'film' || state.view === 'handover' ? state.artifactSource
    : lesson === 'followup' ? 'outcome' : lesson === 'tools' ? 'capacity'
      : state.view === 'overview' || lesson === 'losses' || lesson === 'handover' ? 'losses' : undefined;
  const review = source === 'outcome' ? roomOutcome(!!state.outcomeFollowup) : undefined;
  const view = review ?? (source === 'losses' ? lossView() : source === 'capacity' ? capacityView() : undefined);
  if (!view) return { ...state, playing: false, words: 'Choose the downtime, capacity or action outcome chart first so I can use the figures on screen.' };
  const { chart, results } = view;
  const title = (film ? 'Demo film · ' : 'Demo shift briefing · ') + chart.versions[0].title;
  const at = Date.now();
  const report: ConvReport = {
    id: [state.session, film ? 'film' : 'briefing', chart.id].join('-'), title,
    form: 'presentation', version: 1, at, updated: at,
    sourceNote: 'Fictional room demonstration', sections: [
      { id: 'chart', kind: 'chart', heading: chart.versions[0].title, chartId: chart.id },
    ],
  };
  if (review) {
    report.sections.push(
      { id: 'action', kind: 'text', heading: review.action.what,
        text: [review.action.who, 'Applied ' + review.action.doneOn, ...review.readings.map(r => r.source + ' (' + r.basis + ')')].join(' · ') },
      { id: 'outcome', kind: 'text', heading: 'What the shifts establish',
        text: review.outcome.summary + ' ' + review.outcome.limits.join(' ') },
    );
  }
  let html: string;
  if (film) {
    const plan = chartFilmPlan({ charts: [chart], results: [...results.values()] }, subject ? { subject } : { chartId: chart.id + '@1' });
    if ('why' in plan) return { ...state, playing: false, words: plan.why };
    // Keep the action, shift sources and inference limit with this particular chart.
    for (const section of report.sections.slice(1)) plan.scenes.push({
      kicker: 'Fictional carton packer', title: section.heading, figure: '', body: section.text ?? '', say: section.text ?? '',
    });
    html = filmHtml(title, plan.scenes);
  } else {
    html = await reportHtml({ report, results, charts: new Map([[chart.id, chart]]), printed: 'Fictional room demonstration' }).text();
  }
  await saveRoomArtifact(report, html, film ? 'lesson-film' : undefined);
  return { ...state, playing: false, view: film ? 'film' : 'handover', artifact: html, artifactTitle: title, artifactSource: source, interactiveArtifact: true,
    words: film ? 'The film is in Artifacts. Press Play to see the chart we just used.' : review ? 'The briefing is in Artifacts with the measured action, shift sources and comparison.' : 'The briefing is in Artifacts with the chart from this example.' };
}
