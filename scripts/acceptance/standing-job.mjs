/* STANDING JOBS — weekly digest in code (G7, docs/LUNA-AGENT.md; docs/LUNA-G6-SERVER.md). Gateway mocked; no assist.
 *   node scripts/acceptance/standing-job.mjs   (SMOKE_BASE, as smoke) */
import { openApp } from '../lib/tocBrowser.mjs';
import { openLunaContext } from '../lib/lunaContext.mjs';

const mobile = process.env.SMOKE_MOBILE === '1';
const t = await openApp({ width: mobile ? 390 : 1440, height: mobile ? 844 : 900, mobile });
const { page, ok, go } = t;
const owner = '11111111-1111-1111-1111-111111111111';
const recipient = 'shift@example.test';
const savedSchedules = [];
await page.route('**/rest/v1/profiles?*', r => r.fulfill({ json: [{ id: owner, is_super: true, email: 'acceptance@example.com' }] }));
await page.route('**/functions/v1/luna-mail', r => {
  if (r.request().postDataJSON()?.action !== 'status') throw new Error('No real email may be sent during the schedule rehearsal.');
  return r.fulfill({ json: { allowed: true, ready: true } });
});
await page.route('**/rest/v1/standing_jobs*', r => {
  if (r.request().method() === 'POST') {
    savedSchedules.push(r.request().postDataJSON());
    return r.fulfill({ status: 201, body: '' });
  }
  return r.fulfill({ json: [] });
});
await t.seed();
const asks = [];
await page.route('**/functions/v1/assist', async r => {
  asks.push(r.request().postDataJSON());
  return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, reply: 'no' }) });
});

await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const { liveProductionLines } = await import('/src/lib/lines.ts');
  for (const w of await liveProductionLines(await db.listWorkspaces())) await db.patchWorkspaceRecord(w.id, { clientName: 'Branston', siteName: 'Lincoln' });
});
await page.evaluate(() => { try { localStorage.setItem('faultline.client', 'Branston'); } catch { /* */ } });

/* Set up — standing job fold found by typing */
await go('#/factory?standing=1', 3000);
await page.waitForSelector('[data-fold="setup-standing-jobs"]', { timeout: 20000 });
const fold = page.locator('[data-fold="setup-standing-jobs"]');
await fold.scrollIntoViewIfNeeded();
if (await fold.locator('[data-standing-jobs]').count() === 0) await fold.locator('.fold-toggle').click();
await page.waitForSelector('[data-standing-jobs]', { state: 'visible', timeout: 20000 });
await page.getByRole('button', { name: 'Weekly', exact: true }).click();
await page.waitForTimeout(400);
const panel = fold.locator('[data-standing-jobs]');
await panel.getByRole('button', { name: 'Add email' }).click();
await panel.getByLabel('Email recipient').fill(recipient);
await panel.getByLabel('London time').fill('08:30');
await panel.getByRole('button', { name: 'Save', exact: true }).click();
await panel.getByText(recipient, { exact: false }).waitFor();
if (!savedSchedules.some(row => row.scope?.email?.to === recipient && row.hour === 8 && row.minute === 30)) throw new Error('Email schedule was not saved online.');
await panel.getByRole('button', { name: 'Pause', exact: true }).click();
await panel.getByRole('button', { name: 'Resume', exact: true }).click();
await panel.getByRole('button', { name: 'Read briefing', exact: true }).click();
await panel.locator('[data-briefing-preview]').waitFor();
if (!(await panel.locator('[data-briefing-preview]').innerText()).includes('Weekly briefing')) throw new Error('Missing in-place briefing.');
await panel.getByRole('button', { name: 'Pause', exact: true }).waitFor();
if (!/Last run/.test(await panel.locator('[data-schedule-last]').innerText())) throw new Error('Set up row missing last run');
if (!/Next run/.test(await panel.locator('[data-schedule-next]').innerText())) throw new Error('Set up row missing next run');
const foldOpen = await page.locator('[data-fold="setup-standing-jobs"].is-open').count() > 0;

