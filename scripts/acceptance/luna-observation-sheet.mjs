import { openApp } from '../lib/tocBrowser.mjs';
const t = await openApp({ width: 390, height: 844, mobile: true, args: ['--disable-gpu'] });
const { page, ok } = t;
await t.seed();
let calls = 0;
await page.route('**/functions/v1/assist', (r) => {
  calls++;
  return r.abort();
});
await t.go('#/ai?new=1');
const chat = page.locator('[data-ai-slot="page"]');
await chat
  .locator('.ai-box')
  .fill('Luna make me a documnet to measure speed and waste correlation on Line X.');
await chat.getByRole('button', { name: 'Send', exact: true }).click();
const receipt = chat.locator('.luna-file-receipt').filter({ hasText: 'Line X · Speed and waste' });
await receipt.waitFor();
await receipt.click();
const pdfButton = page.getByRole('button', { name: 'Download printable PDF', exact: true });
await pdfButton.waitFor();
const workbook = page.getByRole('link', {name:'Download plotting workbook'});
await workbook.waitFor();
const workbookBytes = Uint8Array.from(await workbook.evaluate(async a => {
  const response = await fetch(a.href);
  if (!response.ok) throw new Error('Workbook download failed: ' + response.status);
  return Array.from(new Uint8Array(await response.arrayBuffer()));
}));
const { unzipSync, strFromU8 } = await import('fflate');
const charts = Object.entries(unzipSync(workbookBytes)).filter(([name]) => /^xl\/charts\/chart\d+\.xml$/.test(name)).map(([,bytes])=>strFromU8(bytes));
ok(charts.length === 3 && ['Running speed over time','Waste percentage over time','Running speed vs waste percentage'].every(title=>charts.some(xml=>xml.includes(title))), 'the actual workbook contains the two time plots and paired scatter plot');
const paper = await t.pdfText(() => pdfButton.click(), 'line-waste');
ok(
  /Line X/.test(paper) &&
    /Material input/.test(paper) &&
    /Discarded waste/.test(paper) &&
    /unit and source/.test(paper) &&
    /1.50%/.test(paper) && /Plot your observations/.test(paper) && /Waste collection time/.test(paper),
  'the actual PDF contains the named line, paired weights, declared speed unit and worked example',
);
const items = await page.evaluate(async () => {
  const { standingArtifacts } = await import('/src/colleague/htmlArtifacts.ts');
  return (await standingArtifacts())
    .filter((a) => a.format === 'observation-sheet')
    .map((a) => [a.title, a.conversationId]);
});
ok(
  items.length === 1 && items[0][0] === 'Line X · Speed and waste' && !!items[0][1],
  'one sheet is saved against its originating conversation',
);
await page.reload();
await chat.locator('.luna-file-receipt').filter({ hasText: 'Line X · Speed and waste' }).waitFor();
ok(calls === 0, 'creation, PDF and reopening use no model requests');
await t.finish('The printable recording sheet survives reopening.');
