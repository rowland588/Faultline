/* TWO DEVICES, ONE JOB — does what the phone records actually reach the laptop?
 *
 * Rowland: "from taking a video on my mobile, everything must still show on the
 * laptop. We've been through this before, but these things cannot fail."
 *
 * So this runs the real app twice — a phone (390×844, touch) and a laptop
 * (1366×768), each with its own IndexedDB, both signed in as the same person —
 * against a fake Supabase (scripts/fake-cloud.mjs) that keeps the one rule the
 * pull depends on (a server-assigned `rev` per row write) and the live bucket's
 * two rules (a file goes up only once a row names it; nothing over 50 MB).
 * Everything is done through the app's own controls: the phone films a real
 * clip through its VideoRecorder off Chromium's fake camera, takes a photo
 * through the Camera door, attaches a PDF through Attach a PDF. The laptop is
 * then read through its screens — the words on them, the photo's pixels, and a
 * <video> element that has to reach readyState ≥ 2.
 *
 *   node scripts/sync-two-devices.mjs            # starts its own vite on 5192
 *                                                # (scripts/sync-vite.config.ts:
 *                                                # no hot reload) and the fake
 *                                                # cloud on 54392; ~3 minutes
 *   SYNC_BASE=http://127.0.0.1:5192 node scripts/sync-two-devices.mjs
 *                                                # use a dev server you started
 *                                                # with VITE_SUPABASE_URL pointed
 *                                                # at the fake cloud (port 54392)
 *   SYNC_ONLY=1,3   only those scenarios (2–9 build on 1's job)
 *   SYNC_SHOTS=dir  a screenshot of both devices for every failed check
 *   SYNC_DEBUG=1    every upload, per file, per device, at the end
 *
 * What it found the first time it ran, every one invisible to the unit tests
 * and fixed in src/cloud, src/db and the recorder:
 *   - Sign out with no signal WIPED a phone holding a clip filmed offline: the
 *     pass asked the server who was signed in, heard "nobody", reported
 *     "signed out" rather than an error, and Sign out found nothing wrong.
 *   - Offline, the account menu said "Everything on this device is backed up".
 *   - Two edits to different boxes of one test, one offline: one was lost on
 *     every device and nobody was told.
 *   - The laptop sent every film it had downloaded back up the next time it
 *     touched the test; two triggers together ran two passes and uploaded
 *     each file twice.
 *   - A clip that arrived while its viewer was open said "not on this device
 *     yet" until somebody left the screen.
 *   - A file over 50 MB was "still to back up" for ever and nothing said why.
 *
 * The scenarios, each PASS or FAIL in the table at the end (exit 1 on any FAIL):
 *   1 the phone makes a whole stage-gate job; the laptop shows every part of it
 *   2 the laptop edits, deletes and ticks; the phone shows it
 *   3 the phone works offline, films, comes back; nothing lost or doubled
 *   4 both edit one test while one is offline; the app's own rule decides
 *   5 a 20-second film, and uploads that die mid-way, still arrive
 *   6 one row the cloud refuses holds up nothing else, and the phone says so
 *   7 how long a change on the phone takes to show on the laptop, by itself
 *   8 a file over the 50 MB limit: a playable film made to fit and sent; one
 *     that cannot be re-made said at once, kept, never retried silently; one
 *     refused before is made to fit from Backup
 *   9 a photo whose file reaches the cloud well after its record: the laptop,
 *     told "not there" when the record came, shows it within seconds of the
 *     file landing — not on its next pass, and with nobody touching it
 *  10 two devices add readings to one study; one strikes a reading
 *  11 a video study's footage (supabase/VIDEO_MEDIA.sql): filmed on the phone,
 *     it plays on the laptop, each saying it is in the cloud; deleted on the
 *     laptop, the study names it nowhere, the cloud's copy is taken out, and
 *     the phone forgets its own and says it was deleted
 *  12 one record of a machine (lib/machineMerge): the laptop offline and the
 *     phone each make a record of one machine on one line; one is kept on
 *     both and in the cloud, the other put away into it, its program follows
 *
 * WHAT IT CANNOT PROVE. The fake cloud is not Postgres: no real RLS beyond the
 * media rule, no column list (check-live-schema.mjs does that), no latency or
 * packet loss beyond what is injected here. Chromium is not iOS Safari: its
 * MediaRecorder writes WebM, an iPhone's writes MP4, and a home-screen PWA is
 * frozen in the background in ways a desktop browser never is. */
import pkg from 'playwright';
import { spawn } from 'node:child_process';
import { startFakeCloud } from './fake-cloud.mjs';
import { writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = pkg;
const CLOUD_PORT = 54392;
const VITE_PORT = 5192;
const OWN_VITE = !process.env.SYNC_BASE;
const BASE = process.env.SYNC_BASE ?? `http://127.0.0.1:${VITE_PORT}`;
const ONLY = process.env.SYNC_ONLY ? new Set(process.env.SYNC_ONLY.split(',').map(Number)) : null;
const T0 = Date.now();
const say = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s]`, ...a);

/* ---------- one person, two devices ---------- */
const USER = {
  id: 'aaaaaaaa-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated',
  email: 'rowland@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(),
};
const SESSION = {
  access_token: 'fake', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 31_536_000, refresh_token: 'fake', user: USER,
};
/* supabase-js names its storage key after the first label of the host:
   127.0.0.1 → "127" (node_modules/@supabase/supabase-js, defaultStorageKey). */
const STORAGE_KEY = 'sb-127-auth-token';

/* ---------- the result table ---------- */
const results = [];   // { scn, ok, what, detail }
let scn = 0;
const notes = [];
function note(what) { notes.push({ scn, what }); say(`note [${scn}] ${what}`); }
function check(ok, what, detail = '') {
  results.push({ scn, ok: !!ok, what, detail: String(detail ?? '') });
  say(`${ok ? 'ok  ' : 'FAIL'} [${scn}] ${what}${detail !== '' ? ` — ${detail}` : ''}`);
  if (!ok) shotQueue.push(`fail-${scn}-${results.length}`);
  return !!ok;
}
const appErrors = [];
/* With SYNC_SHOTS=<dir>, every failed check leaves a picture of both screens. */
const shotQueue = [];
const flushShots = async () => {
  if (!process.env.SYNC_SHOTS) { shotQueue.length = 0; return; }
  while (shotQueue.length) {
    const label = shotQueue.shift();
    for (const d of [globalThis.__phone, globalThis.__laptop]) if (d) await d.page.screenshot({ path: `${process.env.SYNC_SHOTS}/${label}-${d.name}.png`, fullPage: true }).catch(() => {});
  }
};

/* ---------- servers ---------- */
const cloud = await startFakeCloud({ port: CLOUD_PORT, user: USER });
let vite = null;
if (OWN_VITE) {
  vite = spawn('npx', ['vite', '--config', 'scripts/sync-vite.config.ts', '--port', String(VITE_PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, VITE_SUPABASE_URL: cloud.url, VITE_SUPABASE_ANON_KEY: 'x' },
    stdio: ['ignore', 'pipe', 'pipe'], detached: true,
  });
  let out = '';
  vite.stdout.on('data', d => { out += d; });
  vite.stderr.on('data', d => { out += d; });
  const until = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* not yet */ }
    if (Date.now() > until) { console.error('vite did not start:\n' + out); await shutdown(2); }
    await new Promise(r => setTimeout(r, 300));
  }
}

let browser;
/* Files handed to a page's file picker, removed when the run ends — not
   straight after the hand-over: the browser reads a picked file from disk
   when the app asks for it, and a film being made to fit the cloud is read
   as it plays, long after the pick. */
const pickedDirs = [];
async function shutdown(code) {
  try { await browser?.close(); } catch { /* gone */ }
  for (const d of pickedDirs) { try { rmSync(d, { recursive: true, force: true }); } catch { /* gone */ } }
  try { await cloud.close(); } catch { /* gone */ }
  if (vite) { try { process.kill(-vite.pid, 'SIGTERM'); } catch { /* gone */ } }
  process.exit(code);
}
process.on('SIGINT', () => shutdown(130));

browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
});

const UA = {
  phone: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  laptop: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};
async function device(name, viewport, mobile) {
  const ctx = await browser.newContext({
    serviceWorkers: 'block', viewport, isMobile: mobile, hasTouch: mobile, locale: 'en-GB', userAgent: UA[name],
    permissions: ['camera', 'microphone'],
  });
  await ctx.addInitScript(([k, s]) => { try { localStorage.setItem(k, JSON.stringify(s)); } catch { /* private */ } }, [STORAGE_KEY, SESSION]);
  const page = await ctx.newPage();
  page.on('pageerror', e => appErrors.push(`${name}: ${e.message.split('\n')[0]}`));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // The realtime socket refusing (when it is switched off) and a fetch the
    // harness deliberately dropped are the harness's doing, not the app's.
    if (/WebSocket|realtime|net::ERR|Failed to fetch|Failed to load resource|ERR_CONNECTION|ERR_INTERNET_DISCONNECTED|DevTools/i.test(t)) return;
    appErrors.push(`${name} console: ${t.slice(0, 200)}`);
  });
  await page.goto(`${BASE}/#/room`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  return { name, ctx, page };
}

/* ---------- reading a device (never writing to it) ---------- */
const idb = (page, store) => page.evaluate(async s => (await (await import('/src/db/core.ts')).getDB()).getAll(s), store);
const idbGet = (page, store, id) => page.evaluate(async ([s, i]) => (await (await import('/src/db/core.ts')).getDB()).get(s, i), [store, id]);
const blobInfo = (page, key) => !key ? Promise.resolve(null) : page.evaluate(async k => {
  const b = await (await (await import('/src/db/core.ts')).getDB()).get('media', k);
  if (!b) return null;
  const head = new Uint8Array(await b.slice(0, 8).arrayBuffer());
  return { size: b.size, type: b.type, head: [...head].map(x => x.toString(16).padStart(2, '0')).join('') };
}, key);
const status = (page) => page.evaluate(async () => {
  const s = (await import('/src/cloud/sync.ts')).syncStatus();
  return JSON.parse(JSON.stringify(s));
});

/** Rows this device holds that the cloud has not accepted yet, and deletes not
 *  yet sent — read from the engine's own record of what was accepted. */
