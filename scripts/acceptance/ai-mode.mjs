/* ACCEPTANCE — AI MODE, THE COLLEAGUE (8 November; docs/AI-MODE.md; src/colleague, screens/AiModeScreen, src/capabilities).
 * Rowland, 8 November: two modes over one application — the colleague works Faultline only through approved capabilities;
 * reads run at once, a write is a card and runs only on the person's tap. Driven in a real browser on the smoke seed, the
 * `assist` gateway answered by the script round by round:
 *
 *   1  the door: Ask Luna in the top bar on a line, opening #/ai?line= with the line as what it is on now
 *   2  a question answered: the gateway sent the conversation, the focus, today and the conversation's id; its call
 *      (list_problems) run at once — the step said under the turn with the records as chips — and the result sent back
 *      with the opaque `assistant` unchanged; the reply, a figure to check, the follow-ups (one tapped into the box)
 *   3  a write: Raise a problem as a card (what it will do, its inputs); Not now sends `declined` and writes nothing;
 *      asked again, Do it raises it — Done with its chip, which opens the problem in Manual Mode on the register
 *   4  a change of subject: set_focus parks the line's thread and makes the new one current; a note with how it is
 *      known; Back to this brings the line back; the Sources list what was read and changed; kept after a reload
 *   5  the switch: AI Mode off in the account menu hides the door and #/ai says it is off; on again
 *   6  the phone at 390: nothing off the side, the strip and its sheet, the box above the bar, presses 44 px
 *   7  the words as they are written (11 November): a reply streamed — in the turn before its final event, not yet checked;
 *      the final event the answer, its figure checked then; the time kept on the turn; a stream cut off asked once more whole
 *
 *   node scripts/acceptance/ai-mode.mjs   (SMOKE_BASE, as smoke) */
import { openApp, BASE } from '../lib/tocBrowser.mjs';
import { openSeedPage } from '../lib/seedPage.mjs';
import { installSse } from '../lib/sseGateway.mjs';
import { openLunaContext, openLunaFolds, openLunaList } from '../lib/lunaContext.mjs';

const SHOTS = process.env.AI_SHOTS;   // a folder: the screenshots at 1440 and 390 are kept there
const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
await openSeedPage(page, BASE);
const sd = await page.evaluate(async () => (await import('/src/dev/seed.ts')).seedForSmokeTest());
/* Install the stream fixture before the first application page opens. */
const sse = await installSse(page);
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
const answered = async (n, ms = 10000) => {
  /* every answer planned for this turn is asked for first — a turn that calls a capability asks the gateway twice, and between the two
     rounds nothing on the page says it is still working (15 November: under load the next words went in that gap) */
  for (const until = Date.now() + ms; plan.length && Date.now() < until;) await page.waitForTimeout(100);
  await page.waitForFunction(k => document.querySelectorAll('.ai-turn.is-colleague').length >= k && !document.querySelector('.ai-thinking'), n, { timeout: ms }).catch(() => undefined);
  await page.waitForTimeout(400);
};
const send = async words => { await page.locator('.ai-box').fill(words); await page.getByRole('button', { name: 'Send', exact: true }).click(); };

/* ---- 1 · the door ---- */
const lineName = await page.evaluate(async id => (await (await import('/src/db.ts')).getWorkspace(id))?.name, sd.wsId);
await page.goto(`${BASE}/#/lines/${encodeURIComponent(sd.wsId)}`, { waitUntil: 'commit' });
await page.locator('.nv-top .ai-door').waitFor({ timeout: 90000 });
ok((await page.locator('.nv-top .ai-door').count()) === 1 && /Ask Luna/.test(await t.words('.nv-top .ai-door')), '1 Ask Luna is in the top bar');
await page.locator('.nv-top .ai-door').click();
await page.waitForFunction(name => document.querySelector('[data-luna-panel] [data-ai-title]')?.textContent?.trim() === name, lineName, { timeout: 90000 });
/* since W2 (docs/LUNA-WORKSPACE.md) the door opens Luna BESIDE the page, the line page staying the work; Full screen is AI Mode's page */
ok(page.url().includes(`#/lines/${encodeURIComponent(sd.wsId)}`) && (await page.locator('[data-luna-panel] [data-ai]').count()) === 1, `1 the door opens Luna beside the line's page (${page.url().split('#')[1]})`);
ok((await t.words('[data-luna-panel] [data-ai-title]')) === lineName, '1 beside the line, a new conversation starts on it');
await page.locator('[data-luna-full]').click(); await page.waitForTimeout(2000);
ok(page.url().includes(`#/ai?line=${encodeURIComponent(sd.wsId)}`) && (await page.locator('[data-luna-panel]').count()) === 0, `1 Full screen opens AI Mode on the line (${page.url().split('#')[1]})`);
/* since F2 (11 November) the page opens on the conversation alone: the context one tap away (Side panel), its Parked and Sources folds */
ok((await page.locator('.ai[data-ai-slot="page"] .ai-ctx').isVisible()) === false, '1 calm: the context one tap away');
ok((await page.locator('.ai.is-list[data-ai-slot="page"] .ai-list').isVisible()), '1 chats rail is open on a desk — past conversations one click');
await openLunaContext(page); await openLunaFolds(page);
ok((await t.words('[data-ctx-current] .ai-ctx-t')) === lineName && (await t.words('[data-ai-title]')) === lineName, `1 a new conversation starts on ${lineName}`);
ok((await page.locator('.ai-empty .ai-sug').count()) === 0 && (await page.locator('.ai-empty .luna-globe').count()) === 1 && (await page.locator('.ai-empty-g').count()) === 0, '1 empty: the globe only — no name, no suggestion chips');

