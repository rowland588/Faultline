/* ACCEPTANCE — Conversation mode, Luna Hall (23 November, docs/LUNA-ROOM.md §5 C1): mocked gateway —
 * open mode, voice ask, thinking state, reply in the glass area, write card on a confirm. */
import { readFile } from 'node:fs/promises';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 390, height: 844, mobile: true, serviceWorkers: 'allow', args: ['--disable-gpu', '--disable-webgl'] });
const { page, ok } = t;
const sd = await t.seed();
await page.addInitScript(() => {
  const res = (tx, isFinal) => ({ 0: { transcript: tx }, length: 1, isFinal });
  class FakeRec {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.onresult = null; this.onerror = null; this.onend = null; this.running = false; this.results = []; }
    start() { this.running = true; window.__ear = this; }
    stop() {
      if (!this.running) { setTimeout(() => this.onend?.(), 0); return; }
      this.running = false;
      const last = this.results[this.results.length - 1];
      if (last && !last.isFinal) { this.results[this.results.length - 1] = { 0: { transcript: last[0].transcript }, length: 1, isFinal: true }; this.onresult?.({ results: [...this.results] }); }
      setTimeout(() => this.onend?.(), 30);
    }
    abort() { this.running = false; setTimeout(() => this.onend?.(), 0); }
  }
  window.SpeechRecognition = FakeRec; window.webkitSpeechRecognition = FakeRec;
  window.__say = (tx, final = true) => {
    const r = window.__ear; if (!r?.running) return false;
    if (r.results.length && !r.results[r.results.length - 1].isFinal) r.results.pop();
    r.results.push(res(tx, final)); r.onresult?.({ results: [...r.results] }); return true;
  };
  window.__spoken = [];
  const synth = {
    speaking: false, speak(u) { window.__spoken.push(u.text); this.speaking = true; this.timer = setTimeout(() => { this.speaking = false; u.onend?.({}); }, window.__speakMs ?? 280); },
    cancel() { clearTimeout(this.timer); this.speaking = false; }, getVoices: () => [{ voiceURI: 'gb-1', name: 'UK', lang: 'en-GB', localService: true, default: true }],
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function SpeechSynthesisUtterance(tx) { this.text = tx; };
});
await page.reload();
await page.waitForTimeout(1200);

const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
let plan = [];
await page.route('**/functions/v1/assist', async r => {
  const body = r.request().postDataJSON();
  asks.push(body);
  const next = plan.shift();
  const answer = next ? next(body) : { ok: false, why: 'nothing planned' };
  return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(answer) });
});

const lc = () => page.locator('.lc[data-luna-conversation]');
const state = async () => lc().getAttribute('data-voice-state');
const say = (tx, final = true) => page.evaluate(([a, f]) => window.__say(a, f), [tx, final]);
const sendVoice = async (words, expectGlass = /./) => {
  if (!(await page.evaluate(() => window.__ear?.running))) await lc().locator('[data-voice-main]').click();
  await page.waitForFunction(() => window.__ear?.running, null, { timeout: 15000 }).catch(() => undefined);
  await say(words, false);
  await page.waitForTimeout(200);
  await say(words, true);
  await page.waitForFunction(
    pat => {
      const st = document.querySelector('.lc')?.getAttribute('data-voice-state');
      const t = document.querySelector('.lc [data-conversation-glass] .lc-glass-words')?.textContent ?? '';
      return st !== 'processing' && st !== 'preparing' && new RegExp(pat, 'i').test(t);
    },
    expectGlass.source,
    { timeout: 25000 },
  ).catch(() => undefined);
  await page.waitForTimeout(400);
};
const glass = () => t.words('.lc [data-conversation-glass] .lc-glass-words');

const raise = { lineId: sd.wsId, words: 'Film jam on the wrapper', priority: 'high', how: 'reported' };

await t.go(`#/ai/conversation?line=${encodeURIComponent(sd.wsId)}`, 4000);
await lc().waitFor({timeout:30000});
ok((await lc().count()) === 1, '1 conversation mode — full screen surface');
ok(await lc().locator('[data-voice-orb] [data-globe-size="stage"] .luna-globe-sphere').isVisible(), '1 conversation mode shows the large blue Luna globe');
ok(/Microphone off|Talk/i.test(await t.words('.lc [data-voice-said]')), '1 opens ready to talk — mic after a press');
await lc().locator('[data-voice-main]').click();
await page.waitForTimeout(500);
ok(await page.evaluate(() => window.__ear?.running), '1 microphone live after Talk');

