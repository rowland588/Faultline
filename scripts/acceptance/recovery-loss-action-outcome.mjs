/* Five dated fictional shifts from August to December on one carton line. The action is
 * raised from the imported loss. Its measured outcome must survive re-opening
 * and the recovery customer's primary download. No calls to hosted services. */
import assert from 'node:assert/strict';
import { BASE, openApp } from '../lib/tocBrowser.mjs';
import { openSeedPage } from '../lib/seedPage.mjs';
import { openLunaConversations } from '../lib/lunaContext.mjs';

const t = await openApp({ width: 390, height: 844, mobile: true });
const { page } = t;
page.setDefaultTimeout(60000);
page.setDefaultNavigationTimeout(90000);
const action = 'Set and lock the carton infeed guide';
const owner = 'Alex Rivera';
const files = {
  before: 'carton-cell-day-before.csv',
  after: 'carton-cell-day-follow-up.csv',
  failed: 'carton-guide-first-trial.csv',
  second: 'carton-oct-night.csv',
  third: 'carton-nov-day.csv',
  peer: 'carton-peer-project-private.csv',
};
const csv = (packs, jamMinutes) => [
  'row_type,sigma_minutes,breaks_minutes,planned_co_minutes,planned_clean_minutes,good_packs,reject_packs,rate_per_min,family,minutes,label,reason_code',
  ['fact', 400, 0, 0, 0, packs, 0, 40, '', '', '', ''].join(','),
  ['ledger', '', '', '', '', '', '', '', 'efficiency', jamMinutes, 'Carton guide jams', 'guide-jam'].join(','),
  ['ledger', '', '', '', '', '', '', '', 'efficiency', 10, 'Minor stops', 'minor'].join(','),
].join('\n');
const go = hash => page.goto(BASE + '/' + hash, { waitUntil: 'commit' });
const openRecovery = id => go('#/project/' + id + '/recovery');

async function importShift(fileName, packs, jamMinutes) {
  await page.locator('[data-le-import], [data-le-report]').first().waitFor();
  const another = page.getByRole('button', { name: 'Import another file' });
  if (await another.isVisible()) await another.click();
  await page.getByLabel('Import CSV').setInputFiles({ name: fileName, mimeType: 'text/csv', buffer: Buffer.from(csv(packs, jamMinutes)) });
  await page.locator('[data-le-confirm-map]').click();
  await page.locator('[data-le-report]').waitFor();
}

async function openMeasurement() {
  const fold = page.locator('details').filter({ has: page.locator('summary', { hasText: /^Measured outcome$/ }) });
  await fold.waitFor();
  if (!await fold.evaluate(el => el.open)) await fold.locator('summary').click();
  return fold;
}

async function chooseShift(field, fileName) {
  await field.waitFor();
  await field.locator('option').filter({ hasText: fileName }).waitFor({ state: 'attached' });
  const options = await field.locator('option').evaluateAll(nodes => nodes.map(el => ({ value: el.value, label: el.textContent })));
  assert.ok(options.every(o => !o.label.includes(files.peer)), 'A same-line peer project must not appear as an available shift');
  const match = options.find(o => o.label.includes(fileName));
  assert.ok(match, 'Could not find ' + fileName + ' in ' + JSON.stringify(options));
  await field.selectOption(match.value);
}

function checkResult(text) {
  text = text.replace(/\s+/g,' ');
  assert.match(text,/Review needed. 3 of 3 comparable follow-ups improved/);
  assert.match(text,/Changed source excluded for 2026-09-14/);
  for (const value of ['6.00', '2.10', '3.90']) assert.ok(text.includes(value + ' min/scheduled h'), 'Missing loss rate: ' + value);
  assert.match(text, /cannot establish cause or a sustained improvement/i);
}

