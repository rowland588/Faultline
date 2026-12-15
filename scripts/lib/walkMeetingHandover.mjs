import { syntheticVoice } from './syntheticVoice.mjs';
import { execFileSync } from 'node:child_process';

// Exercise the operator's whole walk, interruption and report using isolated synthetic records.
export async function walkMeetingHandover(t) {
  const {page, ok} = t;
  const notes = page.locator('[data-luna-drawer]:visible').getByRole('region',{name:'Notes',exact:true});
  const visitId = await page.evaluate(async () => {
    const {startVisit} = await import('/src/lib/visits.ts');
    const started = await startVisit({client:'Cedar Packing',site:'Pilot hall',brief:'Check the damaged roll'});
    if (!started.ok) throw Error(started.why);
    return started.visit.id;
  });
  await t.go('#/ai/walks');
  await page.locator('[data-walk-notes-start]').click();
  await page.locator('[data-conversation-chat]').click();
  const fullScreenLine='Marked the damaged roll on the full-screen walk';
  await page.getByRole('textbox',{name:'Write a line'}).fill(fullScreenLine);
  await page.getByRole('button',{name:'Back to Notes'}).click();
  const walksPage=page.locator('[data-walk-notes]');
  await walksPage.locator('[data-walk-note-open]').first().click();
  await page.getByText(fullScreenLine,{exact:true}).last().waitFor();
  ok(true,'Walk notes opens a full-screen walk, Text edits it, and Back to Notes returns to its saved entry');
  const originalWalk = new URLSearchParams(page.url().split('?')[1]).get('c');
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 48;
    const brush = canvas.getContext('2d');
    brush.fillStyle = 'steelblue';
    brush.fillRect(8, 8, 64, 32);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Choose photos').setInputFiles({
    name: 'roll-mark.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64'),
  });
  await page.locator('img.ai-photo').last().waitFor();
  await page.getByRole('button',{name:'Back to Notes'}).click();
  await notes.getByRole('button',{name:'New note'}).click();
  const meetingLine = 'Shift meeting agreed the delivery roster for Monday.';
  await page.getByRole('textbox',{name:'Write a line'}).fill(meetingLine);
  await page.getByRole('button',{name:'Back to Notes'}).click();
  const resume = notes.locator('[data-walk-continue-last]');
  const offeredWalk = await resume.getAttribute('aria-label') ?? '';
  ok(await resume.getAttribute('data-walk-resume')===originalWalk && await resume.locator('..').locator('[data-conv="'+originalWalk+'"]').count()===1, 'Resume belongs to the saved walk row');
  ok(offeredWalk.includes(fullScreenLine.slice(0,28)),'A newer meeting note leaves Continue walk pointing to the original unlocated walk');
  await page.evaluate(syntheticVoice);
  await resume.click();
  await page.waitForFunction(()=>window.__ear?.running,null,{timeout:12000});
  const observed='At 10:15 the sealer stopped for 18 minutes.';
  const corrected='Actually, it was 12 minutes, not 18.';
  const heard=await page.evaluate(([first,second])=>window.__say(first)&&window.__say(second),[observed,corrected]);
  ok(heard,'Simulated microphone heard an observation followed by its correction');
  // Deliberately switch before the automatic end of speech, then type immediately.
  await page.locator('[data-voice-chat]:visible').click();
  await page.getByText(fullScreenLine,{exact:true}).last().waitFor();
  const afterMeeting = 'Sam will replace the damaged roll before the next shift.';
  await page.getByRole('textbox',{name:'Write a line'}).fill(afterMeeting);
  await page.getByRole('button',{name:'Back to Notes'}).click();
  await notes.locator('[data-conv="'+originalWalk+'"]').click();
  await page.getByText(afterMeeting,{exact:true}).last().waitFor();
  const records = await page.evaluate(async () => (await (await import('/src/db.ts')).listAllStudies())
    .filter(s=>s.facts.note && !s.deletedAt).map(s=>({id:s.id, text:s.facts.turns.map(t=>t.text)})));
  ok(records.filter(r=>r.text.includes(fullScreenLine)||r.text.includes(afterMeeting)).length===1 &&
    records.some(r=>r.id===originalWalk && r.text.includes(afterMeeting) && !r.text.includes(meetingLine)) &&
    records.some(r=>r.id!==originalWalk && r.text.includes(meetingLine)), 'The two observations share one walk record and the meeting stays separate');
  const captured = await page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts.turns,originalWalk);
  ok(captured.filter(t=>t.kind==='said' && t.heard?.includes(observed)).length===1 &&
    captured.filter(t=>t.kind==='said' && t.heard?.includes(corrected)).length===1 &&
    captured.filter(t=>t.kind==='typed' && t.text===afterMeeting).length===1,
    'Switching to Text keeps the original speech once and the typed follow-up separately');
  const sendNote = async text => {
    await page.getByRole('textbox',{name:'Write a line'}).fill(text);
    await page.getByRole('button',{name:'Send',exact:true}).click();
  };
  const lineId = await page.evaluate(async () => {
    const {addLineToFactory} = await import('/src/lib/lines.ts');
    const {updateWorkspace} = await import('/src/db.ts');
    const line = await addLineToFactory('Cedar roll line');
    await updateWorkspace({...line,clientName:'Cedar Packing',siteName:'Pilot hall'});
    return line.id;
  });
  const task = 'Replace the damaged roll before the next shift';
  const savedTasks = () => page.evaluate(async what => (await (await import('/src/db.ts')).listAllPaceTodos()).filter(a=>a.what===what),task);
  const responses = [
    {ok:true,reply:'',assistant:{v:1},calls:[{id:'walk-task',name:'assign_action',input:{lineId,what:task,owner:'Sam'}}]},
    {ok:true,reply:'I saved the action for Sam.'},
  ];
  await page.route('**/functions/v1/assist',route=>route.fulfill({json:responses.shift() ?? {ok:false,why:'No model in this fixture'}}));
  await sendNote('Luna, assign Sam an action on Cedar roll line to replace the damaged roll before the next shift.');
  const approval = page.locator('[data-card="assign_action"][data-card-status="waiting"]');
  await approval.waitFor();
  ok((await savedTasks()).length===0 && (await approval.innerText()).includes('Sam'),'Discussing the follow-up did not assign it before confirmation');
  await approval.getByRole('button',{name:'Do it',exact:true}).click();
  await page.getByText('I saved the action for Sam.',{exact:true}).last().waitFor();
  const tasks = await savedTasks();
  ok(tasks.length===1 && tasks[0].who==='Sam' && tasks[0].workspaceId===lineId,'The confirmed action belongs to Sam on the selected visit line');
  await sendNote('Make a walk report');
  await page.getByText(/Shall I start it/).last().waitFor();
  await sendNote('Yes');
  const handover = page.getByRole('button',{name:'Hand over report'});
  await handover.waitFor();
  const [download, paper] = await Promise.all([
    page.waitForEvent('download'),
    t.pdfText(() => handover.click(), 'resumed-walk'),
  ]);
  ok(paper.includes('At 10:15 the sealer stopped for 12 minutes') && !paper.includes('18 minutes') && !paper.includes('not 18'),
    'Only the corrected reading reaches the PDF and it keeps the original observation time');
  ok(!paper.includes('Luna, assign') && /1 action\b/.test(paper), 'The approved assignment is counted once without the command');
  const images = execFileSync('pdfimages', ['-list', await download.path()], { encoding: 'utf8' });
  ok(/^\s*\d+\s+\d+\s+image\s+80\s+48\b/m.test(images), 'The customer PDF embeds the 80 by 48 walk photograph');
  ok(paper.includes('damaged roll') && paper.includes('Sam') && !paper.includes('delivery roster'), 'The handed-over PDF carries the walk finding and named follow-up and omits the separate meeting');
  const evidence = await page.evaluate(async id => {
    const db = await import('/src/db.ts');
    const walk = await db.getStudy(id);
    const image = walk.facts.turns.find(turn => turn.kind === 'photo');
    const report = walk.facts.reports.find(r => r.id === walk.facts.walkReport.reportId);
    const reference = report?.sections.flatMap(section => section.photos ?? []).find(p => p.blobKey === image?.media?.blobKey);
    const blob = reference && await db.getBlob(reference.blobKey);
    return { bytes: blob?.size, project: walk.projectId || walk.facts.projectId || walk.facts.folderId };
  }, originalWalk);
  ok(evidence.bytes > 0 && !evidence.project, 'An independent walk retains the uploaded photograph and its report points to the same saved image');
  const saved = await page.evaluate(async id => {
    const [{getStudy},{storedVisit}] = await Promise.all([import('/src/db.ts'),import('/src/lib/visits.ts')]);
    const f = (await getStudy(id)).facts;
    return {visit:storedVisit()?.id, status:f.walkReport?.status, reportCount:f.reports?.length};
  },originalWalk);
  ok(saved.visit===visitId && saved.status==='done' && saved.reportCount===1, 'The original visit and a single finished walk report survived handover');

  // On desktop the next destination is clickable while the note is still saving.
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:'Back to Notes'}).click();
  await notes.getByRole('button',{name:'New note'}).click();
  const followUp = 'Separate agenda for next Tuesday.';
  await page.getByRole('textbox',{name:'Write a line'}).fill(followUp);
  await page.getByRole('button',{name:'Back to Notes'}).click();
  await notes.locator('[data-walk-continue-last]').click();
  await page.locator('[data-voice-chat]:visible').click();
  await page.getByText(afterMeeting,{exact:true}).last().waitFor();
  // The destination may be ready before the previous note's asynchronous local
  // transaction commits. Wait for the saved line itself, not just the walk DOM.
  await page.waitForFunction(async text => (await (await import('/src/db.ts')).listAllStudies())
    .some(s=>s.facts.note && s.facts.turns.some(turn=>turn.text===text)),followUp,{timeout:10000});
  const persisted = await page.evaluate(async text => (await (await import('/src/db.ts')).listAllStudies())
    .flatMap(s=>s.facts.note ? s.facts.turns.filter(turn=>turn.text===text).map(()=>s.id) : []),followUp);
  const resumed = new URLSearchParams(page.url().split('?')[1]).get('c');
  ok(persisted.length===1 && persisted[0]!==originalWalk && resumed===originalWalk &&
    await page.getByText(afterMeeting,{exact:true}).last().isVisible(),
    'Quick desktop navigation saves the meeting line exactly once and leaves the resumed walk open');
  return { walkId: originalWalk, lineId };
}
