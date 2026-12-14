/* THE WALK-TO-REPORT JOURNEY, end to end in code (10 December — Rowland: "Morning Luna, go to notes, find what we were working on
 * yesterday, right, let's continue … build this note into a report, it will be a report we're sending out … when the walk ends, a
 * finished report to hand to someone"). No model is asked anywhere in this flow: the recall, the confirm, the draft and the finished
 * report are the app's code. A photo's reading is Luna's earlier reply (the model, read-first) — here a written fixture. */
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { getStudy, putStudy } from '../../db';
import { appendTurn, newConversation } from '../conversation';
import { outputsOfConversation } from '../../capabilities/data';
import { patchStudy } from '../../db';
import { pickRecall, recallIntent, recallSays, recentLines } from '../recall';
import { finishWalkReport, isControl, walkReportAsk, walkReportFinish, walkReportTurn } from '../walkReport';
import { walkWelcome } from '../walks';
import { standingArtifacts } from '../htmlArtifacts';
import { thisOf } from '../../lib/mail/draft';
import type { ToolStudy } from '../../lib/study';

const HOUR = 3_600_000;
const now = new Date(2026, 11, 10, 8, 5).getTime();
const yesterday = new Date(2026, 11, 9, 15, 0).getTime();
const said = (cid: string, at: number, text: string) => appendTurn(patchStudy, cid, { id: 'u' + at + Math.random(), at, who: 'Rowland', kind: 'said', heard: text, text });

