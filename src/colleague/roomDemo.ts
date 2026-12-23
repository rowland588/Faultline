import type { Material } from './work/workAdvice';
import {trialCheck} from './work/impactReview';
import {compareReadings,correctReading,opposingLead,type Reading} from './work/branchResults';
import {commercialChecks} from './work/commercial';
import {reviewStudy} from './work/studyReview';
import {meetingTree} from './work/treeDraft';
import { asksWhichLoss, briefingRequest } from './presentAsk';
import { conversationWindow } from './conversationWindow';
import { attendanceQuestion } from './meetingMemory';
import { learnFromMethodFeedback, practiceHint } from './practiceMemory';
import { methodKnowledge } from '../capabilities/methodKnowledge';
import { makeShowcaseSop, saveShowcaseTracker, type Kpi, type TrackerReadings } from './roomShowcase';
import { lessonAt, roomLessons } from './roomTutorial';
import { roomOutcomeWords } from './roomOutcome';
import { filmRequest } from './lessonFilm';
import type { Observation } from '../types';
import { paretoFromLog } from '../lib/paretoFromLog';
import { reportHtml } from '../lib/data/reportHtml';
import type { Chart, ConvReport, DataResult } from '../lib/data/outputs';
import { uid } from '../lib/ids';
import { runTable, type Dataset } from '../lib/data/table';
import type { Query } from '../lib/workbook/query';
import { invokeColleague } from './colleagueAsk';
import { saveRoomArtifact } from './htmlArtifacts';

const start = Date.UTC(2026, 10, 9);
export const period = '9–13 November 2026';
const events: [number, number, string, string, number][] = [
  [0, 8, 'Jams', 'Bagger', 8],
  [1, 10, 'Film', 'Wrapper', 20],
  [2, 14, 'Jams', 'Bagger', 25],
  [3, 9, 'Labels', 'Labeller', 12],
  [4, 11, 'Film', 'Wrapper', 5],
];
export const demoStops: Observation[] = events.map(([day, hour, category, asset, mins], i) => {
  const at = start + day * 86400000 + hour * 3600000;
  return {
    id: 'D0' + (i + 1),
    workspaceId: 'room-demo',
    asset,
    category,
    startedAt: at,
    durationMs: mins * 60000,
    createdAt: at,
    updatedAt: at,
    timing: 'stopwatch',
    count: 1,
    media: [],
  };
});
const ranking = paretoFromLog(demoStops, start, start + 5 * 86400000, () => 'Packing line');
if (!ranking?.rows.length) throw new Error('The demo log needs measured stops.');
export const ranked = ranking;
export const minutes = (r: Observation) => r.durationMs / 60000;
export const stamp = (r: Observation) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(r.startedAt);
export const entries = (category: string) =>
  demoStops.filter((r) => r.category === category).sort((a, b) => b.durationMs - a.durationMs);
const introduceToRoom = /^(?:hey[, ]+)?(?:luna[, ]+)?(?:please )?(?:introduce yourself to|meet|say hello to) (?:our |my |the |this )?(?:team|guests|customers?|people in the room|room|everyone)[.!?]*$/i;

export function demoStart(words: string) {
  const s = words.trim().replace(/[.!?]+$/, '');
  return (
    introduceToRoom.test(s) ||
    /\bshow (?:them|the team|the room|the audience)$/i.test(s) ||
    /\bshow (?:us|everyone|the team) what you can do\b/i.test(s) ||
    /\b(?:start|run|play|give|launch|open) (?:us |them )?(?:a |the |your )?(?:live |room )?demo(?:nstration)?\b/i.test(
      s,
    ) ||
    /\broom (?:full of|of) people\b.*\bwhat you can do\b/i.test(s)
  );
}

const askOutcome = /^(?:luna[, ]+)?(?:did (?:the|that|this) (?:action|change|fix) work|check (?:the|that|this) (?:action|outcome)|are we improving)$/i;
const addFollowup = /^(?:luna[, ]+)?(?:add|bring in|compare|show) (?:the |a )?follow[ -]?up shift$/i;

/** A short, deliberate reply once playback has ended can repeat words from Luna's offer. */
const discussTrees = /^(?:luna[, ]+)?(?:compare|discuss|show me) (?:the )?(?:lever trees )?engineering and packaging reliability(?: lever trees)?$/i;
const joinTrees = /^(?:luna[, ]+)?(?:please )?join those two(?: lever trees| trees)?$/i;
const reverseTrees = /^(?:luna[, ]+)?(?:actually[, ]+)?the other way (?:a)?round$/i;
const moveBranch = /^(?:luna[, ]+)?(?:actually[, ]+)?use branch (\d+(?:\.\d+)*)(?: instead)?$/i;
type DemoEndpoint = { title: string; goal: string; step: string; selected?: boolean };
type DemoConnection = { parent: DemoEndpoint; child: DemoEndpoint };
const exampleConnection: DemoConnection = {
  parent: { title: 'Engineering', goal: 'Keep critical equipment available', step: 'Check the critical spares list with the shift lead' },
  child: { title: 'Packaging reliability', goal: 'Prevent repeat stops on the wrapper', step: 'Check the wrapper after the next film change' },
};
const cancelTrees = /^(?:luna[, ]+)?(?:please )?cancel (?:that|the) connection$/i;
const treeReview = 'Example · Review connection';
const treeDiscussion = 'Example · Engineering and Packaging reliability';
const strategyExample = /^(?:please )?show (?:me )?(?:a |the )?strategy discussion$/i;
const handoverReview = /^what is still open at handover[?]?$/i;
const revisedCheck = /^try a receipt check[?]?$/i;
const returnedDecision = /^what came back from cutting[?]?$/i;
const correctOffer = /^actually,? it was maya who offered[.!]?$/i;
const retimeTrial = /^what if we move to three-week modules[?]?$/i;
const checkRepeat = /^is it holding across shifts[?]?$/i;
const programmeTrial = /^what happened on nights[?]?$/i;
const programmeReview = /^what should assembly bring to the review[?]?$/i;
const reviseSequence = /^(?:please )?swap cutting and assembly[?]?$/i;
const programmeExample = /^show (?:me )?(?:the )?transformation programme[?]?$/i;
const wordGuide = /^show (?:me )?(?:the )?handover guide[?]?$/i;
const strategySheet = /^show (?:me )?(?:the )?(?:strategy A3|A3 strategy)[?]?$/i;
const correctedChart = /^show (?:me )?(?:the )?corrected chart[?]?$/i;
const compareSlides = /^(?:show|compare) (?:me )?(?:the )?(?:two )?slide versions[?]?$/i;
const recallPilot = /^(?:what did we (?:decide|agree)|remind me what we (?:decided|agreed)) about the pilot[?]?$/i;
const oneConsultant = /^(?:actually,? )?(?:we (?:only )?have )?(?:just |only )?one consultant$/i;
const strategyTitle = 'Wye Sample · Operations handover';
const showObjectives = /^(?:luna[, ]+)?(?:please )?show (?:me )?my objectives$/i;
const pressBoardRequest = /^(?:luna[, ]+)?(?:please )?simplify (?:the |our )?busy press[ -]shop white ?board$/i;
const boardRequest = /\b(?:build|show|make|create|design|draw|sketch) (?:me |us )?(?:a |the )?(?:(?:tier[ -]?(?:1|one)|shift) )?white ?board\b/i;
const packRequest = /^(?:luna[, ]+)?(?:show|make|create|build) (?:me )?(?:the |an? )?(?:A3 )?investigation pack$/i;
export function demoVoiceChoice(words: string) {
  const s = words.trim().replace(/[.!?]+$/, '');
  return /\b(?:build a shift pack|check trial impact|edit a saved tree|order economics|kiln dashboard|returned waste sheet|client brief|client copy|sound check|voice check|audio check)\b/i.test(s) || discussTrees.test(s) || joinTrees.test(s) || reverseTrees.test(s) || moveBranch.test(s) || cancelTrees.test(s) || strategyExample.test(s) || oneConsultant.test(s) || recallPilot.test(s) || compareSlides.test(s) || programmeExample.test(s) || handoverReview.test(s) || revisedCheck.test(s) || returnedDecision.test(s) || correctOffer.test(s) || retimeTrial.test(s) || checkRepeat.test(s) || programmeTrial.test(s) || programmeReview.test(s) || reviseSequence.test(s) || wordGuide.test(s) || strategySheet.test(s) || correctedChart.test(s) || showObjectives.test(s) || pressBoardRequest.test(s) || boardRequest.test(s) || packRequest.test(s) || briefingRequest(s) || !!filmRequest(s)?.ofThis || !!filmRequest(s)?.document || askOutcome.test(s) || addFollowup.test(s) || /^(?:luna[, ]+)?(?:show (?:me )?(?:the )?(?:original |source )?(?:records?|evidence)|(?:make|create|save) (?:me )?(?:a |the )?(?:shift )?handover|save (?:the |this )?(?:tracker|dashboard|sop)|next|continue|jams?|film|labels?|finish (?:the )?demo)$/i.test(
    s,
  );
}
export type RoomDemo = {
  view: 'tutorial' | 'overview' | 'detail' | 'record' | 'handover' | 'analysis' | 'film';
  conversation?: { question: string; answer: string }[];
  analysis?: { question: string; connection?: DemoConnection; page?: Material['pages'][number]; rows: { label: string; value: string }[] };
  readings?: TrackerReadings;
  editedMetric?: Kpi;
  kpi: Kpi;
  extraReading: boolean;
  outcomeFollowup?: boolean;
  lesson: number;
  playing: boolean;
  selected: string;
  words: string;
  artifact?: string;
  artifactTitle?: string;
  artifactSource?: 'losses' | 'capacity' | 'outcome';
  interactiveArtifact?: boolean;
  session: string;
};
const introduction =
  'Hi everyone. This is a demo packing line. Here is where it lost time. ' +
  ranked.rows.map((r) => r.category + ' accounted for ' + r.mins + ' minutes').join('. ') +
  '. Which loss shall we look at?';
