/* ACCEPTANCE — TODAY (10 November, docs/LUNA-WORKSPACE.md W7, docs/LUNA-FIRST.md A — "greets you and shows what moved since you were
 * last in — at most three things that want you … worked out by Faultline's code, never by the model, each a door — then Luna's box …
 * the factory in a few lines … Carry on where you were and the projects under way by method. With Luna off … the box hidden"). The
 * gateway answered by the script:
 *
 *   1  Today next after Luna in the menu (Faultline, 11 November), lit on #/today; the greeting and the day
 *   2  the briefing — one to three rows, each equal to lib/today briefing() over the Actions page's own rows and the register, read in
 *      the page with the same "since"; a row opening its door
 *   3  a problem raised since — the briefing naming it as New with no reload
 *   4  the lines, each with its state in words (lib/today lineState over its open problems), opening the line; the projects by method
 *   5  Luna's box — a question asked opens her beside Today and sends it into the conversation; a suggestion the same
 *   6  AI Mode off — no box, the rest of the page whole
 *   7  a phone — the rows a thumb's height, nothing off the side
 *
 *   node scripts/acceptance/today.mjs   (SMOKE_BASE, as smoke) */
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
const sd = await t.seed();
const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
/* (the script can HOLD an answer back — to ask Luna something while she is still answering, step 5) */
const held = { on: false, release: null };
await page.route('**/functions/v1/assist', async r => {
  if (r.request().postDataJSON()?.task === 'budget') return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: false }) });
  asks.push(r.request().postDataJSON());
  if (held.on) await new Promise(res => { held.release = res; });
  return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: 'Two actions are late.', model: 'test' }) });
});
const SINCE = Date.now() - 3 * 86_400_000;
await page.evaluate(s => { localStorage.setItem('faultline.today.seen', String(s)); localStorage.setItem('faultline.lunaPanel', 'closed'); }, SINCE);

/* ---- 1 · first in the menu ---- */
await t.go('#/today', 3000);
ok(await page.locator('.nv-rail .nv-ri').filter({hasText:/^Today$/}).count() === 0 && await page.locator('[data-today]').isVisible(), '1 the legacy briefing remains readable under Factory without a duplicate Today menu entry');
ok(/Good (morning|afternoon|evening)/.test(await t.words('[data-today] h1')), '1 the greeting');

/* ---- 2 · the briefing, as the module says it ---- */
const want = async () => page.evaluate(async since => {
  const { allProjects } = await import('/src/db/projects.ts');
  const { loadEveryAction, loadActionParts } = await import('/src/lib/useProjectActions.ts');
  const { briefing } = await import('/src/lib/today.ts');
  const ps = (await allProjects()).filter(p => !p.archivedAt && !p.deletedAt);
  const [every, parts] = await Promise.all([loadEveryAction(ps), loadActionParts(ps)]);
  return briefing(every.rows, parts.register, since);
}, SINCE);
const shown = async () => page.$$eval('[data-brief]', els => els.map(e => ({ key: e.getAttribute('data-brief'), says: e.querySelector('.today-brief-says')?.textContent ?? '', to: e.getAttribute('href') })));
await page.waitForSelector('[data-brief]', { timeout: 8000 }).catch(() => undefined);
const w2 = await want(), s2 = await shown();
ok(s2.length >= 1 && s2.length <= 3 && s2.length === w2.length && s2.every((x, i) => x.key === w2[i].key && x.says === w2[i].says && x.to === `#${w2[i].to}`), `2 the briefing is the module's: ${s2.map(x => x.key).join(', ')} — "${s2[0]?.says.slice(0, 90)}"`);
const to2 = s2[0]?.to ?? '';
await page.locator('[data-brief]').first().click(); await page.waitForTimeout(1500);
ok(decodeURIComponent(await page.evaluate(() => location.hash)).startsWith(decodeURIComponent(to2).split('?')[0]), `2 a row opens its door (${to2})`);

/* ---- 3 · a problem raised since ---- */
await t.go('#/today', 2500);
await page.evaluate(async ws => {
  const db = await import('/src/db.ts');
  const now = Date.now();
  await db.addSnag({ id: `today-${now}`, workspaceId: ws, assetId: '', xPct: 0, yPct: 0, problem: 'Bags not presenting at the bagger', priority: 'high', status: 'open', raisedAt: now, linkedObsIds: [], updatedAt: now });
}, sd.wsId).catch(e => console.log('addSnag', e.message));
await page.waitForTimeout(1800);
const s3 = await shown();
const n3 = s3.find(x => x.key === 'new');
ok(!!n3 && /Bags not presenting at the bagger/.test(n3.says), `3 the new problem named with no reload: "${n3?.says ?? s3.map(x => x.key).join(',')}"`);