describe('walk to report', () => {
  it('recalls yesterday’s walk, carries it on, builds the report as it goes and finishes it ready to send', async () => {
    /* yesterday: a walk at U3 Divider, and an unrelated chat earlier */
    await putStudy(newConversation({ id: 'chat-old', at: yesterday - 5 * HOUR, name: 'OEE questions' }));
    await said('chat-old', yesterday - 5 * HOUR, 'what was OEE on line 2');
    await putStudy({ ...newConversation({ id: 'walk-u3', at: yesterday, name: 'Walk', note: true }) });
    await patchStudy('walk-u3', cur => ({ facts: { ...cur.facts, position: { said: 'U3 Divider', area: 'U3 Divider', at: yesterday, how: 'said' } } as ToolStudy['facts'] }));
    await said('walk-u3', yesterday, 'Divider guard is loose on the infeed side');
    await appendTurn(patchStudy, 'walk-u3', { id: 'p1', at: yesterday + 60_000, kind: 'photo', text: 'Divider HMI screen' });
    await appendTurn(patchStudy, 'walk-u3', { id: 'r1', at: yesterday + 90_000, who: 'Luna', kind: 'reply', text: 'The screen shows Speed 42 per minute and alarm 17 Low air pressure.' });
    await said('walk-u3', yesterday + 2 * 60_000, 'We need to replace the air regulator by Friday');

    /* "Morning Luna, go to notes, find what we were working on yesterday" */
    const intent = recallIntent('Morning Luna, go to notes, find what we were working on yesterday');
    expect(intent).toMatchObject({ day: { kind: 'yesterday' }, walk: true });
    const all = [await getStudy('chat-old'), await getStudy('walk-u3')] as ToolStudy[];
    const hit = pickRecall(all, intent!, now);
    expect(hit).toMatchObject({ id: 'walk-u3', walk: true, place: 'U3 Divider' });
    const words = recallSays(hit!, now);
    expect(words).toMatch(/yesterday/); expect(words).toMatch(/U3 Divider/); expect(words).toMatch(/air regulator/);
    /* the walk reopens in voice saying where they left off */
    expect(walkWelcome({ resume: true, place: 'U3 Divider', recap: words })).toBe(words);
    /* her context holds the recent work too, for a looser question */
    expect(recentLines(all, now).join('\n')).toMatch(/\[walk-u3\] walk at U3 Divider · yesterday/);

    /* "right, let's continue" is a control, never a line of the report */
    expect(isControl("right, let's continue")).toBe(true);
    await said('walk-u3', now, "right, let's continue");

    /* "build this note into a report, it will be a report we're sending out" — she confirms what it is first */
    const ask = 'build this note into a report, it will be a report we\'re sending out';
    expect(walkReportAsk(ask)).toEqual({ audience: 'out' });
    await said('walk-u3', now + 1000, ask);
    const asked = await walkReportTurn('walk-u3', ask, now + 1000);
    expect(asked?.words).toMatch(/walk report to send out/i);
    expect(asked?.artifact).toBeUndefined();
    await said('walk-u3', now + 2000, 'yes');
    const started = await walkReportTurn('walk-u3', 'yes', now + 2000);
    expect(started?.words).toMatch(/Building it now/);
    expect(started?.artifact?.id).toBeTruthy();

    /* the walk goes on: a line, a photo and its reading go into the draft in the background */
    await said('walk-u3', now + 60_000, 'Operator says the reject gate sticks on night shift?');
    expect(await walkReportTurn('walk-u3', 'Operator says the reject gate sticks on night shift?', now + 60_000)).toBeUndefined();
    await appendTurn(patchStudy, 'walk-u3', { id: 'p2', at: now + 120_000, kind: 'photo', text: 'Reject gate' });
    await appendTurn(patchStudy, 'walk-u3', { id: 'r2', at: now + 130_000, who: 'Luna', kind: 'reply', text: 'The label on the gate reads Service due 01/12.' });
    await said('walk-u3', now + 180_000, 'Action: maintenance to check the reject gate solenoid');

    /* the walk ends: "finish the report" */
    expect(walkReportFinish('finish the report')).toBe(true);
    expect(walkReportFinish('done for now')).toBe(true);
    await said('walk-u3', now + 240_000, 'finish the report');
    const done = await walkReportTurn('walk-u3', 'finish the report', now + 240_000);
    expect(done?.words).toMatch(/is finished/);
    expect(done?.words).toMatch(/send the report to/);
    /* finishing twice does nothing more */
    expect(await finishWalkReport('walk-u3', now + 250_000)).toBeUndefined();

    const study = await getStudy('walk-u3');
    const reports = outputsOfConversation(study!).reports;
    const report = reports[reports.length - 1];
    const text = report.sections.map(x => `${x.heading}\n${x.text}`).join('\n');
    expect(report.title).toMatch(/Walk report — U3 Divider/);
    expect(text).toMatch(/Divider guard is loose/);
    expect(text).toMatch(/alarm 17 Low air pressure/);
    expect(text).toMatch(/Reject gate\. Read from it: The label on the gate reads Service due 01\/12/);
    expect(text).toMatch(/Prepared to be sent out/);
    const actions = report.sections.find(x => x.heading === 'Actions and next steps')!.text!;
    expect(actions).toMatch(/replace the air regulator/);
    expect(actions).toMatch(/reject gate solenoid/);
    expect(report.sections.find(x => x.heading === 'Questions still open')?.text).toMatch(/reject gate sticks/);
    /* no command is in it */
    expect(text).not.toMatch(/let's continue|build this note|finish the report|^- \d\d:\d\d — yes$/m);
    /* one artifact, re-saved, not one per line */
    const artifacts = (await standingArtifacts()).filter(a => a.reportId === report.id);
    expect(artifacts).toHaveLength(1);
    expect(artifacts[0].html).toMatch(/Walk report — U3 Divider/);
    /* "send the report to Jane" sends this report */
    const mail = thisOf(outputsOfConversation(study!), { now: now + 260_000 });
    expect('why' in mail ? mail.why : mail.title).toBe(report.title);
  }, 30000);

  it('opens a requested note or walk from the same day and never substitutes a meeting for a missing walk', () => {
    const make = (id: string, at: number, startedWalk: boolean) => {
      const s = newConversation({id, at, name:id, note:true, startedWalk});
      Object.assign(s.facts, {turns:[{id, at, kind:'typed', text:id}]});
      return s;
    };
    const walk = make('original-walk', yesterday, true);
    const meeting = make('later-meeting', yesterday + HOUR, false);
    const notes = recallIntent('open yesterday’s note')!;
    const walks = recallIntent('open yesterday’s walk')!;
    expect(pickRecall([walk,meeting], notes, now)?.id).toBe(meeting.id);
    expect(pickRecall([walk,meeting], walks, now)?.id).toBe(walk.id);
    expect(pickRecall([meeting], walks, now)).toBeUndefined();
  });

  it('asks, and a no leaves the note as it was', async () => {
    await putStudy(newConversation({ id: 'walk-2', at: now, name: 'Walk', note: true }));
    await said('walk-2', now, 'Tray stacker is down');
    expect((await walkReportTurn('walk-2', 'make a walk report', now))?.words).toMatch(/Shall I start it/);
    expect((await walkReportTurn('walk-2', 'no', now))?.words).toMatch(/no report/);
    expect((await getStudy('walk-2'))?.facts).not.toHaveProperty('walkReport');
    expect(await walkReportTurn('walk-2', 'finish the report', now)).toBeUndefined();
  });

  it('never takes a data question as a recall', () => {
    expect(recallIntent('show me yesterday’s downtime')).toBeNull();
    expect(recallIntent('what was OEE yesterday')).toBeNull();
    expect(recallIntent('what were we doing last time')).toMatchObject({ day: { kind: 'last' } });
    expect(recallIntent('open yesterday’s walk')).toMatchObject({ walk: true });
    expect(recallIntent('where did we get to on Monday')).toMatchObject({ day: { kind: 'weekday', day: 1 } });
  });
});

it('keeps a review on its own photo and only uses approved wording in either report',async()=>{
  const {buildWalkReport}=await import('../walkReport');
  const {walkLinesOf}=await import('../walkInvestigation');
  const cid='camera-approval';
  await putStudy(newConversation({id:cid,name:'Test walk',at:1,note:true}));
  for(const id of ['blue','green'])await appendTurn(patchStudy,cid,{id,kind:'photo',at:2,walkReview:id+' mark',walkApproved:id==='green'});
  await appendTurn(patchStudy,cid,{id:'reply',kind:'reply',at:4,text:'Unrelated chat'});
  const study=await getStudy(cid);
  if(!study)throw Error();
  const built=buildWalkReport(study,{status:'building',audience:'us',reportId:'draft',askedAt:1},5);
  for(const report of [built.report,walkLinesOf(study)]){
    expect(JSON.stringify(report)).toContain('green mark');
    expect(JSON.stringify(report)).not.toMatch(/blue mark|Unrelated chat/);
  }
});

it('completes a waste walk locally and keeps suggested checks separate from commitments',async()=>{
  const {walkInvestigation}=await import('../walkInvestigation');
  const id='walk-waste-checks';
  await putStudy(newConversation({id,name:'Loss trial',at:1,note:true}));
  const request='Luna, complete the waste walk report.';
  expect(isControl(request)).toBe(true);
  expect((await walkReportTurn(id,request,2))?.words).toContain('need an observation');
  for(const [i,text] of ['Diverter buildup','At the prover exit two portions in one tin.','I estimate 110 kg in this skip.','Same skip removed without weighing.','Overweight product mass 314 kg, abnormal readings.',request].entries()){
    await appendTurn(patchStudy,id,{id:String(i),at:i+3,kind:'said',heard:text});
  }
  const done=await walkReportTurn(id,request,20);
  expect(done?.words).toContain('is finished');
  const study=await getStudy(id);
  if(!study)throw Error();
  const report=outputsOfConversation(study).reports[0];
  const checks=report.sections.find(s=>s.heading==='Suggested checks before drawing conclusions');
  expect(JSON.stringify(checks)).toContain('original load');
  expect(JSON.stringify(checks)).toContain('first double');
  expect(JSON.stringify(checks)).toContain('giveaway');
  expect(JSON.stringify(checks)).toContain('hourly rate');
  const inv=walkInvestigation(study,{reportId:report.id,audience:'us'});
  expect(inv.actions).toHaveLength(0);
  expect(inv.measurements.map(m=>m.source)).toEqual(['estimated','stated']);
  expect(inv.stages.map(s=>s.id)).toEqual(['diverter','prover','collection']);
  expect((await walkReportTurn(id,request,22))?.words).toContain('already finished');
});

it('only approves a spoken review when the photo is unambiguous',async()=>{
  const id='walk-approval';
  await putStudy(newConversation({id,name:'Review',at:1,note:true}));
  for(const name of ['red','green'])await appendTurn(patchStudy,id,{id:name,kind:'photo',at:name==='red'?2:3,walkReview:name});
  expect((await walkReportTurn(id,'Luna, use that review',3))?.words).toContain('Which one');
  expect((await walkReportTurn(id,'Luna, use the review for photo two',4))?.words).toContain('Approved for photo 2');
  const study=await getStudy(id);
  if(!study)throw Error();
  const {walkLinesOf}=await import('../walkInvestigation');
  const lines=walkLinesOf(study);
  expect(lines[0].read).toBeUndefined();
  expect(lines[1].read).toContain('green');
});

it('resumes checks from the saved walk with evidence, without assuming completion',async()=>{
  const cid='resume-checks';
  await putStudy(newConversation({id:cid,at:yesterday,name:'Walk',note:true,startedWalk:true}));
  await said(cid,yesterday,'Luna, work with me');
  await said(cid,yesterday+1,'Doubles at the prover');
  await said(cid,yesterday+2,'Skip left without weighing');
  let at=now;
  async function ask(text:string){
    await said(cid,++at,text);
    const answer=await walkReportTurn(cid,text,++at);
    if(answer)await appendTurn(patchStudy,cid,{id:'answer'+at,at,kind:'reply',byCode:true,walkAdvice:answer.walkAdvice,text:answer.words});
    return answer?.words;
  }
  expect(await ask('What should I check next?')).toContain('first double');
  expect(await ask('Why that one?')).toContain('Doubles at the prover');
  expect(await ask('Next check')).toContain('gross and empty');
  expect(await ask('What evidence supports that?')).toContain('Skip left without weighing');
  expect(await ask('Next check')).toContain('covers the checks');
  await said(cid,++at,'Luna just listen');
  expect(await ask('What should I check next?')).toBeUndefined();
});