export const startDemo = (): RoomDemo => ({
  view: 'tutorial',
  kpi: 'Downtime',
  extraReading: false,
  lesson: 0,
  playing: true,
  selected: ranked.rows[0].category,
  words: roomLessons[0].voice,
  session: uid(),
});
const log: Dataset = {
  id: 'stops:room-demo',
  name: 'Demo packing stop log',
  kind: 'stops',
  fields: [
    { name: 'loss', type: 'text', means: 'recorded reason' },
    { name: 'machine', type: 'text', means: 'asset' },
    { name: 'day', type: 'text', means: 'weekday in English' },
    { name: 'minutes', type: 'number', unit: 'min', means: 'recorded duration' },
  ],
  rows: demoStops.map((r) => [
    r.category,
    r.asset,
    new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(r.startedAt),
    minutes(r),
  ]),
  refs: demoStops.map((r) => r.id),
  limits: ['No cost rate, output or cause study is recorded.'],
};

// The model may propose a query. Only the in-memory demo table can execute it.
async function audienceQuestion(state: RoomDemo, question: string, signal?: AbortSignal): Promise<RoomDemo> {
  const fallback = {
    ...state,
    words:
      'I can explore the demo minutes by weekday, machine or loss. I also have the original stop log. Which would you like to see?',
  };
  const at = new Date().toISOString();
  try {
    const answer = await invokeColleague(
      {
        task: 'colleague',
        spoken: true,
        today: 'Audience demonstration using fictional records only.',
        turns: [
          ...(state.conversation ?? []).flatMap(turn => [
            { role: 'person' as const, text: turn.question, at },
            { role: 'colleague' as const, text: turn.answer, at },
          ]),
          { role: 'person', text: question, at },
        ],
        focus:
          'You are meeting prospective customers. Speak briefly and warmly as Luna. Follow their question, use names only when offered, and ask one useful follow-up when appropriate. For general manufacturing or product questions answer conversationally. Demonstrable examples include ' +
          roomLessons.map(lesson => lesson.title).join(', ') +
          '. The film is prepared. Avoid claims about prices, guarantees, permissions, completed actions or customer-specific findings. Only fictional evidence is available. For any quantitative demo finding issue a query; if unsupported explain the limitation. Only use query_data on stops:room-demo. Fields are loss (Jams, Film, Labels), machine (Bagger, Wrapper, Labeller), day (English weekday) and minutes. Current loss is ' +
          state.selected +
          '. Return one measure (sum, avg, min, max of minutes, or count), optional groupBy, filters and order. Do not access other sources. If unsupported, request no tool.',
      },
      undefined,
      signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    );
    if (!answer.ok) return fallback;
    if (!answer.calls?.length) {
      const reply = answer.reply.trim();
      if (!reply || /\b(?:how (?:many|much time|long)|minutes?|percentage|average|total|recorded stops?)\b/i.test(question)) return fallback;
      return { ...state, playing: false, words: reply, conversation: [
        ...(state.conversation ?? []), { question, answer: reply },
      ].slice(-4) };
    }
    if (answer.calls.length !== 1) return fallback;
    const call = answer.calls[0];
    if (!call.input || typeof call.input !== 'object') return fallback;
    const q = call.input as Record<string, unknown>;
    if (
      call.name !== 'query_data' ||
      q.source !== log.id ||
      !Array.isArray(q.measures) ||
      q.measures.length !== 1
    )
      return fallback;
    const measure = q.measures[0];
    if (
      !measure ||
      !['count', 'sum', 'avg', 'min', 'max'].includes(measure.op) ||
      (measure.op !== 'count' && measure.column !== 'minutes')
    )
      return fallback;
    // Reject unsupported operations rather than silently dropping part of the question.
    if (
      Object.keys(q).some(
        (k) => !['source', 'title', 'groupBy', 'filters', 'order', 'measures', 'limit'].includes(k),
      )
    )
      return fallback;
    const result = runTable(log, q as unknown as Query);
    if (!result.rowsMatched) return { ...state, words: 'There are no matching stops in the demo log.' };
    const rows = result.groups.map((g) => ({
      label: g.key.join(' · ') || 'Matching stops',
      value:
        Number(g.values[0]).toLocaleString('en-GB', { maximumFractionDigits: 2 }) +
        (measure.op === 'count' ? ' stops' : ' min'),
    }));
    if (!rows.length) return fallback;
    return {
      ...state,
      view: 'analysis',
      analysis: { question, rows },
      words:
        rows.map((r) => r.label + ', ' + r.value).join('. ') +
        '. That uses ' +
        result.rowsMatched +
        ' matching records from the demo log.',
    };
  } catch {
    return fallback;
  }
}

