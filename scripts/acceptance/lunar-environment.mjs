/* ACCEPTANCE — THE Faultline ENVIRONMENT (11 November; docs/LUNAR-ENVIRONMENT.md; colleague/environment, colleague/WorkContext, ui/Everything,
 * ui/ContextBar env, ui/Frame). Rowland: "When I open Faultline … I should feel as though I've entered an intelligent operational environment
 * where LUNA is ready to work with me. Everything else is there, incredibly powerful, but it sits behind her and comes into view when we
 * need it." Driven on the smoke seed, at a desk and on a phone:
 *
 *   1  #/ is Luna: her conversation on the page, ☰ a left drawer (New chat, Chats, Projects, Library) — no rail, no tabs, no phone bar, no Go to
 *   2  the two names: the page says Luna; Open factory workspace is in the drawer foot
 *   3  Everything: the places of the app, Ask Luna and Raise a problem; a line found by typing; Escape closes it
 *   4  a page opened from Everything is the app’s own page in the main view — never a work-pane iframe or a sheet over Luna
 *   5  a conversation on a line, begun: the line comes into view beside it — its state as lib/today lineState says it, its open problem,
 *      its records in use; a record opening as the real page in the work pane
 *   6  the Story and the consultant's home kept at #/story and #/clients; every other page keeps its frame with Luna first on the rail
 *   7  AI Mode off: #/ is the app as it was — the Story — and no environment
 *   8  the phone: the same, every press 44 px, nothing off the side; Everything full screen and fitting
 *
 *   node scripts/acceptance/lunar-environment.mjs   (SMOKE_BASE, as smoke) */
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
await t.seed();
const errs = []; page.on('pageerror', e => errs.push(e.message));

/* ---- 1 · #/ is Luna */
await t.go('#/', 2600);
await page.locator('.ai-empty-g').waitFor({ timeout: 60000 });
ok((await page.locator('.nv-top.is-env').count()) === 1 && (await page.locator('[data-ai-slot="page"]').count()) === 1, '1 #/ opens the environment: Luna’s conversation is the page');
ok((await page.locator('.nv.is-env .nv-rail:visible').count()) === 0 && (await page.locator('.nv-tabs:visible').count()) === 0 && (await page.locator('.nv.is-env .nv-bar:visible').count()) === 0 && (await page.locator('.nv-goto').count()) === 0,
  '1 Luna’s product shell — no factory rail, tabs or phone bar around her');
ok((await page.locator('.nv-top [data-everything-open]').count()) === 0, '1 Everything is not on the first screen');
ok((await page.locator('.nv-top [data-ai-chats]').count()) === 1, '1 the bar offers ☰ in one click');
ok((await page.locator('.ai.is-list[data-ai-slot="page"] .ai-list').isVisible()), '1 desk empty: conversations sidebar open');
ok((await page.locator('.ai.is-list [data-luna-drawer]').count()) === 1 && (await page.locator('[data-luna-projects]').count()) === 1 && (await page.locator('[data-luna-library]').count()) === 1 && (await page.locator('[data-luna-chats]').count()) === 1, '1 desk drawer: Projects, Library and Chats');
ok((await page.locator('[data-ai-new]').filter({ hasText: /^New chat$/ }).count()) >= 1, '1 New chat at the foot of the drawer');
const wow = await page.evaluate(() => {
  const orb = document.querySelector('.ai-empty-av.ai-orb.is-big');
  const body = getComputedStyle(document.body).backgroundImage;
  const root = getComputedStyle(document.documentElement);
  const sky = root.getPropertyValue('--lu-sky').trim();
  const gold = root.getPropertyValue('--lu-gold').trim();
  return {
    product: document.documentElement.getAttribute('data-luna-product') === 'on',
    orb: orb ? Math.round(orb.getBoundingClientRect().height) : 0,
    skyGrad: body.includes('gradient'),
    skyTok: sky,
    goldTok: gold,
    chips: document.querySelectorAll('.ai-empty .ai-sug').length,
    lead: !!document.querySelector('.ai-empty-h'),
  };
});
const skyBlue = /#4c9be0|rgb\(76,\s*155,\s*224\)/i.test(wow.skyTok);
const warmGold = /#ffc56b|rgb\(255,\s*197,\s*107\)/i.test(wow.goldTok);
ok((await page.locator('.ai-sug.is-start').count()) === 0, '1 empty product: no suggestion chips on the hero');
ok(await page.locator('.ai-empty-av.is-hero[data-globe-size="stage"] .luna-globe-sphere').isVisible(), '1 empty product: the large blue Luna globe is visible');
ok(wow.product && wow.orb >= 180 && wow.skyGrad && skyBlue && warmGold && wow.chips === 0 && !wow.lead,
  `1 Sunrise product look — product on, orb ${wow.orb}px (≥180), sky tokens (${wow.skyTok}), warm gold (${wow.goldTok}), orb+name only`);