await page.evaluate(async id => {
  const d = await import('/src/db.ts');
  for(const [category,min] of [['Jam',25],['Jam',8],['Film',12]]) {
    const at=Date.UTC(2026,10,10,8);
    await d.addObservation({id:crypto.randomUUID(),workspaceId:id,category,asset:'Bagger',startedAt:at,durationMs:min*60000,timing:'stopwatch',count:1,media:[],createdAt:at,updatedAt:at});
  }
},sd.wsId);
const input={source:'stops:'+sd.wsId,title:'Recorded downtime',groupBy:['category'],measures:[{op:'sum',column:'minutes'}]};
const call=id=>({ok:true,reply:'', assistant:{v:1},calls:[{id,name:'query_data',input}]});
plan=[()=>call('discover'),()=>({ok:true,reply:'Here are the losses I can see. Jams accounted for 33 minutes and film for 12. Which should I investigate?'})];
await say('What are the top losses at this site?');
await page.waitForFunction(()=>window.__spoken.some(s=>s.includes('Which should I investigate')) && !window.speechSynthesis.speaking && window.__ear?.running && document.querySelector('.lc')?.dataset.voiceState==='listening',null,{timeout:45000});
plan=[body=>{
  ok(/^jams[.!?]?$/i.test(body.turns?.at(-1)?.text ?? '') && body.turns.some(t=>t.text?.includes('33 minutes')), 'spoken choice retains the original loss findings in the gateway conversation');
  const drill = call('detail');
  drill.calls[0].input = { ...input, title: 'Jam time by asset', filters: [{column:'category', op:'eq', value:'Jam'}], groupBy:['asset'] };
  return drill;
},()=>({ok:true,reply:'Jams accounted for 33 minutes on the bagger.'})];
ok(await say('Jams'), 'the reopened microphone accepts a short choice without a tap');
await page.waitForFunction(()=>window.__spoken.some(s=>s.includes('on the bagger')),null,{timeout:45000});
ok(plan.length===0,'Luna queried the fixture again and spoke the investigation back');
await page.waitForFunction(()=>!window.speechSynthesis.speaking && window.__ear?.running && document.querySelector('.lc')?.dataset.voiceState==='listening');

const before = asks.length;
await sendVoice('Hello Luna', /Morning|Hello|Evening|What are we/);
ok(asks.length === before, '2 hello — no gateway');
ok(/Morning|Hello|Evening|What are we/i.test(await glass()), '2 hello — reply in the glass area');
ok(['processing', 'preparing', 'speaking', 'listening', 'idle'].includes(await state()), '2 voice state on the surface');

await page.waitForFunction(() => document.querySelector('.lc')?.getAttribute('data-voice-state') === 'listening');
await page.evaluate(() => {
  window.__speakMs = 6000;
  Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14) Chrome/132 Mobile', configurable: true });
});
plan = [() => ({ok:true,reply:'There are several different figures in the report. I will go through the shifts first.'})];
await say('explain those figures');
await page.waitForFunction(() => window.speechSynthesis.speaking && window.__ear?.running);
const playbackRequests = asks.length;
await page.evaluate(() => { window.__playbackEar = window.__ear; });
await say('the report has got various numbers', false);
await say('there are seven figures on that board');
ok(await page.evaluate(() => window.speechSynthesis.speaking), 'Android speaker mistranscription cannot interrupt Luna or become a user turn');
await say('there are several figures in the report', false);
ok(await page.evaluate(() => window.speechSynthesis.speaking), 'a speaker echo with a dropped word leaves Luna speaking');
await say('there are several figures in the report');
ok(await page.evaluate(() => window.speechSynthesis.speaking), 'finalising the echoed phrase does not start a user turn');
const quiet = await page.evaluate(() => window.__say('Luna, stop', false) && !window.speechSynthesis.speaking);
await page.waitForFunction(() => window.__ear !== window.__playbackEar && window.__ear?.running);
await page.evaluate(() => window.__playbackEar.onresult?.({ results: [{ 0: { transcript: 'create an action for everyone' }, length: 1, isFinal: true }] }));
ok(asks.length === playbackRequests && !await lc().getByText('Create an action for everyone.', { exact: true }).count(), 'late playback cannot become an instruction');
await page.evaluate(() => { delete navigator.userAgent; });
ok(quiet && await page.evaluate(() => window.__ear?.running), 'Phone conversation mode silences Luna mid-sentence and keeps the microphone ready');
await page.evaluate(() => { window.__speakMs = 280; });