export async function demoAnswer(
  state: RoomDemo,
  words: string,
  signal?: AbortSignal,
): Promise<RoomDemo | null> {
  const s = words
    .toLowerCase()
    .trim()
    .replace(/[.!?]+$/, '');
  if (/\b(?:compare (?:our |the |my )?(?:two |both |last two )?(?:walks|visits)|what changed between (?:the |our )?(?:two )?(?:walks|visits))\b/.test(s)) {
    const {visitChanges}=await import('./walkVisits');
    const reading=(day:string,n:number)=>[{day,text:'On the North wrapper I weighed '+n+' kg of bread waste over one hour.'}];
    const before=reading('2026-12-14',16),after=reading('2026-12-15',12);
    if(/\b(?:reject(?:ion)? rate|inspection counts)\b/.test(s)){
      const {inspectionReview}=await import('./walkRate');
      const check=(n:number,total:number)=>[
        {day:'2026-12-16',text:'At press Raven we counted '+n+' rejected pieces in 30 minutes.'},
        {day:'2026-12-16',text:'At press Raven we inspected '+total+' pieces in 30 minutes.'}];
      const baseline=check(20,1000);
      return {...state,playing:false,view:'analysis',analysis:{question:'Example · Fewer rejects, better quality?',rows:[
        {label:'Before',value:'20 of 1000'},{label:'First return',value:'12 of 400'},{label:'Corrected sample',value:'12 of 1200'}
      ]},words:inspectionReview(baseline,check(12,400),true)+' After the inspection total is corrected, '+inspectionReview(baseline,check(12,1200),true)};
    }
    if(/\b(?:bread and dough|both losses|two waste streams)\b/.test(s)){
      const {comparisonFallback}=await import('./walkDecision');
      const dough=(day:string,n:number)=>({day,text:'On the North wrapper I weighed '+n+' kg of dough waste over one hour.'});
      const earlier=[...before,dough(before[0].day,9)],current=[...after,dough(after[0].day,14),{day:after[0].day,text:'We changed recipe.'}];
      const verifiedChanges=visitChanges(earlier,current);
      return {...state,playing:false,view:'analysis',analysis:{question:'Example · Two waste streams',rows:verifiedChanges.map((c,i)=>({
        label:i?'Dough waste':'Bread waste',value:c.from+' → '+c.to+' kg · '+c.difference+' kg '+c.direction
      }))},words:comparisonFallback({earlier,current,verifiedChanges})};
    }
    if(/different (?:lines|machines)|moved (?:line|machine)/.test(s)){
      const changes=visitChanges(before.map(o=>({...o,location:'north-1'})),after.map(o=>({...o,location:'north-2'})));
      if(!changes.length)return {...state,playing:false,view:'analysis',analysis:{question:'Example · Different wrappers',rows:[
        {label:'Line 1 · one hour',value:'16 kg'},{label:'Line 2 · one hour',value:'12 kg'},{label:'Like-for-like change',value:'Not established'}
      ]},words:'These are different wrappers. I cannot attribute a change to the adjustment. Repeat on the same line, with matched product and throughput.'};
    }
    if(/\b(?:correction|corrected|revise|revised)\b/.test(s)){
      const {comparisonFallback}=await import('./walkDecision');
      const current=[...reading('2026-12-15',19),{day:'2026-12-15',text:'The supervisor says the adjustment worked. We ran a different loaf.'}];
      const [first]=visitChanges(before,after),[revised]=visitChanges(before,current);
      return {...state,playing:false,view:'analysis',analysis:{question:'Example · A corrected waste reading',rows:[
        {label:'Before',value:first.from+' kg'},{label:'First reading',value:first.to+' kg'},{label:'Corrected',value:revised.to+' kg'},
        {label:'Revised difference',value:revised.difference+' kg '+revised.direction}
      ]},words:comparisonFallback({earlier:before,current,verifiedChanges:[revised]})};
    }
    const [change]=visitChanges(before,after);
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Two walks at the North wrapper',rows:[
      {label:'First hour · rye',value:change.from+' kg'},
      {label:'Second hour · different loaf',value:change.to+' kg'},
      {label:'Bread waste',value:change.difference+' kg '+change.direction}
    ]},words:'Bread waste was '+change.difference+' kg lower. The supervisor credits a guide adjustment. The loaf changed too. Repeat with the same loaf at comparable throughput before crediting the adjustment.'};
  }
  if (discussTrees.test(s)) {
    const rows = [exampleConnection.parent, exampleConnection.child].map(tree => ({ label: tree.title, value: tree.goal }));
    return { ...state, playing: false, view: 'analysis', analysis: { question: treeDiscussion, rows }, words: 'Engineering sets the goal. Preventing repeat wrapper stops helps keep that equipment available. Try “Join those two”.' };
  }
  if (joinTrees.test(s) || reverseTrees.test(s) || moveBranch.test(s) || cancelTrees.test(s)) {
    const current = state.view === 'analysis' && state.analysis?.question === treeReview ? state.analysis.connection : undefined;
    const branch = moveBranch.exec(s)?.[1];
    if (joinTrees.test(s)) {
      if (state.view !== 'analysis' || state.analysis?.question !== treeDiscussion)
        return { ...state, playing: false, words: 'Which two Lever Trees? Try “Compare the Engineering and Packaging reliability Lever Trees”.' };
    } else if (!current) {
      return { ...state, playing: false, words: 'There’s no proposed connection to change. Which two Lever Trees should we discuss?' };
    }
    if (cancelTrees.test(s)) {
      return { ...state, playing: false, view: 'analysis', analysis: { question: 'Example · Connection cancelled', rows: [
        { label: 'Engineering and Packaging reliability', value: 'Both trees unchanged' },
      ] }, words: 'I cancelled the proposed connection. Nothing has been saved.' };
    }
    if (branch && branch !== '1.2')
      return { ...state, playing: false, words: 'This example has branch 1.2. The proposal is unchanged. Try “Use branch 1.2 instead”.' };
    const { parent, child }: DemoConnection = !current ? exampleConnection
      : branch ? { parent: { ...current.parent, selected: true }, child: current.child }
        : { parent: current.child, child: current.parent };
    return { ...state, playing: false, view: 'analysis', analysis: { question: treeReview, connection: { parent, child }, rows: [
      { label: 'Link below', value: parent.title },
      ...(parent.selected ? [{ label: 'Branch', value: '1.2 · ' + parent.step }] : []),
      { label: 'Supporting tree', value: child.title },
      { label: 'Open on', value: child.selected ? '1.2 · ' + child.step : 'Goal · ' + child.goal },
    ] }, words: (branch ? 'I moved the proposal to branch 1.2 of ' + parent.title + '. ' :
      current ? 'I swapped the two trees in the proposal. ' : '') +
      'Nothing has been saved. Choose Review connection in chat. Check the direction in the Strategy map, then choose Connect trees to save the link. ' +
      (branch ? 'If the trees change, choose Refresh workspace. Your draft stays. Check what 1.2 means now and name both trees and the branch again. Or say “Cancel that connection” before refreshing.' :
        current ? 'Try “Actually use branch 1.2 instead” or “Cancel that connection”.' :
        'A merge creates a separate draft and leaves both originals intact. Try “Actually, the other way round”.') };
  }
  if (strategyExample.test(s)) {
    return {...state, playing:false, view:'analysis', analysis:{question:strategyTitle,rows:[
      {label:'Decision',value:'How to introduce shift handovers'},
      {label:'Parallel pilots',value:'Learn together, more coaching needed'},
      {label:'One pilot',value:'Test first, watch for gaps between teams'},
    ]},words:'At Wye Sample, Production and Engineering keep losing decisions at handover. Running two pilots could help the teams agree what a good handover looks like. Starting with one gives the team more coaching. How many people can support the change?'};
  }
  if (handoverReview.test(s) && state.analysis?.question==='Three-week option · Assembly in weeks 4–6') {
    return {...state,playing:false,view:'analysis',analysis:{question:'Assembly · weekly handover review',rows:[
      {label:'Team choice',value:'Repeat the tagged kit check. Nights still need a paired result.'},
      {label:'With Cutting',value:'Jo offered to discuss where the kit should wait. The location is still open.'},
      {label:'Next handover',value:'Ask nights to find the kit and compare its tag with the record from days.'},
    ]},words:'Assembly wants another check. Cutting still needs to agree where to leave the kit. Bring the answer back to the daily huddle. Try “Actually it was Maya who offered.”'};
  }
  if (revisedCheck.test(s) && state.analysis?.question==='Assembly · return to the next shift'){
    return {...state,playing:false,view:'analysis',analysis:{question:'Assembly · proposed receipt check',rows:[
      {label:'Earlier test',value:'Nights found the marked rack empty. Keep that missed handover in the record.'},
      {label:'Try next',value:'Let the two shifts choose a kit. Ask each to note when the tag leaves Cutting and reaches Assembly.'},
      {label:'Bring back',value:'Pair the times by tag. Record a missing kit even if only one shift can give a time.'},
      {label:'Open question',value:'No follow-up yet. At the daily huddle, would the teams keep, change or stop the check?'},
    ]},words:'This is a proposal. The shifts choose what to try. A missing receipt alone cannot tell us where the kit stopped.'};
  }
  if (returnedDecision.test(s) && state.analysis?.question==='Assembly · weekly handover review' &&
      state.analysis.rows.some(row=>row.value.startsWith('Maya offered'))){
    return {...state,playing:false,view:'analysis',analysis:{question:'Assembly · return to the next shift',rows:[
      {label:'Reported agreement',value:'Cutting and Assembly chose the marked rack for the tagged kit.'},
      {label:'First check',value:'Nights found an empty space. The location is agreed but the handover failed.'},
      {label:'Ask at the huddle',value:'Trace the tag with both shifts. Where was the kit last seen, and what should we test next?'},
    ]},words:'Maya brought the answer back. The team still needs to find out why the kit was missing before adopting the change. Try “Try a receipt check”.'};
  }
  if (correctOffer.test(s) && state.analysis?.question==='Assembly · weekly handover review') {
    return {...state,playing:false,view:'analysis',analysis:{...state.analysis,rows:state.analysis.rows.map(row=>
      row.label==='With Cutting'?{...row,value:'Maya offered to discuss the location with Cutting. It is still open.'}:row)},
      words:'Maya offered to talk to Cutting. The team still needs to agree the location and check the tag on nights. No task has been assigned. Try “What came back from Cutting?”'};
  }
  if (retimeTrial.test(s) && state.analysis?.question==='Assembly · can we rely on the new check?') {
    return {...state,playing:false,view:'analysis',analysis:{question:'Three-week option · Assembly in weeks 4–6',rows:[
      {label:'Week 4',value:'Revisit why the first trial used different kits. Pick one tag together.'},
      {label:'Week 5',value:'Days logged a tagged kit on the retry. Ask nights to record the same kit.'},
      {label:'Week 6',value:'Compare the two records before the team decides whether to keep the check.'},
    ]},words:'Changing the timetable gives nights more time. It adds no evidence. The original mismatch and the missing night result still matter. The teams can decide whether the extra week is worth it. Try “What is still open at handover?”'};
  }
  if (checkRepeat.test(s) && state.analysis?.question==='Assembly trial · what the shifts reported') {
    return {...state,playing:false,view:'analysis',analysis:{question:'Assembly · can we rely on the new check?',rows:[
      {label:'Original trial',value:'Different kits meant the shifts could not compare fit.'},
      {label:'Retry',value:'Days logged the tagged kit. There is no paired result from nights.'},
      {label:'Next shift',value:'Ask both teams to check the same kit against an agreed fit standard.'},
    ]},words:'We cannot tell yet. A decision to continue the trial tells us what the team wants to try. It takes repeated checks on both shifts to judge whether the change holds. Try “What if we move to three-week modules?”'};
  }
  if (programmeTrial.test(s) && state.analysis?.question==='Revised proposal · trace the poor fit back to Cutting') {
    return {...state,playing:false,view:'analysis',analysis:{question:'Assembly trial · what the shifts reported',rows:[
      {label:'Days',value:'The sample fitted. The crew suspected a cutting error on nights.'},
      {label:'Nights',value:'The joint bound. The crews later found they had used different kits.'},
      {label:'Team decision',value:'Try the same tagged kit on both shifts. The cause remains open.'},
    ]},words:'The teams chose to adapt the trial. Bring both fit records to the next shift review before changing the cutting standard. Ask “Is it holding across shifts?”'};
  }
  if (programmeReview.test(s) && state.analysis?.question==='Revised proposal · trace the poor fit back to Cutting') {
    return {...state,playing:false,words:'For the week 4 review, bring the kit drawing and a record of the joint that binds. Ask what would rule out a cutting problem. The team can keep, adapt or stop the trial. This is still a proposal. Try “What happened on nights?”'};
  }
  if (reviseSequence.test(s) && state.analysis?.question==='Cabinet kits that fit first time · proposed sequence') {
    return {...state, playing:false, view:'analysis',analysis:{question:'Revised proposal · trace the poor fit back to Cutting',rows:[
      {label:'Weeks 1–2 · Planning',value:'Trace the current drawing with the saw operator.'},
      {label:'Weeks 3–4 · Assembly',value:'Use that drawing to record a joint that binds on a sample kit.'},
      {label:'Weeks 5–6 · Cutting',value:'Use the fit record to check a matching sample against the drawing.'},
    ]},words:'If the first check missed a poor fit, let Assembly show the symptom before Cutting tests the cause. Ask both teams what evidence would change their minds. This is a proposal for them to review. Try “What should Assembly bring to the review?”'};
  }
  if (programmeExample.test(s)) {
    return {...state, playing:false, view:'analysis',analysis:{question:'Cabinet kits that fit first time · proposed sequence',rows:[
      {label:'Weeks 1–2 · Planning',value:'Trace a drawing change with the saw operator. Try a release card.'},
      {label:'Weeks 3–4 · Cutting',value:'Use the current drawing to check a sample joint with Assembly.'},
      {label:'Weeks 5–6 · Assembly',value:'Match the fit record to the drawing and decide what to change.'},
    ]}, words:'One consultant works with one team at a time. The team chooses what to try and brings the evidence back. Suppose the first check missed a poor fit. Try “Swap Cutting and Assembly”. In a private project you can also ask to revise the transformation programme to three-week modules.'};
  }
  if (wordGuide.test(s)) {
    return {...state, playing:false, view:'analysis',analysis:{question:'Batch ticket handover · proposal',rows:[
      {label:'1 · Pair',value:'Match each batch ticket with its tub.'},
      {label:'2 · Hold',value:'Place unmatched tickets in the amber tray.'},
      {label:'3 · Check',value:'Ask the incoming lead to check the pairing.'},
    ]},words:'Try these three steps with the incoming team and ask what they would change. In a private chat, ask for an illustrated handover guide. Open Download and choose Word to edit each step in its own row. Try “Show the transformation programme”.'};
  }
  if (strategySheet.test(s) && state.view === 'analysis' && state.analysis?.question === strategyTitle) {
    const constrained = state.analysis.rows.some(row=>row.label==='Constraint');
    return {...state, playing:false, analysis:{question:strategyTitle,rows:[
      {label:'Purpose',value:'Return decisions to the next shift'},
      {label:constrained ? 'Constraint' : 'Coaching',value:constrained
        ? 'One coach supports Production. Invite Engineering to observe.' : 'Check who can support the pilot.'},
      {label:'Review',value:constrained ? 'On Friday, trace a decision back to the team that raised it.' : 'Agree a review date with both teams.'},
    ]}, words:'Here are two parts of the proposal. In chat, ask to change coaching and the review date together on the strategy A3. Check both on the new page and download the A3 PDF or editable PowerPoint. The earlier version stays in its chat. No tasks have been assigned. Try “Show the handover guide”.'};
  }
  if (correctedChart.test(s) && state.view === 'analysis' && state.analysis?.question === strategyTitle &&
      state.analysis.rows.some(row => row.label === 'Revised slides')) {
    const week = (daily: number) => daily * 7;
    return {...state, playing:false, analysis:{question:strategyTitle,rows:[
      {label:'Original · v3',value:'East ' + week(30) + ' min · West ' + week(20) + ' min'},
      {label:'Correction',value:'East lost 10 minutes a day, down from the reported 30'},
      {label:'Corrected · v4',value:'East ' + week(10) + ' min · West ' + week(20) + ' min'},
    ]}, words:'Which Production team should pilot the handover? West now has the most recorded downtime. Check whether handover caused it before choosing. In a saved chat, choose View earlier slides to check the original workbook figures. For a simple Excel bar chart, choose Edit Data in PowerPoint to try different numbers. The table keeps the figures saved in Luna.'};
  }
  if (compareSlides.test(s) && state.view === 'analysis' && state.analysis?.question === strategyTitle &&
      state.analysis.rows.some(row => row.label === 'Constraint')) {
    return { ...state, playing:false, analysis:{question:strategyTitle, rows:[
      {label:'Earlier slides',value:'Explore both pilots together'},
      {label:'Constraint',value:'One consultant'},
      {label:'Revised slides',value:'Propose Production first. Keep the same handover test.'},
    ]}, words:'Here are the two proposals side by side. In a saved chat, choose View earlier slides on the original reply. Check the version on the PowerPoint cover or the PDF handout before you share it. This example hasn’t saved or sent anything. Try “Show the corrected chart”.' };
  }
  if (recallPilot.test(s) && state.view === 'analysis' && state.analysis?.question === strategyTitle) {
    return { ...state, playing: false, words: state.analysis.rows.some(row => row.label === 'Constraint')
      ? 'You said one consultant was available. Starting with Production was my proposal. You haven’t approved a pilot yet. In a new chat in this project, ask what we decided. Under Project overview, use Project instructions to keep the approach consistent.'
      : 'We considered one pilot or two. We still need to know who can coach the teams.' };
  }
  if (oneConsultant.test(s) && state.view === 'analysis' && state.analysis?.question === strategyTitle) {
    return {...state, playing:false, analysis:{question:strategyTitle,rows:[
      {label:'Constraint',value:'One consultant'},
      {label:'Proposed pilot',value:'Production, one shift at a time'},
      {label:'Decision to expand',value:'Can the next shift trace each decision?'},
    ]},words:'For Wye Sample, I would start in Production with the one consultant. I would still bring Engineering into the design now. Otherwise the first team may agree a handover that the second cannot use. Try one shared issue and check whether the next shift can name the decision and its owner. Does that fit your team? Try “Show the strategy A3”.'};
  }
  if (showObjectives.test(s)) {
    const question = 'Who tells the line what we decided?';
    return { ...state, playing: false, view: 'analysis', analysis: { question: 'Example · My objectives', rows: [
      { label: 'My work', value: '+ Add objective' },
      { label: 'Use an existing tree', value: 'Tier meeting design' },
      { label: 'Work with Luna', value: question },
    ] }, words: 'In My work, choose + Add objective if the form is closed. Under Use an existing tree, choose Tier meeting design. ' +
      'Choose Edit tree to make changes or View tree to follow linked trees. Select a step, open Tree options, choose another condition and press Move. The branch keeps its files. Undo returns it to its previous position. Evidence by branch opens the attached files. If a connection drops, stay in the editor. You can unfold the branch and choose Retry upload, then Save tree when the filename appears. If a replacement file is empty, Retry upload still checks the previous file. Already closed the tree? Use Link existing evidence. If names repeat, open the file to check it, choose Link this file and save the tree. If a file has changed, close and reopen Evidence to check the latest copy. If only the tree name changed elsewhere, review the new name and choose Save tree again. If the branch changed too, reopen the tree in the same tab and choose Review my wording. Bring back only the words you want, then save. Other wording stays in this tab. Check the current step number and condition. Undo a link and the file stays in Evidence. If the branch moved during upload, reopen the tree and check the step before linking the saved file. If another editor moved a step, check its new position before copying any unsaved wording. For a new objective enter the purpose and choose Start manually. ' +
      `Select Work with Luna and ask “${question}”` };
  }
  if (/\b(?:my work|gantt|action calendar|grade progress)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Reducing giveaway',rows:[
      {label:'Action · check scales',value:'8–10 December · complete'},
      {label:'Practice · weigh every batch',value:'10% · In its infancy'},
      {label:'Next review',value:'15 December · sample both shifts'}
    ]},words:'The scale check is complete. Weighing every batch is still in its infancy. In My work, expand Workstreams and dates, then choose Calendar or Gantt to plan the follow-up. Only scheduled actions get Gantt bars. Review reminders sit separately. You can restore deleted actions in the tracker. Print the filtered schedule for yourself. Choose which grades and evidence to present on the Lever Tree, then print the selected branches in A3 landscape.'};
  }
  if (/\b(?:meeting (?:design )?system|department huddles)\b/.test(s)) {
    const tree=meetingTree(['Engineering','Dispatch']);
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · '+tree.title,rows:[
      {label:'Engineering',value:tree.branches[1].steps[1].split(' · ')[1]},
      {label:'Dispatch',value:tree.branches[1].steps[2].split(' · ')[1]},
      {label:'Feedback',value:tree.branches[3].steps[0]}
    ]},words:'In this example Engineering needs access to the line and Dispatch has an order at risk. The site lead resolves the conflict and the teams check the result at handover. In workspace chat, say “Make that lever tree”. Ask me to add a condition, attach a named finding and link a workstream. Say “save it”. Ask for a brief from the linked plan, review it in chat and save it to Documents. In My work, ask for a Tier 1 meeting pack linked to the relevant branches. Check each page in Review draft. The board and escalation branches can open different pages of the same edition. Trace one issue ID from the shift board to the decision log and back to the line. Create with Luna and Improve with Luna are also available in the editor.'};
  }
  if (/\b(?:director review|client pack)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Client pack',rows:[
      {label:'Need',value:'Consistent checks on both shifts'},
      {label:'Finding',value:'Different check weights were used'},
      {label:'Next step',value:'Repeat with the same weight'}
    ]},words:'The two shifts used different check weights. Repeat with the same weight before drawing a conclusion. In Client pack, name the update and the person it is for. Choose the finding, the next check and the supporting photograph. Preview the selection, then present or download it. Your private notes stay out.'};
  }
  if (/\bcheck trial impact\b/.test(s)) {
    const base:Reading={id:'a',node:'belt',subject:'Belt availability',metric:'Lost time',unit:'min',per:'hour',
      date:'2026-12-01',at:'2026-12-01T12:00:00Z',basis:'Same conveyor and product',higher:false,amount:12,exposure:2,source:'Log A',change:''};
    const trial={...base,id:'b',baseline:'a',date:'2026-12-02',amount:12,exposure:3,source:'Log B',change:'Feed check'};
    const [fixed]=correctReading([base,trial],'a',{amount:6,exposure:2,source:'Checked log',why:'Duplicate entry',at:'2026-12-03T12:00:00Z'});
    const [,other]=correctReading([fixed,trial],'b',{amount:12,exposure:3,source:'Production ticket',basis:'Different product',why:'Checked ticket',at:'2026-12-04T10:00:00Z'});
    if(compareReadings(fixed,other))return null;
    const before=compareReadings(base,trial),after=compareReadings(fixed,trial);
    const report={...trial,id:'verbal',kind:'Reported estimate' as const,source:'Shift handover',amount:16,exposure:2};
    if(!before||!after||!opposingLead(base,trial,report))return null;
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Did the feed check help?',rows:[
      {label:'First reading',value:before.before+' → '+before.after+' min per hour · '+before.direction},
      {label:'Duplicate removed',value:after.before+' → '+after.after+' min per hour · '+after.direction},
      {label:'Different product confirmed',value:'Comparison withdrawn. Find a run with the same product and time basis.'},
      {label:'Check the next matched run',value:trialCheck(base)},
      {label:'Handover estimate',value:'The report challenged the first result. Verify the stop minutes and running hours before using it.'}
    ]},words:'The original log counted a stop twice. Correcting it made the trial look worse. Then the production ticket showed a different product. Withhold the verdict until we can compare matching runs.'};
  }
  if (/\bbuild a shift pack\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · One stop across two shifts',rows:[
      {label:'1.1 · Board',value:'S17 · Film jam. Three stops against a target of zero. Shift lead checks the film path.'},
      {label:'2.1 · Escalation',value:'S17 · Can Engineering attend at changeover? Duty manager to reply by 13:45.'},
      {label:'2.1.1 · Handover',value:'S17 · Incoming lead reads back the decision and checks for another jam by 14:30.'}
    ]},words:'I’d keep S17 on all three pages so the next shift can follow the decision. Here I changed the reply deadline to 13:45 on the escalation log and kept the board and handover. Review the draft before saving it in Documents. Choose which pages the client sees.'};
  }
  if (pressBoardRequest.test(s)) {
    const page = {
      heading: 'Press shop handover',
      body: 'I’d move plan and good parts side by side so the team can spot a shortfall and decide which press needs help first. ' +
        'I’d group the time measures next, then rejects and scrap, keeping all six measures in their original units.',
      board: {
        lines: ['Press 4', 'Press 5'],
        kpis: ['Plan (parts)', 'Good (parts)', 'Downtime (min)', 'Setup (min)', 'Rejects (parts)', 'Scrap (kg)'],
      },
      question: 'If a press falls behind, who will check it and when?',
      answer: '',
    };
    return { ...state, playing: false, view: 'analysis', analysis: { question: page.heading, page, rows: [] },
      words: page.body + ' ' + page.question };
  }
  if (boardRequest.test(s)) {
    const page = {
      heading: 'Tier 1 whiteboard',
      body: 'At handover, enter the shift totals for each line. Leave unconfirmed figures blank.',
      board: { lines: ['Line 1', 'Line 2'], kpis: ['Output (units)', 'Waste (kg)', 'Downtime (min)'] },
      question: 'Which issue needs action, who owns it and when will we check back?',
      answer: '',
    };
    const { lines, kpis } = page.board;
    const brief = `On ${lines.join(' and ')} we track ${kpis[0]}, ${kpis[1]} and ${kpis[2]}.`;
    return { ...state, playing: false, view: 'analysis', analysis: { question: page.heading, page, rows: [] },
      words: `In Home chat, type “${brief}” Then ask “Turn that into a whiteboard for branch 1.1”. ` +
        'For a different board, ask “Revise the saved whiteboard on branch 1.1 of the Shift basics Lever Tree. ' +
        'Change Mixing to Blending and Waste (kg) to Waste (g).” If several boards match, choose the title and revision in chat. ' +
        'Check the preview and approve the save. ' +
        'Tomorrow, reopen the same chat on your laptop and ask “Add a Downtime (min) column to that board.” ' +
        'Or ask “What do you think of that board?” In the open workspace, say “Make those changes”. ' +
        'I’ll draft the revision and wait for your approval before saving.' };
  }
  if (/\bedit a saved tree\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Engineering',rows:[
      {label:'Design review',value:'“Count spares weekly” is an activity. Make the condition “Critical spares are available when needed” and move the count underneath it.'},
      {label:'Request',value:'Add a weekly spares check to branch 1 on the Engineering Lever Tree.'},
      {label:'Proposed step',value:'Engineering checks critical spares against physical stock each week.'},
      {label:'Review',value:'Confirm the tree and wording. Say “save the changes” to update the existing tree.'}
    ]},words:'Start in workspace chat. Name the tree, branch and change. Review the private proposal before saving. In the visual editor, Tree options lets you move a saved tree to Deleted Lever Trees. Restore it there. This example changes no records.'};
  }
  if (/\border economics\b/.test(s)) {
    const brief='900 crates per week. 20 washing hours per week. We charge £2 per accepted crate and need 40p contribution per accepted crate.';
    const checks=commercialChecks(brief);
    const correction=commercialChecks('The selling price has been withdrawn.',['You · '+brief]);
    if(checks.rate&&checks.ceiling&&checks.contribution)
      return {...state,playing:false,view:'analysis',analysis:{question:'Example · Can we take the order?',rows:[
        {label:'Throughput',value:checks.rate},{label:'Variable cost',value:checks.ceiling},
        {label:'Contribution',value:checks.contribution},
        {label:'If the price is withdrawn',value:correction.question||'Check the selling price.'}
      ]},words:[checks.rate,checks.ceiling,checks.contribution,'If the price is withdrawn, set the cost ceiling aside.',correction.question,'Time the full service and check rejected crates, transport costs and when customers pay before committing.'].join(' ')};
  }
  if (/\bkiln dashboard\b/.test(s)) {
    const initial=3200*(36.5+3.5-10);
    const kwh=(n:number)=>n.toLocaleString('en-GB')+' kWh';
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Kiln dashboard',rows:[
      {label:'Cedar gas',value:kwh(initial)+' recorded · 3,200 missing readings'},
      {label:'Site reinspections',value:'3 distinct batches · separate register'},
      {label:'Full analysis',value:'12,800 numeric readings across 9,600 batch codes, including codes with missing readings'},
      {label:'Next week',value:kwh(initial+45-2)+' before correction · '+kwh(initial+22-2)+' after correction'}
    ]},words:'Cedar recorded '+kwh(initial)+'. Check the missing readings before comparing furnaces. Full analysis shows batch coverage. Reinspections have their own headline because they answer a separate site question. If both workbooks have the same name, check the sheet names under Data sources before replacing a file. A ready notice can arrive while your question is waiting for an answer. If a correction leaves out a production line, a shift code on that line or a production and packing line pairing on a recorded day, check the export filters and supply the complete week. Check both Shift Code and Shift ID together, even if the sheet also has Shift. A missing roster pairing can leave the total unchanged. If both production and dispatch dates appear, choose the reporting date for each sheet. Keep the same date heading in the next file. If a summed column changes to percentages or text, check the export. Fix Excel errors and save recalculated formulas before retrying both files. Check new blanks in a corrected week. Only enter zero if the shift recorded zero.'};
  }
  if (/\breturned waste sheet\b/.test(s)) {
    const rows=[['Packing','Bread','2.4'],['Sealer','Dough','1.1'],['Infeed','Bread','0']].map((cells,i)=>({run:i+1,cells}));
    const review=reviewStudy({tree:'demo',node:'sample',document:'example',page:0,digest:'example',
      columns:['Location','Waste type','Waste (kg)'],fields:[],rows,original:rows});
    if(review)return {...state,playing:false,view:'analysis',analysis:{question:'Example · Returned waste sheet',rows:[
      {label:'Checked entries',value:review.finding},{label:'Other explanations',value:review.limit},
      {label:'Next check',value:review.next},
      {label:'My work',value:'Ask “What came back on branch 1.2?” A checked return can stand on its own even without a recorded handover. Wait for Draft synced, then open the same customer on your laptop and choose Continue with Luna.'},
      {label:'Make a sheet',value:'On a saved Lever Tree, ask “Make a line study for branch 1.2”. Revise and save the sheet, then choose Return a sheet to check the photo before filing it.'}
    ]},words:[review.finding,review.limit,review.next,'One sheet alone cannot show improvement.'].join(' ')};
  }
  if (/\bclient brief\b/.test(s)) {
    const jams=entries('Jams');
    const lost=jams.reduce((total,stop)=>total+minutes(stop),0);
    const {visualText}=await import('./work/pageVisual');
    const fields=visualText({heading:'Stop log',body:'',columns:['product','first alarm','discharge state','stop time','restart time']});
    const finding=jams.length+' bagger jams cost '+lost+' logged minutes.';
    return {...state,playing:false,view:'analysis',analysis:{question:'Packing · agree the next check',rows:[
      {label:'Finding',value:finding},
      {label:'Still open',value:'Did the bagger stop first or was its discharge blocked?'},
      {label:'Observe',value:'One row per stop. '+fields+'.'},
      {label:'Decision',value:'Compare matched runs. If the exit blocks first, trace downstream. Otherwise review the bagger alarms.'},
      {label:'Take to the line',value:'Ask workspace Luna for a plan and check sheet. Review the fields, then print the approved A3.'}
    ]},words:finding+' Check which machine stops first before recommending a repair.'};
  }
  if (/\b(?:sound check|voice check|audio check)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Sound check',rows:[
      {label:'Listen for',value:'Line two stopped for three minutes.'},
      {label:'If silent',value:'Check the tab is unmuted and the right speaker or headset is selected.'},
      {label:'In Talk',value:'Tap Luna’s glow to interrupt. Open the three dots for photos, the conversation and voice settings.'}
    ]},words:'This is Luna. Line two stopped for three minutes.'};
  }
  if (/\bclient copy\b/.test(s)) {
    const {clientCopy}=await import('./work/publication');
    const example=clientCopy({id:'a3355cc2-3310',title:'Training',pages:[
      {heading:'Coating defects',body:'9 of 180 panels',question:'Are the lots comparable?',answer:'Trainer key'},
      {heading:'Preparation',body:'Private notes',question:'',answer:''}
    ]},'Coating review',[0]);
    if(!example)return null;
    return {...state,playing:false,view:'analysis',analysis:{question:example.title,rows:[
      {label:example.pages[0].heading,value:example.pages[0].body},
      {label:'Check',value:example.pages[0].question},
    ]},words:'This example includes the selected coating result and the check for the team. The trainer answer and preparation page stay private.'};
  }
  if (/\b(?:scheduled briefing|phone (?:is |was )?off|overnight briefing)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Scheduled briefing',rows:[
      {label:'07:00 London',value:'2 synced lines'},
      {label:'Open problem',value:'Wrapper seal drift'},
      {label:'Device check',value:'Shift workbook · interrupted'}
    ]},words:'At seven I checked the two synced lines. The wrapper seal problem was still open. My saved review keeps that reading if the team closes it later. The shift workbook was only on the phone. The device view shows its latest read was interrupted. Read it again and check the shift dates before using a loss figure.'};
  }
  if (/\b(?:morning briefing|daily briefing|where are we today)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Morning production review',rows:[
      {label:'Approved',value:'325 of 370 units'},
      {label:'Corrected posting',value:'340 of 370 units'},
      {label:'Line B',value:'20 units short · 35 stop minutes'}
    ]},words:'The corrected workbook adds 15 units. That changes the figures, but we still need to test whether the adjustment worked. On Line B, compare output per running minute for the same product before and after the change.'};
  }
  if (/\b(?:design my workspace|workspace briefing|private workspace assistant)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Review before a shift meeting',rows:[
      {label:'Grade',value:'10% · In its infancy'},
      {label:'Evidence',value:'One linked photo · contents unchecked'},
      {label:'Next check',value:'Compare both shifts at the same pack weight'}
    ]},words:'Open Luna inside your workspace and choose Briefing. I can take you to the branch behind a gap. A linked photo alone cannot establish the result. Design lets you preview a new briefing order and a calculator before you apply it. This is a fictional example.'};
  }
  if (/\b(?:dependencies|what does this branch depend on)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Reliable pack weights',rows:[
      {label:'Condition',value:'Both shifts weigh packs consistently'},
      {label:'Complete',value:'Check the sample scales'},
      {label:'Waiting',value:'Agree the night shift sampling time'}
    ]},words:'Sam checked the scales. Jo still needs to agree the sampling time with nights. Open Work on a condition or step to add an action, owner and dates. It appears in My work too. For existing work, choose Link to Lever Tree. You choose which actions the customer sees.'};
  }
  if (/\b(?:evidence folder|client workspace|evidence on (?:a |the )?(?:lever )?tree)\b/.test(s)) {
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Bakery team review',rows:[
      {label:'Line walks',value:'Wrapper stop · 12 minutes'},
      {label:'Evidence',value:'Walk report and scale photograph'},
      {label:'Client review',value:'Scale photograph selected · private notes excluded'}
    ]},words:'Open Client workspace from the sidebar. Projects & tools holds saved line capacity results. For a Capability study, choose the customer line or keep it in Unfiled work. Use Save to Evidence on the result, then Attach to Lever Tree. In the saved visual tree, expand Evidence and choose Open source for the readings. Use Back to return to the same branch and its evidence. Choose Edit tree and tap text to change it. Back returns to your list, map or form. Choose Keep editing to retain an unsaved change. For A3 preview open Tree options. Use +↓ on Tier 1 to insert Tier 2 before Tier 3. Press Enter in a step to add the next one at the same level. After exploring a supporting tree, Zoom out to resume the parent condition. In My work, choose Resume to pick it up again in this tab. In Preview for client, tick Now only to share the current context. Check Where we are now before you present. If the plan changes during the meeting, use Copy agreement before ending the review. Check the latest condition and approve the new selection. Open Line walks in the client workspace. Close a section to return to the same customer. In Documents, choose New blank form. Enter Time, Issue and Owner on separate lines. Save form, then Save to Evidence. Revise form keeps the filed edition intact. Open the walk to make a report. File the report in Evidence. In Findings, filter by Videos to find the original clip. Choose Attach to Lever Tree on the photograph. Pick the goal, condition or step and save the link. Select it for the review, then open Evidence on the tree to show it to the team. In Client pack, select a condition and its step to choose the finding, owner and next check.'};
  }
  if (/\b(?:approved (?:review|figures)|corrected (?:workbook|spreadsheet|figures))\b/.test(s)) {
    const {reviewMovement}=await import('./consultantReview');
    const approved='325 of 370 units produced (87.84% of plan).';
    const corrected='340 of 370 units produced (91.89% of plan).';
    const movement=reviewMovement(approved,corrected);
    if(!movement)return null;
    return {...state,playing:false,view:'analysis',analysis:{question:'Example · Did the trial work?',rows:[
      {label:'Approved review',value:approved},
      {label:'Corrected workbook',value:corrected},
      {label:'Line B',value:'Seal check completed. No follow-up shift measured.'},
    ]},words:movement+' The seal check is complete. Compare stop minutes per scheduled hour on matched shifts with the same product before crediting the change.'};
  }
  if (/^(?:what did we say about downtime on (?:our last|yesterday['’]s) walk|show (?:me|us) a previous walk)$/.test(s)) {
    // Exercise the same filters against an isolated example. Never look up a real walk in the room.
    const { newConversation } = await import('./conversation');
    const { conversationsInScope } = await import('../capabilities/recallScope');
    const { describePriorWalk } = await import('../capabilities/memory');
    const at = new Date(2026, 10, 2, 23, 59, 50).getTime();
    const sample = (client: string, id: string, words: string[]) => {
      const chat = newConversation({id, at, name:'Line 2', client, startedWalk:true});
      chat.facts.turns = words.map((text, i) => ({id:id+i, kind:'said' as const, text, at:at+i*15000}));
      return chat;
    };
    const original = 'The wrapper stopped for 18 minutes.';
    const correction = 'Correction, 12 minutes not 18.';
    const chats = [sample('Moor Bakery','first',[original,correction]),sample('Other site','other',['Wrapper stopped for 93 minutes.'])];
    const clientOf = () => undefined;
    const projectLines = () => [];
    const studies = conversationsInScope(chats,undefined,{client:'Moor Bakery',archived:new Set(),lineClient:clientOf,projectLines});
    const question = s.includes('yesterday') ? 'What did we say about downtime on yesterday’s walk?' :
      'What did we say about downtime on our last walk?';
    const found = describePriorWalk({studies,clientOf,projectLines},question,at+60000);
    if (!found.includes(original) || !found.includes('"correctedReading":"The wrapper stopped for 12 minutes."') ||
        !found.includes(new Date(at+15000).toISOString()) || found.includes('93 minutes')) return null;
    return {...state,playing:false,view:'analysis',analysis:{question,rows:[
      {label:'Example walk',value:'Moor Bakery · Line 2'},
      {label:'23:59:50 · First observation',value:original},
      {label:'00:00:05 · Correction',value:correction},
    ]},words:'On the example walk, the team corrected the wrapper stop from 18 to 12 minutes. I would use 12 minutes and keep the original observation. We still need evidence of the cause.'};
  }
  if (/compare .*?(?:file|export|workbook).*?(?:timed stops|stopwatch)/.test(s)) {
    const { downtimeTable, paretoOfSource } = await import('../capabilities/intel/pareto');
    const { importRowsForLines } = await import('../capabilities/intel/workbookImports');
    const table = downtimeTable([['Line', 'Reason', 'Minutes', 'Stops'], ['Packing line', 'Jams', 32, 8],
      ['Packing line', 'Film', 14, 2], ['Packing line', 'Jams', 25, 6], ['Other line', 'Film', 900, 400]]);
    const line = { id: 'packing', name: 'Packing line' };
    const rows = table && importRowsForLines(table, [line], [line]).rows;
    if (rows) {
      const file = paretoOfSource({ basis: 'imported', label: 'Example workbook', rows });
      const timed = demoStops.reduce((sum, stop) => sum + stop.durationMs / 60000, 0);
      return { ...state, playing: false, view: 'analysis', analysis: { question: words, rows: [
        { label: 'Example workbook · Packing line', value: file.totalMins + ' min across ' + file.totalEvents + ' stops' },
        { label: 'Stopwatch observations', value: timed + ' min across ' + demoStops.length + ' stops' },
      ] }, words: 'The example workbook records ' + file.totalMins + ' minutes for this line. The stopwatch recorded ' + timed + ' minutes. I would check whether the records cover the same stops before drawing a conclusion.' };
    }
  }
  if (askOutcome.test(s) || addFollowup.test(s)) {
    const followup = addFollowup.test(s) || !!state.outcomeFollowup;
    return { ...state, playing: false, view: 'tutorial', lesson: roomLessons.findIndex(l => l.id === 'followup'),
      outcomeFollowup: followup, words: roomOutcomeWords(followup) };
  }
  if (packRequest.test(s)) {
    return { ...state, playing: false, view: 'analysis', analysis: {
      question: 'Example · Investigation pack for packing',
      rows: [
        { label: 'Assignment', value: 'Find when film jams interrupt a run. Compare like products and packs.' },
        { label: 'Observation record', value: 'One row per jam. Record product, start, restart and minutes lost.' },
        { label: '3C review', value: 'Concern, cause and countermeasure. Mark a suspected cause as unconfirmed.' },
      ],
    }, words: 'This is a preview. In your workspace, ask for an investigation pack. Each investigation gets an assignment, a sheet to write on and a review of what to test first.' };
  }
  const visibleLesson = state.view === 'tutorial' ? lessonAt(state.lesson).id : undefined;
  const measuredChapter = visibleLesson === 'followup';
  if (/\b(?:training document (?:as|into) a (?:film|video)|film from a lesson|training film example)\b/.test(s)) {
    const {documentScenes}=await import('./documentFilm');
    const {filmHtml}=await import('./lessonFilm');
    const report:ConvReport={id:state.session+'-handovers',version:1,form:'report',at:start,updated:start,
      purpose:'training',title:'Example · Batch identity at handover',sections:[
        {id:'pair',kind:'text',heading:'Match the batch ticket',text:'In this fictional exercise, each blue tub travels with its own batch ticket.'},
        {id:'test',kind:'text',heading:'An unmatched ticket',text:'One ticket is left after the handover. What should you do?'},
        {id:'answer',kind:'text',heading:'Check the pairing',text:'Keep the ticket separate. Ask the shift lead to check which batch it belongs to before using it.'}
      ]};
    const scenes=documentScenes(report);
    if(!scenes)return null;
    const artifact=filmHtml(report.title,scenes);
    await saveRoomArtifact(report,artifact,'lesson-film');
    return {...state,playing:false,view:'film',artifact,artifactTitle:report.title,interactiveArtifact:true,
      words:'Here’s an example of a lesson made from a training document. Play it and try the question before revealing the answer.'};
  }
  const film = filmRequest(s);
  const artifactOpen = state.view === 'film' || state.view === 'handover';
  const focusedBriefing = measuredChapter || visibleLesson === 'tools' ||
    (artifactOpen && (state.artifactSource === 'outcome' || state.artifactSource === 'capacity'));
  if (film?.ofThis || (focusedBriefing && briefingRequest(s))) {
    const { demoVisual } = await import('./roomVisual');
    return demoVisual(state, !!film?.ofThis, film?.subject);
  }
  if (/^(?:luna[, ]+)?(?:show (?:me|us) (?:an? )?unfinished charter|how do you resume a charter)$/.test(s)) {
    return {...state, view: 'analysis', playing: false, analysis: {question: 'Example · picking up a project tomorrow', rows: [
      {label: 'First meeting', value: 'Packing Line 1 · Bagger downtime · Sponsor: Priya Shah'},
      {label: 'Next meeting', value: 'Open the same project and ask what its draft still needs.'},
      {label: 'Save', value: 'Give the remaining details and confirm. The project keeps one charter.'},
    ]}, words: 'Suppose we finish today with Priya sponsoring the bagger investigation and its charter still in draft. Tomorrow you can ask me to pick it up in a new chat in that project. I can read what is already there and ask for the missing details before you confirm the save.'};
  }
  if (/^(?:luna[, ]+)?(?:show (?:me|us) a long chat|how do you follow a long conversation)$/.test(s)) {
    const definition = 'Monarch is our carton sealer.';
    const event = 'Monarch stopped for 12 minutes.';
    const question = 'What did we say about downtime?';
    const example = [
      { role: 'person' as const, text: 'Checks logged. '.repeat(900) + definition + ' ' + event + ' Signatures collected.'.repeat(500), at: 'first' },
      { role: 'colleague' as const, text: 'Is it on Line A?', at: 'check' },
      { role: 'person' as const, text: 'Sorry, Line B.', at: 'correction' },
      { role: 'colleague' as const, text: 'Line B.', at: 'heard' },
      { role: 'person' as const, text: 'Final correction: Line C.', at: 'final' },
      { role: 'colleague' as const, text: 'Understood.', at: 'confirmed' },
      ...Array.from({ length: 80 }, (_, i) => ({
        role: i % 2 ? 'person' as const : 'colleague' as const, text: 'Shift handover logged.', at: String(i),
      })),
      { role: 'person' as const, text: question, at: 'now' },
    ];
    const selected = conversationWindow(example).turns;
    const passage = selected.find(t => t.at === 'first')?.text;
    const source = passage?.includes(definition + ' ' + event);
    const final = selected.find(t => t.at === 'final');
    return { ...state, playing: false, view: 'analysis', analysis: { question, rows: [
      { label: 'Earlier in the example chat', value: source ? definition : 'Definition unavailable' },
      { label: 'Correction in the same exchange', value: selected.find(t => t.at === 'correction')?.text ?? 'Correction unavailable' },
      { label: 'Final correction', value: final?.text ?? 'Final correction unavailable' },
      { label: 'Follow-up after 80 messages', value: question },
      { label: 'From the original handover', value: source ? event : 'Reading unavailable' },
    ] }, words: source && final ? 'You asked about downtime. The handover says “' + event + '” Your last correction put the sealer on Line C.' : 'I would ask you to confirm the machine and its location.' };
  }
  if (/^(?:luna[, ]+)?(?:how do you remember (?:people|who was here)|show (?:me|us) meeting memory)$/.test(s))
    return { ...state, view: 'analysis', playing: false, analysis: { question: 'Reopening a meeting', rows: [
      { label: 'Example chat', value: 'John and Rebecca attended the last discussion.' },
      { label: 'On return', value: attendanceQuestion(['John', 'Rebecca']) },
    ] }, words: 'When you reopen a meeting chat, I check who has returned. Here’s an example. ' + attendanceQuestion(['John', 'Rebecca']) };
  if (/^(?:luna[, ]+)?(?:how do you learn|show (?:me|us) how you learn|do you learn from feedback)$/.test(s)) {
    const method = await methodKnowledge.run({ now: Date.now() }, { id: 'changeover.smed' });
    const memory = new Map<string, string>();
    const store = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => memory.set(key, value), removeItem: (key: string) => memory.delete(key) };
    if (method.ok) learnFromMethodFeedback('demo', 'That approach worked', [
      { id: 'question', kind: 'typed', at: 0, text: 'How could we improve changeovers?' },
      { id: 'reply', kind: 'reply', at: 1, used: [{ name: 'method_knowledge', title: 'Read method', at: 1, callId: 'demo', kind: 'read', status: 'done', says: method.says, refs: [] }] },
    ], store);
    const recalled = practiceHint('demo', 'How should another site investigate a changeover?', store);
    return { ...state, view: 'analysis', playing: false, analysis: { question: 'Learning from feedback', rows: [
      { label: 'Example feedback', value: 'That approach worked' },
      { label: 'Method considered at the next site', value: recalled ? 'SMED' : 'No method recalled' },
    ] }, words: recalled ? 'Here’s a worked example. A team says the changeover method helped. At a different site I can consider SMED again. I still need to observe their changeover to see whether it fits.' : 'I could not recall a method in this example.' };
  }
  if (
    s === 'add a demo reading' ||
    (lessonAt(state.lesson).id === 'tracker' && /(?:add|update|refresh).*(?:week|reading|data)/.test(s))
  )
    return {
      ...state,
      extraReading: true,
      readings: undefined,
      editedMetric: undefined,
      words:
        'The new week is on the chart. You can change the measure, add another reading below, or save the tracker.',
    };
  if (lessonAt(state.lesson).id === 'tracker' && /good output|yield|downtime/.test(s))
    return {
      ...state,
      kpi: /downtime/.test(s) ? 'Downtime' : 'Good output',
      readings: undefined,
      editedMetric: undefined,
      extraReading: false,
      playing: false,
      words: 'Here are the weekly readings for that measure.',
    };
  if (state.view === 'tutorial' && lessonAt(state.lesson).id === 'tracker' && /^(?:luna[, ]+)?(?:please )?(?:save|keep)\b/.test(s)) {
    await saveShowcaseTracker(state);
    return { ...state, playing: false, words: 'I saved the working demo tracker in Artifacts.' };
  }
  if (state.view === 'tutorial' && lessonAt(state.lesson).id === 'sop' && /^(?:luna[, ]+)?(?:please )?(?:save|keep)\b/.test(s)) {
    const doc = await makeShowcaseSop(state.session);
    await saveRoomArtifact(doc.report, doc.html);
    return {
      ...state,
      playing: false,
      words: 'I saved the draft SOP to Artifacts with its source references.',
    };
  }
  const chapter = (index: number, playing: boolean): RoomDemo => ({
    ...state,
    view: 'tutorial',
    lesson: index,
    playing,
    words: lessonAt(index).id === 'followup' ? roomOutcomeWords(!!state.outcomeFollowup) : lessonAt(index).voice,
  });
  if (
    /^(?:luna[, ]+)?(?:next|next chapter|next lesson|carry on|continue|resume|resume (?:the )?(?:tour|tutorial)|keep going)$/.test(
      s,
    )
  ) {
    const index = state.lesson + 1;
    if (measuredChapter && !state.outcomeFollowup)
      return { ...state, outcomeFollowup: true, words: roomOutcomeWords(true) };
    if (state.view === 'tutorial' && lessonAt(state.lesson).id === 'tracker' && !state.extraReading)
      return {
        ...state,
        extraReading: true,
        readings: undefined,
        editedMetric: undefined,
        words:
          'Here is the new week. The headline and chart changed together. This HTML file also works on its own.',
      };
    if (index >= roomLessons.length)
      return {
        ...state,
        view: 'overview',
        playing: false,
        words:
          'That’s the demonstration. What would you like to ask me?',
      };
    return chapter(index, true);
  }
  if (/^(?:previous|back one|previous chapter|previous lesson)$/.test(s))
    return chapter(Math.max(0, state.lesson - 1), false);
  if (/^(?:pause|pause (?:the )?(?:tour|tutorial|demo))$/.test(s))
    return { ...state, playing: false, words: 'Paused. Ask a question or say continue.' };
  if (/^(?:restart|start over|(?:start|restart|show) (?:the )?(?:tour|tutorial))$/.test(s))
    return chapter(0, true);
  const topic = s.match(
    /^(?:(?:luna[, ]+)?(?:skip to|jump to|teach me about|tell me about|how (?:can|do) (?:you|i)|show (?:me|us)(?: how (?:you|to))?)) (.+)$/,
  );
  const requested = roomLessons.findIndex(
    (l) =>
      l.example.toLowerCase() === s ||
      (['video', 'sop', 'tracker'].includes(l.id) &&
        /make|build|turn|create|show|play/.test(s) &&
        l.match.test(s)) ||
      (!!topic && (topic[1] === l.id || l.match.test(topic[1]))),
  );
  if (requested >= 0 && !['losses', 'evidence', 'handover'].includes(lessonAt(requested).id))
    return chapter(requested, false);
  state = { ...state, playing: false };

  if (/\b(?:end|finish|exit|close|leave|stop) (?:the |this )?(?:demo|demonstration)\b/.test(s)) return null;
  if (asksWhichLoss(s))
    return { ...state, view: 'overview', words: 'The demo stop log measures lost time in minutes. ' + introduction };
  if (/\b(?:overview|back to the losses|where did we lose time)\b/.test(s))
    return { ...state, view: 'overview', words: introduction };
  if (requested >= 0 && topic && !/original|records? behind|source record/.test(s))
    return chapter(requested, false);
  const categories = ranked.rows;
  const ordinal = ['first', 'second', 'third'].findIndex((w) => s.includes(w));
  const pick =
    categories.find((c) =>
      new RegExp('\\b' + c.category.toLowerCase().replace(/s$/, '') + 's?\\b').test(s),
    ) ?? categories[ordinal];
  const selected = pick?.category ?? state.selected;
  const group = categories.find((c) => c.category === selected);
  if (!group) return { ...state, view: 'overview', selected: categories[0].category, words: introduction };
  const records = entries(selected);
  const lead = records[0];
  const detail =
    group.category +
    ' accounted for ' +
    group.mins +
    ' minutes across ' +
    group.events +
    ' recorded ' +
    (group.events === 1 ? 'stop' : 'stops') +
    '. The longest was ' +
    minutes(lead) +
    ' minutes on the ' +
    lead.asset.toLowerCase() +
    '.';
  const next = { ...state, selected };
  // A question about Luna is a conversation, even when it mentions cost, a report or a cause.
  if (/^(?:luna[, ]+)?(?:who are you|what (?:are you|can you|do you|would you)|how (?:would|could|can|do) you|why (?:should|would) we|can you|could you|what would that|do you|does luna|how much (?:are you|would that|does (?:luna|it)))\b/.test(s)
    && !/\b(?:per hour|minutes|percent|how many|how long|(?:make|save|create) (?:me |us )?(?:an? |the |this )?(?:handover|report))\b/.test(s))
    return audienceQuestion(next, words, signal);
  if (/£|\b(?:cost|money|pounds|rate|per hour)\b/.test(s)) {
    const rate = s.match(/(?:£\s*|\b)(\d+(?:\.\d{1,2})?)\s*(?:pounds?\s*)?(?:per|an?|\/)\s*hour\b/);
    return {
      ...next,
      words: rate
        ? 'At your assumed £' +
          rate[1] +
          ' per hour, ' +
          group.mins +
          ' minutes of ' +
          selected.toLowerCase() +
          ' represents ' +
          new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(
            (Number(rate[1]) * group.mins) / 60,
          ) +
          '. This is an estimate.'
        : 'The demo records minutes. What hourly rate should I use for ' +
          selected.toLowerCase() +
          '? You can say “60 pounds per hour”.',
    };
  }
  const briefing = briefingRequest(s);
  if (briefing || /\b(?:handover|hand.?off|shift lead|save (?:it|this)|artifact|report)\b/.test(s)) {
    const at = Date.now();
    const result: DataResult = {
      id: 'demo-stops',
      title: 'Recorded downtime',
      at,
      source: { kind: 'dataset', id: 'demo-stop-log', name: 'Demo packing stop log' },
      query: { groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }] },
      result: {
        sheet: 'Demo stop log',
        rowsScanned: demoStops.length,
        rowsMatched: demoStops.length,
        groupBy: ['category'],
        measures: ['Minutes'],
        totals: [ranked.totalMins],
        groupsTotal: categories.length,
        groups: categories.map((c) => ({
          key: [c.category],
          values: [c.mins],
          rows: c.events,
          refs: entries(c.category).map((r) => r.id),
        })),
        notes: [],
        skipped: [],
      },
    };
    const chart: Chart = {
      id: 'demo-loss-ranking',
      at,
      versions: [
        { resultId: result.id, type: 'bar', measure: 0, title: 'Recorded downtime by loss', unit: 'min' },
      ],
    };
    const report: ConvReport = {
      id: state.session + (briefing ? '-briefing-' : '-') + selected,
      title: (briefing ? 'Demo shift briefing · ' : 'Demo shift handover · ') + selected,
      version: 1,
      at,
      updated: at,
      form: briefing ? 'presentation' : 'report',
      sections: [
        { id: 'summary', kind: 'summary', heading: 'Packing line · ' + period, text: detail },
        { id: 'ranking', kind: 'chart', heading: 'Site losses', chartId: chart.id },
        {
          id: 'records',
          kind: 'text',
          heading: 'Source · demo stop log',
          text: records
            .map((r) => r.id + ' · ' + stamp(r) + ' UTC · ' + r.asset + ' · ' + minutes(r) + ' min')
            .join('\n'),
        },
        {
          id: 'next-shift',
          kind: 'recommendation',
          heading: 'Next shift',
          text:
            'Observe the next ' +
            selected.toLowerCase() +
            ' stop on the ' +
            lead.asset +
            '. Record what happened immediately before it stopped and check the pattern against the log.',
          by: 'luna',
        },
      ],
    };
    const html = await reportHtml({
      report,
      results: new Map([[result.id, result]]),
      charts: new Map([[chart.id, chart]]),
      printed: 'Demo data · ' + period,
    }).text();
    await saveRoomArtifact(report, html);
    return {
      ...next,
      view: 'handover',
      artifact: html,
      artifactTitle: report.title,
      artifactSource: 'losses',
      interactiveArtifact: briefing,
      words: briefing ? 'The shift briefing is in Artifacts. Each slide uses the same demo stop log.' :
        'I’ve saved the demo handover in Artifacts. It includes the loss ranking, the stops behind it and one check for the next shift. What would you like to ask this line?',
    };
  }
  if (/\b(?:original|evidence|source|record|log|prove)\b/.test(s))
    return {
      ...next,
      view: 'record',
      words:
        'Here is the demo stop log for ' +
        selected.toLowerCase() +
        '. ' +
        lead.id +
        ' records ' +
        minutes(lead) +
        ' minutes on ' +
        stamp(lead) +
        ', UTC.',
    };
  if (/\b(?:why|cause)\b/.test(s))
    return {
      ...next,
      view: 'detail',
      words:
        detail +
        ' The log records when it stopped. We would need an observation at the machine to establish why.',
    };
  if (/\b(?:percent|percentage|share|proportion)\b/.test(s))
    return {
      ...next,
      view: 'detail',
      words:
        group.category +
        ' accounted for ' +
        Math.round((group.mins / ranked.totalMins) * 100) +
        ' percent of recorded downtime. That is ' +
        group.mins +
        ' of ' +
        ranked.totalMins +
        ' minutes.',
    };
  if (pick || /\b(?:deep|deeper|largest|longest|top|biggest)\b/.test(s))
    return {
      ...next,
      view: 'detail',
      words: detail + ' Shall I show the original records or make a shift handover?',
    };
  if (/\b(?:total|altogether|overall)\b/.test(s))
    return {
      ...next,
      view: 'overview',
      words:
        'The demo line recorded ' +
        ranked.totalMins +
        ' minutes across ' +
        ranked.totalStops +
        ' stops during the week.',
    };
  return audienceQuestion(state, words, signal);
}