/* desk empty calm (24 November): Talk on the compose row; chats rail not a ⋯ dump */
const deskCalm = await page.evaluate(() => {
  const talk = document.querySelector('.ai-tools .ai-voice');
  const talkVis = talk && talk.getBoundingClientRect().height >= 40 && getComputedStyle(talk).display !== 'none';
  const buried = document.querySelector('.ai-compose-more-wrap .part-menu-b');
  const buriedVis = buried && buried.getBoundingClientRect().width > 0;
  return { talkVis, buriedVis, talkText: talk?.textContent?.trim() ?? '' };
});
ok(deskCalm.talkVis && /Talk/i.test(deskCalm.talkText), `1 desk empty: Talk on the compose row ("${deskCalm.talkText}")`);
ok(!deskCalm.buriedVis, '1 desk empty: Talk not only under compose More');
await page.locator('.nv-top [data-luna-menu] .part-menu-b').click(); await page.waitForTimeout(300);
const menuItems = await page.locator('.nv-top [data-luna-menu] [role=menuitem] b').allInnerTexts();
ok(menuItems.length <= 4 && !menuItems.some(x => /Speak replies|Conversation —|Sounds —|How I work|Before you walk/i.test(x)),
  `1 desk empty: Settings menu is short (${menuItems.join(' · ') || 'none'})`);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
/* ---- 2 · the two names */
ok((await t.words('.ai-empty-g')) === 'Luna', '2 the page names Luna — orb, name, compose; the bar does not repeat her');
ok(/Open factory workspace/.test(await t.words('[data-env-lines]')), '2 Open factory workspace is in the drawer foot, out of the way');

/* ---- 3 · Everything — from Settings, not the first screen */
await page.locator('.nv-top [data-luna-menu] .part-menu-b').click(); await page.waitForTimeout(300);
await page.locator('.part-menu-list [role=menuitem]', { hasText: /^Everything/ }).click(); await page.waitForTimeout(600);
const places = await page.locator('[data-everything-place]').count();
/* Testing left Everything on 18 November — it is each line's Programs (docs/WORKSPACES.md, "Testing belongs to its line"); Data connections
   joined it on 20 November (the business's own systems Luna reads — Rowland: "Where is the connector … for Luna"); Customers on 21
   November (Rowland: "Can't find archive client?" — found by "archive", "customer" or "client") */
ok(places === 10 && (await page.locator('[data-everything-place="connections"]').count()) === 1 && (await page.locator('[data-everything-place="customers"]').count()) === 1 && await page.locator('[data-everything-place="today"], [data-everything-place="lines"], [data-everything-place="testing"]').count() === 0 && (await page.locator('[data-everything-luna]').count()) === 1 && (await page.locator('[data-everything-problem]').count()) === 1, `3 Everything: ${places} places (no Testing), Ask Luna, Raise a problem`);
const lineName = await page.evaluate(async () => (await (await import('/src/db.ts')).listWorkspaces()).find(l => /smoke/.test(l.name))?.name ?? '');
await page.locator('[data-everything-q]').fill('smoke'); await page.waitForTimeout(300);
ok(await page.locator('[data-everything-line]').filter({ hasText: lineName }).count() === 1, `3 typing finds the line (${lineName})`);
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
ok((await page.locator('[data-everything]').count()) === 0, '3 Escape closes it');

