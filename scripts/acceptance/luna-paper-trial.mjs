// Real UI, photo upload, persistence and arithmetic. Script only the vision response.
import { openApp } from '../lib/tocBrowser.mjs';
const t = await openApp({ width: 390, height: 844, mobile: true, args: ['--disable-gpu'] });
const { page, ok } = t;
await t.seed();
const calls = [];
const rows = [
  [1, '09:00–09:10', '09:12', '80', '100', '1', '', ''],
  [2, '09:10–09:20', '09:22', '90', '200', '?', '', ''],
  [3, '09:20–09:30', '09:32', '100', '100', '3', '', ''],
  [4, '09:30–09:40', '09:42', '110', '200', '8', '', ''],
];
let reference = '';
await page.route('**/functions/v1/assist', async (route) => {
  const b = route.request().postDataJSON();
  calls.push(b);
  const reply = JSON.stringify({
    pages: [{ photo: 'P1', title: 'Line X · Speed and waste', reference, units: 'packs/min', rows }],
  });
  return route.fulfill({ json: { ok: true, reply } });
});
await t.go('#/ai?new=1');
const chat = page.locator('[data-ai-slot="page"]');
const ask = async (words) => {
  await chat.locator('.ai-box').fill(words);
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
};
await ask('Make a sheet for Line X to track speed and waste');
await chat.locator('.luna-file-receipt').first().click();
const pdf = await t.pdfText(
  () => page.getByRole('button', { name: 'Download printable PDF' }).click(),
  'trial-return',
);
reference = pdf.match(/[0-9A-F]{8}-R1/)?.[0] ?? '';
ok(!!reference, 'the actual paper carries the saved study and revision');
await page.getByRole('button', { name: 'Close the work' }).click();
await page.reload();
const png = await page.evaluate(
  ({ reference, rows }) => {
    const c = document.createElement('canvas');
    c.width = 1450;
    c.height = 650;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'black';
    ctx.font = '28px sans-serif';
    ctx.fillText('Line X · Speed and waste    Study ' + reference + '   packs/min', 25, 60);
    const left = [25, 105, 350, 510, 690, 875, 1050, 1180];
    ['Run', 'From - to', 'Waste at', 'Speed', 'Input kg', 'Waste kg', 'Waste %', 'Conditions'].forEach(
      (v, i) => ctx.fillText(v, left[i], 145),
    );
    ctx.fillStyle = '#162753';
    ctx.font = 'italic 25px serif';
    rows.forEach((row, n) => row.forEach((v, i) => ctx.fillText(String(v), left[i], 225 + n * 78)));
    return c.toDataURL().split(',')[1];
  },
  { reference, rows },
);
await page
  .getByLabel('Choose photos')
  .setInputFiles({ name: 'line-x.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
await page.locator('img.ai-photo').last().waitFor();
await ask("Here's the result from our trial from what we agreed on.");
const last = chat.locator('[data-trial-review]').last();
const wait = async (match) =>
  last
    .locator('p')
    .first()
    .filter({ hasText: match })
    .waitFor({ timeout: 15000 })
    .catch(async (e) => {
      console.log((await chat.innerText()).slice(-800), calls.length);
      throw e;
    });
await wait(/discarded waste.*run 2/i);
ok(
  calls.length === 1 &&
    calls[0].images.length === 1 &&
    calls[0].images[0].data.length > 500 &&
    !JSON.stringify(calls[0].turns).includes(reference),
  'a single photo and independent transcription request went to the scripted gateway',
);
ok(!(await last.innerText()).includes('Pearson'), 'uncertain handwriting prevents a result');
await page.reload();
await ask('Run 2 waste was 4 kg');
await wait(/readings and units right/);
ok(
  (await last.locator('tbody tr').nth(1).locator('td').nth(5).innerText()) === '4',
  'the operator correction replaces the unclear value',
);
await ask('Yes');
await wait(/Pearson r = 1.000/);
const answer = await last.innerText();
ok(
  (await last.locator('.trial-plot circle').count()) === 4 &&
    (await last.locator('details').textContent()).includes(
      'Make a sheet for Line X to track speed and waste',
    ),
  'the comparison shows the four confirmed points and original question',
);
ok(
  answer.includes('16 kg waste from 600 kg input (2.667%)') &&
    answer.includes('4% on run 4') &&
    answer.includes('does not establish cause'),
  'weighted waste and correlation use corrected readings, with no causal claim',
);
await page.reload();
await wait(/Pearson r = 1.000/);
const saved = await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const { standingArtifacts } = await import('/src/colleague/htmlArtifacts.ts');
  const a = (await standingArtifacts()).find((f) => f.format === 'observation-sheet');
  const { facts } = await db.getStudy(a.conversationId);
  const trial = facts.turns.filter((t) => t.trial?.confirmed).pop()?.trial;
  const photo = facts.turns.find((t) => t.id === trial?.rows[1].photoId);
  return {
    bound: trial?.fileId === a.id && trial?.revision === a.reportVersion,
    corrected: trial?.rows[1].cells[4],
    original: !!(photo?.media && (await db.getBlob(photo.media.blobKey))),
  };
});
ok(
  saved.bound && saved.corrected === '4' && saved.original && calls.length === 1,
  'the saved check is bound to the plan and original image, without another model call',
);
await t.finish('Paper trial return');