/* ---- 4 · the lines and the projects ---- */
const lines = await page.$$eval('[data-today-line]', els => els.map(e => ({ id: e.getAttribute('data-today-line'), tag: e.querySelector('.part-tag')?.textContent ?? '' })));
const lw = await page.evaluate(async () => {
  const db = await import('/src/db.ts'); const { liveProductionLines } = await import('/src/lib/lines.ts'); const { lineState } = await import('/src/lib/today.ts');
  const ls = await liveProductionLines(await db.listWorkspaces()); const sn = (await db.listAllSnags()).filter(s => !s.deletedAt && !s.archivedAt && s.status !== 'closed');
  return Object.fromEntries(ls.map(l => { const m = sn.filter(s => s.workspaceId === l.id); return [l.id, lineState(m.length, m.filter(s => s.priority === 'critical').length).word]; }));
});
ok(lines.length >= 1 && lines.every(l => lw[l.id] === l.tag), `4 each line in words as lineState says (${lines.map(l => l.tag).join(' · ')})`);
ok((await page.locator('[data-today-projects] .today-method-h').count()) >= 1, `4 the projects by method (${(await t.words('[data-today-projects] .today-method-h')).slice(0, 80)})`);
await page.locator(`[data-today-line="${sd.wsId}"]`).click(); await page.waitForTimeout(1500);
ok((await page.evaluate(() => location.hash)).includes(encodeURIComponent(sd.wsId)), '4 a line opens its page');