/* ---- 4 · every Everything place is the app’s own page in the main view (24 November) */
const DEST = [
  ['problems', '#/snags', /Problem/i],
  ['connections', '#/factory/data', /Data connections/],
  ['setup', '#/factory', /Set up|Your factory|Lines/i],
  ['customers', '#/factory?customer=manage', /Set up/i],
  ['actions', '#/actions', /Action/i],
  ['tools', '#/tools', /Tool/i],
  ['library', '#/library', /Library|Your work/i],
  ['projects', '#/projects', /Project/i],
  ['machines', '#/machines', /Machine/i],
  ['story', '#/room', /.+/],
];
const openEverything = async () => {
  if (await page.locator('[data-everything]').count()) return;
  const envMenu = page.locator('.nv-top [data-luna-menu] .part-menu-b');
  if (await envMenu.count()) { await envMenu.click(); await page.waitForTimeout(300); await page.locator('.part-menu-list [role=menuitem]', { hasText: /^Everything/ }).click(); }
  else await page.evaluate(async () => (await import('/src/colleague/environment.ts')).openEverything());
  await page.locator('[data-everything]').waitFor({ timeout: 8000 });
};
const pageTitle = async () => (await page.locator('.nv-main h1, .nv-main .pace-title').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
for (const [key, hash, title] of DEST) {
  await t.go('#/', 1600);
  await openEverything();
  await page.locator(`[data-everything-place="${key}"]`).click();
  await page.waitForTimeout(1800);
  const here = new URL(page.url()).hash || '#/';
  ok((await page.locator('[data-everything]').count()) === 0, `4 ${key}: Everything is not left covering the page`);
  ok(here === hash || here.startsWith(hash + '?') || (hash.includes('?') && here === hash), `4 ${key}: the address is the real page (${here})`);
  ok((await page.locator('.nv.is-env').count()) === 0 && (await page.locator('.nv-main [data-work]').count()) === 0 && (await page.locator('[data-work-frame]').count()) === 0,
    `4 ${key}: factory main view — not Luna env, not a work overlay`);
  ok(title.test(await pageTitle()), `4 ${key}: the page itself ("${(await pageTitle()).slice(0, 48)}")`);
}

/* ---- 4b · Data connections, Microsoft and a file by its link are this page — never a sheet over Luna */
await t.go('#/', 1600);
await openEverything();
await page.locator('[data-everything-place="connections"]').click(); await page.waitForTimeout(1800);
ok(await page.locator('.nv-main [data-page="data-connections"]').isVisible(), '4b Data connections is the factory page');
await page.locator('[data-ms-connect]').click(); await page.waitForTimeout(1200);
const msHash = new URL(page.url()).hash || '#/';
ok(msHash.startsWith('#/factory/data?ms=1') && (await page.locator('[data-ms-page] [data-ms-sheet]').count()) === 1 && (await page.locator('.sheet[aria-label="Connect to Microsoft"]').count()) === 0 && (await page.locator('.nv.is-env').count()) === 0,
  `4b Microsoft is the factory page, not a sheet (${msHash})`);
await page.locator('[data-page="data-connections"] .part-back').click(); await page.waitForTimeout(800);
await page.locator('[data-link-card-open]').click();
await page.locator('[data-link-page] [data-link-sheet]').waitFor({ state: 'visible', timeout: 15000 });
const linkHash = new URL(page.url()).hash || '#/';
ok(linkHash.startsWith('#/factory/data?link=1') && (await page.locator('[data-link-page] [data-link-sheet]').count()) === 1 && (await page.locator('.nv.is-env').count()) === 0 && (await page.locator('.sheet[aria-label="Connect"]').count()) === 0,
  `4b a file by its link is the factory page, not a sheet over Luna (${linkHash})`);

/* ---- 4c · Settings and ＋ are full columns, never bottom sheets over the empty orb (24 November) */
await t.go('#/', 2000);
await page.locator('.nv-top [data-luna-menu] .part-menu-b').click(); await page.waitForTimeout(300);
await page.locator('.part-menu-list [role=menuitem]', { hasText: /^Settings/ }).click(); await page.waitForTimeout(400);
const settingsCol = await page.evaluate(() => {
  const scrim = document.querySelector('.sheet-scrim[data-env-column]');
  const s = scrim?.querySelector('.sheet');
  const r = s?.getBoundingClientRect();
  return { col: !!scrim, top: r ? Math.round(r.top) : null, h: r ? Math.round(r.height) : null, bottomGap: r ? Math.round(innerHeight - r.bottom) : null, vh: innerHeight };
});
ok(settingsCol.col && settingsCol.top != null && settingsCol.top < 90 && settingsCol.h > settingsCol.vh * 0.7 && settingsCol.bottomGap <= 12,
  `4c Settings is a full column, not a bottom sheet (top ${settingsCol.top}, h ${settingsCol.h} of ${settingsCol.vh})`);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
await page.locator('.ai-plus').click(); await page.waitForTimeout(200);
await page.locator('[data-connect-open]').click(); await page.waitForTimeout(400);
const connectCol = await page.evaluate(() => {
  const scrim = document.querySelector('.sheet-scrim[data-env-column]');
  const s = scrim?.querySelector('.sheet');
  const r = s?.getBoundingClientRect();
  return { col: !!scrim, top: r ? Math.round(r.top) : null, h: r ? Math.round(r.height) : null, bottomGap: r ? Math.round(innerHeight - r.bottom) : null, vh: innerHeight };
});
ok(connectCol.col && connectCol.top != null && connectCol.top < 90 && connectCol.h > connectCol.vh * 0.7 && connectCol.bottomGap <= 12,
  `4c Connect from ＋ is a full column, not a bottom overlay on the orb (top ${connectCol.top}, h ${connectCol.h} of ${connectCol.vh})`);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);

