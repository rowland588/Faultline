import { walkReadings } from './walkReadings';
import { ConsultantRoom } from './ConsultantRoom';

// Synthetic meeting rehearsal uses the same preparation and approval controls as a saved review.
const sampleStop = walkReadings([
  {at:0,kind:'said',text:'At 10:15 the sealer stopped for 18 minutes.'},
  {at:5000,kind:'said',text:'Correction, 12 minutes, not 18.'},
])[0].text;
const sampleReview = `<section data-operations-review><div class="slide-body">
<p><strong>325 of 370 units produced (87.84% of plan).</strong></p>
<details><table><tbody>
<tr><td>Line A</td><td>90</td><td>120</td><td>-30</td><td>20</td></tr>
<tr><td>Line B</td><td>180</td><td>200</td><td>-20</td><td>35</td></tr>
<tr><td>Line C</td><td>55</td><td>50</td><td>5</td><td>No event recorded</td></tr>
</tbody></table></details></div></section>`;

import { DemoSop, DemoTracker, type TrackerEdit } from './RoomShowcaseMedia';
import { ranked, type RoomDemo } from './roomDemo';
import { lessonAt } from './roomTutorial';
import { capacityView, evidenceLog, handoverView, lossView, projectView, stopLog } from './demoLive';
import { roomOutcome, roomShiftAmendment } from './roomOutcome';
import { libraryDocument, writingRequest } from './knowledgeDocuments';
import { ChartCard, ReportPresentBody, ResultTable } from './AiOutputs';
import type { ConvReport } from '../lib/data/outputs';