await go('#/ai', 2500);
await openLunaContext(page);
await page.waitForSelector('[data-standing-digest]', { timeout: 20000 });
const card = page.locator('[data-standing-digest]');
const cardShown = await card.isVisible();
// A ready digest belongs to the named customer. Personal mode uses an empty
// client string, which the job engine interprets as all enabled schedules.
const selectClient = client => page.evaluate(async client => {
  const { setActiveClient, PERSONAL } = await import('/src/lib/activeClient.ts');
  setActiveClient(client ?? PERSONAL);
}, client);
await selectClient(null);
await card.waitFor({state:'detached'});
await page.waitForTimeout(3000);
if (await card.count()) throw Error('A customer briefing returned in personal chat.');
// A newer interrupted read of a link must not promote last week's result.
// Another customer's link and an archived analysis are also out of scope.
await page.evaluate(async owner=>{
  const {putStudy}=await import('/src/db.ts');
  const now=Date.now();
  for (const [id,client,status,total,at] of [
    ['trim-old','Branston','ready',812,now-604800000],
    ['trim-new','Branston','interrupted',415,now-5000],
    ['other-trim','Other Mill','ready',972,now-1000],
  ]) {
    const name='Trim loss.xlsx';
    const source={name,named:'file',fileId:id,fileName:name,client,kind:'workbook',status,at,bytes:4096,
      origin:{kind:'link',service:'web',url:'https://example.test/trim.xlsx',hash:id},
      look:{snap:{at,name,fileId:id,sheet:'Press',rows:2000,headings:['Trim kg'],headline:'Trim kg',total,months:[],splits:[]}}};
    await putStudy({id,tool:'source',ownerId:owner,name,createdAt:at,updatedAt:at,facts:{source}});
  }
  for (const id of ['current','archived','foreign']) {
    await putStudy({id:'variance-'+id,tool:'talk',name:'Review',ownerId:id==='foreign'?'another-user':owner,
      createdAt:now,updatedAt:now,facts:{client:'Branston',colleague:true,archivedChat:id==='archived',
        results:[{id,title:id+' variance headline',query:{variance:true}}]}});
  }
},owner);
await selectClient('Branston');
await card.getByRole('heading',{name:/Branston/}).waitFor();

await card.getByRole('button', { name: 'Show me', exact: true }).click();
await page.waitForSelector('.ai-turn.is-colleague [data-ai-code="1"]', { timeout: 15000 });
const digest = (await page.locator('.ai-turn.is-colleague').last().locator('.ai-words').first().innerText()).replace(/\s+/g, ' ');
const fail = (what, pass, said) => { if (!pass) throw new Error(`${what} — ${said}`); console.log(`      RIGHT  ${what}`); };
fail('Standing briefings fold on Set up', foldOpen, '');
fail('Weekly briefing card shown', cardShown, '');
fail('Digest in conversation — code only', /Weekly briefing/.test(digest) && await page.locator('[data-ai-code="1"]').count() > 0, digest.slice(0, 120));
// The briefing must be saved exactly once to its own customer conversation.
const saved = await page.evaluate(async text => {
  const {listAllStudies} = await import('/src/db.ts');
  const {customerOfChat} = await import('/src/colleague/lunaFolder.ts');
  return (await listAllStudies()).flatMap(s => (s.facts?.turns ?? [])
    .filter(t => t.kind === 'reply' && t.byCode && t.text?.replace(/\s+/g,' ').trim() === text)
    .map(() => customerOfChat(s)));
},digest);
fail('Briefing filed once with its customer', saved.length === 1 && saved[0] === 'Branston', JSON.stringify(saved));
fail('The invitation refreshes local file coverage before saving',digest.includes('Trim loss.xlsx') && digest.includes('interrupted') && !digest.includes('Trim kg'),digest);
fail('No assist asks', asks.length === 0, `${asks.length} asks`);

