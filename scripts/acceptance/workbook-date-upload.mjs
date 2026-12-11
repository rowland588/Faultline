// The August workbook regression, through the same attachment picker and chat as the user.
import * as XLSX from 'xlsx';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 390, height: 844 });
const { page, ok } = t;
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
  const file = { name: 'August checks.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) };
  const picker = page.locator('input[aria-label="Choose a factory document"]');
  for (let n = 0; n < 2; n++) {
    await picker.setInputFiles(file);
    const receipt = page.locator('[data-workbook-receipt]').nth(n);
    await receipt.waitFor({ timeout: 60000 });
    ok((await receipt.locator('[data-ai-code]').innerText()).trim() === 'August checks.xlsx is ready on this device. What would you like to do with it?', n ? 'repeat upload gives one plain receipt' : 'upload is acknowledged in the chat');
    ok(await page.locator('[data-whose-sheet], [data-mapping-ask]').count() === 0, 'no question about customers or people');
  }
  const source = await page.evaluate(async () => (await (await import('/src/capabilities/data.ts')).allSources()).some(s => s.facts.fileName === 'August checks.xlsx'));
  ok(!source, 'unfiled upload was not assigned to a customer');
  await page.locator('.ai-box').fill('What is this workbook actually for?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const answer = page.locator('.ai-turn.is-colleague').filter({ hasText: 'Read across a row' }).last();
  await answer.waitFor({ timeout: 25000 }).catch(async error => {
    console.error('Fixture conversation', await page.locator('.ai-turn').allTextContents());
    const profile = await page.evaluate(async () => {
      const chats = (await (await import('/src/db.ts')).listAllStudies()).filter(s => s.facts.workbooks?.length);
      const { workbooks } = await import('/src/lib/workbook/client.ts');
      const p = await workbooks().profile(chats.at(-1).facts.workbooks[0].id);
      return { purpose: (await import('/src/lib/workbook/purpose.ts')).workbookPurpose(p), sheets: p.sheets.map(s => [s.name, s.rows, s.columns.map(c => [c.name,c.type,c.named])]) };
    });
    console.error(JSON.stringify(profile), modelRequests, t.errors);
    throw error;
  });
  const words = await answer.innerText();
  ok(['Station checks', 'Workstation', '7th Aug', '8th Aug'].every(s => words.includes(s)), 'explains the real sheet, its rows and its date headings');
  ok(modelRequests.length === 0, 'upload and explanation used no model calls');
  await t.finish('August date-heading upload');
} finally { await t.browser.close(); }
