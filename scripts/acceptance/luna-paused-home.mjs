/* An existing device paused AI when it was called "AI Mode". Home still belongs
 * to Luna. A user can read a known record and explicitly resume the same chat. */
import assert from 'node:assert/strict';
import { openApp, BASE } from '../lib/tocBrowser.mjs';
import { openSeedPage } from '../lib/seedPage.mjs';

const t = await openApp({ width: 390, height: 844, mobile: true });
const { page } = t;
page.setDefaultTimeout(90000);
const asks = [];
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => {
  if (response.status() >= 500 && response.url().startsWith(BASE)) errors.push(`${response.status()} ${response.url()}`);
});
await page.route(/\/(?:functions\/v1\/(?:assist|colleague-job)|api\/(?:luna-speak|voice))(?:[/?]|$)/, request => {
  asks.push(`${request.request().method()} ${request.request().url()}`);
  return request.fulfill({ json: { ok: false, configured: false } });
});
const go = hash => page.goto(BASE + '/' + hash, { waitUntil: 'commit' });
try {
  await openSeedPage(page, BASE);
  const chatId = await page.evaluate(async () => {
    localStorage.setItem('faultline.aiMode', 'off');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    const chat = newConversation({ id: crypto.randomUUID(), at: Date.now(), name: 'Training discussion' });
    const at = Date.now();
    chat.facts.turns = [
      { id: 'observation', at, kind: 'typed', who: 'Fixture', text: 'The carton guide was adjusted on shift.' },
      { id: 'reply', at: at + 1, kind: 'reply', who: 'Luna', text: 'Observation recorded.' },
    ];
    await (await import('/src/db.ts')).putStudy(chat);
    return chat.id;
  });
  const paused = page.locator('[data-ai-off]');
  for (const width of [390, 1360]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const path of ['#/', '#/start', '#/design?say=run+something', '#/methods', '#/ai/conversation', '#/ai?c=' + chatId]) {
      await go(path);
      await paused.getByRole('button', { name: 'Resume Luna' }).waitFor();
      assert.ok(await paused.getByRole('heading', { name: 'Luna', exact: true }).isVisible(), path);
      assert.ok(await page.locator('.acct-btn').isVisible(), 'Account is reachable while paused on ' + path);
      if (path === '#/ai/conversation' && width === 390) {
        await page.locator('.acct-btn').click();
        await page.locator('.sheet-title').getByText('Account', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Close', exact: true }).click();
      }
      assert.equal(await page.locator('html[data-luna-product="on"]').count(), 1);
      assert.equal(await page.locator('[data-consultant-home], [data-story], [data-ai]').count(), 0);
      assert.equal(await page.evaluate(() => localStorage.getItem('faultline.aiMode')), 'off');
      assert.ok(await t.wide() <= 1, 'Paused home fits ' + width + 'px');
    }
    console.log('PASS legacy AI-off device retains paused Luna home and chat links at ' + width + 'px');
  }
  await go('#/methods/dmaic');
  await page.locator('.tp[data-method="dmaic"]').waitFor();
  assert.equal(await paused.count(), 0);
  assert.deepEqual(asks, [], 'No gateway, speech or transcription requests while paused');
  await go('#/ai?c=' + chatId);
  await paused.getByRole('button', { name: 'Resume Luna' }).click();
  await page.getByText('The carton guide was adjusted on shift.', { exact: true }).first().waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('faultline.aiMode')), 'on');
  await page.reload({ waitUntil: 'commit' });
  await page.getByText('The carton guide was adjusted on shift.', { exact: true }).first().waitFor();
  console.log('PASS explicit Resume keeps the named saved conversation and the device preference across reload');
  await page.locator('.acct-btn').click();
  const preferences = page.locator('[data-fold="acct-yours"] .fold-toggle');
  if (await preferences.getAttribute('aria-expanded') === 'false') await preferences.click();
  await page.getByRole('button', { name: /^AI responses\s*On$/ }).click();
  await page.keyboard.press('Escape');
  await paused.getByRole('heading', { name: 'Luna' }).waitFor();
  await go('#/');
  await paused.getByRole('button', { name: 'Resume Luna' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('faultline.aiMode')), 'off');
  console.log('PASS pausing from Account takes effect immediately and carries across to home');
} catch (error) {
  console.error(page.url(), (await page.locator('body').innerText().catch(() => '')).slice(0, 1000), errors);
  await t.browser.close();
  throw error;
}
await t.finish('Luna remains home and paused AI stays paused.');
