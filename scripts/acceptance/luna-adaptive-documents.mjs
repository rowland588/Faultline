import { openApp } from '../lib/tocBrowser.mjs';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';

const t = await openApp({ width: 390, height: 844, mobile: true, args: ['--disable-gpu'] });
const { page, ok } = t;
await t.seed();
let calls = 0;
await page.route('**/functions/v1/assist', (route) => {
  calls++;
  return route.abort();
});
await t.go('#/ai?new=1');
const chat = page.locator('[data-ai-slot="page"]');
const ask = async (words) => {
  await chat.locator('.ai-box').fill(words);
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
};
const sheets = () =>
  page.evaluate(async () => {
    const { standingArtifacts } = await import('/src/colleague/htmlArtifacts.ts');
    return (await standingArtifacts()).filter((a) => a.format === 'observation-sheet');
  });
const receipt = chat.locator('.luna-file-receipt').filter({ hasText: 'Waste through the shift' });
await ask('Make me something to investigate why waste increases throughout the shift');
await receipt.first().waitFor();
const original = (await sheets())[0];
ok(
  original.html.includes('Minutes into shift') && !original.html.includes('Actual running speed'),
  'the study tests the shift trend without assuming a speed effect',
);
await ask('Add temperature, move the graphs to a separate page and give me room for 20 observations');
await receipt.nth(1).waitFor();
const after = await sheets();
ok(
  after.length === 1 && after[0].id === original.id && after[0].reportVersion === 2,
  'a follow-up updates the same saved study',
);
await page.reload();
await receipt.last().click();
const frame = page.frameLocator('[data-artifact-preview]');
await frame.getByText('Temperature', { exact: true }).waitFor();
ok((await frame.locator('tbody tr').count()) === 20, 'all 20 observations survive reopening');
const paper = await t.pdfText(
  () => page.getByRole('button', { name: 'Download printable PDF' }).click(),
  'shift-study',
);
ok(
  /Temperature/.test(paper) && /\b20\b/.test(paper) && /Plot your observations/.test(paper),
  'the PDF contains the extra field, final row and graph page',
);
await page
  .getByText('Download plotting workbook', { exact: true })
  .waitFor({ timeout: 20000 })
  .catch(async (error) => {
    console.log(
      await page
        .locator('body')
        .innerText()
        .then((x) => x.slice(-450)),
    );
    throw error;
  });
const download = page.waitForEvent('download', { timeout: 60000 });
await page.getByRole('link', { name: 'Download plotting workbook' }).click();

const bytes = await readFile(await (await download).path());
const files = unzipSync(bytes);
ok(
  strFromU8(files['xl/worksheets/sheet2.xml']).includes('Temperature') &&
    strFromU8(files['xl/charts/chart1.xml']).includes('Minutes into shift'),
  'the downloaded workbook reflects the actual design',
);
await page.getByRole('button', { name: 'Close the work' }).click();
await ask('Please print a recording sheet to compare temperature with seal strength on Line B');
const pairedReceipt = chat.locator('.luna-file-receipt').filter({ hasText: /temperature and seal strength/i });
await pairedReceipt.last().waitFor();
if (!(await page.locator('[data-work].is-open').isVisible())) await pairedReceipt.last().click();
await frame.getByText('Second reading at', { exact: true }).waitFor();
const pairedPaper = await t.pdfText(
  () => page.getByRole('button', { name: 'Download printable PDF' }).click(),
  'seal-study',
);
ok(
  /First reading time/.test(pairedPaper) &&
    /Second reading time/.test(pairedPaper) &&
    /seal strength/i.test(pairedPaper) &&
    !/waste/i.test(pairedPaper),
  'both paper time plots and the recording grid follow the new comparison',
);
const pairedDownload = page.waitForEvent('download');
await page.getByRole('link', { name: 'Download plotting workbook' }).click();
const pairedFiles = unzipSync(await readFile(await (await pairedDownload).path()));
const labels = strFromU8(pairedFiles['xl/sharedStrings.xml']);
ok(
  labels.includes('temperature') && labels.includes('seal strength') && !/waste|FIELD_/i.test(labels),
  'the new workbook matches the paper study without inheriting the waste design',
);
ok(calls === 0, 'the matched study and revision needed no model calls');
await page.getByRole('button', { name: 'Close the work' }).click();
const standalone = 'Design a blank form for recording locker key returns';
const request = page.waitForRequest(r => r.url().endsWith('/functions/v1/assist') && r.postData()?.includes(standalone));
await page.route('**/functions/v1/assist',r=>r.fulfill({json:{ok:true,reply:'Which shift should the register cover?'}}));
await ask(standalone);
const payload = (await request).postDataJSON();
ok(payload.turns.length===1 && payload.turns[0].text===standalone &&
   !payload.images?.length && !/Waste through the shift|seal strength|Line B/i.test(JSON.stringify(payload)) &&
   /new empty form/.test(payload.focus), 'the blank form request omits both earlier studies and uses just the new brief');
const checks=await page.evaluate(async()=>{
  const {creationPlan}=await import('/src/colleague/creationPlan.ts');
  const {standaloneForm}=await import('/src/colleague/documentGrounding.ts');
  const based='Make me a blank form using Checks.xlsx';
  const separate = ['Design a reusable form for our line','Make me a form for recording visitor badges',
    'Design a blank form using a five point scale','Create a blank form for collecting data from operators'];
  const related = [based,'Make a form from the line walk','Design a blank form using the agreed headings'];
  return [separate.every(standaloneForm),related.some(standaloneForm),creationPlan(based).site?.subject];
});
ok(checks[0]&&!checks[1]&&checks[2]==='named file','a named workbook still requires a source read');
await t.finish('Adaptive field study');
