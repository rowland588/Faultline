/* THE LANDING PAGE, DRIVEN — what Faultline says it is before anybody signs in (31 October — Rowland: "the app has
 * changed, we need it to represent what it is"). No session, a cloud that cannot be reached:
 *
 *   1  the name, the descriptor and the sentence: Faultline · The Operational Improvement System · find the
 *      opportunities, diagnose, apply a method, organise the delivery, verify the result; An Opex Elevate product (the
 *      brand, 31 October: product Faultline, parent Opex Elevate, faultline.opexelevate.co.uk); never "project management"
 *      (Rowland, 31 October: "operational improvement system, not a project management system"); none of the old words
 *      (Performance (6M), Programs and tests on the line)
 *   2  the eight methods under it, each name and the order read from lib/methods — never retyped here
 *   3  the five stages of the improvement lifecycle, in order: Identify the opportunity · Diagnose the problem · Apply a
 *      methodology · Organise the delivery · Verify the result
 *   4  the sign-in: the card's two boxes, Sign in held until both are filled, Create account by its link and back, and
 *      the signal said in words when the cloud cannot be reached
 *   6  the how-it-works page (public/how-it-works.html, static): the descriptor, the eight methods, the five lifecycle parts in
 *      order, every picture loading, none of the old words (control room for change, 3P, Lever tree), nothing off the
 *      side at 1360 and 390
 *   5  at a desk the sign-in sits beside the name and the five stages, on the first screen (7 November, the minimal page); on a phone the sign-in is first, the five below it, nothing
 *      off the side at 320, 390 and 1360
 *   and no console error.
 *
 *   node scripts/acceptance/landing.mjs      (SMOKE_BASE, as smoke) */
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.SMOKE_BASE ?? 'http://127.0.0.1:5191';
const IGNORE = /Supabase|net::ERR|Failed to fetch|ERR_FAILED|aborted|Download the React DevTools|WebSocket/i;
let fail = 0;
const ok = (c, what, detail) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${what}${!c && detail ? ` — ${String(detail).slice(0, 600)}` : ''}`); if (!c) fail++; };
const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim();

const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const errs = [];
const open = async (w, h) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.route('**://*.supabase.co/**', r => r.abort());
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errs.push(m.text()); });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(`${BASE}/#/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('.door-card', { timeout: 120000 });
  return { ctx, page };
};

const { ctx, page } = await open(1360, 900);

/* 1 — the name and the sentence */
const introduction = 'Luna is an intelligent system for manufacturing.';
ok(await page.getByRole('heading', { level: 1, name: introduction }).isVisible(), 'the landing page identifies Luna');
ok(await page.locator('.door-hero .luna-globe[data-globe-size="stage"]').isVisible(), 'the conversation globe is the sign-in identity');
ok(await page.locator('.door-hero .luna-globe-name').count() === 0, 'the globe does not write her name');
ok(flat(await page.locator('.door-maker').innerText()) === 'Opex Elevate', 'the maker is identified');
const all = flat(await page.locator('.door').innerText());
ok(!/Performance \(6M\)|Programs and tests on the line|project[- ]management/i.test(all), '1 none of the old words, and never "project management"');

/* The method and lifecycle explanation remains in How it works, below. Returning users see sign in first. */
const wanted = await page.evaluate(async () => (await import('/src/lib/methods.ts')).METHODS.map(m => m.name));
ok(await page.locator('.door-methods, .door-steps').count() === 0 && await page.getByRole('link', { name: 'How it works' }).getAttribute('href') === '/how-it-works.html', '2 explanations remain one link away without crowding sign in');

/* 4 — the sign-in */
const go = page.getByRole('button', { name: 'Sign in' });
ok(await go.isDisabled(), '4 Sign in held until both boxes are filled');
await page.getByLabel('Email').fill('someone@example.com');
ok(await go.isDisabled(), '4 still held with the email only');
await page.getByLabel('Password').fill('a-password');
ok(await go.isEnabled(), '4 ready with both');
await go.click(); await page.waitForTimeout(1500);
ok(/could not be reached/i.test(await page.locator('.door-msg.is-err').innerText().catch(() => '')), '4 no signal, said in words', await page.locator('.door-msg').allInnerTexts());
await page.getByRole('button', { name: /Been invited\? Create your account/ }).click();
ok((await page.locator('.door-card-h').innerText()) === 'Create your account' && (await page.getByRole('button', { name: 'Create account' }).count()) === 1, '4 Create account by its link');
await page.getByRole('button', { name: /Already have an account\? Sign in/ }).click();
ok((await page.locator('.door-card-h').innerText()) === 'Welcome back', '4 and back');

