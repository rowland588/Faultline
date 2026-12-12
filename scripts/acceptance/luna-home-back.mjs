/* Reproduce the reported route with a real hash history, including after reload. */
import assert from 'node:assert/strict';
import { BASE, openApp } from '../lib/tocBrowser.mjs';

const t = await openApp();
const { page } = t;
page.setDefaultTimeout(60000);
await page.goto(BASE + '/#/room', { waitUntil: 'domcontentloaded', timeout: 90000 });
const openHub = async () => {
  await page.evaluate(() => { location.hash = '#/room'; });
  await page.locator('.nv-main h1').first().waitFor();
};
for (const width of [390, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  for (const home of ['#/', '#/ai']) {
    await openHub();
    await page.evaluate(hash => { location.hash = hash; }, home);
    await page.locator('.nv-top.is-env').waitFor();
    assert.equal(await page.locator('[data-env-back]').count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.nv-top.is-env').waitFor();
    assert.equal(await page.locator('[data-env-back]').count(), 0);
    assert.ok(await page.getByRole('button', { name: 'Notes and chats', exact: true }).isVisible());
  }
  await openHub();
  await page.evaluate(() => { location.hash = '#/ai/usage'; });
  const back = page.locator('[data-env-back]');
  await back.click();
  await page.waitForURL('**/#/');
  await page.locator('.ai-compose').waitFor();
  await back.waitFor({ state: 'detached' });
  t.ok(true, 'Factory history stays behind Luna home at ' + width + 'px, including a reload and the usage screen');
}
await t.finish('Verified Luna home navigation.');