/* ---- 2 · a question answered through a read ---- */
plan = [
  () => ({ ok: true, reply: '', calls: [{ id: 'c1', name: 'list_problems', input: { lineId: sd.wsId } }], assistant: { v: 1, rounds: ['r1'] }, model: 'test' }),
  () => ({ ok: true, reply: 'These are the **open problems** on the line:\n- the wrapper film, about 45 minutes a day\n- the labeller', suggestions: ['Which is the oldest?', 'Raise one for the film'], model: 'test' }),
  /* THE SECOND LOOK (21 November, colleague/colleagueAsk): a figure the records do not hold is sent back to her once. Here she says
     the same again — so it is marked for the person, as it always was (the look itself is luna-second-look.mjs) */
  () => ({ ok: true, reply: 'These are the **open problems** on the line:\n- the wrapper film, about 45 minutes a day\n- the labeller', suggestions: ['Which is the oldest?', 'Raise one for the film'], model: 'test' }),
];
await send('What is open on this line?');
await answered(1);
await page.locator('[data-step="list_problems"]').first().waitFor({ state: 'attached', timeout: 90000 });
const a0 = asks[0], a1 = asks[1];
ok(a0?.task === 'colleague' && a0.turns?.at(-1)?.text === 'What is open on this line?' && /Current: .*\[thread/.test(a0.focus ?? '') && typeof a0.today === 'string' && !!a0.conversationId && !a0.pending,
  `2 asked once with the conversation, the focus ("${(a0?.focus ?? '').split('\n')[0]}"), today and the conversation's id`);
ok(a1?.conversationId === a0?.conversationId && JSON.stringify(a1?.pending?.assistant) === JSON.stringify({ v: 1, rounds: ['r1'] }) && a1.pending.results?.[0]?.id === 'c1' && a1.pending.results[0].ok === true,
  '2 the read run at once and sent back with the gateway’s assistant unchanged');
/* her working is folded under her answer (10 November — "All I want to see basically is Luna working, and then what?"): closed, after the
   words, and open to whoever wants it */
const fold = page.locator('[data-ai-steps]').last();
ok((await fold.count()) === 1 && !(await fold.evaluate(d => d.open)) && (await fold.evaluate(d => { const words = d.parentElement?.querySelector('.ai-words'); return !!words && !!(words.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING); })), '2 her working folded under her answer — closed, the answer first');
await fold.locator('summary').click(); await page.waitForTimeout(200);
const step = await t.words('[data-step="list_problems"]');
ok(step.length > 10 && (await page.locator('[data-step="list_problems"] .ai-ref').count()) >= 1, `2 the step said under the turn with its records: "${step.slice(0, 90)}"`);
ok((await page.locator('.ai-turn.is-colleague .ai-words b').first().innerText()) === 'open problems' && (await page.locator('.ai-turn.is-colleague .ai-words li').count()) === 2, '2 the reply drawn with its bold and its list');
ok(/Check this: 45/.test(await t.words('[data-ai-unsure]')) && (await page.locator('.ai-turn.is-colleague mark[data-ai-fig-check]').first().innerText()) === '45', '2 a figure not in the records said as Check this — counted under the answer and marked in its words (checked on the device, docs/LUNA-NEXT.md L1)');
await page.locator('.ai-sug', { hasText: 'Raise one for the film' }).click();
ok((await page.locator('.ai-box').inputValue()) === 'Raise one for the film', '2 a follow-up tapped goes into the box');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-1440-read.png` });

/* ---- 3 · a write, as a card ---- */
const raise = { lineId: sd.wsId, words: 'Film breaks on the wrapper twice a shift', priority: 'high', how: 'reported' };
plan = [
  () => ({ ok: true, reply: 'I can raise that on the register.', calls: [{ id: 'w1', name: 'raise_problem', input: raise }], assistant: { v: 1, rounds: ['w1'] } }),
  b => ({ ok: true, reply: b.pending?.results?.[0]?.declined ? 'Left it — nothing raised.' : 'Raised.' }),
];
const before = asks.length;
await page.getByRole('button', { name: 'Send', exact: true }).click();
await page.waitForSelector('[data-card="raise_problem"][data-card-status="waiting"]', { timeout: 8000 }).catch(() => undefined);
const card = page.locator('[data-card="raise_problem"]').last();
ok((await card.count()) === 1 && /Raise a problem/i.test(await card.innerText()) && /Film breaks on the wrapper/.test(await card.innerText()) && /High/i.test(await card.innerText()), '3 the write is a card: its title, what it will raise, its priority');
ok((await page.evaluate(async () => (await (await import('/src/db.ts')).listAllSnags?.() ?? []).filter(s => /Film breaks on the wrapper/.test(s.problem ?? '')).length)) === 0, '3 nothing written while the card waits');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-1440-card.png` });
await card.getByRole('button', { name: 'Not now' }).click();
await answered(2);
ok(asks[before + 1]?.pending?.results?.[0]?.declined === true && /Left it/.test(await t.words('.ai-turn.is-colleague:last-of-type .ai-words')), '3 Not now sent back as declined, the colleague says so');
ok((await page.locator('[data-card="raise_problem"][data-card-status="declined"]').count()) === 1, '3 the card says not done');
plan = [
  () => ({ ok: true, reply: '', calls: [{ id: 'w2', name: 'raise_problem', input: raise }], assistant: { v: 1 } }),
  b => ({ ok: true, reply: b.pending?.results?.[0]?.ok ? 'Raised — it is on the register.' : 'It could not be raised.' }),
];
await send('Yes, raise it');
await page.waitForSelector('[data-card="raise_problem"][data-card-status="waiting"]', { timeout: 8000 }).catch(() => undefined);
await page.locator('[data-card="raise_problem"][data-card-status="waiting"]').getByRole('button', { name: 'Do it' }).click();
await answered(3);
const done = page.locator('[data-card="raise_problem"][data-card-status="done"]');
ok((await done.count()) === 1 && /Raised — it is on the register/.test(await t.words('.ai-turn.is-colleague:last-of-type .ai-words')), '3 Do it runs it: the card done, the colleague told');
const probChip = done.locator('.ai-ref[data-ref^="problem:"]');
ok((await probChip.count()) === 1, '3 the card carries the problem as a chip');
ok((await page.locator('[data-ctx-sources] .ai-ref').count()) >= 2, `3 the Sources list what was read and changed (${await page.locator('[data-ctx-sources] .ai-ref').count()})`);
const convUrl = page.url();
await probChip.click(); await page.waitForTimeout(2500);
ok(/#\/snags\?open=/.test(page.url()) && /Film breaks on the wrapper twice a shift/.test(await page.locator('body').innerText()), '3 the chip opens the problem in Manual Mode, on the register');

/* ---- 4 · a change of subject ---- */
await page.goto(convUrl); await page.waitForTimeout(2500);
ok((await page.locator('.ai-turn').count()) >= 6, '4 the conversation kept after leaving and coming back');
plan = [
  () => ({ ok: true, reply: '', calls: [{ id: 'f1', name: 'set_focus', input: { title: 'Accumulation conveyor' } }, { id: 'n1', name: 'record_observation', input: { text: 'The conveyor backs up when the wrapper stops', how: 'observed' } }], assistant: { v: 1 } }),
  () => ({ ok: true, reply: 'Parked the line — we are on the accumulation conveyor now. How long does it take to fill?' }),
];
await send('Now the accumulation conveyor — it backs up when the wrapper stops');
await answered(4);
ok((await t.words('[data-ctx-current] .ai-ctx-t')) === 'Accumulation conveyor', '4 the new subject is what it is on now');
ok((await page.locator(`[data-ctx-parked] [data-parked="${lineName}"]`).count()) === 1, `4 ${lineName} is parked`);
ok(/Observed/.test(await t.words('[data-ctx-current] .ai-notes')) && /backs up/.test(await t.words('[data-ctx-current] .ai-notes')), '4 the note says how it is known: Observed');
ok(/Parked: .*\[thread/.test(asks.at(-1)?.focus ?? ''), '4 the next round’s focus names the parked thread');
await page.locator(`[data-ctx-parked] [data-parked="${lineName}"]`).getByRole('button', { name: 'Back to this' }).click(); await page.waitForTimeout(1200);
ok((await t.words('[data-ctx-current] .ai-ctx-t')) === lineName && (await page.locator('[data-ctx-parked] [data-parked="Accumulation conveyor"]').count()) === 1, '4 Back to this brings the line back and parks the conveyor');
await page.reload({ waitUntil: 'commit' });
await page.locator('[data-card="raise_problem"][data-card-status="done"]').waitFor({ timeout: 90000 });
await openLunaContext(page);
await page.waitForFunction(name => document.querySelector('[data-ctx-current] .ai-ctx-t')?.textContent?.trim() === name, lineName, { timeout: 15000 });
ok((await t.words('[data-ctx-current] .ai-ctx-t')) === lineName && (await page.locator('[data-card-status="done"]').count()) === 1, '4 kept after a reload — the threads and the card');
await openLunaList(page);
ok((await page.locator('.ai-conv').count()) >= 1, '4 the conversation is listed on the left');
/* each earlier conversation's options (10 November — Rowland: "earlier conversations can't delete them, need options") */
{
  const chats = page.locator('[data-luna-drawer]:visible [data-luna-chats]');
  const row = chats.locator('.ai-conv-row:visible').first();
  await row.waitFor();
  await row.hover();
  const before = await chats.locator('[data-conv]').count();
  await row.locator('.ai-conv-more').click(); await page.waitForTimeout(300);
  const opts = await row.locator('.ai-conv-menu [role="menuitem"]').allInnerTexts();
  ok(opts.join('|') === 'Rename|Delete', `4 the chat row opens directly and its menu offers Rename and Delete: ${opts.join(' · ')}`);
  await row.locator('.ai-conv-menu').getByRole('menuitem', { name: 'Rename' }).click(); await page.waitForTimeout(300);
  await row.getByRole('textbox', { name: "The conversation's name", exact: true }).fill('Bagger jams walk');
  await row.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(900);
  ok((await chats.locator('[data-conv] b').first().innerText()) === 'Bagger jams walk', '4 Rename — the conversation called what the person typed');
  page.once('dialog', d => void d.accept());
  await row.locator('.ai-conv-more').click(); await page.waitForTimeout(300);
  await chats.locator('[data-conv-delete]').first().click(); await page.waitForTimeout(1200);
  ok((await chats.locator('[data-conv]').count()) === before - 1, `4 Delete — asked, then gone from the list (${before} → ${await chats.locator('[data-conv]').count()})`);
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await page.waitForTimeout(1200);
  ok((await chats.locator('[data-conv]').count()) === before && (await chats.locator('[data-conv] b').allInnerTexts()).includes('Bagger jams walk'), '4 Undo — the conversation back, its name kept');
  await chats.getByRole('button', { name: 'Bagger jams walk', exact: true }).click(); await page.waitForTimeout(1500);
  ok((await page.locator('.ai-turn').count()) >= 6, '4 opened again, every turn still there');
}
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-1440.png` });

/* ---- 5 · the switch ---- */
await page.locator('.acct-btn').click(); await page.waitForTimeout(500);
/* the Account sheet's Luna row, calm since 20 November: its name and On or Off at its right */
const preferences = page.locator('[data-fold="acct-yours"] .fold-toggle');
if (await preferences.getAttribute('aria-expanded') === 'false') await preferences.click();
const lunaRow = page.locator('.sheet .sheet-row', { has: page.locator('.sheet-row-value', { hasText: /^On$/ }) }).filter({ hasText: /^AI responses/ });
ok((await lunaRow.count()) === 1, '5 the Account sheet shows AI responses enabled');
await lunaRow.click(); await page.waitForTimeout(600);
await page.keyboard.press('Escape'); await page.waitForTimeout(400);
ok((await page.locator('.nv-top .ai-door').count()) === 0, '5 AI Mode off hides the door');
await t.go('#/ai', 1500);
ok((await page.locator('[data-ai-off]').count()) === 1 && /AI is paused on this device/.test(await t.words('[data-ai-off]')), '5 Luna home shows the device pause and offers to resume');
await page.getByRole('button', { name: 'Resume Luna' }).click(); await page.waitForTimeout(600);
ok(((await page.locator('.nv-top .ai-door').count()) === 1 || (await page.locator('.nv-top.is-env').count()) === 1) && (await page.locator('[data-ai]').count()) === 1, '5 on again — the page is back (in Faultline’s environment, Luna is the page: no door needed)');

/* ---- 6 · the phone ---- */
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(convUrl); await page.waitForTimeout(2500);
const past = await page.evaluate(() => [...document.querySelectorAll('.ai *, .nv-top *')].filter(e => e instanceof HTMLElement && e.offsetParent !== null && e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 4).map(e => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`));
ok((await t.wide()) <= 0 && past.length === 0, `6 nothing off the side at 390 (${await t.wide()} px${past.length ? ` — ${past.join(', ')}` : ''})`);
ok(await page.locator('.ai-strip').isVisible() && /parked/.test(await t.words('.ai-strip')), `6 the strip says what it is on and what is parked: "${await t.words('.ai-strip')}"`);
const small = await page.evaluate(() => [...document.querySelectorAll('.nv-top button, .nv-top a.nv-env-lines, .ai-compose .ai-tb, .ai-compose .ai-send, .ai-compose .ai-plus')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent?.trim().slice(0, 30) || b.getAttribute('aria-label')));
ok(small.length === 0, `6 every press 44 px or more${small.length ? ` — ${small.join(' · ')}` : ''}`);
/* Luna product home: no factory phone bar — the composer sits on the screen's foot. */
const box = await page.locator('.ai-compose').boundingBox();
const vh = await page.evaluate(() => innerHeight);
ok(!!box && box.y + box.height <= vh && box.y + box.height >= vh - 120, `6 the composer sits on the foot of the screen (${box ? Math.round(box.y + box.height) : '—'} of ${vh})`);
ok((await page.locator('.nv.is-env .nv-bar:visible').count()) === 0, '6 Luna’s product shell — no factory phone bar around her');
await page.locator('.ai-plus').click(); await page.waitForTimeout(300);
const menu = await page.locator('[data-attach-menu] [role=menuitem]').allInnerTexts();
/* four rows, the last ONE Connect (21 November — Rowland: "one click, one button. Connect. And then what am I connecting to?"): it was Connect to Microsoft (20 November); the sheet behind it asks — a link, or Microsoft 365 (colleague/ConnectSheet, file-link.mjs, microsoft-files.mjs) */
ok(menu.length === 4 && /Take a photo/.test(menu[0]) && /Photos/.test(menu[1]) && /spreadsheet/.test(menu[2]) && /Excel/.test(menu[2]) && /^Connect\n/.test(menu[3]) && /link/.test(menu[3]) && /SharePoint and OneDrive/.test(menu[3]), `6 ＋ offers a photo taken, photos, a file or spreadsheet (Excel, CSV, a factory document) and Connect — to a link, or to SharePoint and OneDrive: ${menu.map(x => x.split('\n')[0]).join(' · ')}`);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
ok((await page.locator('[data-attach-menu]').count()) === 0, '6 Escape puts the ＋ menu away');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-390.png` });
await page.locator('.ai-strip').click(); await page.waitForTimeout(600);
ok(await page.locator('.sheet [data-ctx-parked]').isVisible(), '6 the strip opens what it is on, parked and the sources in a sheet');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ai-390-context.png` });