plan = [
  () => ({ ok: true, reply: 'I can raise that on the register.', calls: [{ id: 'w1', name: 'raise_problem', input: raise }], assistant: { v: 1, rounds: ['w1'] } }),
  () => ({ ok: true, reply: 'Raised.' }),
];
await sendVoice('Raise a problem about a film jam on the wrapper', /register|Raise a problem/i);
await page.waitForSelector('.lc [data-card="raise_problem"][data-card-status="waiting"]', { timeout: 20000 }).catch(() => undefined);
ok(asks.length === playbackRequests + 1 && /^raise a problem about a film jam on the wrapper[.!?]?$/i.test(asks.at(-1)?.turns?.at(-1)?.text || ''), 'only the real follow-up reaches the gateway once');
ok((await page.locator('.lc [data-card="raise_problem"][data-card-status="waiting"]').count()) === 1, '3 write card — glass overlay waiting');

await t.go('#/ai', 2500);
await page.getByRole('button', {name:'More options', exact:true}).click();
await page.getByRole('menuitem', {name:/Settings/i}).click();
await page.getByRole('button', {name:/^Conversation mode/i}).click();
await page.waitForTimeout(1000);
ok((await page.evaluate(() => location.hash)).includes('/ai/conversation'), '4 entry opens conversation mode');

plan = [];
const beforeShow = asks.length;
await page.locator('[data-conversation-exit]').click();
await page.waitForTimeout(400);
await t.go(`#/ai/conversation?line=${encodeURIComponent(sd.wsId)}`, 3000);
await sendVoice('Show me the line on screen', /line|screen/i);
await page.waitForSelector('[data-conversation-artifact]', { timeout: 25000 });
ok(asks.length === beforeShow && (await page.locator('[data-conversation-artifact-pane][data-work]').getAttribute('data-work-href')) === '/lines/' + sd.wsId, '5 Luna shows the current line in conversation without a model call');
ok((await page.locator('[data-conversation-artifact][data-conversation-artifact-open="yes"]').count()) === 1, '5 artifact auto-opens after show_work');
await page.waitForSelector('[data-conversation-artifact-pane][data-work]', { timeout: 15000 });
ok((await page.locator('[data-conversation-artifact-pane] [data-work-frame]').count()) === 1, '5 work pane inside conversation artifact');

await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const now = Date.now();
  await db.putStudy({
    id: 'html-hall', tool: 'talk', name: 'Hall packing',
    facts: { lunaArtifact: true, htmlArtifacts: [{ id: 'html-hall', reportId: 'r-hall', reportVersion: 1, title: 'Hall packing', html: '<!doctype html><title>Hall packing</title><h1>Hall packing</h1>', at: now, updatedAt: now }] },
    uses: [], startedAt: now, createdAt: now, updatedAt: now,
  });
});
await t.go('#/ai/conversation?work=artifact:html-hall', 4000);
await lc().waitFor({ timeout: 30000 });
ok((await page.locator('.lc [data-conversation-artifact-pane].is-open').count()) === 1, '5 Artifacts open in Conversation mode — not behind the hall overlay');
const artifactTitle = page.locator('.lc [data-conversation-artifact-pane]').getByText('Hall packing').first();
await artifactTitle.waitFor({timeout:15000}).catch(() => undefined);
ok(await artifactTitle.isVisible(), '5 the independent artifact is the pane');
ok((await page.evaluate(() => location.hash)).includes('/ai/conversation'), '5 opening Artifacts stays in Conversation mode');

await t.go('#/ai/conversation');
await page.reload();
await lc().locator('[data-voice-main]').click();
await page.waitForFunction(()=>window.__ear?.running);
const requestsBeforeDemo = asks.length;
await say('Luna, I am in a room full of people who want to know what you can do. Show them.');
const demo = page.getByRole('dialog', {name:'Luna live demo'});
await demo.waitFor();
await demo.getByRole('heading',{name:'Your partner on the site'}).waitFor();
await demo.locator('.room-demo-partner li').filter({hasText:'flag the date and missing group'}).waitFor();
ok(await demo.locator('video').count()===0 && await demo.locator('.room-demo-partner li').count()===4, 'demo opens with Luna as a partner, not the film');
await demo.getByRole('button',{name:'Pause demo'}).click();
await demo.getByRole('button',{name:'Prepare meeting'}).click();
const preview=demo.locator('dialog.consult-room');
await preview.getByText('Preview client figures',{exact:true}).click();
const opening=page.waitForEvent('popup');
await preview.getByText('Approve and present',{exact:true}).click();
const presentation=await opening;
const downloading=presentation.waitForEvent('download');
await presentation.getByText('Download approved HTML',{exact:true}).click();
const summary=await readFile(await (await downloading).path(),'utf8');
ok(summary.includes('325 of 370') && summary.includes('Sample packing site') &&
  !/Line [ABC]|<script/i.test(summary),'demo downloads the approved summary without unselected detail');