const unsent = (page) => page.evaluate(async () => {
  const { MAPS, SYNC_KINDS } = await import('/src/cloud/mappers.ts');
  const db = await (await import('/src/db/core.ts')).getDB();
  const sent = (await db.get('meta', 'pushedClocks')) ?? {};
  let n = 0;
  for (const k of SYNC_KINDS) for (const r of await db.getAll(k)) if (sent[`${k}:${r.id}`] !== MAPS[k].clock(r)) n++;
  return n + (await db.getAll('tombstones')).length;
});
async function openSyncSettings(page) {
  await page.getByRole('button', { name: /^Account/ }).first().click();
  await page.locator('.acct-backup > summary').click();
}

/** Ask for a pass the way a person would — Account → App & sync → Check for changes now —
 *  and wait for it to finish. */
async function syncViaUI(dev, { timeout = 30_000 } = {}) {
  const { page } = dev;
  const before = (await status(page)).lastSyncedAt ?? 0;
  await openSyncSettings(page);
  await page.getByText('Check for changes now').first().click();
  await page.keyboard.press('Escape').catch(() => {});
  return waitPass(dev, before, timeout);
}
async function waitPass(dev, after, timeout = 30_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const s = await status(dev.page);
    if ((s.lastSyncedAt ?? 0) > after && s.state !== 'syncing') return s;
    if (Date.now() > until) return s;
    await dev.page.waitForTimeout(150);
  }
}
/** Wait for the device to have nothing left to send and nothing still coming. */
async function settle(dev, { timeout = 60_000, down = true } = {}) {
  await dev.page.waitForTimeout(300);
  const until = Date.now() + timeout;
  let s;
  for (;;) {
    s = await status(dev.page);
    if (s.state !== 'syncing' && s.lastSyncedAt && !(s.pendingUp > 0) && (!down || !(s.pendingDown > 0)) && (await unsent(dev.page)) === 0) return s;
    if (Date.now() > until) return s;
    await dev.page.waitForTimeout(250);
  }
}
async function waitFor(fn, timeout = 30_000, step = 200) {
  const until = Date.now() + timeout;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > until) return v;
    await new Promise(r => setTimeout(r, step));
  }
}
/* A sheet left open (Backup, after "Make them fit") sits over the next screen
   and takes every tap meant for it: "Video" waited thirty seconds under it
   (scenario 8, twice under the gate). Closed the way a person would, first. */
