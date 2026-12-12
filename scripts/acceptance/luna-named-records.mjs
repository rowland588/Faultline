/* The typed composer and speech transcripts use the same navigation handler. */
import { openApp } from '../lib/tocBrowser.mjs';

const { page, ok, go, finish } = await openApp({ width: 1350, height: 900 });
page.setDefaultNavigationTimeout(120000);
page.setDefaultTimeout(90000);
await go('#/', 300);
const composer = page.locator('.ai-box:visible');
await composer.waitFor();

const lines = await page.evaluate(async () => {
  const { addLineToFactory } = await import('/src/lib/lines.ts');
  const acme = await addLineToFactory('Cellox A', 'Carton', undefined, { clientName: 'Acme', siteName: 'Hull', areaName: 'Packing' });
  const delta = await addLineToFactory('Wrapper B', 'Carton', undefined, { clientName: 'Delta', siteName: 'York', areaName: 'Packing' });
  return { acme: acme.id, delta: delta.id };
});
const switchBusiness = async name => {
  await page.locator('.nv-client-b').click();
  await page.getByRole('menuitemradio', { name: new RegExp(name) }).click();
  await page.locator(`[data-client-switch="${name}"]`).waitFor({ state: 'attached' });
};
const send = async text => {
  await composer.fill(text);
  await page.locator('.ai-compose button[type=submit]:visible').click();
};

await switchBusiness('Acme');
await send('Luna, open the factory');
await page.getByRole('dialog', { name: 'Choose a line', exact: true }).waitFor();
const acmeRow = page.locator('.jt-row').filter({ hasText: 'Cellox A' });
await acmeRow.waitFor();
const description = await acmeRow.innerText();
ok(await page.locator('.jt-row').count() === 1 && description.includes('Hull') && description.includes('Packing'),
  'The Factory command offers Acme’s named line with its site and area');
const steady = await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const list = document.querySelector('.jt-list');
  const reads = [];
  const observer = new MutationObserver(() => reads.push(list.innerText));
  observer.observe(list, { childList: true, subtree: true });
  db.signalData();
  await new Promise(resolve => setTimeout(resolve, 400));
  observer.disconnect();
  return [...reads, list.innerText].every(text => text.includes('Cellox A') && !text.includes('Wrapper B'));
});
ok(steady, 'A background write leaves the selected customer’s line available while search refreshes');
await page.keyboard.press('Escape');

await send('Open site Hull');
await page.getByRole('dialog', { name: 'Choose a line at a site', exact: true }).waitFor();
ok(await page.locator('.jt-in').inputValue() === 'Hull', 'Open site preselects the named site');
await acmeRow.click();
await page.waitForURL(`**/#/lines/${lines.acme}`);

await switchBusiness('Delta');
await page.getByRole('dialog', { name: 'Choose a line or project', exact: true }).waitFor();
const deltaRow = page.locator('.jt-row').filter({ hasText: 'Wrapper B' });
await deltaRow.waitFor();
ok(!(await page.locator('.jt-list').innerText()).includes('Cellox A') && new URL(page.url()).hash === '#/ai',
  'Switching businesses from an open line opens the new business’s named work in Luna');
await deltaRow.click();
await page.waitForURL(`**/#/lines/${lines.delta}`);
await page.getByRole('button', { name: 'Go to another line or project' }).click();
ok((await page.locator('.nv-sw-i b').allInnerTexts()).join() === 'Wrapper B', 'Go to lists only Delta’s line');
await page.keyboard.press('Escape');

await page.locator('.nv-mark').click();
await composer.waitFor();
await send('Luna, open line named Wrapper B');
await page.waitForURL(`**/#/lines/${lines.delta}`);
ok(await page.locator('.nv-top').isVisible(), 'The named-line command finds the active business’s saved record and opens it directly');

await page.keyboard.press('Control+.');
const directory = page.locator('[data-everything-q]');
await directory.fill('factory');
await page.locator('[data-everything-line]').filter({ hasText: 'Wrapper B' }).waitFor();
ok(await page.locator('[data-everything-place]').count() === 0 && await page.locator('[data-everything-line]').count() === 1,
  'The keyboard directory resolves Factory directly to named work');

await directory.fill('connections');
await page.locator('[data-everything-place="connections"]').click();
await page.waitForURL('**/#/factory/data');
await page.locator('[data-page="data-connections"]').waitFor();
ok(await page.locator('[data-page="data-connections"]').isVisible(), 'The connector management screen remains accessible');
await finish('Scoped navigation passed.');