/* 5 — desk: beside; phone: sign-in first */
const box = async sel => page.locator(sel).first().boundingBox();
const [s, c] = [await box('.door-hero'), await box('.door-card')];
ok(s && c && c.x > s.x + s.width - 4 && c.y < 900 && c.y + c.height > 0, '5 at a desk the sign-in sits beside the name and the five stages, on the first screen (the minimal page, 7 November: the card at the name\u2019s height)', JSON.stringify({ s, c }));
ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, '5 nothing off the side at 1360');
await ctx.close();
for (const w of [390, 320]) {
  const p = await open(w, 800);
  ok(await p.page.getByRole('heading', { level: 1, name: introduction }).isVisible() && await p.page.locator('.door-lede').isVisible(), `5 the introduction is visible at ${w}px`);
  const cc = await p.page.locator('.door-card').boundingBox();
  ok(cc.y < 800 && cc.y + cc.height <= 800 && await p.page.locator('.door-steps').count() === 0, `5 on a ${w}-wide phone sign in fits the first screen`, JSON.stringify(cc));
  ok((await p.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, `5 nothing off the side at ${w}`);
  await p.ctx.close();
}

/* 6 — how it works (static) */
for (const w of [1360, 390]) {
  const c = await b.newContext({ viewport: { width: w, height: 900 } });
  await c.route('**://fonts.g*/**', r => r.abort());
  const hp = await c.newPage();
  await hp.goto(`${BASE}/how-it-works.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await hp.evaluate(async () => { for (const i of document.images) i.loading = 'eager'; await Promise.all([...document.images].map(i => (i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })))); });
  if (w === 1360) {
    ok(flat(await hp.locator('h1').innerText()) === 'Your intelligent colleague for manufacturing', '6 how it works: the line is its title');
    const parts = (await hp.locator('.part').allTextContents()).map(flat);
    ok(parts.slice(0, 5).join(' | ') === '1 · Identify the opportunity | 2 · Diagnose the problem | 3 · Apply a methodology | 4 · Organise the delivery | 5 · Verify the result', '6 the five lifecycle parts, in order', parts.join(' | '));
    const named = (await hp.locator('.methods .method b').allInnerTexts()).map(flat);
    ok(named.join(' | ') === wanted.join(' | '), '6 the eight methods, the module’s names in the module’s order', named.join(' | '));
    const text = flat(await hp.locator('body').innerText());
    ok(!/control room for change|\b3P\b|Lever tree|OpEx/.test(text), '6 none of the old words');
    const broken = await hp.evaluate(() => [...document.images].filter(i => !i.naturalWidth).map(i => i.src));
    ok(broken.length === 0 && (await hp.locator('figure img').count()) >= 10, `6 every picture loads (${await hp.locator('figure img').count()})`, broken.join(' '));
  }
  ok((await hp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, `6 how it works: nothing off the side at ${w}`);
  await c.close();
}

/* 7 · the structured data a crawler reads (31 October: the brand edit left the tail of the old sentence after the new one, so the
   page's JSON-LD did not parse and a search engine would have ignored all of it — nothing on screen shows it). Every page that
   carries a block: each block parses, and the app's says what the page says. */
for (const path of ['/', '/how-it-works.html']) {
  const html = await (await fetch(`${BASE}${path}`)).text();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let bad = '';
  const parsed = blocks.map(t => { try { return JSON.parse(t); } catch (e) { bad = `${path}: ${e.message}`; return null; } });
  ok(bad === '', `7 ${path} — its ${blocks.length} structured-data block${blocks.length === 1 ? '' : 's'} parse${blocks.length === 1 ? 's' : ''}`, bad);
  if (path === '/') {
    ok(blocks.length >= 1, '7 the app’s page carries structured data');
    const g = parsed[0]?.['@graph'] ?? [];
    const app = g.find(n => n['@type'] === 'SoftwareApplication');
    const org = g.find(n => n['@type'] === 'Organization');
    ok(app?.name === 'Luna' && org?.name === 'Opex Elevate', '7 the product is Luna and its parent Opex Elevate', JSON.stringify([app?.name, org?.name]));
    ok(app?.description?.startsWith(introduction) && app.description.includes('investigate losses'), '7 the public description explains Luna and the work', app?.description);
    const offline = g.find(n => n['@type'] === 'FAQPage')?.mainEntity.find(q => q.name.includes('no signal'));
    ok(/offline/i.test(offline?.acceptedAnswer?.text ?? '') && /AI conversations.*connection/i.test(offline?.acceptedAnswer?.text ?? ''), '7 offline claims distinguish floor capture and connected features');
    const listing = await (await fetch(BASE + '/llms.txt')).text();
    ok(listing.startsWith('# Luna by Opex Elevate') && listing.includes('toolset inside Luna'), '7 the machine-readable product guide identifies Luna and its operational tools');
  }
}

ok(errs.length === 0, 'no console error', errs.slice(0, 3).join(' | '));
await b.close();
console.log(fail ? `\n${fail} FAILED` : '\nAll passed');
process.exit(fail ? 1 : 0);
