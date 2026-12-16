import {galleryRequest,groupIds,groupRequest,mediaControl,transcriptRequest} from './walkMedia';
import {shiftRequest,walkShift} from './walkShift';
import {captureLabel} from './note';
import {checkIntent,followUpCheck} from './walkFollowUp';
import {partnerOn,requestedPhoto,discussWalk,includePartner,partnerQuestion,partnerTurn,startPartner} from './walkPartner';
import {acceptVisual,compareRequest,recapRequest,walkStory} from './walkStory';
import {walkChecks} from '../lib/data/investigation/walkChecks';
import { walkReadings, unresolvedWalkCorrection, correctionReview } from './walkReadings';
/* A WALK BUILT INTO A REPORT AS IT HAPPENS (10 December — Rowland: "build this note into a report, it will be a report we're sending
 * out … when the walk ends, a finished report to hand to someone").
 *
 * In a note he says so; she confirms what it will be (a walk report, for sending out or for us) and, on yes, builds it in the background
 * from the note itself: every line he said, each photo with its caption and what she read from it (read first, #197), the actions and
 * the questions still open. Each later line re-saves the same draft (htmlArtifacts saves by the report's id), so it is there to look at
 * at any time ("show me the report so far"). "Finish the report", "done for now" or the end of the walk finishes it: a printable report
 * in Artifacts (PDF and Word from there), and the conversation's latest report, so "send the report to Jane" (email contacts) sends it.
 *
 * The layout is code. Nothing is added that was not said, photographed or read: no AI writes a word of it and no figure is made. */
import { getStudy, patchStudy } from '../db';
import { uid } from '../lib/ids';
import type { ToolStudy } from '../lib/study';
import type { ConvReport, ReportPhoto, ReportSection } from '../lib/data/outputs';
import { HTML_PHOTO_BUDGET, reportPhotoImages } from '../lib/data/reportPhotos';
import { reportHtml } from '../lib/data/reportHtml';
import { saveHtmlArtifact } from './htmlArtifacts';
import { type ColleagueTurn, changeTurn, factsOfConversation, turnsOfConversation } from './conversation';
import { readWalkCue } from './liveWalk';
import { walkOf, placeSpoken, saysNo, saysYes, readWalkIntent } from './walks';
import { resumeIntent } from './resume';
import { recallIntent } from './recall';
import { handOverIntent } from './handIntent';
import { houseRuleIntent } from '../lib/data/investigation/houseRules';

export type Audience = 'out' | 'us';
export interface WalkReportState { status: 'asked' | 'building' | 'done'; audience: Audience; reportId: string; askedAt: number; startedAt?: number; finishedAt?: number; artifactId?: string; title?: string }
type Facts = ReturnType<typeof factsOfConversation> & { walkReport?: WalkReportState; reports?: ConvReport[]; photoDocs?: { confirmed?: { title: string; lines: { text: string }[] } } };

const clean = (s: string) => s.trim().replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/[.!?]+$/g, '').replace(/\s+/g, ' ').trim();
const bare = (s: string) => clean(s).replace(/^(?:(?:hey|ok(?:ay)?|right|so)[,\s]+)?(?:luna[,\s]+)?/i, '').replace(/^(?:can you |could you |please |let'?s |i want (?:you )?to |we(?:'ll| will) )+/i, '');