try {
  await page.addInitScript(() => {
    // Only the browser recognizer is replaced. Luna's microphone control,
    // transcript, composer, project scopes and tool executor remain real.
    class Recognition {
      start() { window.fixtureRecognition = this; }
      stop() { window.fixtureRecognition = null; setTimeout(() => this.onend?.(), 0); }
      abort() { this.stop(); }
    }
    window.webkitSpeechRecognition = window.SpeechRecognition = Recognition;
  });
  await openSeedPage(page, BASE);
  const jobs = await page.evaluate(async () => {
    const db = await import('/src/db.ts');
    const { addLineToFactory } = await import('/src/lib/lines.ts');
    const line = await addLineToFactory('North training carton line');
    await db.updateWorkspace({
      ...line, clientName:'Sample Cartons',
      crew: 4, labourRatePerHour: 20, labourBurden: 1,
      packsPerMin: 40, marginPerPack: 0.1, materialsPerPack: 0.3,
      lossEngineEconomics: { version: 1, savedAt: Date.now(), crew: 4, labourRatePerHour: 20, labourBurden: 1,
        packsPerMin: 40, marginPerPack: 0.1, scrapPerReject: 0.3, labourPerHourPence: 8000 },
    });
    const {setActiveClient} = await import('/src/lib/activeClient.ts');
    const other = await addLineToFactory('North training carton line');
    await db.updateWorkspace({...other,clientName:'Other Produce'});
    setActiveClient('Sample Cartons');
    const create = name => db.createProject(name, '#2b6984', 'Sam Field', undefined, 'board', 'dmaic', 'line-recovery', { lineIds: [line.id] });
    const peer = await create('North training label recovery');
    const { newLunaFolder } = await import('/src/colleague/lunaFolder.ts');
    const folder = newLunaFolder({ id: crypto.randomUUID(), at: Date.now(), name: 'North training carton recovery', client: 'Sample Cartons' });
    await db.putStudy(folder);
    const job = await db.createProject(folder.name, '#2b6984', 'Sam Field', undefined, 'board', 'dmaic', 'line-recovery', {
      engagementId: folder.id, lineIds: [line.id],
    });
    return { peer: peer.id, job: job.id, folder: folder.id };
  });

  await openRecovery(jobs.peer);
  await importShift(files.peer, 14400, 30);
  await openRecovery(jobs.job);
  await importShift(files.before, 14000, 40);
  assert.equal(await page.locator('[data-le-oee]').innerText(), '0.8750000');

  await page.locator('[data-le-report]').getByRole('button', { name: 'Create action', exact: true }).click();
  const create = page.getByRole('dialog', { name: 'Create action', exact: true });
  await create.getByLabel('Action', { exact: true }).fill(action);
  await create.getByLabel('Whose is it').fill(owner);
  await create.getByRole('button', { name: 'Save', exact: true }).click();
  await create.waitFor({ state: 'hidden' });
  const source = await page.evaluate(async ({ id, action }) => {
    const db = await import('/src/db.ts');
    const tasks = await db.listPaceTodos(id);
    const task = tasks.find(a => a.what === action);
    const [baseline] = (await db.listStudies(id)).filter(s => s.facts.recoveryLoss);
    return { taskId: task?.id, sourceId: baseline?.id, sources: task?.sources?.map(s => s.id), owner: task?.who };
  }, { id: jobs.job, action });
  assert.ok(source.taskId && source.sourceId && source.sources.includes(source.sourceId), 'Action records the exact uploaded shift as evidence');
  assert.equal(source.owner, owner);
  console.log('PASS  Action created on the phone from the baseline shift, with the original source and owner');

  await openRecovery(jobs.job);
  await importShift(files.failed, 13760, 52);
  await importShift(files.second, 14400, 30);
  await importShift(files.third, 14800, 20);
  await importShift(files.after, 15040, 14);
  assert.equal(await page.locator('[data-le-oee]').innerText(), '0.9400000');
  await page.getByRole('button', { name: 'Open Actions' }).click();
  await page.getByRole('button').filter({ hasText: action }).first().click();
  let measurement = await openMeasurement();
  await measurement.getByLabel('Outcome metric').selectOption('loss_rate');
  await chooseShift(measurement.getByLabel(/^Baseline shift/), files.before);
  await chooseShift(measurement.getByLabel(/^Follow-up shift/), files.failed);
  const reasons = measurement.getByLabel(/^Loss reason/);
  const reasonLabel = await reasons.locator('option[value="guide-jam"]').innerText();
  assert.match(reasonLabel, /Carton guide jams/);
  await reasons.selectOption('guide-jam');
  await measurement.getByLabel('Baseline date', { exact: true }).fill('2026-08-10');
  await measurement.getByLabel('Applied on', { exact: true }).fill('2026-08-12');
  await measurement.getByLabel('Follow-up date', { exact: true }).fill('2026-09-14');
  await measurement.getByLabel('Baseline product mix', { exact: true }).fill('Standard carton');
  const product = measurement.getByLabel('Follow-up product mix', { exact: true });
  await product.fill('Standard carton');
  await measurement.getByRole('button', { name: 'Save measurement links' }).click();
  await measurement.getByText('Measurement links saved.').waitFor();
  assert.ok((await measurement.innerText()).includes('7.80 min/scheduled h'));
  // 30 and 20 lost minutes on 400-minute shifts. Re-enter the product
  // mix for each new shift so the app can decide whether it is comparable.
  for (const [name, date, v] of [[files.second, '2026-10-05', '4.50'], [files.third, '2026-11-08', '3.00']]) {
    await chooseShift(measurement.getByLabel(/^Follow-up shift/), name);
    await measurement.getByLabel('Follow-up date', { exact: true }).fill(date);
    await product.fill('Standard carton');
    await measurement.getByRole('button', { name: 'Save measurement links' }).click();
    await measurement.getByText('Measurement links saved.').waitFor();
    assert.ok((await measurement.innerText()).includes(v+' min/scheduled h'));
  }
  console.log('Saved months',JSON.stringify({jobs,source}));
  await chooseShift(measurement.getByLabel(/^Follow-up shift/), files.after);
  await measurement.getByLabel('Follow-up date', { exact: true }).fill('2026-12-01');
  await product.fill('Large carton');
  await measurement.getByRole('button', { name: 'Save measurement links' }).click();
  await measurement.getByText('Measurement links saved.').waitFor();
  await measurement.locator('b').filter({hasText:'The shift readings are not comparable.'}).waitFor();
  assert.ok(!(await measurement.innerText()).includes('fell by'), 'Mismatched products do not establish a measured improvement');
  await product.fill('Standard carton');
  await measurement.getByRole('button', { name: 'Save measurement links' }).click();
  await measurement.getByText('Measurement links saved.').waitFor();
  const mixed = await measurement.locator('[data-outcome-pattern]').innerText();
  assert.match(mixed, /Mixed results. 3 of 4 comparable follow-ups improved/);
  assert.ok(mixed.includes('No gain on 2026-09-14 (7.80 min/scheduled h)'));
  assert.match(mixed, /Check the settings and stop log/);
  // Late correction from the shift clerk. The September trial was reviewed at
  // 52/400 * 60 = 7.80. Rebooking 8 min cannot silently replace it with 1.20.
  const trialId = await page.evaluate(async ({id, name}) => {
    const db = await import('/src/db.ts');
    const failed = (await db.listStudies(id)).find(s => s.facts.recoveryLoss?.fileName === name);
    const item = failed.facts.recoveryLoss.input.ledger.find(x => x.reasonCode === 'guide-jam');
    item.minutes = 8;
    await db.patchStudy(failed.id,{facts:failed.facts});
    return failed.id;
  }, {id:jobs.job,name:files.failed});
  // check rebooking
  await page.reload({ waitUntil: 'commit' });
  if (!await page.getByRole('dialog').count()) await page.getByRole('button').filter({ hasText: action }).first().click();
  measurement = await openMeasurement();
  await measurement.getByText(/fell by 3.90/).waitFor();
  checkResult(await measurement.innerText());
  const earlier = measurement.locator('details').filter({ has: page.locator('summary', {hasText:'Earlier measurements (3)'}) });
  await earlier.locator('summary').click();
  assert.ok((await earlier.innerText()).includes(files.failed));
  assert.match(await earlier.innerText(), /As recorded/);
  assert.match(await earlier.innerText(), /7\.80 min\/scheduled h/);
  assert.doesNotMatch(await earlier.innerText(), /1\.20 min\/scheduled h/);
  assert.match(await earlier.innerText(), /changed since linking/);
  console.log('PASS  Revised trial preserved the unsuccessful shift, baseline and original action');
  assert.ok(await t.wide() <= 1, 'Outcome editor fits a 390px phone');
  console.log('PASS  Incompatible products withhold the change; matching shifts reopen at 6.00 and 2.10 min/scheduled h');
  const editor = page.getByRole('dialog').last();
  await openRecovery(jobs.job);
  await editor.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Open Actions' }).click();
  await page.getByRole('button').filter({ hasText: action }).first().click();
  await editor.waitFor();
  await page.goBack({ waitUntil: 'commit' });
  await editor.waitFor({ state: 'hidden' });
  await openRecovery(jobs.job);
  console.log('PASS  Navigating away and browser Back each dismiss the open action editor');

  await page.getByRole('button', { name: 'Customer report', exact: true }).click();
  await page.getByText('Measured action outcomes', { exact: true }).first().waitFor();
  async function checkPaper(button, name) {
    const paper = await t.pdfText(() => page.getByRole('button', { name: button, exact: true }).click(), name);
    const start = paper.toLowerCase().indexOf('measured action outcomes');
    assert.ok(start >= 0, name + ' PDF contains a distinct measured-outcomes section');
    const section = paper.slice(start);
    for (const expected of [action, files.before, files.after, files.failed, files.second, files.third, '3.00 min/scheduled h', '4.50 min/scheduled h', '7.80 min/scheduled h']) assert.ok(section.includes(expected), 'Missing from ' + name + ' comparison: ' + expected);
    assert.match(section, /changed since linking/);
    assert.ok(!section.includes('1.20 min/scheduled h'));
    assert.ok(paper.includes(owner), 'Missing action owner: ' + name);
    checkResult(section);
    assert.ok(!paper.includes(files.peer), 'Private same-line peer shift excluded: ' + name);
    console.log('PASS ', name, 'PDF includes the measured outcome and excludes the same-line peer');
  }
  await checkPaper('Download', 'recovery-customer');
  await go('#/project/' + jobs.job + '/method-report');
  await page.getByText('Measured action outcomes', { exact: true }).first().waitFor();
  await checkPaper('Download PDF', 'dmaic-method');
  await page.setViewportSize({ width: 1360, height: 900 });
  await go('#/ai?folder=' + jobs.job);
  await page.locator('[data-ai-slot="page"]').waitFor();
  await openLunaConversations(page);
  await page.getByRole('button', { name: 'Project overview' }).click();
  await checkPaper('Download overview', 'luna-project-overview');
  await page.getByRole('button', { name: 'Back to chat' }).click();

  const question = 'Did the change on the North line work?';
  const turns = [];
  const reply = 'Three follow-ups improved. Check September against the shift log before drawing a conclusion.';
  await page.route('**/functions/v1/assist', async route => {
    const body = route.request().postDataJSON();
    if (body?.task !== 'colleague') {
      await route.fulfill({ json: { ok: false, why: 'Not part of this fixture' } });
      return;
    }
    turns.push(body);
    const answer = body.pending?.results?.length
      ? { ok: true, reply }
      : { ok: true, reply: '', assistant: { v: 1 }, calls: [{ id: 'read-field-outcomes', name: 'action_outcomes', input: {} }] };
    await route.fulfill({ json: answer, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.getByRole('button', { name: 'Talk into the box' }).filter({ visible: true }).first().click();
  await page.waitForFunction(() => !!window.fixtureRecognition);
  await page.evaluate(words => window.fixtureRecognition.onresult({
    resultIndex: 0, results: [{ 0: { transcript: words }, length: 1, isFinal: true }],
  }), question);
  await page.locator('[data-dictate-done]').click();
  const box = page.locator('.ai-box:visible').first();
  await page.waitForFunction(words => [...document.querySelectorAll('.ai-box')].some(e => e.value === words), question);
  assert.equal(await box.inputValue(), question);
  await page.getByRole('button', { name: 'Send', exact: true }).filter({ visible: true }).first().click();
  await page.locator('.ai-turn.is-colleague').getByText(reply, { exact: false }).first().waitFor();
  const result = turns.flatMap(body => body.pending?.results ?? []).find(r => r.id === 'read-field-outcomes');
  assert.ok(result?.ok, 'The next model round must contain the result from the real registered reader');
  const own = result.data.actions;
  assert.equal(own.length, 1);
  assert.equal(own[0].action, action);
  assert.equal(own[0].owner, owner);
  assert.equal(own[0].comparison.status, 'compared');
  assert.equal(own[0].comparison.baseline.source, files.before);
  assert.equal(own[0].comparison.baseline.value, 6);
  assert.equal(own[0].comparison.followup.source, files.after);
  assert.equal(own[0].comparison.followup.value, 2.1);
  assert.equal(own[0].comparison.delta, -3.9);
  const trend = own[0].acrossShifts;
  assert.deepEqual([trend.count, trend.improved, trend.changed, trend.verdict], [3,3,1,'review']);
  assert.match(trend.summary, /Reconcile the revised posting/);
  assert.equal(own[0].earlierMeasurements.length, 3);
  const superseded = own[0].earlierMeasurements[2];
  assert.equal(superseded.followup.value, 7.8);
  assert.equal(superseded.followup.id, trialId);
  assert.equal(superseded.status, 'limited');
  assert.equal(superseded.delta, undefined);
  assert.match(superseded.limits.join(' '), /changed since linking/);
  assert.equal(own[0].earlierMeasurements[2].followup.source, files.failed);
  assert.deepEqual(own[0].earlierMeasurements.map(r=>[r.date,r.followup.value]),[['2026-11-08',3],['2026-10-05',4.5],['2026-09-14',7.8]]);
  console.log('PASS Aug-Dec history saved and recalled',own[0].earlierMeasurements.map(r=>[r.date,r.followup.value]));
  assert.match(own[0].comparison.limits.join(' '), /cannot establish cause or a sustained improvement/);
  assert.ok(!JSON.stringify(turns).includes(files.peer), 'The other project’s source must not reach either model round');
  console.log('PASS  Dictated project question calls the live reader and passes the two source shifts, result and limit into the next mocked model round');
  const separation = await page.evaluate(async ({folder,taskId}) => {
    const db = await import('/src/db.ts');
    const {setActiveClient} = await import('/src/lib/activeClient.ts');
    const {actionOutcomes} = await import('/src/capabilities/actionOutcomes.ts');
    const {chatsInFolder} = await import('/src/colleague/lunaFolder.ts');
    const [chat] = chatsInFolder(await db.listAllStudies(),folder);
    const ctx = {conversationId:chat.id,now:Date.now()};
    setActiveClient('Other Produce');
    const denied = await actionOutcomes.run(ctx,{actionId:taskId});
    setActiveClient('Sample Cartons');
    const allowed = await actionOutcomes.run(ctx,{actionId:taskId});
    return {denied,allowed};
  },{folder:jobs.folder,taskId:source.taskId});
  assert.equal(separation.denied.ok,false);
  assert.ok(!JSON.stringify(separation.denied).includes(files.failed));
  assert.equal(separation.allowed.data.actions[0].id,source.taskId);
  console.log('PASS  A same-name line at another customer cannot recall this trial');

  // A subsequent amendment to the current shift must leave the accepted
  // December reading traceable after a review, a retry and a reload.
  await page.evaluate(async ({id,name})=>{
    const db = await import('/src/db.ts');
    const last = (await db.listStudies(id)).find(s=>s.facts.recoveryLoss?.fileName===name);
    last.facts.recoveryLoss.input.ledger.find(x=>x.reasonCode==='guide-jam').minutes=22;
    await db.patchStudy(last.id,{facts:last.facts});
  },{id:jobs.job,name:files.after});
  async function reopen() {
    await openRecovery(jobs.job);
    await page.getByRole('button',{name:'Open Actions'}).click();
    await page.getByRole('button').filter({hasText:action}).first().click();
    return openMeasurement();
  }
  measurement = await reopen();
  const review = measurement.getByRole('button',{name:'Review updated shifts'});
  await review.waitFor();
  const save = measurement.getByRole('button',{name:'Save measurement links'});
  assert.ok(await save.isDisabled());
  assert.match(await measurement.innerText(), /As recorded · 2\.10 min/);
  await review.click();
  assert.match(await measurement.innerText(), /3\.30 min/);
  for(let i=0;i<2;i++){
    await save.click();
    await measurement.getByText('Measurement links saved.').waitFor();
    await save.waitFor();
  }
  await page.reload({waitUntil:'commit'});
  measurement = await reopen();
  await measurement.locator('summary').filter({hasText:'Earlier measurements (4)'}).click();
  assert.match(await measurement.innerText(), /Superseded reading/);
  assert.match(await measurement.innerText(), /As recorded · 2\.10 min/);
  assert.match(await measurement.innerText(), /fell by 2\.70/);
  const revised = await measurement.locator('[data-outcome-pattern]').innerText();
  assert.match(revised, /3 of 3 comparable follow-ups improved/);
  assert.ok(!revised.includes('2026-12-01'));
  const kept = await page.evaluate(async ({id,taskId})=>{
    const db = await import('/src/db.ts');
    const notes = await db.listTestItems(id,{includeOutcomeLinks:true});
    return {tasks:(await db.listPaceTodos(id)).map(t=>t.id),
      archived:notes.filter(n=>n.id.includes(':prior:') && n.testId.endsWith(taskId)).map(n=>JSON.parse(n.note).followupSignature)};
  },{id:jobs.job,taskId:source.taskId});
  assert.deepEqual(kept,{tasks:[source.taskId],archived:['[400,[14]]']});
  console.log('PASS  A reviewed correction and retry kept one task, the original reading and one amendment');
} catch (error) {
  console.error(page.url(), '\n', (await page.locator('body').innerText().catch(() => '')).slice(-3500));
  await t.browser.close();
  throw error;
}
await t.finish('Loss CSV to named action, comparable measured shifts and customer PDF.');