// The phone was off. The scheduled job has synced back, but its private
// edition must be read separately and never written to a shared run.
await selectClient(null);
const sample = await page.evaluate(async owner => {
  const { putStandingJob } = await import('/src/db/standingJobs.ts');
  const { periodKey } = await import('/src/lib/standingJob/schedule.ts');
  const t = Date.now(), period = periodKey('daily',t);
  await putStandingJob({id:'oven',ownerId:owner,client:'Branston',kind:'weekly_digest',
    schedule:'daily',weekday:1,enabled:true,scope:{},lastRunAt:t,lastPeriodKey:period,
    lastStatus:'Synced line briefing saved',createdAt:t,updatedAt:t});
  return {job_id:'oven',owner_id:owner,client:'Branston',period_key:period,captured_at:t,
    digest:'Active lines (1): Bakery oven\n\nOpen problems: 1\n\nSeal drift reported'};
},owner);
let reads=0, mode='ready';
await page.route('**/rest/v1/luna_briefing_editions*',async r=>{
  const q=new URL(r.request().url()).searchParams;
  if(r.request().method()!=='GET'||['job_id','owner_id','client','period_key'].some(k=>q.get(k)!=='eq.'+sample[k])) throw Error('Unscoped snapshot read');
  reads++;
  const result = mode === 'denied' ? [] : [{...sample, digest: mode === 'corrected' ? 'Updated oven reading' : sample.digest}];
  await r.fulfill({json:result});
});
await selectClient('Branston');
const scheduled = page.locator('[data-standing-digest]').filter({hasText:'Synced lines and open problems checked'});
const show = scheduled.getByRole('button',{name:'Show me'});
await show.waitFor();
fail('Private contents stay off the invitation', !(await scheduled.innerText()).includes('Bakery oven'), '');
const initialReads = reads;
mode='denied';
await show.click();
await scheduled.getByRole('status').filter({hasText:'verify this briefing'}).waitFor();
mode='corrected';
await show.click();
await scheduled.getByRole('status').filter({hasText:'briefing changed'}).waitFor();
const rejected = await page.evaluate(async period => {
  const {listAllStudies} = await import('/src/db.ts');
  return {acked:localStorage.getItem('faultline.standing.digest.oven.'+period),
    wrote:(await listAllStudies()).some(s=>(s.facts.turns??[]).some(t=>/Seal drift reported|Updated oven reading/.test(t.text)))};
},sample.period_key);
fail('Denied and replaced editions stay out of chat and remain unread', reads>=initialReads+2 && !rejected.acked && !rejected.wrote, JSON.stringify(rejected));
// The original becomes available again. Review its changed timestamp/content before accepting it.
mode='ready';
await show.click();
await show.waitFor();
await scheduled.getByRole('status').filter({hasText:'briefing changed'}).waitFor();
await show.evaluate(button=>{button.click();button.click();});
await page.locator('.ai-turn.is-colleague').filter({hasText:'Seal drift reported'}).waitFor();
const proof = await page.evaluate(async()=>{
  const {listAllStudies,listStandingRuns}=await import('/src/db.ts');
  const turns=(await listAllStudies()).flatMap(s=>(s.facts.turns??[]).filter(t=>t.text?.includes('Seal drift reported')));
  return {turns:turns.map(t=>t.text),shared:(await listStandingRuns('oven')).length};
});
fail('One private scheduled review with source scope and no shared copy',reads>0 && proof.shared===0 &&
  proof.turns.length===1 && proof.turns[0].includes('Device files and unsynced changes are excluded.'),JSON.stringify(proof));
await go('#/factory?standing=1',1800);
const row=fold.locator('[data-schedule-job="oven"]');
await row.waitFor();
fail('Schedules and touch controls fit the column',await panel.evaluate(box=>box.scrollWidth<=box.clientWidth+1 &&
  [...box.querySelectorAll('.row-inline button')].every(b=>b.getBoundingClientRect().height>=43)), 'Content overflows or touch controls too small');
await row.getByRole('button',{name:'Read briefing',exact:true}).click();
await row.getByText('Seal drift reported',{exact:true}).waitFor();
await row.getByRole('button',{name:'Read current device view'}).click();
await row.getByText(/Device view ·/).waitFor();
fail('Device view stays separate from the scheduled review',!(await row.innerText()).includes('Seal drift reported') && asks.length===0,'');
const device = await row.innerText();
fail('File exception and in-scope variance only',device.includes('Trim loss.xlsx') && device.includes('interrupted') &&
  device.includes('current variance headline') && !/Trim kg|archived variance headline|foreign variance headline/.test(device), device);
console.log('\nstanding-job — briefing, email settings, pause and resume passed');
await t.browser?.close?.();
process.exit(0);