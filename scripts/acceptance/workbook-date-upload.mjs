// The August workbook regression, through the same attachment picker and chat as the user.
import * as XLSX from 'xlsx';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 390, height: 844 });
const { page, ok } = t;
const dir = await mkdtemp(join(tmpdir(), 'luna-date-upload-'));
try {
  await t.seed();
  await page.evaluate(async () => {
    const { addCustomer } = await import('/src/lib/customers.ts');
    await addCustomer('Example North');
    await addCustomer('Example South');
    (await import('/src/lib/activeClient.ts')).setActiveClient('');
  });
  const modelRequests = [];
  await page.route('**/functions/v1/assist', route => {
    if (route.request().postDataJSON()?.task !== 'budget') modelRequests.push(route.request().method());
    return route.abort();
  });
  await t.go('#/ai');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Workstation', '7th Aug', '8th Aug', '9th Aug'],
    ['Packing', 'Green', 'Amber', 'Green'], ['Sealing', 'Amber', 'Green', 'Amber'],
    ['Filling', 'Green', 'Amber', 'Amber'], ['Labelling', 'Amber', 'Green', 'Green'],
  ]), 'Station checks');
  const file = join(dir, 'August checks.xlsx');
  await writeFile(file, XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
  const picker = page.locator('input[aria-label="Choose a factory document"]');
  for (let n = 0; n < 2; n++) {
    await picker.setInputFiles(file);
    const receipt = page.locator('[data-workbook-receipt]').nth(n);
    await receipt.waitFor({ timeout: 60000 });
    const opening = await receipt.locator('[data-ai-code]').innerText();
    ok(['ready on this device', 'Station checks', 'Workstation', '7th Aug', 'Green', 'Amber'].every(word => opening.includes(word))
      && !/what would you like|formulas|which column/i.test(opening), n ? 'repeat upload explains the workbook immediately' : 'first reply explains what the entries mean');
    ok(await page.locator('[data-whose-sheet], [data-mapping-ask]').count() === 0, 'no question about customers or people');
  }
  const source = await page.evaluate(async () => (await (await import('/src/capabilities/data.ts')).allSources()).some(s => s.facts.fileName === 'August checks.xlsx'));
  ok(!source, 'unfiled upload was not assigned to a customer');
  await page.locator('.ai-box').fill('What is this workbook actually for?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const answer = page.locator('.ai-turn.is-colleague:not([data-workbook-receipt])').filter({ hasText: 'Read across a row' }).last();
  await answer.waitFor({ timeout: 30000 });
  const words = await answer.innerText();
  ok(['Station checks', 'Workstation', '7th Aug', '8th Aug'].every(s => words.includes(s)), 'explains the real sheet, its rows and its date headings');
  ok(modelRequests.length === 0, 'upload and explanation used no model calls');
  await rm(dir, { recursive: true, force: true });
  await t.finish('August date-heading upload');
} finally { await rm(dir, { recursive: true, force: true }); await t.browser.close(); }