/* ---- 5 · Luna's box ---- */
await t.go('#/today', 2500);
await page.evaluate(() => {
  let seen = false;
  window.answerVanished = false;
  const observer = new MutationObserver(() => {
    const visible = [...document.querySelectorAll('[data-luna-panel] .ai-turn.is-colleague')]
      .some(el => el.innerText.includes('Two actions are late'));
    if (seen && !visible) window.answerVanished = true;
    seen ||= visible;
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  window.stopAnswerCheck = () => observer.disconnect();
});
await page.locator('[data-today-ask]').fill('What is late today?');
await Promise.all([page.waitForResponse(r => r.url().includes('/functions/v1/assist'), { timeout: 60000 }), page.locator('[data-today-send]').click()]);
await page.locator('[data-luna-panel="open"] [data-ai]').waitFor({ timeout: 60000 });
await page.waitForFunction(() => [...document.querySelectorAll('[data-luna-panel] .ai-turn.is-colleague')].some(e => e.innerText.includes('Two actions are late')), undefined, { timeout: 60000 });
ok((await page.evaluate(() => location.hash)) === '#/today' && (await page.locator('[data-luna-panel="open"] [data-ai]').count()) === 1, '5 Luna opens beside Today, the page kept');
ok(asks.some(b => (b.turns ?? []).some(x => /What is late today/.test(x.text ?? ''))), '5 the question sent into the conversation');
ok(/Two actions are late/.test((await page.locator('[data-luna-panel] .ai-turn.is-colleague').allInnerTexts()).join(' ')), '5 her answer beside the page');
/* …and she was TOLD what the page shows (22 November, colleague/picture — docs/LUNA-AGENT.md G3b): her context holds “What stands now”
   — every sentence of the Today page's own briefing, and each line in the page's own word — so what is late needs no step */
const told5 = String(asks.find(b => (b.turns ?? []).some(x => /What is late today/.test(x.text ?? '')))?.focus ?? '');
const page5 = await shown();
ok(told5.includes('What stands now') && page5.length >= 1 && page5.every(x => told5.includes(x.says)), `5 she is told what the page shows — every sentence of the briefing is in her context (${page5.map(x => x.key).join(', ')}): “${(told5.split('\n').find(l => l.trim().startsWith('Today:')) ?? '').trim().slice(0, 110)}…”`);
const names5 = await page.evaluate(async () => Object.fromEntries((await (await import('/src/db.ts')).listWorkspaces()).map(w => [w.id, w.name])));
const linesTold = told5.split('\n').find(l => l.trim().startsWith('Lines:')) ?? '';
ok(lines.length >= 1 && lines.every(l => (lw[l.id] === 'Nothing open' ? new RegExp(`nothing open on [^.]*${names5[l.id].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(linesTold) : linesTold.includes(`${names5[l.id]} — ${lw[l.id]}`))), `5 …and each line in the page's own word: “${linesTold.trim().slice(0, 140)}…”`);
const n5 = asks.length;
const suggestionsFold = page.locator('[data-fold="today-luna-sugg"]:not(.is-open) .fold-toggle');
if (await suggestionsFold.isVisible()) await suggestionsFold.click();
const sugg5 = (await page.locator('[data-today-sugg]').first().innerText()).trim();
await Promise.all([page.waitForResponse(r => r.url().includes('/functions/v1/assist'), { timeout: 60000 }), page.locator('[data-today-sugg]').first().click()]);
ok(!!sugg5 && asks.length > n5 && asks.at(-1).turns.some(x => (x.text ?? '') === sugg5), `5 a suggestion asked the same way ("${sugg5}")`);
/* …and A QUESTION ASKED WHILE SHE IS STILL ANSWERING IS NEVER LOST (22 November). Send refuses while she works, and words from
   another page had already been taken when it did — so a question asked from Today as her last answer was landing vanished. Her
   answer is held back by the script; a second question is asked from Today meanwhile; nothing is sent while she works, and the
   moment she has finished it goes by itself, in the same conversation. */
await page.locator('[data-ai-stop]').waitFor({ state: 'detached', timeout: 60000 });
await page.waitForTimeout(600);
ok(await page.evaluate(() => { window.stopAnswerCheck(); return !window.answerVanished; }),
  '5 the reply stays visible as streaming gives way to the saved turn');
held.on = true;
const n5b = asks.length;
await page.locator('[data-today-ask]').fill('What moved on Line 7 this week?');
await page.locator('[data-today-send]').click();
await page.waitForFunction(() => !!document.querySelector('[data-ai-stop]'), undefined, { timeout: 60000 });
for (let i = 0; i < 100 && !held.release; i += 1) await page.waitForTimeout(100);
await page.locator('[data-today-ask]').fill('And who owes the most?');
await page.locator('[data-today-send]').click();
await page.waitForTimeout(1500);
const whileBusy = asks.length - n5b;
held.on = false; held.release?.();
await page.waitForFunction(() => [...document.querySelectorAll('[data-luna-panel] .ai-turn')].some(e => e.innerText.includes('And who owes the most?')), undefined, { timeout: 60000 }).catch(() => {});
for (let i = 0; i < 100 && !asks.some(b => (b.turns ?? []).some(x => /who owes the most/.test(x.text ?? ''))); i += 1) await page.waitForTimeout(100);
const sentAfter = asks.filter(b => (b.turns ?? []).some(x => /who owes the most/.test(x.text ?? '')));
ok(whileBusy === 1 && sentAfter.length >= 1 && sentAfter[0].turns.some(x => /What moved on Line 7/.test(x.text ?? '')), `5 a question asked from Today while she is still answering waits, and is sent the moment she has finished — never lost (${whileBusy} request while she worked, ${sentAfter.length ? 'then sent in the same conversation' : 'NEVER SENT'})`);
await page.locator('[data-ai-stop]').waitFor({ state: 'detached', timeout: 60000 });

/* ---- 6 · AI Mode off ---- */
await page.evaluate(async () => (await import('/src/colleague/aiMode.ts')).setAiMode(false)); await page.waitForTimeout(800);
ok((await page.locator('[data-today-luna]').count()) === 0 && (await page.locator('[data-brief]').count()) >= 1 && (await page.locator('[data-today-lines]').count()) === 1, '6 AI Mode off: no box, the briefing and the lines whole');
await page.evaluate(async () => (await import('/src/colleague/aiMode.ts')).setAiMode(true));

/* ---- 7 · a phone ---- */
await page.evaluate(() => localStorage.setItem('faultline.lunaPanel', 'closed'));
await page.setViewportSize({ width: 390, height: 844 });
await t.go('#/today', 2500);
const small = await page.$$eval('[data-brief], [data-today-line], [data-today-project], [data-today-sugg], [data-today-send]', els => els.filter(e => e.getBoundingClientRect().height < 44).length);
ok(small === 0 && (await t.wide()) <= 0, `7 a phone: every row and press 44 px, nothing off the side (${small} small)`);
for (const width of [320, 360, 390, 820, 1440]) {
  await page.setViewportSize({ width, height: 1000 });
  const clipped = await page.locator('[data-today-luna] input, [data-today-luna] button').evaluateAll(es => es.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.x < -1 || r.right > innerWidth + 1); }).map(e => e.getAttribute('aria-label') || e.textContent));
  ok(clipped.length === 0, `7 Ask, voice, input and suggestions remain fully visible at ${width}px`);
}

await t.finish('Today — what wants you, worked out by the app; Luna one box away; the lines and the projects.');
