import { openAddLines } from '../lib/setup.mjs';
import { scopePage } from '../lib/pageHeader.mjs';
/* Verify the operational menu, named project and line entry, parent navigation, legacy links and phone layout. */
import pkg from 'playwright';
const { chromium } = pkg;
const BASE = process.env.SMOKE_BASE ?? 'http://127.0.0.1:5191';
const REF = process.env.SMOKE_SUPABASE_REF ?? 'testproj';
const SESSION = { access_token: 'smoke', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 31536000, refresh_token: 'smoke',
  user: { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'acceptance@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
const IGNORE = /Supabase|net::ERR|Failed to fetch|ERR_FAILED|aborted|Download the React DevTools|WebSocket/i;

let fail = 0;
const ok = (c, what, detail) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${what}${!c && detail ? ` — ${String(detail).slice(0, 600)}` : ''}`); if (!c) fail++; };

const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
await ctx.addInitScript(([k, s]) => { try { localStorage.setItem(k, JSON.stringify(s)); } catch { /* fine */ } }, [`sb-${REF}-auth-token`, SESSION]);
await ctx.route('**://*.supabase.co/**', r => r.abort());
const page = await ctx.newPage();
const errs = [];
page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errs.push(m.text()); });
page.on('pageerror', e => errs.push(e.message));
const flat = s => (s ?? '').replace(/\s+/g, ' ').trim();
const go = async hash => { await page.goto(`${BASE}/${hash}`, { waitUntil: 'commit' }); await page.locator('.nv-main h1, .ai.is-list').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(700); };
/* the menu, the same everywhere; the place you are in (a line under Factory, a project under Projects — 27 October) is `place` */
const menu = async () => (await page.locator('.nv-rail .nv-ri:not(.is-place)').allInnerTexts()).map(flat);
const place = async () => (await page.locator('.nv-rail .nv-ri.is-place').allInnerTexts()).map(flat);
const lit = async () => (await page.locator('.nv-rail .nv-ri.is-on').allInnerTexts()).map(flat);
const tabs = async () => (await page.locator('.nv-tabs .nv-tab').allInnerTexts()).map(flat);
const tabOn = async () => flat(await page.locator('.nv-tabs .nv-tab.is-on').innerText().catch(() => ''));
const bar = async () => flat(await page.locator('.nv-ctx').innerText().catch(() => ''));
const h1 = async () => flat(await page.locator('.nv-main h1').first().innerText().catch(() => ''));
const MENU = 'Luna · Tools · Actions · Projects';

/* The explicit legacy report and board addresses still open their own tabs. */
await go('#/story');
ok((await menu()).join(' · ') === MENU && (await lit()).length === 0, '1 the operational menu, legacy report stays distinct from Luna home', `${(await menu()).join(' · ')} | ${(await lit()).join()}`);
ok((await tabs()).join(' · ') === 'Lines · Reports · Set up' && await tabOn() === 'Reports', '1 the factory\'s own tabs — Lines · Reports · Set up, Reports lit on the Story (16 November, docs/NAV.md N2) (14 November: one front page; the Overview and the Story are papers of it, in Report ▾ — before it: 27 October: the lines set up in Set up; every line\'s machines and programs on the line; 8 November: Home is the Story, the board its Lines tab, docs/STORY.md S5)', (await tabs()).join(' · '));
ok((await bar()).startsWith('Site') && await page.locator('.nv-ctx span.nv-here').count() === 1 && await page.locator('.nv-ctx button.nv-here').count() === 0, '1 Site is a non-interactive scope label', await bar());
ok(await page.locator('.fd-ask, .fd-lib, .fd-tools').count() === 0 && !/What do you need to get done/.test(await page.locator('.nv-main').innerText()), '1 no front door, no question');
await go('#/room');
ok(await h1() === 'Factory' && await tabOn() === 'Lines' && (await lit()).length === 0, '1 a saved Lines board URL opens its Lines tab', `${await h1()} | ${await tabOn()}`);

/* 2 — Projects from the menu: a project made, its tabs, the way back */
await page.locator('.nv-rail .nv-ri', { hasText: 'Projects' }).click(); await page.waitForTimeout(800);
ok(/#\/projects/.test(page.url()) && (await lit()).join() === 'Projects', '2 Projects from the menu, lit', `${page.url()} | ${(await lit()).join()}`);
await go('#/projects?new=1');
const methodNames = (await page.locator('.proj-model-grid .proj-model-opt .proj-model-t').allInnerTexts()).map(flat);
ok(methodNames.join(' · ') === 'PDCA · DMAIC · 8D · A3 · Stage gate · Kaizen event · Improvement Kata · Theory of Constraints'
  && !/Lever tree|6M/.test(await page.locator('.proj-new').innerText()) && (await page.locator('.proj-model-opt[aria-pressed="true"]').count()) === 0
  && (await page.locator('.proj-new-grid').count()) === 0,
  '2 New project — the eight methods, none picked for you, no name box until one is; 6M and the lever tree not among them (docs/METHODS.md, M3)', methodNames.join(' · '));
await go('#/projects?new=1&model=commissioning');   // the older stage-gate address picks the Stage gate card
await page.waitForTimeout(300);
ok((await page.locator('.proj-model-opt[aria-pressed="true"] .proj-model-t').allInnerTexts()).map(flat).join() === 'Stage gate', '2 the older ?model=commissioning address picks the Stage gate card');
await page.locator('.proj-new-grid input.text-input').first().fill('Line 4 new case packer');
await page.getByRole('button', { name: 'Create and add the machines' }).click(); await page.waitForTimeout(1500);
ok(/#\/project\/[^/]+/.test(page.url()), '2 the project made and opened', page.url());
const projectAt = page.url().match(/#\/project\/[^/?]+/)[0];
await go(projectAt);
ok((await menu()).join(' · ') === `${MENU} · Project reports` && (await lit()).join() === 'Line 4 new case packer' && (await place()).join() === 'Line 4 new case packer', '2 inside it, the same menu, the project named under Projects and lit', `${(await menu()).join(' · ')} | ${(await lit()).join()}`);
await page.locator('.nv-tabs .nv-tab.is-on').waitFor();
const ptabs = await tabs();
/* The project's daily work and machine work have five clear destinations. */
ok(ptabs.map(t => t.replace(/\d.*$/, '').trim()).join(' · ') === 'Now · Machines · Problems · Reports · More' && await tabOn() === 'Now', '2 its own pages as tabs — Now · Machines · Problems · Reports · More, Now on', `${ptabs.join(' · ')} [${await tabOn()}] ${page.url()}`);
ok(/^Projects › Line 4 new case packer/.test(await bar()), '2 the bar starts with the parent: Projects', await bar());
await scopePage(page, 'Problems'); await page.waitForTimeout(900);
ok(/^Problems/.test(await tabOn()) && (await lit()).join() === 'Line 4 new case packer', '2 a tab opens its page, the menu unmoved', `${await tabOn()} | ${(await lit()).join()}`);
await page.getByRole('button', { name: 'Back to Projects' }).click(); await page.waitForTimeout(900);
ok(/#\/projects$/.test(page.url()) && /Line 4 new case packer/.test(await page.locator('.nv-main').innerText()), '2 ‹ Projects lands on Projects, listing it', page.url());

/* 3 — a line: made on Lines, its tabs, the way back */
await go('#/factory');
ok(await tabOn() === 'Set up' && (await lit()).length === 0, '3 the saved setup URL keeps its tab active', `${await tabOn()} | ${(await lit()).join()}`);
await openAddLines(page, BASE);
await page.getByLabel("The new line's name").fill('Line 9');
await page.getByRole('button', { name: 'Add line' }).click(); await page.waitForTimeout(900);
await go('#/factory');
await page.locator('li.fac-line[data-line="Line 9"] a.fac-line-name').click(); await page.waitForTimeout(1200);
ok(/#\/lines\//.test(page.url()), '3 a line opened from Lines', page.url());
const ltabs = await tabs();
ok(ltabs.join(' · ') === 'Overview · Machines · Problems · Actions · Programs · Tools · Performance · Reports · Settings' && await tabOn() === 'Overview', '3 its own pages as tabs, Overview on (Machines its own, 27 October)', ltabs.join(' · '));
ok((await menu()).join(' · ') === MENU && (await lit()).join() === 'Line 9', '3 the same menu, the line named and lit', (await lit()).join());
ok(/^Luna › Line 9/.test(await bar()), '3 the named line’s parent is Luna', await bar());
await scopePage(page, 'Programs'); await page.waitForTimeout(900);
ok(await tabOn() === 'Programs' && /line=/.test(page.url()) && (await lit()).join() === 'Line 9', '3 its Programs tab, still in the line', `${await tabOn()} | ${page.url()}`);
await page.getByRole('button', { name: 'Back to Luna' }).click(); await page.waitForTimeout(900);
await page.locator('.ai.is-list').waitFor();
ok(new URL(page.url()).hash === '#/', '3 line parent control opens Luna home', page.url());

/* 4 — where you were, one tap back (the board at #/room carries it) */
await go('#/room');
const recent = page.locator('.fd-places li');
await recent.filter({ hasText: 'Line 4 new case packer' }).waitFor();
await recent.filter({ hasText: /^Line 9/ }).waitFor();
const places = (await recent.allInnerTexts()).map(flat);
ok(places.some(p => /Line 4 new case packer/.test(p)) && places.some(p => /^Line 9/.test(p)), '4 the Factory\'s Lines page carries the project and the line you were in', places.join(' | '));
await page.locator('.fd-places li', { hasText: 'Line 4 new case packer' }).locator('button').click(); await page.waitForTimeout(1000);
ok(/#\/project\//.test(page.url()) && (await lit()).join() === 'Line 4 new case packer', '4 one tap back into the project', page.url());

/* A named destination returns to the exact project page where it was opened. */
const projectBeforePicker = page.url();
await page.getByRole('button', { name: 'Go to another line or project' }).click();
const picker = page.getByRole('dialog').locator('.nv-sw');
const offered = await picker.locator('.nv-sw-i b').allInnerTexts();
ok(offered.includes('Line 9') && offered.includes('Line 4 new case packer') && !offered.includes('Factory'),
  '4 Go to lists named lines and projects');
await picker.getByRole('textbox').fill('Line 9');
await picker.getByRole('button', { name: /^Line 9/ }).click();
await page.waitForURL('**/#/lines/*');
await page.locator('.nv-rail .nv-ri.is-on', { hasText: 'Line 9' }).waitFor();
ok((await lit()).join() === 'Line 9', '4 choosing the named line opens its own page');
await page.getByRole('button', { name: 'Back — to the page you were on' }).click();
await page.waitForURL(projectBeforePicker, { waitUntil: 'commit' });
await page.locator('.nv-rail .nv-ri.is-on', { hasText: 'Line 4 new case packer' }).waitFor();
ok((await lit()).join() === 'Line 4 new case packer', '4 Back returns to the project where the line was selected');

/* Retired front doors open a passive Luna home. A prompt in an old design link cannot start a chat. */
const chatActivity = () => page.evaluate(async () => {
  const { listAllStudies } = await import('/src/db.ts');
  const { isConversation } = await import('/src/colleague/conversation.ts');
  return (await listAllStudies()).filter(s => !s.deletedAt && isConversation(s))
    .map(s => [s.id, s.facts.turns?.length ?? 0, s.facts.actions?.length ?? 0]).sort();
});
const beforeOldLinks = JSON.stringify(await chatActivity());
for (const old of ['#/start', '#/methods', '#/design', '#/design?say=Line%202%20keeps%20stopping']) {
  await go(old);
  await page.locator('.ai.is-list').waitFor();
  ok(await page.locator('.ai.is-chat').count() === 0 && beforeOldLinks === JSON.stringify(await chatActivity()),
     `5 ${old} opens Luna home without starting the old prompt`, page.url());
}

/* 6 — the phone */
await page.setViewportSize({ width: 390, height: 800 });
const BAR_FACTORY = 'Luna · Tools · Add problem · Actions · More';   /* Tools a tab of each place since 16 November (docs/NAV.md N3) */ //   /* Problems the line's, 27 October */
const BAR_PROJECT = 'Luna · Tools · Add problem · Actions · More';   /* project-scoped bar (A3) */
for (const [h, want] of [['#/story', BAR_FACTORY], ['#/room', BAR_FACTORY], ['#/projects', BAR_FACTORY], ['#/factory', BAR_FACTORY], [projectAt, BAR_PROJECT]]) {
  await go(h);
  const five = (await page.locator('.nv-bar .nv-bi').allInnerTexts()).map(flat).join(' · ');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(five === want && wide <= 1, `6 the phone (${h}): the bar for this scope, nothing off the side`, `${five} | ${wide}px`);
}
await go('#/projects');
const proj = page.locator('.nv-main a, .nv-main button', { hasText: 'Line 4 new case packer' }).first();
await proj.click(); await page.waitForTimeout(1200);
/* the way back on a phone (9 November, state/navHistory): Back to the page you came from when there is one — here Projects, as
   ‹ Projects would — else ‹ Projects; pressed, it lands on Projects either way */
{
  const tabs = await page.locator('.nv-tabs .nv-tab').count() > 3;
  const back = page.getByRole('button', { name: 'Back — to the page you were on' });
  const up = page.getByRole('button', { name: 'Back to Projects' });
  const way = (await back.isVisible().catch(() => false)) ? back : up;
  const shown = await way.isVisible().catch(() => false);
  await way.click().catch(() => {}); await page.waitForTimeout(1200);
  ok(tabs && shown && /#\/projects/.test(page.url()), '6 the phone: a project\'s tabs across the top, the way back in the bar landing on Projects', page.url());
}

ok(errs.length === 0, 'no console error', errs.join(' | '));
await b.close();
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