/** "build this note into a report, it will be a report we're sending out", "make a walk report from this", "turn the walk into a report". */
export function walkReportAsk(text: string): { audience?: Audience } | null {
  const s = bare(text).toLowerCase();
  const into = /^(?:build|turn|make|write|put|convert|change)(?: up)? (?:this|the|our|my|today'?s)(?: (?:note|notes|walk|line walk))?(?: up)? (?:in ?to|as) (?:a |an |the )?(?:waste walk |walk |line walk |gemba |visit |investigation )?report\b/.test(s);
  const from = /^(?:make|build|write|start|create|draft)(?: me| us)? (?:a |an |the )?(?:waste walk |walk |line walk |gemba |visit )?report (?:from|of|on|out of) (?:this|the|our|my) (?:note|notes|walk|line walk)\b/.test(s);
  const walkReport = /^(?:make|build|write|start|create|draft)(?: me| us)? (?:a |an |the )?(?:waste walk|walk|line walk|gemba walk|gemba|visit|investigation) report\b/.test(s);
  if (!into && !from && !walkReport) return null;
  const out = /\b(?:send(?:ing)?(?: it)? out|send(?:ing)? (?:it )?to|for (?:the )?(?:customer|client|site|them)|external|share|hand (?:it )?to|going out)\b/.test(s);
  const us = /\b(?:internal|just for (?:us|me)|for us|for me|our own)\b/.test(s);
  return out ? { audience: 'out' } : us ? { audience: 'us' } : {};
}
/** "finish the report", "end the walk", "that's the walk done", "done for now". */
export const walkReportFinish = (text: string): boolean => /^(?:finish|complete|wrap up|close|end|finali[sz]e|finish off)(?: off)?(?: the| my| our| this)? (?:waste walk report|report|walk(?: report)?|walk and (?:the )?report)(?: now| off)?$|^(?:that'?s|that is) (?:the end of )?(?:the |our |my )?walk(?: done| finished| over)?$|^(?:we'?re|i'?m|we are|i am) (?:all )?done(?: for now| here| with the walk)?$|^done for now$|^walk (?:done|over|finished)$/i.test(bare(text));
/** "how's the report looking", "show me the report so far". */
export const walkReportStatus = (text: string): boolean => /^(?:how'?s|how is) (?:the |my |our )?report(?: looking| going| coming on)?$|^(?:show|open)(?: me)? (?:the |my |our )?(?:walk )?report(?: so far)?$|^(?:the )?report so far$/i.test(bare(text));

/** A line that is a command to her, not a word of the walk — never put in the report. */
export function isControl(text: string): boolean {
  const t = text.trim();
  return mediaControl(t)||!!shiftRequest(t)||checkIntent(t)==='first'||startPartner(t)||includePartner(t)||!!acceptVisual(t) || recapRequest(t) || !!compareRequest(t) || !!walkReportAsk(t) || !!handOverIntent(t) || !!houseRuleIntent(t) || walkReportFinish(t) || walkReportStatus(t) || saysYes(t) || saysNo(t) || resumeIntent(t) || !!recallIntent(t) || !!readWalkIntent(t) || readWalkCue(t).kind !== 'none'
    || /^(?:(?:right|ok(?:ay)?|so)[,\s]+)?(?:let'?s )?(?:continue|carry on|go on|keep going)$/i.test(clean(t));
}

// Visual questions remain in the transcript even if the image is unavailable.
export const skipWalkEvidence=(text:string)=>isControl(text)||requestedPhoto(text,[])!==undefined||
  (partnerQuestion(text)&&(/^(?:hey )?luna[, ]/i.test(text.trim())||text.trim().endsWith('?')));

const ACTION = /\b(?:action|actions|need(?:s)? to|we (?:will|must|should)|must|to do|follow[- ]up|chase|fix|replace|order|agreed|owner|by (?:monday|tuesday|wednesday|thursday|friday|tomorrow|next week))\b/i;
const OPEN = /\?|\b(?:not sure|don'?t know|check (?:with|whether|if)|find out|unclear|query)\b/i;
const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayLong = (at: number) => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export interface WalkReportBuilt { report: ConvReport; said: number; photos: number; actions: number; open: number }

/** The report, from the note as it stands. Pure. */
export function buildWalkReport(study: Pick<ToolStudy, 'id' | 'name' | 'facts' | 'updatedAt' | 'deletedAt'>, state: WalkReportState, now: number): WalkReportBuilt {
  const f = factsOfConversation(study as ToolStudy) as Facts;
  const story=walkStory(turnsOfConversation(f),skipWalkEvidence);
  const turns = walkReadings(turnsOfConversation(f)).filter(t => !t.struck);
  const walk = walkOf(study as ToolStudy);
  const place = walk?.place ? placeSpoken(walk.place) : '';
  const said: string[] = []; const actions: string[] = []; const open: string[] = []; const photos: string[] = []; const pictures: ReportPhoto[] = [];
  turns.forEach((t, i) => {
    if (t.kind === 'photo') {
      const next = turns.slice(i + 1).find(x => x.kind !== 'photo');
      const read = t.walkReview ? (t.walkApproved ? 'Visual review · '+t.walkReview : '') : next && next.kind === 'reply' && !next.walkAdvice && !next.walkOrigin && !next.byCode && next.at - t.at < 15 * 60_000 ? (next.text ?? '').trim() : '';
      const caption = [t.walkGroup,(t.text ?? '').trim()].filter(Boolean).join(' · ');
      const reading = read ? read.replace(/\s+/g, ' ').slice(0, 600) : '';
      photos.push(`${clock(t.at)} — ${caption || 'Photo'}${reading ? `. Read from it: ${reading}` : ''}`);
      pictures.push({ blobKey: (t as { media?: { blobKey?: string } }).media?.blobKey ?? '', at: t.at, caption, ...(reading ? { read: reading } : {}) });
      return;
    }
    if (t.kind === 'reply') return;
    const words = (t.text || t.heard || t.transcript || '').trim();
    if (!words || skipWalkEvidence(words) || (turns[i+1]?.walkAdvice&&(partnerQuestion(words)||checkIntent(words)))) return;
    said.push(`${clock(t.at)} — ${words}`);
    if (unresolvedWalkCorrection(words)) { open.push(correctionReview(words)); return; }
    if (ACTION.test(words)) actions.push(words);
    if (OPEN.test(words)) open.push(words);
  });
  const recommendations=turns.filter(t=>t.walkAdvice&&t.walkIncluded&&t.text).map(t=>t.text||'');
  const checks=walkChecks([...said.filter(s=>!unresolvedWalkCorrection(s)),...photos]);
  const reading = f.photoDocs?.confirmed;
  const times = turns.map(t => t.at);
  const first = times.length ? Math.min(...times) : now;
  const last = times.length ? Math.max(...times) : now;
  const title = `Walk report — ${place || walk?.title || 'line walk'}, ${new Date(first).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const list = (xs: string[], none: string) => (xs.length ? xs.map(x => `- ${x}`).join('\n') : none);
  const sections: ReportSection[] = [
    { id: `${state.reportId}-about`, kind: 'text', heading: 'About this walk', text: [
      `${place ? `Line walk at ${place}` : 'Line walk'} on ${dayLong(first)}, ${clock(first)}–${clock(last)}.`,
      state.audience === 'out' ? 'Prepared to be sent out.' : 'Prepared for our own use.',
      `${said.length} observation${said.length === 1 ? '' : 's'}, ${photos.length} photo${photos.length === 1 ? '' : 's'}, ${actions.length} action${actions.length === 1 ? '' : 's'}.`,
    ].join(' ') },
    ...(story.points.length?[{id:state.reportId+'-story',kind:'text' as const,heading:'What connects the findings',text:list(story.points,'')}]:[]),
    ...(recommendations.length?[{id:state.reportId+'-recommendations',kind:'text' as const,heading:'Suggestions for review',text:list(recommendations,'')}]:[]),
    ...(checks.length?[{id:state.reportId+'-checks',kind:'text' as const,heading:'Suggested checks before drawing conclusions',text:list(checks,'')}]:[]),
    { id: `${state.reportId}-seen`, kind: 'text', heading: 'What we saw and said', text: list(said, 'Nothing was said on the walk yet.') },
    ...(photos.length ? [{ id: `${state.reportId}-photos`, kind: 'text' as const, heading: 'Photos', text: list(photos, ''), photos: pictures }] : []),
    ...(reading ? [{ id: `${state.reportId}-board`, kind: 'text' as const, heading: `From the board: ${reading.title}`, text: list(reading.lines.map(l => l.text), '') }] : []),
    { id: `${state.reportId}-actions`, kind: 'text', heading: 'Actions and next steps', text: list(actions, 'No action was said on the walk.') },
    ...(open.length ? [{ id: `${state.reportId}-open`, kind: 'text' as const, heading: 'Questions still open', text: list(open, '') }] : []),
  ];
  const old = (f.reports ?? []).find(r => r.id === state.reportId);
  const report: ConvReport = {
    id: state.reportId, title, form: 'report', sections, at: old?.at ?? state.startedAt ?? now, updated: now, version: (old?.version ?? 0) + 1,
    sourceNote: 'Built from this walk: the words said, the photos taken and what Luna read from them. Checks are suggestions. Counter reconciliations use recorded figures.',
  };
  return { report, said: said.length, photos: photos.length, actions: actions.length, open: open.length };
}

/** Save the report as it stands: the same artifact each time, and the conversation's latest report (what "send the report" sends). */
export async function saveWalkReport(cid: string, now: number, status?: WalkReportState['status']): Promise<(WalkReportBuilt & { artifactId: string }) | undefined> {
  const study = await getStudy(cid);
  const state = study && (factsOfConversation(study) as Facts).walkReport;
  if (!study || !state) return undefined;
  const built = buildWalkReport(study, state, now);
  /* the photos go in as pictures, small enough to travel as an email attachment (lib/data/reportPhotos) */
  const images = built.photos ? await reportPhotoImages(built.report, HTML_PHOTO_BUDGET).catch(() => undefined) : undefined;
  /* The draft kept in Artifacts (and emailed) is the plain walk report: one picture each, small enough to travel. The handed-over PDF and
     Word file are the trusted investigation report (colleague/handOver → lib/data/investigation), drawn from the same walk. */
  const blob = reportHtml({ report: built.report, results: new Map(), charts: new Map(), printed: new Date(now).toLocaleDateString('en-GB'), ...(images ? { images } : {}) });
  const html = await blob.text();
  const artifact = await saveHtmlArtifact(cid, built.report, html);
  await patchStudy(cid, cur => {
    const facts = cur.facts as Facts;
    const next: WalkReportState = { ...(facts.walkReport ?? state), artifactId: artifact.id, title: built.report.title, ...(status ? { status } : {}), ...(status === 'done' ? { finishedAt: now } : {}) };
    return { facts: { ...facts, walkReport: next, reports: [...(facts.reports ?? []).filter(r => r.id !== built.report.id), built.report] } as ToolStudy['facts'] };
  });
  return { ...built, artifactId: artifact.id };
}

export interface WalkReportTurn { walkOrigin?:ColleagueTurn['walkOrigin']; walkAdvice?:boolean; walkPhotoId?:string; words: string; artifact?: { id: string; title: string } }
const counted = (b: WalkReportBuilt) => `${b.said} observation${b.said === 1 ? '' : 's'}, ${b.photos} photo${b.photos === 1 ? '' : 's'} and ${b.actions} action${b.actions === 1 ? '' : 's'}`;

/** A line in a note, read for the report: ask, yes/no, how is it, finish. Undefined when the line is not about the report — then, while
 *  it is building, the draft is re-saved in the background with that line in it. */
export async function walkReportTurn(cid: string, text: string, now: number, userId?:string): Promise<WalkReportTurn | undefined> {
  const study = await getStudy(cid);
  if (!study) return undefined;
  const facts=factsOfConversation(study) as Facts;
  const history=turnsOfConversation(facts);
  if(transcriptRequest(text))return {words:'The original transcript is ready to copy. Photo numbers refer to this walk.'};
  if(galleryRequest(text))return {words:history.some(t=>!t.struck&&t.walkGroup)?'Here are the photo groups.':'Name a group first. For example, group the last two photos as Infeed.'};
  const group=groupRequest(text);
  if(group){
    const ids=groupIds(history,group);
    if(!ids.length)return {words:'Which saved photo numbers should I group?'};
    await patchStudy(cid,cur=>{
      const fresh=factsOfConversation(cur);
      if(cur.deletedAt||JSON.stringify(groupIds(turnsOfConversation(fresh),group))!==JSON.stringify(ids))return {};
      return {facts:{...cur.facts,turns:(fresh.turns??[]).map(t=>ids.includes(t.id)?{...t,walkGroup:group.name}:t)} as ToolStudy['facts']};
    });
    const saved=await getStudy(cid);
    if(!saved||saved.deletedAt||!ids.every(id=>turnsOfConversation(factsOfConversation(saved)).some(t=>!t.struck&&t.id===id&&t.walkGroup===group.name)))return {words:'The photos changed. Check their numbers before grouping.'};
    if(facts.walkReport?.status==='building')await saveWalkReport(cid,now);
    return {words:ids.length+' photo'+(ids.length===1?'':'s')+' in '+group.name+'.'+(facts.walkReport?.status==='done'?' The finished report is unchanged.':'')};
  }
  if(startPartner(text))return {words:'I’ll work through this with you. Tell me what you see. Say “just listen” whenever you want quiet.'};
  if(includePartner(text)){
    const previous=[...history].reverse().find(t=>!t.struck&&t.kind==='reply');
    if(!previous?.walkAdvice)return {words:'Which recommendation do you mean? Please repeat it before I include it.'};
    await changeTurn(patchStudy,cid,previous.id,t=>t.walkAdvice&&!t.struck?{...t,walkIncluded:true}:t);
    if(facts.walkReport?.status==='building')await saveWalkReport(cid,now);
    return {words:facts.walkReport?.status==='done'?'Kept in the walk. The finished report is unchanged.':'Kept as a suggestion for the report.'};
  }
  const shift=shiftRequest(text);
  if(shift&&captureLabel(facts)==='Walk'&&(/^\s*(?:hey )?luna[, ]/i.test(text)||partnerOn(history))){
    return {words:await walkShift(shift,study,history,skipWalkEvidence)};
  }
  if(checkIntent(text)&&discussWalk(history,text,facts)){
    const answer=followUpCheck(text,history,skipWalkEvidence);
    if(answer)return {words:answer,walkAdvice:true};
    if(checkIntent(text)==='first')return partnerTurn(cid,text,history,skipWalkEvidence,userId);
  }
  if(recapRequest(text))return {words:walkStory(turnsOfConversation(factsOfConversation(study)),skipWalkEvidence).recap};
  const approval=acceptVisual(text);
  if(approval){
    const facts=factsOfConversation(study) as Facts;
    const photos=turnsOfConversation(facts).filter(t=>!t.struck&&t.kind==='photo');
    const available=photos.filter(t=>approval.pair?t.walkPair&&!t.walkPair.approved&&photos.some(p=>p.id===t.walkPair?.first):t.walkReview&&!t.walkApproved);
    const photo=approval.number===undefined&&available.length===1?available[0]:photos[(approval.number??0)-1];
    if(!photo||!available.includes(photo))return {words:available.length?'Which one? Say the photo number with your approval.':'No matching review waiting for approval.'};
    await changeTurn(patchStudy,cid,photo.id,t=>{
      if(t.struck)return t;
      if(approval.pair)return t.walkPair&&t.walkPair.text===photo.walkPair?.text&&t.walkPair.first===photo.walkPair.first?{...t,walkPair:{...t.walkPair,approved:true}}:t;
      return t.walkReview===photo.walkReview?{...t,walkApproved:true}:t;
    });
    const fresh=await getStudy(cid);
    const updated=fresh&&turnsOfConversation(factsOfConversation(fresh)).find(t=>t.id===photo.id&&!t.struck);
    if(!(approval.pair?updated?.walkPair?.approved:updated?.walkApproved))return {words:'Please check the photo again. The review changed.'};
    if(facts.walkReport?.status==='building')await saveWalkReport(cid,now);
    return {words:'Approved for photo '+(photos.indexOf(photo)+1)+'.'+(facts.walkReport?.status==='done'?' Your finished report is unchanged.':'')};
  }
  const pair=compareRequest(text);
  if(pair){
    let attempted=false;
    try{
      const words=await (await import('./walkCompare')).compareWalk(cid,pair,skipWalkEvidence,()=>{attempted=true;});
      return {words,walkOrigin:attempted?'attempted':undefined};
    }
    catch{return {walkOrigin:attempted?'attempted':undefined,words:'Comparison unavailable. Check the saved photos and try again.'};}
  }
  const state = (factsOfConversation(study) as Facts).walkReport;
  const setState = (s: WalkReportState) => patchStudy(cid, cur => ({ facts: { ...cur.facts, walkReport: s } as ToolStudy['facts'] }));
  /* A HOUSE RULE (lib/data/investigation/houseRules): "lead with money", "too wordy", "pictures side by side" — kept on this device and used in
     every report from now on, by the layout and in what she is told. */
  const rule = state ? houseRuleIntent(text) : null;
  if (rule) {
    const { addHouseRule } = await import('../lib/data/investigation/houseRuleStore');
    await addHouseRule(rule, now);
    if (state?.status === 'building') void saveWalkReport(cid, now).catch(e => console.warn('the walk report draft could not be saved', e));
    return { words: `Noted as a house rule for your reports: ${rule.text} It is used in this report and every one after.` };
  }
  const completeWaste=walkReportFinish(text)&&/\bwaste walk report\b/i.test(text);
  if(completeWaste&&state?.status==='done')return {words:'This walk report is already finished. Open it in Artifacts.'};
  if(completeWaste&&!state){
    const evidence=turnsOfConversation(factsOfConversation(study)).some(t=>!t.struck&&(t.kind==='photo'||(t.kind!=='reply'&&!!(t.text||t.heard)?.trim()&&!skipWalkEvidence(t.text||t.heard||''))));
    if(!evidence)return {words:'I need an observation or a photo before I can make a report.'};
    await setState({status:'building',audience:'us',reportId:uid(),askedAt:now,startedAt:now});
    return finishWalkReport(cid,now);
  }
  if(completeWaste&&state?.status==='asked')return {words:'Shall I use the report audience we discussed? Say yes to start or no to cancel.'};
  const ask = walkReportAsk(text);
  if (ask && state?.status !== 'building') {
    const audience: Audience = ask.audience ?? 'out';
    await setState({ status: 'asked', audience, reportId: state?.reportId ?? uid(), askedAt: now });
    return { words: `A walk report${audience === 'out' ? ' to send out' : ' for us'} — built from this note as we go: what you say, your photos and what I read from them, nothing added. Shall I start it? Say yes, or name another document (meeting minutes, A3, action log).` };
  }
  if (ask && state?.status === 'building') return { words: 'It is already building. Carry on — say “finish the report” when the walk is done.' };
  if (state?.status === 'asked' && saysYes(text)) {
    await setState({ ...state, status: 'building', startedAt: now });
    const b = await saveWalkReport(cid, now);
    return { words: `Building it now${b ? `, with ${counted(b)} so far` : ''}. Carry on — every line and photo goes in. Say “finish the report” or “done for now” when the walk is over.`, ...(b ? { artifact: { id: b.artifactId, title: b.report.title } } : {}) };
  }
  if (state?.status === 'asked' && saysNo(text)) {
    await patchStudy(cid, cur => { const { walkReport: _drop, ...rest } = cur.facts as Facts; void _drop; return { facts: rest as ToolStudy['facts'] }; });
    return { words: 'Okay, no report. The note is kept as it is.' };
  }
  if (state?.status === 'building' && walkReportStatus(text)) {
    const b = await saveWalkReport(cid, now);
    return b ? { words: `So far: ${counted(b)}. It is open in Artifacts.`, artifact: { id: b.artifactId, title: b.report.title } } : undefined;
  }
  if (state?.status === 'building' && walkReportFinish(text)) return finishWalkReport(cid, now);
  if(!isControl(text)&&discussWalk(history,text,facts)){
    const t=await partnerTurn(cid,text,history,skipWalkEvidence,userId);
    if(state?.status==='building')void saveWalkReport(cid,now).catch(()=>undefined);
    return t;
  }
  if (state?.status === 'building') void saveWalkReport(cid, now).catch(e => console.warn('the walk report draft could not be saved', e));
  return undefined;
}

/** The walk is over: the report finished, ready to download, print or email. Undefined when no report was building. */
export async function finishWalkReport(cid: string, now: number): Promise<WalkReportTurn | undefined> {
  const study = await getStudy(cid);
  if ((study && (factsOfConversation(study) as Facts).walkReport)?.status !== 'building') return undefined;
  const b = await saveWalkReport(cid, now, 'done');
  if (!b) return undefined;
  return {
    words: `Your walk report “${b.report.title}” is finished — ${counted(b)}. It is in Artifacts. Tap Hand over, or say “hand it over”, for the PDF to give to someone (“give me the Word file” for Word). To email it, say “send the report to” and a name from your contacts.`,
    artifact: { id: b.artifactId, title: b.report.title },
  };
}