async function closeSheets(page) {
  for (let i = 0; i < 4 && (await page.locator('[role="dialog"]').count()); i++) {
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(250);
    if (await page.locator('[role="dialog"]').count()) await page.mouse.click(4, 300).catch(() => {});   // the dimmed backdrop, top-left
    await page.waitForTimeout(250);
  }
}
const go = async (page, hash) => {
  /* Stage-gate test routes open the drawer (D3); the harness still needs the legacy full page. */
  if (/^\/project\/[^/]+\/testing\/[^/?#]+/.test(hash) && !hash.includes('legacy=1')) hash += (hash.includes('?') ? '&' : '?') + 'legacy=1';
  await flushShots();
  await closeSheets(page);
  await page.goto(`${BASE}/#${hash}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (document.querySelector('h1')?.textContent ?? '').trim().length > 0, null, { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(600);
};
/** The words appear on screen within a few seconds (a lazy screen loads first). */
const seen = (page, str, timeout = 6000) => waitFor(async () => (await text(page)).includes(str), timeout, 150);
/* The words on screen AND what the boxes hold — a material's name is typed
   into an editable field, which innerText does not include. */
const text = (page) => page.evaluate(() => (document.body.innerText + ' '
  + [...document.querySelectorAll('input, textarea')].map(e => e.value).join(' ')).replace(/\s+/g, ' '));
const fieldValue = async (page, label) => { await reveal(page, fieldBox(page, label)); return fieldValue0(page, label); };
const fieldValue0 = (page, label) => page.locator(`label:has-text("${label}") textarea, label:has-text("${label}") input`).first().inputValue();

/* ---------- things to attach ---------- */
async function makeJpeg() {
  const p = await browser.newPage({ viewport: { width: 640, height: 480 } });
  await p.setContent('<body style="margin:0;background:linear-gradient(45deg,#c33,#36c)"><h1 style="font:bold 80px sans-serif;color:#fff;padding:40px">INFEED JAM</h1></body>');
  const buf = await p.screenshot({ type: 'jpeg', quality: 80 });
  await p.close();
  return buf;
}
function makePdf(title) {
  const body = `BT /F1 24 Tf 72 720 Td (${title}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/* ---------- the phone's hands ---------- */
async function createJob(page, name) {
  await go(page, '/projects?new=1');
  await page.locator('.proj-model-opt', { hasText: 'Stage gate' }).first().click();
  await page.waitForTimeout(300);
  await page.getByPlaceholder('e.g. Line 7 new wrapper').fill(name);
  await page.getByPlaceholder('Who is accountable for it').fill('Rowland');
  await page.getByRole('button', { name: 'Create and add the machines' }).click();
  await page.waitForURL(/#\/project\/[^/]+\/install/);
  return page.url().match(/project\/([^/?#]+)/)[1];
}
async function addMachine(page, name, oem) {
  await page.getByRole('button', { name: 'Add a machine' }).click();
  await page.getByPlaceholder('Machine').fill(name);
  await page.getByPlaceholder('Who supplied it').fill(oem);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.waitForTimeout(500);
}
/* A record just planned opens where you are — in the drawer (?open=<id>,
   ui/RecordDrawer) — or, on an older build, on its own page. Either way the
   id is in the URL; the checks then work on the record's own page, where
   every box is. */
async function recordJustPlanned(page) {
  await page.waitForURL(/testing\/[^/?#]+|[?&]open=[^&#]+/);
  const m = page.url().match(/[?&]open=([^&#]+)/) ?? page.url().match(/testing\/([^/?#]+)/);
  return decodeURIComponent(m[1]);
}
async function planTest(page, pid, title, machine) {
  await go(page, `/project/${pid}/testing`);
  await page.getByRole('button', { name: 'Plan a test' }).click();
  await page.getByPlaceholder('What do we plan to do?').fill(title);
  await page.getByRole('button', { name: machine, exact: true }).click();
  await page.getByRole('button', { name: 'Plan it' }).click();
  const id = await recordJustPlanned(page);
  await go(page, `/project/${pid}/testing/${id}`);
  await page.waitForTimeout(500);
  return id;
}
/** A test with a verdict folds its plan and its day away behind "Edit" —
 *  open them, the way a person would, before reaching for what is inside. */
async function expand(page) {
  for (let i = 0; i < 4; i++) {
    const edit = page.locator('button.tw-fold');
    if (!(await edit.count())) return;
    await edit.first().click();
    await page.waitForTimeout(250);
  }
}
/** A RECORD'S PAGE READS LIKE ITS CARD: each part — what was planned, what
 *  happened, what was found — shows its words, and its boxes open with that
 *  part's Edit, one part at a time (screens/TestScreen). Open whichever part
 *  holds the box, the way a person would; "For the meeting" opens from its own
 *  line. The older page's folds (button.tw-fold) are still handled. */
async function reveal(page, loc) {
  const vis = async () => (await loc.count()) > 0 && await loc.first().isVisible().catch(() => false);
  if (await vis()) return;
  await expand(page);
  if (await vis()) return;
  const edits = page.locator('button.tc-edit');
  const n = await edits.count();
  for (let i = 0; i < n; i++) {
    const e = edits.nth(i);
    if ((await e.getAttribute('aria-expanded')) !== 'true') { await e.click(); await page.waitForTimeout(300); }
    if (await vis()) return;
  }
  const raise = page.getByRole('button', { name: /Something to raise at the meeting/ });
  if (await raise.count()) { await raise.first().click(); await page.waitForTimeout(300); }
}
/** A button that may sit inside a part opened by its Edit (a verdict). */
async function press(page, opts) {
  const b = page.getByRole('button', opts);
  await reveal(page, b);
  await b.first().click();
}
const fieldBox = (page, label) => page.locator(`label:has-text("${label}") textarea, label:has-text("${label}") input`).first();
/** The part that holds the evidence doors — what happened on the day. */
const openEvidence = (page) => reveal(page, page.getByRole('button', { name: 'Camera', exact: true }));
async function typeInto(page, label, value) {
  const box = fieldBox(page, label);
  await reveal(page, box);
  await box.scrollIntoViewIfNeeded();
  await box.click();
  await box.fill(value);
  await box.press('Tab');           // the field writes on blur
  await page.waitForTimeout(250);
}
/** A finding or a note: the box under its own heading (its
 *  placeholder changes to "Another one?" once the list has something in it). */
async function addTo(page, section, value) {
  /* .tc-block is the record page's part; .tw-block the older page's box. */
  const inp = 'input:not([type=date]):not([type=file])';
  const box = page.locator(`section.tw-block:has(> .tw-block-h:has-text("${section}")) ${inp}, section.tc-block:has(> .tc-block-h:has-text("${section}")) ${inp}`).last();
  await reveal(page, box);
  await box.scrollIntoViewIfNeeded();
  await box.fill(value);
  await box.press('Enter');
  await page.waitForTimeout(400);
}
const addFinding = (page, v) => addTo(page, 'What we found on the day', v);
const addNote = (page, v) => addTo(page, 'For the meeting', v);
async function addLine(page, placeholder, value) {
  const box = page.getByPlaceholder(placeholder).first();
  await box.scrollIntoViewIfNeeded();
  await box.fill(value);
  await box.press('Enter');
  await page.waitForTimeout(400);
}
async function takePhoto(page, jpeg) {
  await openEvidence(page);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Camera', exact: true }).first().click()]);
  /* Waited for by what it does — the test gaining the photo — never a fixed
     pause: on a page still busy after a reload (scenario 9) the save took
     about a second, and an 800 ms sleep read the row before it, so "the phone
     holds the new photo" failed on a photo that was held a moment later. The
     same as attachPdf below. */
  const tid = page.url().match(/testing\/([^/?#]+)/)?.[1];
  const before = tid ? ((await testRow(page, tid))?.media?.length ?? 0) : 0;
  await fc.setFiles({ name: 'IMG_0412.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  if (tid) await waitFor(async () => ((await testRow(page, tid))?.media?.length ?? 0) > before, 8000);
  else await page.waitForTimeout(800);
}
async function attachPdf(page, name, bytes) {
  const tid = page.url().match(/testing\/([^/?#]+)/)?.[1];
  const before = tid ? ((await testRow(page, tid))?.docs?.length ?? 0) : 0;
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Attach a PDF' }).first().click()]);
  await fc.setFiles({ name, mimeType: 'application/pdf', buffer: bytes });
  if (tid) await waitFor(async () => ((await testRow(page, tid))?.docs?.length ?? 0) > before, 8000);
  else await page.waitForTimeout(800);
}
async function pickFromPhone(page, name, mimeType, buffer) {
  await openEvidence(page);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'On the phone' }).first().click()]);
  /* Playwright will not hand over more than 50 MB from memory: a real file. */
  const dir = mkdtempSync(join(tmpdir(), 'fl-sync-'));
  const path = join(dir, name);
  writeFileSync(path, buffer);
  await fc.setFiles(path);
  pickedDirs.push(dir);
}
/** Film through the app's own recorder: Video → shutter → wait → stop → Done. */
async function filmClip(page, seconds) {
  await closeSheets(page);
  // The page heading can precede the loaded test. Wait for the actual
  // evidence section rather than scanning all the Edit buttons on a loading page.
  const day = page.locator('.tc-block').filter({ has: page.locator('.tc-n').filter({ hasText: /^2$/ }) });
  const edit = day.locator('button.tc-edit').first();
  await edit.waitFor({ state: 'visible', timeout: 15_000 });
  if (await edit.getAttribute('aria-expanded') !== 'true') await edit.click();
  const video = day.getByRole('button', { name: 'Video', exact: true }).first();
  await video.waitFor({ state: 'visible', timeout: 15_000 });
  await video.click();
  const live = await waitFor(() => page.evaluate(() => {
    const v = document.querySelector('video.rec-preview');
    return !!v && v.readyState >= 2 && v.videoWidth > 0;
  }), 10_000);
  if (!live) throw new Error('the recorder never showed a live camera');
  await page.getByRole('button', { name: 'Start recording' }).click();
  await page.waitForTimeout(seconds * 1000);
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await waitFor(() => page.locator('.rec-tally').count(), 10_000);
  /* The recorder's own Done ("Done · 1 clip") — not a part's Edit/Done. */
  await page.getByRole('button', { name: /^Done · / }).click();
  await page.waitForTimeout(1200);   // saveVideoBlob + the patch
}
async function testRow(page, id) { return idbGet(page, 'tests', id); }

/* ---------- the laptop's eyes ---------- */
/** Every evidence thumbnail on screen, and whether its picture actually drew. */
async function thumbs(page) {
  return page.evaluate(() => [...document.querySelectorAll('.ev-thumb')].map(b => {
    const img = b.querySelector('img');
    return { img: !!img, w: img?.naturalWidth ?? 0, ok: !!img && img.complete && img.naturalWidth > 0, video: !!b.querySelector('.ev-play') };
  }));
}
/** Open a video thumbnail and see whether the clip plays. */
async function playVideo(page, nth = 0) {
  const vids = page.locator('.ev-thumb:has(.ev-play)');
  if (await vids.count() <= nth) return { found: false };
  await vids.nth(nth).click();
  const r = await waitFor(() => page.evaluate(() => {
    const v = document.querySelector('.ev-viewer video');
    const msg = document.querySelector('.ev-viewer .video-msg')?.textContent ?? null;
    if (!v) return msg && !/Loading/.test(msg) ? { found: true, msg } : null;
    return v.readyState >= 2 ? { found: true, readyState: v.readyState, duration: v.duration, w: v.videoWidth, h: v.videoHeight } : null;
  }), 10_000);
  const final = r ?? await page.evaluate(async () => {
    /* Still not playing: time a plain read of the same blob, to tell a slow
       IndexedDB from a screen that never asked again. */
    const t0 = performance.now();
    const keys = await (await (await import('/src/db/core.ts')).getDB()).getAllKeys('media');
    const readMs = Math.round(performance.now() - t0);
    const v = document.querySelector('.ev-viewer video');
    return { found: true, readyState: v?.readyState ?? -1, msg: document.querySelector('.ev-viewer .video-msg')?.textContent ?? null, readMs, mediaKeys: keys.length };
  });
  await page.locator('.ev-viewer .ev-close').click().catch(() => {});
  await page.waitForTimeout(200);
  return final;
}

/* ======================================================================= */
const phone = globalThis.__phone = await device('phone', { width: 390, height: 844 }, true);
const laptop = globalThis.__laptop = await device('laptop', { width: 1366, height: 768 }, false);
const jpeg = await makeJpeg();
const pdf = makePdf('Brillopak FAT report');
const ctx = {};          // ids the scenarios share

const run = async (n, title, fn) => {
  if (ONLY && !ONLY.has(n)) return;
  scn = n;
  say(`==== ${n} · ${title}`);
  try { await fn(); } catch (e) {
    check(false, `scenario ${n} ran to the end`, e.message.split('\n').slice(0, 14).join(' '));
    if (process.env.SYNC_SHOTS) for (const d of [phone, laptop]) await d.page.screenshot({ path: `${process.env.SYNC_SHOTS}/fail-${n}-${d.name}.png`, fullPage: true }).catch(() => {});
  }
};

/* ---- 1 ---------------------------------------------------------------- */
await run(1, 'the phone makes a whole stage-gate job; the laptop shows all of it', async () => {
  const p = phone.page;
  const pid = ctx.pid = await createJob(p, 'Line 7 new wrapper');
  await addMachine(p, 'Case packer', 'Brillopak');
  await p.getByRole('button', { name: /Add the \d+ stages/ }).click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: /Case packer — Positioned and levelled/ }).click();
  await p.getByRole('button', { name: 'Done today' }).click();
  await p.waitForTimeout(600);
  ctx.doneCell = await p.getByRole('button', { name: /Case packer — Positioned and levelled/ }).getAttribute('aria-label');
  ctx.stepId = (await idb(p, 'tests')).find(t => t.title === 'Positioned and levelled')?.id;

  /* An ordinary test, not a performance run: what is checked here is every
     field of a test syncing, and a run's product is entered per product row
     (lib/run) — its merging is sync-pass.test.ts's. */
  const tid = ctx.tid = await planTest(p, pid, 'Case packer FAT, an hour with product', 'Case packer');
  await typeInto(p, 'Passes if', '70 ppm held for 60 minutes, under 2% waste');
  await typeInto(p, 'What happened', '68 ppm average, two crash stops at the infeed');
  await press(p, { name: 'Didn’t pass' });
  await p.waitForTimeout(400);
  await addFinding(p, 'Film splice jams the infeed');
  await addNote(p, 'Ask Brillopak about the splice sensor');
  await takePhoto(p, jpeg);
  await filmClip(p, 3);
  await attachPdf(p, 'Brillopak FAT report.pdf', pdf);

  const t = await testRow(p, tid);
  check(t?.media?.length === 2 && t.media.some(m => m.kind === 'photo') && t.media.some(m => m.kind === 'video'),
    'the phone holds the photo and the clip on the test', JSON.stringify(t?.media?.map(m => `${m.kind}:${m.mime}`)));
  check(t?.docs?.length === 1, 'the phone holds the PDF on the test', t?.docs?.map(d => d.name).join(','));
  ctx.media = t?.media ?? []; ctx.docs = t?.docs ?? [];

  await p.getByRole('button', { name: 'Add a fix for this test' }).click();
  /* A fix is planned as its story (9 October): the problem, its concerns, then the fix. */
  await p.getByLabel('What’s the problem?').fill('Splice sensor misses the film join');
  await p.getByLabel(/Concerns and consequences/).fill('Every missed splice crashes the infeed');
  await p.getByLabel('What’s the fix?').fill('Replace the splice sensor');
  await p.getByRole('button', { name: 'Case packer', exact: true }).click();
  await p.getByRole('button', { name: 'Plan it' }).click();
  ctx.fixId = await recordJustPlanned(p);

  await go(p, `/project/${pid}/materials`);
  await p.getByPlaceholder('TESC03163A Finest Red 2kg').fill('Finest Red 2kg film');
  await p.getByPlaceholder('10 reels').fill('10 reels');
  await p.getByRole('button', { name: 'Add it' }).click();
  await p.waitForTimeout(500);
  /* A program added under its machine on Programs (a line on its programs
     stage), then given what it runs on its row — which makes its program
     record: both tables travel (16 October, docs/STAGEGATE-UX.md). */
  await go(p, `/project/${pid}/programs`);
  /* Programs opens on Needs you (C5); adding a program is under All */
  await p.locator('.pp-chip', { hasText: /^All/ }).first().click().catch(() => {});
  await p.getByRole('button', { name: /^\+ Add a program to the Case packer/ }).click();
  await p.getByLabel('Add a program to Case packer').fill('P-104 perforation');
  await p.getByRole('button', { name: 'Add', exact: true }).click();
  await p.waitForTimeout(600);
  await p.locator('.pgr', { hasText: 'P-104 perforation' }).locator('.pgr-main').click();
  await p.getByLabel(/^(A|Another) product it runs$/).fill('Perforated film 2kg');
  await p.locator('.pgr-form').getByRole('button', { name: 'Save', exact: true }).click();
  await p.waitForTimeout(500);

  /* The phone's own sync: nobody presses anything. */
  const ps = await settle(phone, { timeout: 45_000 });
  check(ps.state === 'idle' && !ps.pendingUp && !ps.refused?.length, 'the phone pushes everything by itself', `state=${ps.state} pendingUp=${ps.pendingUp} refused=${JSON.stringify(ps.refused)}`);
  const keys = [...ctx.media.flatMap(m => [m.blobKey, m.thumbKey]), ...ctx.docs.map(d => d.blobKey)].filter(Boolean);
  check(keys.every(k => cloud.objects.has(`media/${k}`)), 'every file is in cloud storage', `${keys.filter(k => cloud.objects.has(`media/${k}`)).length}/${keys.length}`);
  check(cloud.uploadsRefused.policy === 0, 'no upload was refused for arriving before its row', `policy refusals: ${cloud.uploadsRefused.policy}`);

  /* ---- the laptop ---- */
  const l = laptop.page;
  await syncViaUI(laptop);
  await settle(laptop, { timeout: 60_000 });
  await go(l, '/room');   /* the board of lines and their projects — home is the Story since S5 */
  check(await seen(l, 'Line 7 new wrapper'), 'the laptop’s Home shows the job');
  await go(l, `/project/${pid}/install`);
  const cell = await l.getByRole('button', { name: /Case packer — Positioned and levelled/ }).getAttribute('aria-label').catch(() => null);
  check(cell === ctx.doneCell && (await testRow(l, ctx.stepId))?.outcome === 'passed', 'the laptop shows the step ticked done, as the phone does', `${cell} / phone: ${ctx.doneCell}`);
  check(await l.getByRole('button', { name: /Case packer — Dry run/ }).count() === 1, 'the laptop shows the machine’s stages');
  await go(l, `/project/${pid}/testing/${tid}`);
  const page = await text(l);
  check(await fieldValue(l, 'Passes if') === '70 ppm held for 60 minutes, under 2% waste', 'the laptop shows the passes-if');
  check(await fieldValue(l, 'What happened') === '68 ppm average, two crash stops at the infeed', 'the laptop shows the result');
  check(/Didn’t pass/.test(page) && (await testRow(l, tid))?.outcome === 'failed', 'the laptop shows the verdict', (await testRow(l, tid))?.outcome);
  check(page.includes('Film splice jams the infeed'), 'the laptop shows the finding');
  check(page.includes('Ask Brillopak about the splice sensor'), 'the laptop shows the note');
  check(page.includes('Replace the splice sensor'), 'the laptop shows the fix under the test');
  const told = (await idb(l, 'test_items')).find(i => i.becameTestId === ctx.fixId);
  check(told?.what === 'Splice sensor misses the film join' && told?.impact === 'Every missed splice crashes the infeed',
    'the laptop holds the fix’s problem and its concerns', JSON.stringify(told && { what: told.what, impact: told.impact }));
  check(page.includes('Brillopak FAT report'), 'the laptop shows the PDF by name');
  await openEvidence(l);
  const evidence = await text(l);
  check(/1 photo · 1 clip/.test(evidence), 'the laptop counts 1 photo · 1 clip', evidence.match(/EVIDENCE.{0,30}/i)?.[0]);
  const th = await thumbs(l);
  check(th.some(x => !x.video && x.ok), 'the photo draws on the laptop (naturalWidth > 0)', JSON.stringify(th));
  const v = await playVideo(l);
  check(v.readyState >= 2 && v.duration > 0, 'the clip plays on the laptop (readyState ≥ 2, duration > 0)', JSON.stringify(v));
  const pdfHere = await blobInfo(l, ctx.docs[0]?.blobKey);
  check(pdfHere?.head?.startsWith('255044462d') && pdfHere.size === pdf.length, 'the PDF’s bytes are on the laptop, whole', JSON.stringify(pdfHere));
  await go(l, `/project/${pid}/materials`);
  check(await seen(l, 'Finest Red 2kg film'), 'the laptop shows the material',
    `phone ${(await idb(p, 'materials')).length} · cloud ${cloud.rows('materials').length} · laptop ${(await idb(l, 'materials')).length}`);
  await go(l, `/project/${pid}/programs`);
  check(await seen(l, 'P-104 perforation') && (await idb(l, 'programs')).some(x => x.what === 'P-104 perforation' && x.runs === 'Perforated film 2kg'), 'the laptop shows the program, and holds its record',
    `phone ${(await idb(p, 'programs')).length} · cloud ${cloud.rows('programs').length} · laptop ${(await idb(l, 'programs')).length}`);
  await go(l, `/project/${pid}/notes`);
  check(await seen(l, 'Ask Brillopak about the splice sensor'), 'the laptop’s Notes show the note');
});

/* ---- 2 ---------------------------------------------------------------- */
await run(2, 'the laptop edits; the phone sees it', async () => {
  const l = laptop.page, p = phone.page;
  const { pid, tid, fixId } = ctx;
  await go(l, `/project/${pid}/testing/${tid}`);
  await typeInto(l, 'What happened', '71 ppm after the splice sensor was moved');
  await press(l, { name: 'Passed', exact: true });
  await l.waitForTimeout(300);
  /* Delete the finding: open it, then its own delete. */
  const finding = l.getByRole('button', { name: 'Film splice jams the infeed' });
  await reveal(l, finding);
  await finding.click();
  await l.waitForTimeout(300);
  const del = l.getByRole('button', { name: /^(Delete|Remove)/ }).first();
  await del.click();
  await l.waitForTimeout(300);
  const confirm = l.getByRole('button', { name: /^(Delete|Remove|Yes)/ });
  if (await confirm.count()) await confirm.first().click().catch(() => {});
  await l.waitForTimeout(400);
  await go(l, `/project/${pid}/testing/${fixId}`);
  await press(l, { name: 'Fixed', exact: true });
  await l.waitForTimeout(300);
  const items = (await idb(l, 'test_items')).filter(i => i.what === 'Film splice jams the infeed');
  check(items.length === 0, 'the laptop deleted the finding', `${items.length} left`);

  const ls = await settle(laptop, { timeout: 30_000 });
  check(ls.state === 'idle' && !ls.refused?.length, 'the laptop pushes by itself', ls.state);
  await syncViaUI(phone);
  await go(p, `/project/${pid}/testing/${tid}`);
  check(await fieldValue(p, 'What happened') === '71 ppm after the splice sensor was moved', 'the phone shows the laptop’s new result');
  check((await testRow(p, tid))?.outcome === 'passed', 'the phone shows the laptop’s verdict');
  check(!(await text(p)).includes('Film splice jams the infeed'), 'the finding is gone from the phone');
  check((await testRow(p, fixId))?.outcome === 'passed', 'the phone shows the fix ticked done');
  check(cloud.rows('test_items').find(r => r.what === 'Film splice jams the infeed')?.deleted_at != null, 'the cloud holds the delete');
});

/* ---- 3 ---------------------------------------------------------------- */
await run(3, 'the phone offline: films and edits, comes back; nothing lost, nothing doubled', async () => {
  const p = phone.page;
  const { pid, tid } = ctx;
  await go(p, `/project/${pid}/testing/${tid}`);
  const before = { media: (await testRow(p, tid)).media.length, objects: cloud.objects.size };
  await phone.ctx.setOffline(true);
  await typeInto(p, 'Product we ran', 'Finest Red 2kg, reel 3');
  await addFinding(p, 'Seal bar runs hot on reel 3');
  await filmClip(p, 3);
  /* Its own sync tries, and fails — supabase-js retries a read three times
     (1 s, 2 s, 4 s) before it gives up, so a pass offline takes ~7 s. */
  const off = await waitFor(async () => { const x = await status(p); return x.state !== 'syncing' && x.unsent > 0 ? x : null; }, 25_000) ?? await status(p);
  const t = await testRow(p, tid);
  check(t.media.length === before.media + 1, 'the clip is saved on the phone while offline', `${t.media.length}`);
  check(!cloud.rows('test_items').some(r => r.what === 'Seal bar runs hot on reel 3'), 'nothing reached the cloud while offline');
  check(off.state === 'error' && off.unsent > 0, 'offline, the phone says its work is waiting (not “signed out”, not “backed up”)',
    JSON.stringify({ state: off.state, error: off.error, unsent: off.unsent, pendingUp: off.pendingUp }));
  await openSyncSettings(p);
  await p.waitForTimeout(400);
  const menu = await text(p);
  check(!/Everything on this device is backed up/.test(menu), 'the account menu does not claim it is backed up', menu.match(/(Everything[^.]*|Backup paused[^.]*|\d+ change[^.]*)/)?.[0]);
  /* Sign out with no signal and unsent work: it must refuse, not wipe. */
  const dialogs = [];
  const onDialog = d => { dialogs.push(`${d.type()}: ${d.message()}`); void d.accept(); };
  p.on('dialog', onDialog);
  await p.getByText('Sign out', { exact: true }).first().click();
  /* Its last pass runs first — ~7 s with no signal — then the answer. */
  await waitFor(() => dialogs.length >= 2, 30_000, 250);
  p.off('dialog', onDialog);
  const still = await idb(p, 'test_items').catch(() => []);
  check(dialogs.length === 2 && /^alert/.test(dialogs[1]) && still.some(i => i.what === 'Seal bar runs hot on reel 3'),
    'signing out offline is refused, and the unsent work stays on the phone', dialogs.join(' | ').slice(0, 220));
  await p.keyboard.press('Escape').catch(() => {});
  if (!still.length) throw new Error('the phone’s database was wiped by signing out offline — nothing after this can run');

  const backAt = Date.now();
  await phone.ctx.setOffline(false);
  /* Coming back online: the app's own 'online' kick, nothing pressed. */
  const arrived = await waitFor(() => cloud.rows('test_items').some(r => r.what === 'Seal bar runs hot on reel 3')
    && cloud.objects.has(`media/${t.media.at(-1).blobKey}`), 40_000);
  check(arrived, 'back online, the edit and the clip reach the cloud by themselves', `${((Date.now() - backAt) / 1000).toFixed(1)} s`);
  await settle(phone);
  await syncViaUI(laptop);
  await settle(laptop);
  const l = laptop.page;
  await go(l, `/project/${pid}/testing/${tid}`);
  check(await fieldValue(l, 'Product we ran') === 'Finest Red 2kg, reel 3', 'the laptop shows the offline edit');
  const seals = (await idb(l, 'test_items')).filter(i => i.what === 'Seal bar runs hot on reel 3' && !i.deletedAt);
  check(seals.length === 1, 'the offline finding is on the laptop once', `${seals.length}`);
  check(cloud.rows('test_items').filter(r => r.what === 'Seal bar runs hot on reel 3').length === 1, 'and in the cloud once');
  const lt = await testRow(l, tid);
  check(lt.media.length === t.media.length && new Set(lt.media.map(m => m.id)).size === lt.media.length, 'the laptop has every clip, none twice', `${lt.media.length}`);
  /* The counts are on the evidence doors — open them, as scenario 1 does
     (finding "Product we ran" no longer opens the day's part on a run, so
     they are not already showing). */
  await openEvidence(l);
  check(/1 photo · 2 clips/.test(await text(l)), 'the laptop counts 1 photo · 2 clips');
  const v = await playVideo(l, 1);
  check(v.readyState >= 2, 'the offline clip plays on the laptop', JSON.stringify(v));
});

/* ---- 4 ---------------------------------------------------------------- */
await run(4, 'both edit one test while the laptop is offline', async () => {
  const p = phone.page, l = laptop.page;
  const { pid, tid } = ctx;
  await go(l, `/project/${pid}/testing/${tid}`);
  await go(p, `/project/${pid}/testing/${tid}`);
  await laptop.ctx.setOffline(true);
  /* The phone writes first and gets it into the cloud… */
  await typeInto(p, 'What happened', 'PHONE: 72 ppm, clean run');
  await settle(phone);
  check(cloud.rows('tests').find(r => r.id === tid)?.result === 'PHONE: 72 ppm, clean run', 'the phone’s edit is in the cloud');
  /* …then the laptop, offline, edits a DIFFERENT field of the same test, later. */
  await l.waitForTimeout(50);
  await typeInto(l, 'Done with', 'LAPTOP: Brillopak fitter');
  await l.waitForTimeout(1500);
  await laptop.ctx.setOffline(false);
  await settle(laptop);
  await syncViaUI(laptop);
  await syncViaUI(phone);
  const cl = cloud.rows('tests').find(r => r.id === tid);
  const lt = await testRow(l, tid), pt = await testRow(p, tid);
  check(lt.withWhom === pt.withWhom && lt.result === pt.result && cl.result === lt.result, 'both devices and the cloud agree',
    JSON.stringify({ laptop: [lt.result, lt.withWhom], phone: [pt.result, pt.withWhom], cloud: [cl.result, cl.with_whom] }));
  check(cl.with_whom === 'LAPTOP: Brillopak fitter', 'the later edit (laptop’s field) is kept');
  check(cl.result === 'PHONE: 72 ppm, clean run', 'the phone’s edit to a different field is not lost', cl.result);

  /* The SAME field on both sides: the later clock wins, the loser is told. */
  await laptop.ctx.setOffline(true);
  await typeInto(p, 'What happened', 'PHONE again: 73 ppm');
  await settle(phone);
  await typeInto(l, 'What happened', 'LAPTOP: 74 ppm, later');
  await laptop.ctx.setOffline(false);
  await settle(laptop);
  await syncViaUI(phone);
  const c2 = cloud.rows('tests').find(r => r.id === tid);
  check(c2.result === 'LAPTOP: 74 ppm, later' && (await testRow(p, tid)).result === c2.result, 'same field: the later edit wins everywhere', c2.result);
  const ps = await status(p), ls2 = await status(l);
  note(`same field: who was told — phone ${JSON.stringify(ps.overwritten?.map(o => o.title) ?? [])}, laptop ${JSON.stringify(ls2.overwritten?.map(o => o.title) ?? [])}`);

  /* The same field, and this time the OFFLINE side is the older edit: the
     cloud's newer copy wins, and the device whose edit lost says so by name. */
  /* The order is made, not assumed: each edit written before the next is
     typed, and the phone's in the cloud before the laptop is back. Under the
     gate's load a write can outlast typeInto's pause, and then this was not
     the scenario it names (the phone's edit not sent yet when the laptop
     pulled, or the laptop's stamped after the phone's) — the later clock
     won, as it should, and the check failed. */
  const P75 = 'PHONE: 75 ppm, the later edit';
  await laptop.ctx.setOffline(true);
  await typeInto(l, 'What happened', 'LAPTOP offline, earlier');
  let lw = await waitFor(async () => { const r = await testRow(l, tid); return r?.result === 'LAPTOP offline, earlier' && r; }, 10_000);
  /* the laptop's row at rest — no later write of its own still to land */
  await waitFor(async () => { const a = (await testRow(l, tid))?.updatedAt; await l.waitForTimeout(900); return (await testRow(l, tid))?.updatedAt === a; }, 10_000);
  lw = await testRow(l, tid);
  await typeInto(p, 'What happened', P75);
  const pw = await waitFor(async () => { const r = await testRow(p, tid); return r?.result === P75 && r; }, 10_000);
  await settle(phone);
  const p75Up = await waitFor(() => cloud.rows('tests').find(r => r.id === tid)?.result === P75, 15_000);
  const lw2 = await testRow(l, tid);
  note(`before the laptop is back: laptop's edit at ${lw2?.updatedAt}, phone's at ${pw?.updatedAt}, the phone's in the cloud: ${!!p75Up}`);
  await laptop.ctx.setOffline(false);
  await settle(laptop);
  const c3 = cloud.rows('tests').find(r => r.id === tid);
  const ls3 = await status(l);
  if (c3?.result !== P75) for (const d of [phone, laptop]) {
    const lines = await d.page.evaluate(async id => (await import('/src/cloud/sync.ts')).syncTrace().filter(l => l.includes(id.slice(0, 8)) || /pass /.test(l)), tid).catch(() => []);
    note(`${d.name}’s engine on this test: ${lines.slice(-40).join(' ⏎ ')}`);
  }
  check(c3.result === P75 && (await testRow(l, tid)).result === c3.result, 'same field, offline edit older: the newer cloud copy wins on both',
    `${c3.result} · laptop's edit at ${lw?.updatedAt}, phone's at ${pw?.updatedAt}`);
  check((ls3.overwritten ?? []).some(o => o.id === tid), 'and the laptop names the edit of its that was replaced', JSON.stringify(ls3.overwritten?.map(o => o.title)));

  /* The phone films a clip while the laptop, offline, adds a photo to the
     SAME test: two edits to one list. Both must survive, everywhere. */
  await laptop.ctx.setOffline(true);
  await takePhoto(l, jpeg);
  await filmClip(p, 2);
  await settle(phone);
  const clipId = (await testRow(p, tid)).media.at(-1).id;
  const photoId = (await testRow(l, tid)).media.at(-1).id;
  await laptop.ctx.setOffline(false);
  await settle(laptop);
  await syncViaUI(phone);
  const ids = r => (r.media ?? []).map(m => m.id);
  const cm = ids(cloud.rows('tests').find(r => r.id === tid)), pm = ids(await testRow(p, tid)), lm = ids(await testRow(l, tid));
  check([cm, pm, lm].every(x => x.includes(clipId) && x.includes(photoId)) && pm.length === lm.length && cm.length === pm.length,
    'a clip filmed on the phone and a photo added offline on the laptop both survive, on both', `cloud ${cm.length} · phone ${pm.length} · laptop ${lm.length}`);
});

/* ---- 5 ---------------------------------------------------------------- */
await run(5, 'a 20-second film, with the first uploads dying mid-way', async () => {
  const p = phone.page;
  const { pid, tid } = ctx;
  await go(p, `/project/${pid}/testing/${tid}`);
  cloud.failUploads = 2;
  const startAttempts = cloud.uploadAttempts;
  await filmClip(p, 20);
  const t = await testRow(p, tid);
  const clip = t.media.at(-1);
  const local = await blobInfo(p, clip.blobKey);
  check(local && local.size > 1_000_000, 'a 20 s clip of realistic size is on the phone', `${((local?.size ?? 0) / 1e6).toFixed(2)} MB ${local?.type}`);
  ctx.bigClip = { key: clip.blobKey, size: local?.size };
  const failedAt = Date.now();
  await waitFor(() => cloud.uploadsRefused.dropped >= 2, 30_000);
  check(cloud.uploadsRefused.dropped >= 2, 'the first uploads died mid-way', `dropped=${cloud.uploadsRefused.dropped}`);
  /* The fake cloud counts a drop when the request ARRIVES; the phone's count
     is set when its pass ends, after the upload's error has come back. Three
     attempts in all (two drops, then the one that lands) means the two drops
     can be ONE upload as the app saw it, the browser re-sending a request
     whose connection was cut. Read at once, under load, it raced that pass
     and read the count from before the film. So ask once no pass is running. */
  await waitFor(async () => (await status(p)).state !== 'syncing', 15_000);
  const s1 = await status(p);
  check(s1.pendingUp > 0 || cloud.objects.has(`media/${clip.blobKey}`), 'the phone counts the file as still to go up', `pendingUp=${s1.pendingUp}`);
  const up = await waitFor(() => cloud.objects.has(`media/${clip.blobKey}`), 75_000, 500);
  check(up, 'the film reaches the cloud on a later pass by itself', `${((Date.now() - failedAt) / 1000).toFixed(1)} s after the failure, ${cloud.uploadAttempts - startAttempts} upload attempts`);
  check(cloud.objects.get(`media/${clip.blobKey}`)?.bytes.length === local?.size, 'whole, byte for byte in size', `${cloud.objects.get(`media/${clip.blobKey}`)?.bytes.length} vs ${local?.size}`);
  const s2 = await settle(phone);
  check(!s2.pendingUp, 'the phone then says nothing is waiting', `pendingUp=${s2.pendingUp}`);
  /* The laptop is ALREADY looking at the test when the record arrives, and
     the film takes a while to come down: does the open screen pick it up,
     or does it say "not on this device" until somebody navigates away? */
  const l = laptop.page;
  await go(l, `/project/${pid}/testing/${tid}`);
  await openEvidence(l);
  cloud.downloadDelayMs = 4000;
  await syncViaUI(laptop);
  const n = await waitFor(async () => { const c = await l.locator('.ev-thumb:has(.ev-play)').count(); return c >= 3 ? c : 0; }, 15_000);
  await l.locator('.ev-thumb:has(.ev-play)').nth(n - 1).click();
  await l.waitForTimeout(500);
  const early = await l.evaluate(() => document.querySelector('.ev-viewer')?.textContent ?? '');
  await waitFor(async () => (await blobInfo(l, clip.blobKey))?.size === local?.size, 60_000, 300);
  cloud.downloadDelayMs = 0;
  const lb = await blobInfo(l, clip.blobKey);
  check(lb?.size === local?.size, 'the laptop has the whole film', `${lb?.size}`);
  const late = await waitFor(() => l.evaluate(() => {
    const v = document.querySelector('.ev-viewer video');
    return v && v.readyState >= 2 ? { readyState: v.readyState, duration: v.duration } : null;
  }), 8000);
  check(!!late, 'a viewer already open when the film lands starts playing by itself, no navigation',
    late ? JSON.stringify(late) : `still: ${(await l.evaluate(() => document.querySelector('.ev-viewer')?.textContent ?? '')).slice(0, 80)} (at open: ${early.slice(0, 60)})`);
  await l.locator('.ev-viewer .ev-close').click().catch(() => {});
  await settle(laptop, { timeout: 60_000 });
  await go(l, `/project/${pid}/testing/${tid}`);
  const v = await playVideo(l, n - 1);
  check(v.readyState >= 2, 'and it plays there after opening the test afresh', JSON.stringify(v));
});

/* ---- 6 ---------------------------------------------------------------- */
await run(6, 'one row the cloud refuses holds up nothing else', async () => {
  const p = phone.page;
  const { pid, tid } = ctx;
  cloud.refuseRow = (t, r) => t === 'test_items' && r.what === 'REFUSE ME';
  await go(p, `/project/${pid}/testing/${tid}`);
  await addFinding(p, 'REFUSE ME');
  await addFinding(p, 'Guard switch loose');
  await typeInto(p, 'Product we ran', 'Finest Red 2kg, reel 4');
  await go(p, `/project/${pid}/materials`);
  if (!(await p.getByPlaceholder('TESC03163A Finest Red 2kg').count())) await p.getByRole('button', { name: /Add what you need/ }).click();
  await p.getByPlaceholder('TESC03163A Finest Red 2kg').fill('Spare splice tape');
  await p.getByRole('button', { name: 'Add it' }).click();
  await p.waitForTimeout(300);
  const s = await waitFor(async () => { const x = await status(p); return x.refused?.length ? x : null; }, 20_000);
  await p.waitForTimeout(1500);
  check(cloud.rows('test_items').some(r => r.what === 'Guard switch loose'), 'a finding written after the refused one still reaches the cloud');
  check(cloud.rows('tests').find(r => r.id === tid)?.product === 'Finest Red 2kg, reel 4', 'other kinds (the test) still reach the cloud');
  check(cloud.rows('materials').some(r => r.what === 'Spare splice tape'), 'kinds after it (materials) still reach the cloud');
  check(!cloud.rows('test_items').some(r => r.what === 'REFUSE ME'), 'the refused row is not in the cloud');
  const st = await status(p);
  check(st.refused?.length === 1 && st.refused[0].kind === 'test_items' && st.refused[0].rows === 1,
    'the phone counts exactly one refused row, of the right kind', JSON.stringify(st.refused));
  await go(p, '/');
  const home = await text(p);
  check(/1 row the cloud refused — findings and fixes/.test(home), 'Home says so in words', home.match(/\d+ rows? the cloud refused[^.]*/)?.[0] ?? '(nothing said)');
  check(!/Everything is backed up/.test(home), 'and does not also claim everything is backed up');
  cloud.refuseRow = null;
  void s;
  /* Lifted: the refused row goes on the next pass, and the warning clears. */
  await syncViaUI(phone);
  const st2 = await status(p);
  check(cloud.rows('test_items').some(r => r.what === 'REFUSE ME') && !st2.refused?.length, 'once the rule allows it, it goes and the warning clears', JSON.stringify(st2.refused));
});

/* ---- 7 ---------------------------------------------------------------- */
await run(7, 'how long a phone change takes to show on the laptop, untouched', async () => {
  const p = phone.page, l = laptop.page;
  const { pid, tid } = ctx;
  await go(l, `/project/${pid}/testing/${tid}`);
  await go(p, `/project/${pid}/testing/${tid}`);
  await settle(laptop); await settle(phone);
  const timeIt = async (label, value) => {
    const at = Date.now();
    await typeInto(p, 'Product we ran', value);
    const seen = await waitFor(async () => (await fieldValue(l, 'Product we ran')) === value, 45_000, 100);
    const ms = Date.now() - at;
    return { label, seen: !!seen, ms };
  };
  cloud.realtime = false;
  const a = await timeIt('no realtime (interval fallback)', 'interval run');
  check(a.seen, 'without realtime the laptop shows it by itself (30 s interval)', `${(a.ms / 1000).toFixed(1)} s`);
  /* Realtime on: both devices must reconnect to the socket. Reload so the
     client's back-off is not what is being measured. */
  cloud.realtime = true;
  await l.reload(); await p.reload();
  await l.waitForTimeout(3000); await p.waitForTimeout(3000);
  await go(l, `/project/${pid}/testing/${tid}`);
  await go(p, `/project/${pid}/testing/${tid}`);
  await settle(laptop); await settle(phone);
  const b = await timeIt('realtime', 'realtime run');
  check(b.seen && b.ms < 6000, 'with realtime the laptop shows it within seconds, no reload', `${(b.ms / 1000).toFixed(1)} s`);
  ctx.timings = [a, b];
  cloud.realtime = false;
});

/* ---- 8 ---------------------------------------------------------------- */
await run(8, 'a file over the 50 MB limit', async () => {
  const p = phone.page;
  const { pid, tid } = ctx;
  await go(p, `/project/${pid}/testing/${tid}`);
  /* A real clip, padded past the limit — what a camera app's 1080p minute is.
     Rowland, 6 October: "4 files too large for the cloud (55 MB, 91 MB,
     100 MB, 345 MB)". A film the phone can play is now re-made under the
     limit on the way in (lib/transcode fitVideo), and reaches the cloud. */
  const real = await p.evaluate(async key => {
    const b = await (await (await import('/src/db/core.ts')).getDB()).get('media', key);
    return Array.from(new Uint8Array(await b.arrayBuffer()));
  }, ctx.media.find(m => m.kind === 'video').blobKey);
  const padded = Buffer.alloc(52 * 1024 * 1024);
  Buffer.from(real).copy(padded);
  const before0 = (await testRow(p, tid)).media.length;
  await pickFromPhone(p, 'VID_20261004_0900.webm', 'video/webm', padded);
  const t0 = await waitFor(async () => { const r = await testRow(p, tid); return r.media.length > before0 ? r : null; }, 60_000);
  check(!!t0, 'a film over the limit that this phone can play is kept');
  const fitKey = t0?.media.at(-1).blobKey;
  const fitSize = await p.evaluate(async key => (await (await (await import('/src/db/core.ts')).getDB()).get('media', key))?.size ?? 0, fitKey);
  check(fitSize > 1024 && fitSize < 50 * 1024 * 1024, 'and made small enough for the cloud on the way in', `${Math.round(fitSize / 1024)} kB`);
  await settle(phone, { timeout: 20_000 });
  await syncViaUI(phone);
  const up = [...cloud.objects].find(([id]) => id.endsWith(`/${fitKey}`));
  check(!!up && up[1].bytes.length === fitSize, 'and it reaches the cloud, whole', up ? `${up[1].bytes.length} bytes, ${up[1].type}` : '(not in the cloud)');

  /* What cannot be re-made — bytes no player reads — is kept as it is, said
     at once, and never sent again silently. */
  const big = Buffer.alloc(52 * 1024 * 1024, 7);
  const beforeCount = (await testRow(p, tid)).media.length;
  await pickFromPhone(p, 'VID_20261004_0915.webm', 'video/webm', big);
  const said = await waitFor(async () => (await text(p)).match(/(over|larger|too (big|large))[^.]{0,120}/i)?.[0], 15_000);
  check(!!said, 'the phone says at once that the file is too big for the cloud', said ?? '(nothing said)');
  const t = await waitFor(async () => { const r = await testRow(p, tid); return r.media.length > beforeCount ? r : null; }, 15_000);
  check(!!t, 'the file is kept on the phone all the same');
  const key = t?.media.at(-1).blobKey;
  await p.waitForTimeout(4000);
  await syncViaUI(phone);
  const tries = cloud.log.filter(e => e.path.endsWith(`/${key}`) && e.method === 'POST').length;
  await syncViaUI(phone);
  const tries2 = cloud.log.filter(e => e.path.endsWith(`/${key}`) && e.method === 'POST').length;
  check(tries <= 1 && tries2 === tries, 'it is not sent again on every pass', `${tries} then ${tries2} attempts, 413s=${cloud.uploadsRefused.tooLarge}`);
  const st = await status(p);
  check(!st.pendingUp && (st.tooBig?.length ?? 0) === 1, 'the status names it as too big, not as “still to back up”', JSON.stringify({ pendingUp: st.pendingUp, tooBig: st.tooBig }));
  await go(p, '/');
  const home = await text(p);
  check(/too (big|large)/i.test(home), 'Home says it in words', home.match(/[^.]*too (big|large)[^.]*/i)?.[0] ?? '(nothing)');
  check(cloud.rows('tests').find(r => r.id === tid)?.media?.some(m => m.blobKey === key), 'the record itself still synced');

  /* A film over the limit saved before this phone could make one fit — the
     four Rowland's Backup named — is made to fit from Backup and sent. Put
     under the refused file's own name: same record, a playable film. */
  await p.evaluate(async ([from, to]) => {
    const db = await (await import('/src/db/core.ts')).getDB();
    const clip = await db.get('media', from);
    await (await import('/src/db/blobs.ts')).putBlob(to, new Blob([clip, new Uint8Array(52 * 1024 * 1024)], { type: clip.type }));
  }, [ctx.media.find(m => m.kind === 'video').blobKey, key]);
  await openSyncSettings(p);
  await p.getByRole('button', { name: /^Make (it|them) fit$/ }).first().click();
  const fitSaid = await waitFor(async () => (await text(p)).match(/\d+ made small enough and sent[^.]*\./)?.[0], 60_000);
  check(!!fitSaid, 'Backup’s “Make them fit” re-makes a refused film and says so', fitSaid ?? (await text(p)).match(/Making[^.]*|not:[^.]*/)?.[0] ?? '(nothing said)');
  const fitUp = await waitFor(() => { const o = cloud.objects.get(`media/${key}`); return o && o.bytes.length < 50 * 1024 * 1024 ? o : null; }, 30_000);
  check(!!fitUp, 'and the film reaches the cloud under the limit', fitUp ? `${fitUp.bytes.length} bytes` : '(not in the cloud)');
  const stFit = await status(p);
  check(!stFit.tooBig?.some(x => x.key === key), 'and Backup no longer names it too big', JSON.stringify(stFit.tooBig ?? []));
  await p.keyboard.press('Escape');

  /* The server's limit lower than the app believes: the 413 itself must be
     read as final, not as a blip to retry. 1 kB, so ANY clip is over it — it
     was 200 kB, and a three-second clip recorded on a busy machine came out
     smaller than that, went up, and the scenario failed with no 413 at all. */
  const previousLimit = cloud.maxObjectBytes;
  let small;
  try {
    cloud.maxObjectBytes = 1_000;
    await go(p, `/project/${pid}/testing/${tid}`);
    await filmClip(p, 3);
    small = (await testRow(p, tid)).media.at(-1);
    await waitFor(() => cloud.uploadsRefused.tooLarge >= 1, 20_000);
    await settle(phone, { timeout: 20_000 });
    const a1 = cloud.log.filter(e => e.path.endsWith(`/${small.blobKey}`) && e.method === 'POST').length;
    await syncViaUI(phone); await syncViaUI(phone);
    const a2 = cloud.log.filter(e => e.path.endsWith(`/${small.blobKey}`) && e.method === 'POST').length;
    const st2 = await status(p);
    const sent = cloud.log.find(e => e.path.endsWith(`/${small.blobKey}`) && e.method === 'POST');
    check(cloud.uploadsRefused.tooLarge >= 1 && a1 === 1 && a2 === 1, 'a 413 from the server is final: one attempt, not one a pass', `413s=${cloud.uploadsRefused.tooLarge}, attempts ${a1} then ${a2}, result ${sent?.result} ${sent?.bytes ?? ''}`);
    check(st2.tooBig?.some(x => x.key === small.blobKey) && !st2.pendingUp, 'and it is named too big, not “still to back up”', JSON.stringify({ tooBig: st2.tooBig?.length, pendingUp: st2.pendingUp }));
  } finally {
    // A recorder or navigation failure must not turn the following photo
    // and film tests into further 1 kB refusal tests.
    cloud.maxObjectBytes = previousLimit;
  }
  /* Before Repair (which re-sends everything on purpose): no file has gone up
     twice — not from two passes racing, not from the laptop sending back a
     film it had only downloaded. */
  const okUps = {};
  for (const e of cloud.log) if (e.path.startsWith('/storage/v1/object/') && e.method === 'POST' && e.result === 'ok') okUps[e.path] = (okUps[e.path] ?? 0) + 1;
  const twice = Object.entries(okUps).filter(([, n]) => n > 1);
  scn = 0;
  check(twice.length === 0, 'across every scenario, no file was uploaded twice', twice.map(([k, n]) => `${k.split('/').pop()}×${n}`).join(', '));
  const upBy = who => new Set(cloud.log.filter(e => e.path.startsWith('/storage/v1/object/') && e.method === 'POST' && e.from === who).map(e => e.path));
  const phoneUps = upBy('phone'), both = [...upBy('laptop')].filter(k => phoneUps.has(k));
  check(both.length === 0, 'the laptop never sent back up a file the phone took (it only downloaded them)', both.map(k => k.split('/').pop()).join(', '));
  scn = 8;
  /* The limit raised, Repair sync: it goes. */
  await openSyncSettings(p);
  await p.getByText('Repair sync', { exact: true }).first().click();
  const went = await waitFor(() => cloud.objects.has(`media/${small.blobKey}`), 30_000);
  check(went, 'after the limit is raised, Repair sync sends it');
  await p.keyboard.press('Escape').catch(() => {});
});

/* ---- 9 ---------------------------------------------------------------- */
await run(9, 'a photo whose file lands well after its record', async () => {
  /* Rowland, 7 October: "took snags on the phone, video and pictures; on the
     laptop it says will download on next sync — we want as close to
     immediate as possible." The record is on the laptop in a second; the file
     behind it is still leaving the phone. */
  const p = phone.page, l = laptop.page;
  const { pid, tid } = ctx;
  cloud.realtime = true;
  await l.reload(); await p.reload();
  await l.waitForTimeout(3000); await p.waitForTimeout(3000);
  await go(l, `/project/${pid}/testing/${tid}`);
  await go(p, `/project/${pid}/testing/${tid}`);
  await settle(laptop); await settle(phone);
  const before = new Set(((await testRow(p, tid))?.media ?? []).map(m => m.blobKey));
  cloud.uploadDelayMs = 9000;
  await takePhoto(p, jpeg);
  const shot = ((await testRow(p, tid))?.media ?? []).find(m => !before.has(m.blobKey));
  check(!!shot, 'the phone holds the new photo');
  if (!shot) return;
  const rowOnLaptop = await waitFor(async () => ((await testRow(l, tid))?.media ?? []).some(m => m.blobKey === shot.blobKey), 20_000, 100);
  const early = !(await blobInfo(l, shot.blobKey)) && !cloud.objects.has(`media/${shot.blobKey}`);
  check(rowOnLaptop && early, 'the record reaches the laptop before its file has left the phone', `row ${rowOnLaptop ? 'there' : 'missing'}, file ${early ? 'not yet up' : 'already up'}`);
  const landed = await waitFor(() => cloud.objects.has(`media/${shot.blobKey}`), 40_000, 100);
  const at = Date.now();
  const got = await waitFor(async () => !!(await blobInfo(l, shot.blobKey)), 30_000, 100);
  const ms = Date.now() - at;
  check(landed && got && ms < 8000, 'the laptop has the photo within seconds of it landing, untouched', got ? `${(ms / 1000).toFixed(1)} s after it landed` : 'never (30 s)');
  ctx.lateFile = got ? ms : null;
  cloud.uploadDelayMs = 0; cloud.realtime = false;
});

/* ---- 10 --------------------------------------------------------------- */
await run(10, 'two devices add readings to one study; one strikes a reading', async () => {
  /* docs/BUILD.md, 2b: a capability study is a list of readings, and two
     people take them at once — one at the checkweigher on the phone, one on
     the laptop. A study's facts are one column; without the merge one level
     down, the newer copy went up whole and the other's readings were gone. */
  const p = phone.page, l = laptop.page;
  const reading = (id, value) => ({ id, value, at: Date.now() });
  const sid = await p.evaluate(async ([r1, r2]) => {
    const db = await import('/src/db.ts');
    const id = crypto.randomUUID(), t = Date.now();
    await db.putStudy({ id, tool: 'capability', name: 'Weight accuracy 400 g',
      agreed: { readings: { kind: 'limits', unit: 'g', nominal: 400, lower: 400, upper: 404, count: 30 } },
      facts: { readings: [r1, r2] }, uses: [], startedAt: t, createdAt: t, updatedAt: t });
    return id;
  }, [reading('r1', 401.2), reading('r2', 400.9)]);
  await settle(phone);
  check(cloud.rows('studies').some(r => r.id === sid), 'the phone’s study is in the cloud');
  const there = await waitFor(async () => (await idbGet(l, 'studies', sid))?.facts?.readings?.length === 2, 30_000, 250);
  check(there, 'and on the laptop, with its two readings');

  const add = (page, list, strike) => page.evaluate(async ([id, list, strike]) => {
    const db = await import('/src/db.ts');
    await db.patchStudy(id, cur => ({ facts: { ...cur.facts, readings: [
      ...(cur.facts.readings ?? []).map(r => (r.id === strike ? { ...r, struck: true } : r)), ...list] } }));
  }, [sid, list, strike]);
  await laptop.ctx.setOffline(true);
  await add(l, [reading('r3', 402.0), reading('r4', 401.5)]);
  await add(p, [reading('r5', 399.9)], 'r1');
  await settle(phone);
  const up = await waitFor(() => (cloud.rows('studies').find(r => r.id === sid)?.facts?.readings ?? []).some(r => r.id === 'r5'), 15_000);
  check(up, 'the phone’s new reading is in the cloud before the laptop is back', up ? '' : `cloud holds ${(cloud.rows('studies').find(r => r.id === sid)?.facts?.readings ?? []).map(r => r.id).join(',')}`);
  await laptop.ctx.setOffline(false);
  await settle(laptop);
  await syncViaUI(phone);
  const ids = x => (x?.facts?.readings ?? []).map(r => r.id).sort().join(',');
  const struck = x => (x?.facts?.readings ?? []).find(r => r.id === 'r1')?.struck === true;
  const c = cloud.rows('studies').find(r => r.id === sid), ps = await idbGet(p, 'studies', sid), ls = await idbGet(l, 'studies', sid);
  const all = check([c, ps, ls].every(x => ids(x) === 'r1,r2,r3,r4,r5'), 'readings added on both, while one was offline, are all kept, everywhere',
    `cloud ${ids(c)} · phone ${ids(ps)} · laptop ${ids(ls)}`);
  const held = check([c, ps, ls].every(struck), 'the reading struck on the phone stays struck, everywhere', `cloud ${struck(c)} · phone ${struck(ps)} · laptop ${struck(ls)}`);
  /* When it goes wrong, each engine says what it did with this row, pass by
     pass (cloud/sync syncTrace) — the end state alone never said. */
  if (!all || !held) for (const d of [phone, laptop]) {
    const lines = await d.page.evaluate(async id => (await import('/src/cloud/sync.ts')).syncTrace().filter(l => l.includes(id.slice(0, 8)) || /pass /.test(l)), sid).catch(() => []);
    note(`${d.name}’s engine on this study: ${lines.slice(-40).join(' ⏎ ')}`);
  }
});

/* ---- 11 --------------------------------------------------------------- */
await run(11, 'a video study’s footage: phone to laptop, then deleted everywhere', async () => {
  /* supabase/VIDEO_MEDIA.sql, 19 October: the cloud takes a study's footage
     once the study names it; lib/video/footage: deleted, it is named nowhere,
     taken out of the cloud, and forgotten on every device. A short film made
     in the phone's own page (a canvas, recorded), filed as a video study. */
  const p = phone.page, l = laptop.page;
  const made = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 120;
    const g = c.getContext('2d');
    const stream = c.captureStream(15);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const parts = []; rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    let x = 0; const tick = setInterval(() => { g.fillStyle = '#123'; g.fillRect(0, 0, 160, 120); g.fillStyle = '#9cf'; g.fillRect(x = (x + 6) % 140, 40, 20, 40); }, 60);
    rec.start(200); await new Promise(r => setTimeout(r, 1600)); rec.stop();
    await new Promise(r => { rec.onstop = r; }); clearInterval(tick);
    const blob = new Blob(parts, { type: 'video/webm' });
    const db = await import('/src/db.ts');
    const id = crypto.randomUUID(), key = `video-${crypto.randomUUID()}`, t = Date.now();
    await db.putBlob(key, blob);
    await db.putStudy({ id, tool: 'balance', name: 'Line 4 — packing, filmed', uses: [], startedAt: t, createdAt: t, updatedAt: t, facts: { vevents: [], video: {
      media: { id: crypto.randomUUID(), blobKey: key, mime: 'video/webm', capturedAt: t },
      facts: { fileName: 'line4.webm', mime: 'video/webm', bytes: blob.size, durationSec: 1.6, width: 160, height: 120, orientation: 'landscape' },
      job: { state: 'uploaded', progress: 0, attempts: 0, config: { sampleSec: 0.2, readWidth: 160, zones: [], sensitivity: 4, joinGapSec: 0.5, minEventSec: 0.6, version: 'motion-1' }, updatedAt: t },
    } } });
    return { id, key, bytes: blob.size };
  });
  await settle(phone);
  const up = await waitFor(() => cloud.objects.has(`media/${made.key}`), 30_000, 250);
  check(up && cloud.rows('studies').find(r => r.id === made.id)?.facts?.video?.media?.blobKey === made.key, 'the phone’s footage is in the cloud, named by its study', `${made.bytes} bytes, ${up ? 'up' : 'not up'}`);
  await settle(laptop);
  await go(l, `/video/${made.id}`);
  const plays = await waitFor(() => l.evaluate(() => { const v = document.querySelector('.vid-player video'); return !!v && v.readyState >= 2 && v.videoWidth > 0; }), 30_000, 250);
  check(plays, 'the footage plays on the laptop, from the cloud');
  const saysUp = async page => /in the cloud — your other devices play it/.test(await page.locator('[data-facts]').innerText().catch(() => ''));
  await go(p, `/video/${made.id}`);
  check(await waitFor(() => saysUp(p), 20_000, 500), 'the phone says its footage is in the cloud', await p.locator('[data-facts]').innerText().catch(() => ''));

  /* deleted on the laptop, through its own button */
  l.once('dialog', d => void d.accept());
  await l.getByRole('button', { name: 'Delete the footage' }).click();
  await l.waitForTimeout(800);
  await settle(laptop);
  const row = cloud.rows('studies').find(r => r.id === made.id);
  check(row?.facts?.videoGone?.key === made.key && row?.facts?.video?.media?.blobKey === '', 'the study names the footage nowhere, and keeps its deletion', JSON.stringify(row?.facts?.videoGone ?? null));
  const out = await waitFor(() => !cloud.objects.has(`media/${made.key}`), 20_000, 250);
  check(out, 'the cloud’s copy is taken out');
  check(!(await blobInfo(l, made.key)), 'the laptop holds no copy');
  await settle(phone);
  const forgot = await waitFor(async () => !(await blobInfo(p, made.key)), 30_000, 500);
  check(forgot, 'the phone forgets its own copy');
  await go(p, `/video/${made.id}`);
  check(/The footage was deleted by/.test(await p.locator('.vid-nofootage').innerText().catch(() => '')) && await p.locator('.vid-player video').count() === 0,
    'the phone says the footage was deleted, and shows none');
});

await run(12, 'one record of a machine: two devices each make one, one is kept everywhere', async () => {
  /* docs/STAGEGATE-RESEARCH.md §5, slice 1 (lib/machineMerge). The laptop,
     offline, names a machine on a line the phone has just named it on too —
     two records of one machine, as two devices leave it before they sync. On
     both, as the other's arrives, one is kept (the smaller id — the same
     answer on each), the other put away into it with merged_into, and the
     program on it follows. */
  const p = phone.page, l = laptop.page;
  const ws = await p.evaluate(async () => (await (await import('/src/db.ts')).createWorkspace('Line 12 — one record')).id);
  await settle(phone);
  check(await waitFor(async () => !!(await idbGet(l, 'workspaces', ws)), 30_000, 250), 'the line is on both devices');
  const put = (page, id, prog) => page.evaluate(async ([ws, id, prog]) => {
    const db = await import('/src/db.ts');
    const t = Date.now();
    await db.putAsset({ id, projectId: '', workspaceId: ws, name: 'Labeller', state: 'running', sort: 10, updatedAt: t, ...(prog ? { note: 'from the phone' } : {}) });
    if (prog) await db.putProgram({ id: prog, projectId: '', workspaceId: ws, assetId: id, what: 'Label layout C', state: 'needed', sort: 10, createdAt: t, updatedAt: t });
  }, [ws, id, prog]);
  await laptop.ctx.setOffline(true);
  await put(p, 'm-b-phone', 'p-labeller');
  await put(l, 'm-a-laptop');
  await settle(phone);
  await laptop.ctx.setOffline(false);
  await settle(laptop);
  await syncViaUI(phone);
  await settle(laptop);
  const liveOn = rows => rows.filter(r => !(r.deletedAt ?? r.deleted_at) && (r.workspaceId ?? r.workspace_id) === ws && r.name === 'Labeller').map(r => r.id).sort().join(',');
  const one = await waitFor(async () => [cloud.rows('commission_assets'), await idb(p, 'commission_assets'), await idb(l, 'commission_assets')].every(rs => liveOn(rs) === 'm-a-laptop'), 30_000, 500);
  check(one, 'one record of it, the same one, in the cloud and on both devices',
    `cloud ${liveOn(cloud.rows('commission_assets'))} · phone ${liveOn(await idb(p, 'commission_assets'))} · laptop ${liveOn(await idb(l, 'commission_assets'))}`);
  const gone = cloud.rows('commission_assets').find(r => r.id === 'm-b-phone');
  check(!!gone?.deleted_at && gone?.merged_into === 'm-a-laptop', 'the other kept in the cloud, put away into it — nothing deleted', JSON.stringify(gone ?? null));
  const prog = await waitFor(async () => [cloud.rows('programs').find(r => r.id === 'p-labeller')?.asset_id, (await idbGet(p, 'programs', 'p-labeller'))?.assetId, (await idbGet(l, 'programs', 'p-labeller'))?.assetId].every(x => x === 'm-a-laptop'), 30_000, 500);
  check(prog, 'the program on it follows it, everywhere');
  const note = await waitFor(async () => (await idbGet(p, 'commission_assets', 'm-a-laptop'))?.note === 'from the phone', 20_000, 500);
  check(note, 'what the other knew is taken — the kept one carries its note on the phone too');
});

await run(13, 'a paper made on the phone is in the laptop’s library', async () => {
  /* docs/CONSULTANT-WORKSPACE.md C4 (lib/keptPdfs, supabase/KEPT_PAPERS.sql): a PDF kept on the phone is a kept_papers row and a file
     the media rule takes once the row names it; the laptop pulls the row, then the file, and its library lists it and opens the very
     bytes. Taken off on the laptop, it is gone from the phone. */
  const p = phone.page, l = laptop.page;
  const made = await p.evaluate(async () => {
    const { keepPdf } = await import('/src/lib/keptPdfs.ts');
    const r = await keepPdf(new Blob(['%PDF-1.4 the library, made on the phone'], { type: 'application/pdf' }), 'Line 13 — line report.pdf', '#/story');
    return r ? { id: r.id, key: r.key } : null;
  });
  check(!!made, 'the phone keeps the paper as a library row');
  await settle(phone);
  const row = cloud.rows('kept_papers').find(r => r.id === made?.id);
  check(!!row && row.kind === 'story' && row.audience === 'client' && row.media_key === made?.key, 'its row in the cloud — its kind, audience and file', JSON.stringify(row ?? null));
  check(await waitFor(() => cloud.objects.has(`media/${made?.key}`), 20_000, 250), 'its PDF in the bucket — the media rule took it');
  await syncViaUI(laptop);
  await settle(laptop);
  const bytes = await waitFor(() => l.evaluate(async key => { const b = await (await import('/src/db.ts')).getBlob(key); return b ? b.text() : ''; }, made?.key), 30_000, 500);
  check(bytes === '%PDF-1.4 the library, made on the phone', 'the laptop holds the very file', bytes?.slice(0, 40));
  await go(l, '/library');
  check(await seen(l, 'Line 13 — line report.pdf', 15_000), 'the laptop’s library lists it');
  await l.evaluate(async id => (await import('/src/lib/keptPdfs.ts')).dropKept(id), made?.id);
  await settle(laptop);
  await syncViaUI(phone);
  const gone = await waitFor(async () => !(await idbGet(p, 'kept_papers', made?.id)), 30_000, 500);
  check(gone, 'taken off on the laptop, gone from the phone');
});

/* ======================================================================= */
scn = 0;
check(appErrors.length === 0, 'no error thrown by the app on either device', appErrors.slice(0, 5).join(' | '));

const names = { 1: 'phone builds a job → laptop shows all', 2: 'laptop edits → phone', 3: 'offline phone, back online', 4: 'conflict while offline',
  5: 'large film, uploads fail mid-way', 6: 'one refused row', 7: 'speed, untouched laptop', 8: 'file over 50 MB', 9: 'file lands after its record', 10: 'two devices, one study', 11: 'video footage, sent and deleted', 12: 'one record of a machine', 13: 'a paper in the library', 0: 'app health' };
console.log('\n================ SYNC — TWO DEVICES ================');
for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0]) {
  const rs = results.filter(r => r.scn === n);
  if (!rs.length) continue;
  const bad = rs.filter(r => !r.ok);
  console.log(`${bad.length ? 'FAIL' : 'PASS'}  ${n || '-'}  ${names[n].padEnd(36)} ${rs.length - bad.length}/${rs.length}`);
  for (const r of bad) console.log(`        ✗ ${r.what}${r.detail ? ` — ${r.detail}` : ''}`);
  for (const x of notes.filter(x => x.scn === n)) console.log(`        · ${x.what}`);
}
if (ctx.timings) for (const t of ctx.timings) console.log(`      phone → laptop, ${t.label}: ${t.seen ? (t.ms / 1000).toFixed(1) + ' s' : 'never (45 s)'}`);
console.log(`      cloud: ${cloud.revNow()} row writes, ${cloud.uploadsOk} uploads ok, refused ${JSON.stringify(cloud.uploadsRefused)}`);
if (process.env.SYNC_DEBUG) {
  const ups = {};
  for (const e of cloud.log) if (e.path.startsWith('/storage/v1/object/') && e.method === 'POST') { const k = e.path.split('/').pop(); ups[k] = [...(ups[k] ?? []), `${e.from}:${e.result}@${((e.at - T0) / 1000).toFixed(1)}`]; }
  console.log('uploads per key:', JSON.stringify(ups, null, 1));
}
const failed = results.some(r => !r.ok);
console.log(failed ? '\nFAIL' : '\nPASS');
await shutdown(failed ? 1 : 0);