await presentation.getByText('End review',{exact:true}).click();
await presentation.close();
await preview.getByText('End review and return privately').click();
await demo.getByLabel('Choose tutorial chapter').selectOption('5');
await demo.getByRole('heading',{name:'From uploaded document to SOP'}).waitFor({timeout:35000});
await demo.locator('.room-demo-transform li').first().waitFor();
ok(await demo.locator('.room-demo-transform li').count()===3,'sample document becomes three source-backed SOP steps');
await demo.locator('.room-demo-transform summary').filter({ hasText: 'Team briefing' }).click();
await demo.locator('.room-demo-transform details p').filter({ hasText: 'show the check' }).waitFor();
ok(await demo.locator('.room-demo-transform li').count() === 3, 'team discussion keeps the original procedure intact');
await demo.locator('.room-demo-transform summary').filter({ hasText: 'Team briefing' }).click();
await demo.getByText('Try a trial sheet', {exact:true}).click();
await demo.getByRole('button',{name:'Change starting speed to 1200'}).click();
await demo.getByText('Set speed 1200 · Every 15 min · Bread waste (lb) · Dough waste (lb)').waitFor();
await demo.getByRole('button',{name:'Undo correction'}).click();
await demo.getByText('Set speed 1000 · Every 15 min · Bread waste (lb) · Dough waste (lb)').waitFor();
await demo.getByText('Try a trial sheet', {exact:true}).click();
const speakInDemo = async (question, reply) => {
  await page.waitForFunction(()=>!window.speechSynthesis.speaking && window.__ear?.running &&
    document.querySelector('.lc')?.dataset.voiceState==='listening', null, {timeout:20000});
  await say(question);
  await demo.locator('.room-demo-caption').filter({hasText:reply}).waitFor();
};
await speakInDemo('Build an HTML tracker for my weekly KPIs', /working one/);
const tracker=demo.frameLocator('iframe[title="Working HTML KPI tracker"]');
await demo.getByLabel('New weekly reading').fill('11');
await demo.getByRole('button',{name:'Add reading'}).click();
await tracker.locator('#current').filter({hasText:'11 min latest'}).waitFor();
await speakInDemo('Save the tracker', /saved the working demo tracker/);
const savedTracker=await page.evaluate(async()=> (await (await import('/src/colleague/htmlArtifacts.ts')).standingArtifacts()).find(a=>a.title==='Weekly KPI tracker · demo'));
ok(savedTracker?.html.includes('11 min latest'),'edited KPI readings travel with the saved HTML');
await speakInDemo('Did the action work?', /baseline was 6 jam minutes/);
const review = demo.getByRole('region', { name: 'Measured action outcome' });
ok(await review.getByText(/demo-carton-2026-11-10.csv/).isVisible() &&
  await review.getByText(/demo-carton-2026-11-14.csv/).count() === 0,
  'phone shows the baseline and waits for the follow-up shift');
await speakInDemo('Add the follow-up shift', /2\.1 after the revised trial/);
ok(await review.getByText(/demo-carton-2026-11-14.csv · 2.1 min/).isVisible(),
  'phone adds the follow-up and recalculates the observed jam rate');
await speakInDemo('Animate this', /film is in Artifacts/);
const film = demo.frameLocator('iframe[title^="Demo film"]');
await film.getByRole('button', { name: 'Play', exact: true }).waitFor();
await film.getByText('Chart values (3 rows)').click();
const filmRows = await film.getByRole('row').allInnerTexts();
ok(filmRows.some(row => row.includes('Baseline') && row.includes('6 min/scheduled hour')) &&
  filmRows.some(row => row.includes('First trial') && row.includes('7.8 min/scheduled hour')) &&
  filmRows.some(row => row.includes('Follow-up') && row.includes('2.1 min/scheduled hour')),
  'opened film keeps the baseline, unsuccessful first trial and revised trial with their units');
await film.getByRole('button', { name: 'Next', exact: true }).click();
await film.getByRole('heading', { name: 'Set and lock the carton infeed guide' }).first().waitFor();
await film.getByRole('button', { name: 'Next', exact: true }).click();
ok(await film.locator('.scene:not([hidden])').getByText(/cannot establish cause or a sustained improvement/).first().isVisible(),
  'film keeps the action, its evidence and the limit on what two shifts establish');