/* ---- 4d · the same destinations from the factory, not only from Luna’s env */
await t.go('#/room', 1600);
ok((await page.locator('.nv.is-env').count()) === 0, '4d factory Lines is not the Luna env');
await page.evaluate(async () => (await import('/src/colleague/environment.ts')).openEverything());
await page.locator('[data-everything]').waitFor({ timeout: 8000 });
await page.locator('[data-everything-place="connections"]').click(); await page.waitForTimeout(1800);
ok((new URL(page.url()).hash || '#/').startsWith('#/factory/data') && (await page.locator('.nv-main [data-page="data-connections"]').isVisible()) && (await page.locator('.nv-main [data-work]').count()) === 0,
  '4d factory Everything → Data connections is the same factory page');

/* ---- 5 · a conversation on a line brings the line into view */
const sd = await page.evaluate(async () => {
  const db = await import('/src/db.ts'); const ln = (await db.listWorkspaces()).find(l => /smoke/.test(l.name));
  const c = await import('/src/colleague/conversation.ts'); const now = Date.now(); const id = 'env-accept';
  const st = c.newConversation({ id, at: now, name: 'The line', thread: { id: 'th1', title: `Lost time on ${ln.name}`, scope: { lineId: ln.id } } });
  st.facts.turns = [{ id: 't1', at: now - 60000, who: 'You', kind: 'typed', text: `Luna, let’s investigate ${ln.name}.` }, { id: 't2', at: now - 50000, who: 'Faultline', kind: 'reply', text: 'The line is beside us.' }];
  await db.putStudy(st);
  const snags = (await db.listAllSnags()).filter(s => s.workspaceId === ln.id && s.status !== 'closed' && !s.archivedAt);
  const today = await import('/src/lib/today.ts');
  return { id, ln: ln.id, name: ln.name, open: snags.length, word: today.lineState(snags.length, snags.filter(s => s.priority === 'critical').length).word, first: snags[0]?.problem ?? '' };
});
await t.go(`#/ai?c=${sd.id}`, 2600);
ok((await page.locator('[data-work-context="line"]').isVisible()) && (await t.words('[data-work-context] .wctx-t')).startsWith(sd.name), `5 the conversation on ${sd.name}, begun: the line comes into view beside it`);
ok((await t.words('[data-wctx-state]')) === sd.word, `5 its state as lib/today lineState says it: "${await t.words('[data-wctx-state]')}" = "${sd.word}"`);
ok(!sd.first || (await t.words('[data-work-context] .wctx-list')).includes(sd.first), '5 its open problem named');
const recs = await page.locator('[data-wctx-record]').count();
ok(recs > 0, `5 the records in use on it (${recs})`);
await page.locator('[data-wctx-record]').first().click(); await page.waitForTimeout(2500);
const recHash = new URL(page.url()).hash || '#/';
ok(!/^#\/(ai)?(\?|$)/.test(recHash) && (await page.locator('[data-work-frame]').count()) === 0, `5 a record opens as the real page (${recHash}), not a framed overlay`);

/* ---- 6 · the application behind her, kept */
await t.go('#/story', 2600);
ok((await page.locator('.nv.is-env').count()) === 0 && (await page.locator('.nv-rail').count()) === 1, '6 #/story is the Story in the app’s frame');
const first = await page.locator('.nv-rail .nv-ri').first().innerText().catch(() => '');
ok(/Factory/.test(first), `6 the rail’s first line is Factory ("${first.trim()}")`);
await t.go('#/clients', 2000);
ok((await page.locator('.nv.is-env').count()) === 0, '6 #/clients is the consultant’s home (the Story with one customer)');

/* ---- 7 · AI Mode off */
await page.evaluate(() => { localStorage.setItem('faultline.aiMode', 'off'); window.dispatchEvent(new Event('faultline-ai-mode')); });
await t.go('#/', 2600);
ok((await page.locator('.nv.is-env').count()) === 0 && (await page.locator('[data-ai-slot="page"]').count()) === 0 && (await page.locator('.nv-rail').count()) === 1, '7 AI Mode off: #/ is the app as it was, with its menu');
await page.evaluate(() => { localStorage.setItem('faultline.aiMode', 'on'); window.dispatchEvent(new Event('faultline-ai-mode')); });

/* ---- 8 · the phone */
await page.setViewportSize({ width: 390, height: 844 });
await t.go('#/', 2600);
const phoneSunrise = await page.evaluate(() => {
  const orb = document.querySelector('.ai-empty-av.ai-orb.is-big');
  const bodyImg = getComputedStyle(document.body).backgroundImage;
  return {
    orb: orb ? Math.round(orb.getBoundingClientRect().height) : 0,
    sky: bodyImg.includes('gradient') && bodyImg.includes('radial-gradient'),
    chats: !!document.querySelector('.nv-top [data-ai-chats]'),
  };
});
ok(phoneSunrise.orb >= 120 && phoneSunrise.sky && phoneSunrise.chats,
  `8 phone Sunrise — rising orb ${phoneSunrise.orb}px, layered morning sky, ☰ in bar`);
const small = await page.$$eval('.nv-top button, .ai-compose button', els => els.filter(e => { if (e.closest('.sr-only')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 40; }).length);
ok((await t.wide()) <= 0 && small === 0, `8 a phone: nothing off the side, the bar’s presses a thumb’s size (${small} small)`);
/* on a phone ☰ is the bar’s hamburger (24 November — ChatGPT Android); Everything is in Settings; Open factory workspace is not on the first screen */
ok((await page.locator('.nv-top [data-ai-chats]:visible').count()) === 1 && (await page.locator('.nv-top [data-luna-menu] button:visible').count()) === 1 && (await page.locator('.nv-top [data-everything-open]:visible').count()) === 0 && (await page.locator('.nv-top [data-env-lines]').count()) === 0 && (await page.locator('.ai-head').evaluate(e => e.getBoundingClientRect().height)) <= 1, '8 a phone: ☰ and Settings in the bar, no row of her own under it, Open factory workspace out of the way');
await page.locator('.nv-top [data-ai-chats]').click(); await page.waitForTimeout(400);
ok((await page.locator('.sheet-scrim[data-env-drawer="left"] .sheet[aria-label="Chats"]').count()) === 1, '8 ☰ opens the left drawer of chats');
ok((await page.locator('.sheet-scrim[data-env-drawer="left"] [data-luna-projects]').count()) === 1 && (await page.locator('.sheet-scrim[data-env-drawer="left"] [data-luna-library]').count()) === 1 && (await page.locator('.sheet-scrim[data-env-drawer="left"] [data-luna-chats]').count()) === 1 && (await page.locator('.sheet-scrim[data-env-drawer="left"] [data-ai-new]').count()) === 1, '8 the drawer holds Projects, Library, Chats and New chat');
const chatsCol = await page.evaluate(() => {
  const scrim = document.querySelector('.sheet-scrim[data-env-drawer="left"]');
  const s = document.querySelector('.sheet-scrim[data-env-drawer="left"] .sheet');
  const r = s?.getBoundingClientRect();
  return { col: !!scrim, left: r ? Math.round(r.left) : null, right: r ? Math.round(r.right) : null, top: r ? Math.round(r.top) : null, h: r ? Math.round(r.height) : null, vh: innerHeight, vw: innerWidth };
});
ok(chatsCol.col && chatsCol.left != null && chatsCol.left < 20 && chatsCol.right != null && chatsCol.right < chatsCol.vw * 0.95 && chatsCol.top != null && chatsCol.top < 90 && chatsCol.h > chatsCol.vh * 0.7,
  `8 ☰ opens a left drawer, not a bottom sheet (left ${chatsCol.left}, right ${chatsCol.right} of ${chatsCol.vw}, top ${chatsCol.top}, h ${chatsCol.h} of ${chatsCol.vh})`);
ok(/Open factory workspace/.test(await t.words('[data-env-drawer="left"] [data-env-lines]')), '8 Open factory workspace is in the drawer foot');
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
const phoneEmpty = await page.evaluate(() => {
  const strip = document.querySelector('.ai-strip');
  const floor = document.querySelector('.ai-floor');
  const compose = document.querySelector('.ai-compose');
  const stripVis = strip && strip.getBoundingClientRect().height > 1 && getComputedStyle(strip).display !== 'none';
  const floorVis = floor && floor.getBoundingClientRect().height > 1 && getComputedStyle(floor).display !== 'none';
  const footGap = compose ? Math.round(window.innerHeight - compose.getBoundingClientRect().bottom) : 999;
  return { stripVis, floorVis, footGap };
});
ok(!phoneEmpty.stripVis, '8 empty phone: no Now on strip above the conversation');
ok(phoneEmpty.footGap <= 120, `8 empty phone: compose docked to the viewport foot (${phoneEmpty.footGap}px gap)`);
ok(!phoneEmpty.floorVis, '8 empty phone: no screen-kept-on / headset floor line');
await page.locator('.nv-luna-b').click(); await page.waitForTimeout(400);
await page.locator('.part-menu-list [role=menuitem]', { hasText: /^Everything/ }).click(); await page.waitForTimeout(600);
ok((await page.locator('.evy').count()) === 1, '8 Everything opens from Settings on a phone (no factory bar)');
const over = await page.$$eval('.evy *', els => els.filter(e => e.getBoundingClientRect().right > window.innerWidth + 1).length);
ok(over === 0, `8 Everything fits the phone (${over} past the edge)`);
await page.keyboard.press('Escape');
ok(errs.length === 0, `no page errors (${errs.slice(0, 2).join(' | ')})`);

/* ---- the way out (13 November — Rowland: "I end up being on the main Luna interface, and then I can't get off it to get back into the
   lines"): from a line's Tools the mark opens Luna; her bar offers Back to that page and Lines, said with its word on a phone too */
{
  const ws = await page.evaluate(async () => (await (await import('/src/db.ts')).listWorkspaces()).find(l => /smoke/.test(l.name))?.id ?? '');
  await page.setViewportSize({ width: 390, height: 844 });
  await t.go(`#/lines/${ws}?view=tools`, 2500);
  await page.locator('.nv-mark').click(); await page.waitForTimeout(2200);
  ok((await page.locator('.nv-top.is-env').count()) === 1 && (await page.locator('[data-env-back]').count()) === 1 && (await t.wide()) <= 1, 'the way out: on Luna’s page from a tool — Back, on a phone, nothing off the side');
  await page.locator('.nv-top [data-ai-chats]').click(); await page.waitForTimeout(400);
  ok(/Open factory workspace/.test(await t.words('[data-env-lines]')), 'the way out: ☰ opens Open factory workspace in the drawer');
  const tall = await page.locator('[data-env-lines]').first().evaluate(e => e.getBoundingClientRect().height);
  ok(tall >= 43.5, `the way out: Faultline a thumb’s height (${tall})`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.locator('[data-env-back]').click(); await page.waitForTimeout(1500);
  ok(/\/lines\/.*view=tools/.test(await page.evaluate(() => location.hash)), 'the way out: Back returns to the line’s Tools');
  await page.locator('.nv-mark').click(); await page.waitForTimeout(1800);
  await page.locator('.nv-top [data-ai-chats]').click(); await page.waitForTimeout(400);
  await page.locator('[data-env-lines]').click(); await page.waitForTimeout(1500);
  ok((await page.evaluate(() => location.hash)) === '#/room' && (await page.locator('.nv.is-env').count()) === 0 && (await page.locator('.nv-bar:visible').count()) === 1, 'the way out: Faultline opens the board of lines, Manual Mode back');
}

/* ---- her box stays on the screen (13 November — Rowland's phone: "Back up at the top, I can't even see where I type"): a notice above
   her page (the Backup line) takes its height from her page, never pushes her message box off the bottom */
{
  await page.setViewportSize({ width: 390, height: 844 });
  await t.go('#/', 2600);
  const fit = () => page.evaluate(() => ({ bottom: Math.round(document.querySelector('.ai-compose').getBoundingClientRect().bottom), vh: innerHeight, scroll: document.documentElement.scrollHeight }));
  await page.evaluate(() => { const b = document.createElement('section'); b.style.cssText = 'height:110px'; b.textContent = 'Backup — 6 files still to back up'; document.querySelector('.nv-main').prepend(b); });
  await page.waitForTimeout(400);
  const f = await fit();
  ok(f.bottom <= f.vh && f.scroll <= f.vh + 1, `her box stays on the screen under a notice: the box ends at ${f.bottom} of ${f.vh}, the page ${f.scroll} tall`);
}

await t.finish('The Faultline environment — Luna at the centre, the application behind her, Everything one tap away.');
