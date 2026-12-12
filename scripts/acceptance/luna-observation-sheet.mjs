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
  .fill('Make me a waste for line X. I want to track the correlation between speed and waste.');
await chat.getByRole('button', { name: 'Send', exact: true }).click();
const receipt = chat.locator('.luna-file-receipt').filter({ hasText: 'Line X · Speed and waste' });
await receipt.waitFor();
await receipt.click();
const pdfButton = page.getByRole('button', { name: 'Download printable PDF', exact: true });
await pdfButton.waitFor();
const paper = await t.pdfText(() => pdfButton.click(), 'line-waste');
ok(
  /Line X/.test(paper) &&
    /Material input/.test(paper) &&
    /Discarded waste/.test(paper) &&
    /unit and source/.test(paper) &&
    /1.50%/.test(paper),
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
