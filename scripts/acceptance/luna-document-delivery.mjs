// Read-only tools and future-tense narration must not count as a delivered document.
import assert from 'node:assert/strict';
import { openApp } from '../lib/tocBrowser.mjs';
import { documentExam } from '../eval/document.mjs';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';

const t = await openApp({ width: 390, height: 844, mobile: true, args: ['--disable-gpu'] });
const { page } = t;
const promise = "I'll check the speed-and-waste sheet, then put it up as the document for you to confirm.";
const calls = [];
const plan = [
  {
    ok: true,
    calls: [
      { id: 'read', name: 'draft_state', input: {} },
      { id: 'describe', name: 'describe_faultline', input: { name: 'sheet' } },
    ],
    assistant: { v: 1 },
  },
  { ok: true, reply: promise },
  {
    ok: true,
    calls: [
      {
        id: 'save',
        name: 'build_report',
        input: {
          title: 'Cell 8 sleeve change',
          sections: [
            {
              kind: 'text',
              heading: 'Sign-off',
              text: 'Incoming lead and outgoing lead sign the artwork revision and batch. Stop if there is a mismatch.',
            },
          ],
        },
      },
    ],
    assistant: { v: 1 },
  },
  { ok: true, reply: 'Your sleeve change is ready.' },
];
try {
  await t.seed();
  await page.route('**/functions/v1/assist', async (r) => {
    calls.push(r.request().postDataJSON());
    return r.fulfill({ json: plan.shift() ?? { ok: false, why: 'Unexpected request' } });
  });
  const outcome = await documentExam(t);
  assert.equal(outcome.score, '1/1');
  assert.equal(calls.length, 4);
  assert.match(JSON.stringify(calls[2].turns), /No document was saved/);
  assert.doesNotMatch(outcome.turns[0].reply, /I'll check/);
  console.log('PASS read-only tool results led to a single saved document after one bounded continuation');
  const cid = 'sheet-delivery';
  await page.evaluate(
    async ({ cid, promise }) => {
      const { newConversation } = await import('/src/colleague/conversation.ts');
      const { putStudy } = await import('/src/db.ts');
      const c = newConversation({ id: cid, name: 'Trial', at: Date.now() });
      const title = 'Unit 2 speed and waste';
      c.facts.drafts = [
        {
          id: 'fixture',
          kind: 'custom',
          key: 'custom',
          status: 'draft',
          at: 1,
          title,
          scope: {},
          values: {},
          structure: {
            title,
            purpose: 'Track the speed and waste correlation',
            sections: [
              {
                id: 'run',
                title: 'Run',
                fields: [
                  { id: 'speed', label: 'Running speed', type: 'number' },
                  { id: 'waste', label: 'Waste kg', type: 'number' },
                ],
              },
            ],
          },
        },
      ];
      c.facts.turns = [
        {
          at: 1,
          id: 'prior',
          kind: 'said',
          heard: 'Make me a document for Unit 2 to record speed and waste.',
        },
        { at: 2, id: 'promise', kind: 'reply', text: promise },
      ];
      await putStudy(c);
    },
    { cid, promise },
  );
  await t.go('#/ai?c=' + cid);
  const chat = page.locator('[data-ai-slot="page"]');
  await chat.locator('.ai-box').fill('Yeah.');
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
  const receipt = chat.locator('.luna-file-receipt').filter({ hasText: /Unit 2.*Speed and waste/i });
  await receipt.first().waitFor({ timeout: 10000 });
  await page.reload();
  await receipt.first().click();
  const frame = page.frameLocator('[data-artifact-preview]');
  await frame.locator('[data-plot-example] svg').first().waitFor({ timeout: 10000 });
  assert.equal(await frame.locator('[data-plot-example] svg').count(), 3);
  await frame.getByText('Plot your own readings').click();
  for (const [i, v] of ['08:10', '08:15', '150', '240', '6'].entries())
    await frame.locator('[data-plot-try] input').nth(i).fill(v);
  await frame.getByText('2.50%', { exact: true }).waitFor({ timeout: 6000 });
  assert.equal(await frame.locator('[data-my-plots] circle').count(), 3);
  const text = await t.pdfText(
    () => page.getByRole('button', { name: 'Download printable PDF' }).click(),
    'unit-study',
  );
  assert.match(text, /FICTIONAL DATA/);
  assert.match(text, /Unit 2/);
  assert.match(text, /Plot your observations/);
  const grab = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download plotting workbook' }).click();
  const files = unzipSync(await readFile(await (await grab).path()));
  assert.equal(Object.keys(files).filter((f) => /^xl\/charts\/chart\d+\.xml$/.test(f)).length, 3);
  assert.match(new TextDecoder().decode(files['xl/sharedStrings.xml']), /Unit 2  \|  Speed and waste/);
  assert.equal(calls.length, 4);
  const saved = await page.evaluate(async (id) => {
    const { standingArtifacts } = await import('/src/colleague/htmlArtifacts.ts');
    return (await standingArtifacts()).filter((a) => a.conversationId === id).map((a) => a.title);
  }, cid);
  assert.deepEqual(saved, ['Unit 2 · Speed and waste']);
  console.log(
    'PASS the pending draft produced one reopening artifact, three plots, a 2.50% check, a printable study and a workbook with three charts',
  );
} finally {
  await t.browser.close();
}