export function RoomLessonExample({
  demo,
  respond,
  onEdit,
}: {
  demo: RoomDemo;
  respond: (s: string) => void;
  onEdit: TrackerEdit;
}) {
  const lesson = lessonAt(demo.lesson);
  if (lesson.id === 'partner') return (
    <><ol className="room-demo-partner">
      <li><b>Client workspace</b><span>Say “Morning Luna, where are we?” on the home screen. Discuss current priorities in the private briefing, then open a visual tree. Press Enter after the purpose to add a condition, then again for a step. Select it and ask Luna what’s missing. Say “Record a decision to check waste on nights”. Link an analysis under Memory &amp; evidence, save and ask “What did we decide?” on the same branch. Review the suggestion, say “apply changes” and save. Preview the plan for the client. Record the agreed owner and tick off the action under Meeting actions. In My work choose Start with Luna. Describe your next step, ask for a training lesson and review the draft. Apply changes, save and choose Present. Use Reveal answer for a team check. Reopen results in Data & analysis.</span></li>
      <li><b>From the floor to the meeting</b><span>Choose Line walks in the client workspace. Start a walk or reopen one. Find its report in Artifacts. Say “Luna, put that in Evidence” or “Add that to Friday’s review”. In Presentations, check each finding, select what the team should see and preview it. In Data &amp; analysis, preview a workbook or restore it from the workbook bin.</span></li>
      <li><b>The project</b><span>The finding, action and check stay together. Unassigned walks stay separate from customer work.</span></li>
      <li><b>The HTML</b><span>When an update skips a known line or shift, I flag the date and missing group. Choose Prepare meeting to preview and approve a summary. Download approved HTML to keep those figures as the dashboard changes.</span></li>
      <li><b>On the floor</b><span>Choose Walk with Luna from home or type “I’m going on a waste walk” in chat. Describe what you see. Take two photos and ask “Read the display in the first photo”. Ask “What about the bottom left?” then “What about the next one?” Check each provisional reading against the numbered photo. Say “Doubles at the prover” and “The skip left without weighing”. Ask “What should I check next?”, “Why that one?” and “Next check”. Ask “Give me a shift handover”, “Who owns what?” or “Which actions are overdue?” Ask about downtime after recording a stopped sealer. After completion, ask “Did the actions work?” or “Which actions still need evidence?” Saved actions need a line and a link to this walk. Say “Luna, just listen” for quiet capture. Choose Review new photos with Luna. Use Live camera to keep talking, or Photo for the phone camera. Ask “Luna, compare photos one and two” and “Luna, what have we found so far?”. Tap Talk to resume. Check the suggested review before using it in the report. Say “Complete the waste walk report” and review the suggested checks in Artifacts. “Correction, 12 minutes, not 18.” The report reads “{sampleStop}” Your original words stay in the walk. I say what the figures prove and what still needs checking.</span></li>
    </ol>
    <ConsultantRoom customer="Sample packing site" period="7 December 2026" html={sampleReview} at={Date.UTC(2026,11,7,18)} blocked={demo.playing}/></>
  );
  if (lesson.id === 'sop') return <DemoSop session={demo.session} />;
  if (lesson.id === 'tracker') return <DemoTracker demo={demo} onEdit={onEdit} />;
  if (lesson.id === 'losses') return <DemoLossBars respond={respond} />;
  if (lesson.id === 'sources') return <ResultTable result={stopLog()} />;
  if (lesson.id === 'evidence') return <ResultTable result={evidenceLog(demo.selected)} />;
  if (lesson.id === 'tools') {
    const view = capacityView();
    return <><ChartCard chart={view.chart} version={1} results={view.results} animated />
      <p>The example study plots speed, waste and their relationship. For two separate plots, ask for bread waste and dough waste in kg against actual speed.</p>
      <button type="button" className="btn" onClick={async () => {
        const { paperObservationPdf, requestedObservationSheet } = await import('./observationSheet');
        const { deliverBlob } = await import('../lib/savePdf');
        const example = requestedObservationSheet('Make a recording sheet for Line X to compare speed and waste');
        if (!example) return;
        const pdf = await paperObservationPdf({...example,rows:20,extra:['Temperature']});
        await deliverBlob(pdf, 'Line X - Speed and waste.pdf', { keep: false });
      }}>Download example floor sheet</button></>;
  }
  if (lesson.id === 'training') return <LessonSlide ask={lesson.example} />;
  if (lesson.id === 'handover') {
    const view = handoverView(demo.selected);
    return <ReportPresentBody report={view.report} results={view.results} charts={view.charts} animated />;
  }
  if (lesson.id === 'projects') {
    const losses = lossView();
    return <ReportPresentBody report={projectView(demo.selected)} results={losses.results} charts={new Map()} />;
  }
  const review = roomOutcome(!!demo.outcomeFollowup);
  const amendment = demo.outcomeFollowup && roomShiftAmendment();
  return <section className="room-demo-project" aria-label="Measured action outcome">
    <h2>{review.action.what}</h2>
    <p>{review.action.who} · applied {review.action.doneOn}</p>
    {review.readings.length > 0 && <ChartCard chart={review.chart} version={1} results={review.results} animated />}
    <ul>{review.readings.map(r => <li key={r.id}>{r.source} · {r.value} min/scheduled hour · {r.basis}</li>)}</ul>
    {amendment && <details>
      <summary>What if this shift is corrected?</summary>
      <p>As recorded · {amendment.recorded?.toFixed(2)} min/scheduled hour. Updated shift · {amendment.updated?.toFixed(2)} min/scheduled hour. Review the change before using it. The earlier reading stays in the action history.</p>
    </details>}
    {demo.outcomeFollowup
      ? <button type="button" onClick={() => respond('Animate this')}>Animate this chart</button>
      : <button type="button" onClick={() => respond('Add the follow-up shift')}>Add the follow-up shift</button>}
  </section>;
}

function LessonSlide({ ask }: { ask: string }) {
  const request = writingRequest(ask);
  const document = request && libraryDocument(request);
  const sections = (document?.sections ?? []).slice(0, 2);
  const report: ConvReport = {
    id: 'demo-lesson',
    title: document?.title ?? 'Theory of constraints',
    form: 'presentation',
    version: 1,
    at: 0,
    updated: 0,
    sourceNote: 'A general lesson. Not a finding about this packing line.',
    sections: sections.length
      ? sections.map((section, i) => ({ id: 's' + i, kind: 'text' as const, heading: section.heading, text: section.text }))
      : [{ id: 's0', kind: 'text', heading: 'Theory of constraints', text: 'A general lesson. It does not describe this packing line.' }],
  };
  return <ReportPresentBody report={report} results={new Map()} charts={new Map()} />;
}

export function DemoLossBars({ respond }: { respond: (s: string) => void }) {
  const view = lossView();
  return (
    <>
      <ChartCard chart={view.chart} version={1} results={view.results} animated />
      <div className="room-demo-picks">
        {ranked.rows.map((row) => (
          <button key={row.category} type="button" onClick={() => respond(row.category)}>
            {row.category} {row.mins} min
          </button>
        ))}
      </div>
    </>
  );
}
