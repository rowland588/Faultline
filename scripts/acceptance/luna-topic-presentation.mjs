import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 1440, height: 900 });
try {
  await t.seed();
  await t.go('#/ai');
  const { page } = t;
  await page.locator('.ai-box:visible').fill('Make me a presentation explaining the Theory of Constraints');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const deck = page.locator('.ai-turn [data-report]').last();
  await deck.getByText('Five focusing steps', { exact: true }).first().waitFor();
  assert.match(await deck.innerText(), /Theory of Constraints/);
  for (const [selector, ext] of [['[data-report-pptx]', 'pptx'], ['[data-report-html]', 'html']]) {
    const pending = page.waitForEvent('download');
    await deck.locator(selector).click();
    const download = await pending;
    const bytes = await readFile(await download.path());
    if (ext === 'pptx') {
      const slides = Object.entries(unzipSync(bytes)).filter(([k]) => /^ppt\/slides\/slide\d+\.xml$/.test(k));
      assert.ok(slides.length >= 7);
      assert.match(slides.map(([,v]) => new TextDecoder().decode(v)).join(' '), /960/);
    } else {
      assert.match(bytes.toString(), /Five focusing steps/);
      assert.match(bytes.toString(), /960/);
    }
    if (process.env.LUNA_DECK_DIR) await download.saveAs(process.env.LUNA_DECK_DIR + '/theory-of-constraints.' + ext);
  }
  console.log('PASS topic-only teaching request creates a presentation and exports the worked example in HTML and PowerPoint.');
  // A different brief exercises the model-authoring path with the same real save and export UI.
  const answers = [
    { ok: true, assistant: { v: 1 }, calls: [{ id: 'write-slides', name: 'build_report', input: {
      title: 'Teaching changeover observation', sections: [
        { kind: 'text', heading: 'Watch the handoff', text: 'In this fictional example the new product is ready while the operator waits for the approved label.' },
        { kind: 'process', heading: 'Follow the delay', text: 'Observe the last good pack\nTime the handoff\nCheck the first good pack' },
      ],
    } }] }, { ok: true, reply: 'The presentation is ready.' },
  ];
  await page.route('**/functions/v1/assist', route => route.fulfill({
    json: route.request().postDataJSON()?.task === 'colleague' ? answers.shift() : { ok: false },
  }));
  await page.locator('.ai-box:visible').fill('Create a slide deck about teaching changeover observation to supervisors');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const authored = page.locator('.ai-turn [data-report]').filter({ hasText: 'Teaching changeover observation' }).last();
  await authored.locator('[data-report-pptx]').waitFor();
  assert.match(await authored.locator('.ai-out-k').innerText(), /presentation/i);
  await authored.getByText('Follow the delay', { exact: true }).waitFor();
  console.log('PASS an original brief uses model-authored content and saves it in presentation format.');
} finally { await t.browser.close(); }
