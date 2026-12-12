// From the upload picker to an answer in the chat, with no Microsoft connection or model gateway.
import * as XLSX from 'xlsx';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 390, height: 844 });
const { page, ok } = t;
try {
  await t.seed();
  let asks = 0;
  await page.route('**/functions/v1/assist', route => {
    if (route.request().postDataJSON()?.task !== 'budget') asks++;
    return route.abort();
  });
  await t.go('#/ai');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Cause', 'Duration', 'Lost time'], ['Film break', 10, 111], ['Jam', 10, 333],
  ]), 'Log');
  await page.locator('input[aria-label="Choose a factory document"]').setInputFiles({
    name: 'Packing log.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: XLSX.write(book, {type:'buffer', bookType:'xlsx'}),
  });
  await page.locator('[data-workbook-receipt]').first().waitFor();
  async function say(words) {
    await page.locator('.ai-box').fill(words);
    await page.getByRole('button', {name:'Send', exact:true}).click();
  }
  await say('Show me the loss report');
  const question = page.locator('[data-workbook-receipt]').filter({hasText:'Which column should I use for downtime minutes'});
  await question.waitFor();
  ok((await question.innerText()).includes('“Duration” or “Lost time”?'), 'asks the actual question with both headings');
  ok(!(await question.innerText()).includes('Nothing here'), 'the mapping question recognises usable evidence');
  ok(await question.getByRole('button').count() === 0, 'no buttons are needed to answer the column question');
  await say('The first one');
  const result = page.locator('[data-workbook-receipt]').filter({hasText:/20 min/}).last();
  await result.waitFor();
  ok(!/444 min/.test(await result.innerText()), 'recalculates with Duration, excluding the other time column');
  ok((await result.innerText()).includes('Film break and Jam tie for most time lost at 10 min each'), 'equal loss durations are identified as a tie');
  await page.reload();
  await result.waitFor();
  ok((await result.innerText()).includes('tie for most time lost'), 'the same ranking survives reopening the saved conversation');
  ok(asks === 0, 'upload, clarification and calculation were handled on the device');
  await t.finish('A conversation about an uploaded workbook');
} finally { await t.browser.close(); }