/* ---- 7 · the words as they are written (11 November, docs/AI-MODE.md): the reply streamed — its words in the turn before the
   answer is complete, marked not yet checked; the final event the answer, its figures checked then; the time kept on the turn;
   a stream cut off asked once more whole ---- */
await page.keyboard.press('Escape'); await page.waitForFunction(() => !history.state?.flPanel, null, { timeout: 3000 }).catch(() => undefined);
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(convUrl); await page.waitForTimeout(2500);
const nBefore = await page.locator('.ai-turn.is-colleague').count();
const streamed = 'Line 7 has two open problems. The film costs about 45 minutes a day.';
await sse.queue({ deltas: ['Line 7 has two ', 'open problems. ', 'The film costs about 45 ', 'minutes a day.\nSugg'], gapMs: 300, hold: true, final: { ok: true, reply: streamed, suggestions: ['Time the film'], unsure: [], model: 'test' } });
/* …and THE SECOND LOOK (21 November): the figure the records do not hold is sent back to her once; she says the same again, streamed
   the same way, so it is marked for the person as it always was */
await sse.queue({ deltas: [streamed], gapMs: 50, final: { ok: true, reply: streamed, suggestions: ['Time the film'], unsure: [], model: 'test' } });
const streamsBefore = (await sse.log()).length;
await send('What is open on this line, briefly?');
await page.waitForFunction(() => /open problems\./.test(document.querySelector('[data-ai-growing]')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
const early = await t.words('[data-ai-growing]');
const logEarly = (await sse.log()).at(-1);
ok(/^Line 7 has two open problems\./.test(early) && !!logEarly?.stream && logEarly.final === null, `7 the words appear in the turn as they are written, before the answer is complete ("${early}"; the final event ${logEarly?.final === null ? 'not sent yet' : 'already sent'})`);
await page.waitForFunction(() => /minutes a day\./.test(document.querySelector('[data-ai-growing]')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
const whole = await t.words('[data-ai-growing]');
ok(whole === streamed && (await page.locator('[data-ai-growing][data-ai-unchecked]').count()) === 1 && (await page.locator('[data-ai-growing] [data-ai-fig-check]').count()) === 0 && (await sse.log()).at(-1).final === null,
  `7 every word in, the follow-ups line being written left off, marked not yet checked — no figure marked while it is written ("${whole}")`);
await sse.release();
/* both streams answered — the answer, then the second look — before the turn is read */
for (const until = Date.now() + 10000; Date.now() < until;) { const l = await sse.log(); if (l.length >= streamsBefore + 2 && l.at(-1).final !== null) break; await page.waitForTimeout(100); }
await page.waitForFunction(k => document.querySelectorAll('.ai-turn.is-colleague').length > k && !document.querySelector('[data-ai-growing]') && !document.querySelector('.ai-thinking'), nBefore, { timeout: 8000 }).catch(() => undefined);
await page.waitForTimeout(500);
const lastTurn = page.locator('.ai-turn.is-colleague').last();
ok((await lastTurn.locator('.ai-words').innerText()).trim() === streamed && /^45$/.test((await lastTurn.locator('[data-ai-fig-check]').allInnerTexts()).join('|')) && (await lastTurn.locator('.ai-sug', { hasText: 'Time the film' }).count()) >= 1,
  '7 the final event the answer: the reply as written, its figure 45 checked once complete and marked, its follow-up offered');
const timing = await page.evaluate(async w => {
  const s = (await (await import('/src/db.ts')).listAllStudies()).filter(x => x.facts?.colleague).flatMap(x => x.facts.turns ?? []);
  return s.find(x => x.text === w)?.timing ?? null;
}, streamed);
ok(!!timing && timing.rounds === 2 && timing.firstTextMs > 0 && timing.completeMs > timing.firstTextMs + 900, `7 the time kept on the turn — first words ${timing?.firstTextMs} ms, complete ${timing?.completeMs} ms, ${timing?.rounds} rounds (the answer, and the second look at its figure)`);
/* a stream cut off part way: what it showed taken back, the same round asked whole, once */
const asksBefore = asks.length;
await sse.queue({ deltas: ['Half an ans'], gapMs: 200, cut: true });
plan = [() => ({ ok: true, reply: 'The labeller is the oldest.', model: 'test' })];
await send('Which is the oldest?');
await page.waitForFunction(k => document.querySelectorAll('.ai-turn.is-colleague').length > k + 1 && !document.querySelector('[data-ai-growing]') && !document.querySelector('.ai-thinking'), nBefore, { timeout: 8000 }).catch(() => undefined);
await page.waitForTimeout(400);
const fellBack = (await page.locator('.ai-turn.is-colleague').last().locator('.ai-words').innerText()).trim();
ok(fellBack === 'The labeller is the oldest.' && asks.length === asksBefore + 1 && asks.at(-1)?.stream === undefined && !!(await sse.log()).at(-1).cut,
  `7 a stream cut off part way asked once more whole: "${fellBack}" (${asks.length - asksBefore} plain ask, stream ${asks.at(-1)?.stream === undefined ? 'not sent' : 'sent'})`);

await t.finish('AI Mode proved: the door, a read, a write confirmed and declined, the threads, the switch, the phone and the reply as it is written.');