const savedOutcome = await page.evaluate(async () =>
  (await (await import('/src/colleague/htmlArtifacts.ts')).standingArtifacts()).find(a => a.title === 'Demo film · Carton guide jam minutes per scheduled hour'));
ok(savedOutcome && !savedOutcome.client && !savedOutcome.folderId && !savedOutcome.conversationId &&
  savedOutcome.html.includes('demo-carton-2026-11-10.csv') && savedOutcome.html.includes('demo-carton-2026-11-14.csv'),
  'the measured demo film is independent of customer and personal conversations');
await speakInDemo('Jams', /longest was 25 minutes/);
await speakInDemo('Show the original record', /D03 records 25 minutes/);
await speakInDemo('Make a shift handover', /saved the demo handover/);
ok(await demo.frameLocator('iframe').getByRole('heading',{name:'Source · demo stop log'}).isVisible(), 'saved handover opens with its source evidence');
const artifact = await page.evaluate(async ()=>{
  const {standingArtifacts} = await import('/src/colleague/htmlArtifacts.ts');
  return (await standingArtifacts()).find(a=>a.title==='Demo shift handover · Jams');
});
ok(artifact && !artifact.client && !artifact.folderId && !artifact.conversationId && artifact.html.includes('D03'), 'demo handover is saved independently of customer work');
ok(asks.length===requestsBeforeDemo,'audience questions stayed inside the demonstration');
plan=[body=>{
  ok(body.turns.length===1 && !body.conversationId && !body.images && !body.preferences, 'open audience question has an isolated gateway context');
  return {ok:true,calls:[{id:'audience',name:'query_data',input:{source:'stops:room-demo',groupBy:['day'],filters:[{column:'day',op:'eq',value:'Tuesday'}],measures:[{op:'sum',column:'minutes'}]}}],assistant:{v:1}};
}];
await speakInDemo('How much time did we lose on Tuesday?', /Tuesday, 20 min/);
await demo.getByRole('button',{name:'Finish demo'}).click();
await demo.waitFor({state:'hidden'});

await page.setViewportSize({width:1440,height:900});
await t.go('#/ai');
await page.locator('.ai-box').fill('Luna, show them.');
await page.getByRole('button',{name:'Send',exact:true}).click();
await demo.waitFor();
await demo.getByRole('heading',{name:'Your partner on the site'}).waitFor();
await demo.getByRole('button',{name:'Pause demo'}).click();
const lessons = demo.getByRole('combobox',{name:'Choose tutorial chapter'});
for (const [chapter,title] of [[3,'Turn a loss into a recovery project'],[8,'Choose a tool for the question'],[9,'Create a lesson people can use'],[6,'Give the next shift a useful handover'],[10,'Track what changes']]) {
  await lessons.selectOption(String(chapter));
  await demo.getByRole('heading',{name:title}).waitFor();
  if (chapter === 3) {
    const readback = demo.locator('[data-doc-section=readback]');
    await readback.getByRole('heading', {name:/Who owns the open actions on this line/}).waitFor();
    await readback.getByText(/Example after confirmation:.*Priya/).waitFor();
  }
  ok(await demo.locator('.room-demo-screen').count()>0,'tutorial has a worked example for '+title);
}
await lessons.selectOption('2');
await demo.getByRole('heading',{name:'Find and chart the losses'}).waitFor();
await demo.getByRole('button',{name:'Film 25 min'}).click();
await demo.getByRole('heading',{name:'Film in detail'}).waitFor();
await demo.getByRole('button',{name:'Finish demo'}).click();
await demo.waitFor({state:'hidden'});

await t.go('#/ai/conversation');
await page.reload();
await lc().locator('[data-voice-main]').click();
await page.waitForFunction(()=>window.__ear?.running);
await say('Luna, introduce yourself to the team');
await demo.waitFor();
await demo.getByRole('heading',{name:'Your partner on the site'}).waitFor();
await demo.locator('.room-demo-caption').filter({hasText:'What would you like to ask me?'}).waitFor({timeout:120000});
plan=[body=>{
  ok(!body.conversationId && body.turns.length===1,'customer meeting starts with isolated room context');
  return {ok:true,reply:'Which changeover takes longest?'};
}];
await speakInDemo('How would you help us reduce changeover cost?', /Which changeover takes longest/);
await demo.getByRole('button',{name:'Finish demo'}).click();
await demo.waitFor({state:'hidden'});

await t.finish('Conversation mode proved: full screen, voice turn, glass reply, write card, obvious entry, artifact strip after show_work, Artifacts over the hall.');
