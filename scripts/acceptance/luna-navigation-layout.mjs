// Review the entry screens together so changes to shared navigation are checked at each size.
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 390, height: 844, mobile: true });
const { page } = t;
try {
  const seed = await t.seed();
  const visitId = await page.evaluate(async () => {
    await (await import('/src/lib/customers.ts')).addCustomer('Maple Canning');
    const report = await (await import('/src/lib/visits.ts')).startVisit({ client: 'Cedar Film', site: 'Packing hall' });
    if (!report.ok) throw Error(report.why);
    return report.visit.id;
  });
  const main = page.locator('main.nv-main');
  const screens = [
    ['Home', '/ai', main.locator('[data-home-walk]')],
    ['Dashboards', '/ai/dashboards', main.locator('[data-dashboard-shelf]')],
    ['Walk notes', '/ai/walks', main.locator('[data-walk-notes]')],
    ['Reports', '/ai/reports', main.locator('[data-luna-reports]')],
    ['Tools', '/tools', main.getByRole('tab', { name: 'Browse tools' })],
    ['Projects', '/projects', main.getByRole('heading', { name: 'Projects', exact: true })],
    ['Project', '/project/' + seed.projectId, main.getByRole('heading', { name: /Line 2 commissioning/ })],
    ['Line', '/lines/' + seed.wsId, main.getByRole('heading', { name: /Line 7/ })],
    ['Actions', '/actions', main.getByRole('heading', { name: 'Actions', exact: true })],
    ['Problems', '/snags', main.locator('.qsl:not([aria-busy])').getByRole('heading', { name: 'Problems', exact: true })],
    ['Customers', '/clients', main.locator('[data-consultant-home]')],
    ['Visit report', '/visit/' + visitId, main.getByRole('button', { name: 'Record a problem' })],
    ['Data connections', '/factory/data', main.locator('[data-page="data-connections"]')],
  ];
  for (const [width, height] of [[320, 650], [390, 844], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const [name, route, loaded] of screens) {
      await t.go('#' + route, 0);
      await loaded.first().waitFor();
      t.ok(await t.wide() <= 0, name + ' fits ' + width + ' × ' + height);
    }
    await t.go('#/ai', 0);
    await page.getByRole('button', { name: /^Account —/ }).first().click();
    const account = page.getByRole('dialog', { name: 'Account', exact: true });
    await account.waitFor();
    await account.getByRole('button', { name: 'Close', exact: true }).click();
    await account.waitFor({ state: 'hidden' });
    await main.locator('[data-home-walk]').waitFor();
    t.ok(await t.wide() <= 0, 'Account opens and returns to Home at ' + width + ' × ' + height);
  }
  await t.finish('Luna navigation across fourteen destinations and four viewport sizes');
} finally { await t.browser.close(); }
