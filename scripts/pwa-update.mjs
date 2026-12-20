/* Real production service worker: build A → build B, offline failure, retained IndexedDB and caches. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = mkdtempSync(join(tmpdir(), 'faultline-pwa-'));
const build = (id, cwd) => new Promise((done, fail) => {
  const child = spawn('npx', ['vite', 'build', '--outDir', join(root, id), '--emptyOutDir'], { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, FAULTLINE_BUILD_ID: id, FAULTLINE_BUILD_STAMP: id, VITE_SUPABASE_URL: 'https://testproj.supabase.co', VITE_SUPABASE_ANON_KEY: 'testkey' } });
  let output = ''; child.stdout.on('data', x => { output = (output + x).slice(-8000); }); child.stderr.on('data', x => { output = (output + x).slice(-8000); });
  child.on('error', fail); child.on('exit', code => { if (code) fail(new Error(output)); else { console.log(`PASS production build ${id}`); done(); } });
});
await build('update-A', process.env.PRIOR_RELEASE_DIR || process.cwd());
await build('update-B', process.cwd());
let current = 'update-A';
const types = { '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = createServer(async (req, res) => {
  try {
    const base = join(root, current); let path = resolve(base, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!path.startsWith(base + '/') && path !== base) { res.writeHead(403).end(); return; }
    try { if (!(await stat(path)).isFile()) path = join(base, 'index.html'); } catch { path = join(base, 'index.html'); }
    res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream'); res.setHeader('Cache-Control', 'no-store'); res.end(await readFile(path));
  } catch { res.writeHead(500).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
try {
  const ctx = await browser.newContext({ serviceWorkers: 'allow' });
  await ctx.route('**://*.supabase.co/**', r => r.abort());
  await ctx.addInitScript(() => localStorage.setItem('sb-testproj-auth-token', JSON.stringify({ access_token: 'smoke', token_type: 'bearer', refresh_token: 'smoke', expires_at: Math.floor(Date.now() / 1000) + 31_536_000, user: { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'update@example.com', app_metadata: {}, user_metadata: {} } })));
  const page = await ctx.newPage(); page.setDefaultTimeout(60000);
  await page.goto(base + '/#/ai');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, { timeout: 60000 });
  if (await page.locator('.upd').count()) throw new Error('First install falsely announced an update');
  await page.evaluate(async () => {
    await new Promise((done, fail) => { const req = indexedDB.open('faultline-update-proof', 1); req.onupgradeneeded = () => req.result.createObjectStore('saved'); req.onsuccess = () => { const db = req.result; const tx = db.transaction('saved', 'readwrite'); tx.objectStore('saved').put('keep this work', 'proof'); tx.oncomplete = () => { db.close(); done(); }; tx.onerror = () => fail(tx.error); }; req.onerror = () => fail(req.error); });
    await (await caches.open('faultline-update-proof')).put('/proof', new Response('keep this cache'));
  });
  const notes = page.locator('[data-luna-drawer]:visible').getByRole('region',{name:'Notes',exact:true});
  if (!await notes.isVisible()) await page.getByRole('button',{name:'Notes and chats',exact:true}).first().click();
  await notes.getByRole('button',{name:'New note'}).click();
  const words = 'Check the blue pallet label before handover.';
  await page.getByRole('textbox',{name:'Write a line'}).fill(words);
  await page.getByRole('button',{name:'Back to Notes'}).click();
  await notes.locator('[data-conv]').filter({hasText:words}).click();
  await page.getByText(words,{exact:true}).last().waitFor();
  const noteUrl = page.url();
  const openAccount = async () => {
    if (!await page.locator('[data-acct-update]').isVisible()) await page.getByRole('button', { name: /^Account —/ }).click();
    await page.locator('[data-acct-update]').waitFor();
  };
  const check = async () => { await openAccount(); await page.locator('[data-acct-update] button').click(); };
  // Context connectivity and the page's network state can change at
  // different times. Establish the network-only manifest is reachable
  // before clicking Account. This does not install or reload anything.
  const installFromAccount = async target => {
    await ctx.setOffline(false);
    await page.waitForFunction(async expected => {
      if (!navigator.onLine) return false;
      try {
        const res = await fetch('/version.json?probe=' + Date.now(), { cache: 'no-store' });
        return res.ok && (await res.json()).id === expected;
      } catch { return false; }
    }, target, { timeout: 15000, polling: 250 });
    console.log('Connected to manifest', target);
    const updates = [];
    const observe = msg => {
      if (msg.text().startsWith('Update status:')) updates.push(msg.text());
    };
    page.on('console', observe);
    await openAccount();
    await page.evaluate(() => {
      const row = document.querySelector('[data-acct-update]');
      new MutationObserver(() => console.log('Update status:', row.textContent))
        .observe(row, { childList: true, subtree: true, characterData: true });
    });
    try {
      // Include time for the manifest request and the worker's activation.
      await Promise.all([page.waitForEvent('load', { timeout: 85000 }), check()]);
    } catch (error) {
      console.log('Account update failed', target, updates, await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return { online: navigator.onLine, active: reg?.active?.state, waiting: reg?.waiting?.state,
          installing: reg?.installing?.state, status: document.querySelector('[data-acct-update]')?.textContent };
      }).catch(() => 'page unavailable'));
      throw error;
    } finally { page.off('console', observe); }
  };
  await check(); await page.getByRole('status').filter({ hasText: 'Luna is up to date.' }).waitFor(); console.log('PASS same build says up to date');
  await ctx.setOffline(true); await check(); await page.getByRole('status').filter({ hasText: 'You are offline.' }).waitFor();
  if (!await page.locator('[data-acct-update]').innerText().then(x => x.includes('update-A'))) throw new Error('Offline attempt replaced the running build');
  console.log('PASS offline update explains failure and retains installed build');
  current = 'update-B';
  await installFromAccount(current);
  await openAccount(); await page.locator('[data-acct-update]').filter({ hasText: 'Build update-B' }).waitFor();
  const retained = await page.evaluate(async () => ({ work: await new Promise((done, fail) => { const req = indexedDB.open('faultline-update-proof', 1); req.onsuccess = () => { const db = req.result; const get = db.transaction('saved').objectStore('saved').get('proof'); get.onsuccess = () => { done(get.result); db.close(); }; get.onerror = () => fail(get.error); }; req.onerror = () => fail(req.error); }), cache: await (await (await caches.open('faultline-update-proof')).match('/proof'))?.text() }));
  if (retained.work !== 'keep this work' || retained.cache !== 'keep this cache') throw new Error('An update discarded saved data or origin caches');
  console.log('PASS installed app moves from A to B and retains IndexedDB and origin caches');
  await ctx.setOffline(true); await page.reload(); await openAccount(); await page.locator('[data-acct-update]').filter({ hasText: 'Build update-B' }).waitFor();
  console.log('PASS new version launches offline after update');
  await page.getByRole('dialog',{name:'Account',exact:true}).getByRole('button',{name:'Close',exact:true}).click();
  await page.getByText(words,{exact:true}).last().waitFor();
  if (page.url() !== noteUrl) throw Error('The installed update lost the open note');
  console.log('PASS original note reopens on the new build while offline');
  const followUp = 'The next shift moved the blue label onto the guard.';
  await page.getByRole('textbox', { name: 'Write a line' }).fill(followUp);
  await page.getByRole('button', { name: 'Back to Notes' }).click();
  await notes.locator('[data-conv]').filter({ hasText: words }).click();
  await page.getByText(followUp, { exact: true }).last().waitFor();
  if (page.url() !== noteUrl) throw Error('The follow-up was saved in another note');
  current = 'update-A';
  await installFromAccount(current);
  await openAccount();
  await page.locator('[data-acct-update]').filter({ hasText: 'Build update-A' }).waitFor();
  await page.getByRole('dialog', { name: 'Account', exact: true }).getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByText(followUp, { exact: true }).last().waitFor();
  console.log('PASS previous release reads the follow-up written offline by the candidate');
  // A cold launch exercises the installed worker after the old window is gone.
  // Reloading the transitioning window can race the worker's own navigation.
  await ctx.setOffline(true);
  await page.close();
  const reopened = await ctx.newPage();
  await reopened.goto(noteUrl, { waitUntil: 'domcontentloaded' });
  await reopened.getByText(words, { exact: true }).last().waitFor();
  await reopened.getByText(followUp, { exact: true }).last().waitFor();
  if (reopened.url() !== noteUrl) throw Error('Rollback lost the original note location');
  console.log('PASS previous release reopens the same note offline with work from both builds');
} finally { await browser.close(); await new Promise(done => server.close(done)); }
