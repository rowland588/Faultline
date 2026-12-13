import { creationJourney } from '../lib/creationJourney.mjs';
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
const workbook = page.getByRole('link', { name: 'Download plotting workbook' });
await workbook.waitFor();
const workbookBytes = Uint8Array.from(
  await workbook.evaluate(async (a) => {
    const response = await fetch(a.href);
    if (!response.ok) throw new Error('Workbook download failed: ' + response.status);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  }),
);
const { unzipSync, strFromU8 } = await import('fflate');
const charts = Object.entries(unzipSync(workbookBytes))
  .filter(([name]) => /^xl\/charts\/chart\d+\.xml$/.test(name))
  .map(([, bytes]) => strFromU8(bytes));
ok(
  charts.length === 3 &&
    ['Running speed over time', 'Waste percentage over time', 'Running speed vs waste percentage'].every(
      (title) => charts.some((xml) => xml.includes(title)),
    ),
  'the actual workbook contains the two time plots and paired scatter plot',
);
const paper = await t.pdfText(() => pdfButton.click(), 'line-waste');
ok(
  /Line X/.test(paper) &&
    /Material input/.test(paper) &&
    /Discarded waste/.test(paper) &&
    /unit and source/.test(paper) &&
    /1.50%/.test(paper) &&
    /Plot your observations/.test(paper) &&
    /Waste collection time/.test(paper),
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
await t.go('#/ai?new=1');
await chat
  .locator('.ai-box')
  .fill(
    'Make me a spc style documnet for lune soeed and waste correlation for units 2 production line start the speed from 1000 waste in kg with a way to link waste amount to waste type list2 types .. 1 type is bread waste 2nd type is dough waste both in kg',
  );
await chat.getByRole('button', { name: 'Send', exact: true }).click();
const split = chat
  .locator('.luna-file-receipt')
  .filter({ hasText: 'Unit 2 production line · Speed and waste by type' });
await split.waitFor();
await split.click();
await workbook.waitFor();
const archive = unzipSync(
  Uint8Array.from(
    await workbook.evaluate(async (a) =>
      Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer())),
    ),
  ),
);
const plots = Object.keys(archive)
  .filter((n) => /^xl\/charts\/chart\d+\.xml$/.test(n))
  .map((n) => strFromU8(archive[n]));
ok(
  plots.length === 5 &&
    ['Bread', 'Dough'].every((type) =>
      plots.some(
        (plot) => plot.includes(type + ' waste (kg) vs actual speed') && plot.includes('scatterChart'),
      ),
    ) &&
    /r="D5"[^>]*><v>1000<\/v>/.test(strFromU8(archive['xl/worksheets/sheet1.xml'])),
  'two kg series, five Excel charts and a numeric starting setpoint',
);
const kgPaper = await t.pdfText(() => pdfButton.click(), 'unit-two');
ok(
  [
    'Unit 2 production line',
    '1000',
    'Bread waste (kg)',
    'Dough waste (kg)',
    'LCL',
    'UCL',
    'Does waste change with actual speed',
  ].every((s) => kgPaper.includes(s)) && !/Material input|Waste rate/.test(kgPaper),
  'printed Unit 2 recording rows, kg headings and plotting page',
);
const saved = await page.evaluate(async () => {
  const { standingArtifacts } = await import('/src/colleague/htmlArtifacts.ts');
  return (await standingArtifacts())
    .filter((a) => a.format === 'observation-sheet' && a.title.startsWith('Unit 2'))
    .map((a) => ({ cid: a.conversationId, plots: a.html.includes('Does waste change with actual speed') }));
});
ok(saved.length === 1 && saved[0].cid && saved[0].plots, 'the second study has its own saved plotting pages');
await t.go('#/ai?c=' + encodeURIComponent(saved[0].cid));
await page.reload();
await split.waitFor({ timeout: 60000 });
ok(calls === 0, 'the split kg study is saved and reopened without model calls');
await creationJourney(t);
await t.finish('The printable recording sheet survives reopening.');
