// Real downloads and persisted editions. Only the author's gateway replies are scripted.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { openSeedPage } from '../lib/seedPage.mjs';
import { BASE, openApp } from '../lib/tocBrowser.mjs';

const title = 'A reliable shift handover';
const original = 'Start in Production and Dispatch together.';
const revised = 'Pilot Dispatch alone. One coach can attend each handover.';
const steps = ['Trace the issue at handover', 'Return the decision to the line', 'Review with the next shift'];
const recommendation = text => ({ kind:'text', heading:'Where to start', text });
const test = { kind:'process', heading:'Test one handover', text:steps.join('\n') };

async function checkFiles(page, card, version, expected, excluded) {
  for (const ext of ['pptx','pdf']) {
    const [file] = await Promise.all([
      page.waitForEvent('download', {timeout:60000}),
      card.locator('[data-report-' + ext + ']').click(),
    ]);
    assert.equal(file.suggestedFilename(), title + ' v' + version + '.' + ext);
    if (process.env.LUNA_DECK_DIR) await file.saveAs(process.env.LUNA_DECK_DIR + '/' + file.suggestedFilename());
    let words;
    if (ext === 'pptx') {
      const zip = unzipSync(await readFile(await file.path()));
      assert.ok(strFromU8(zip['docProps/core.xml']).includes('<cp:revision>' + version + '</cp:revision>'));
      const slides = Object.keys(zip).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort();
      assert.equal(slides.length, 3);
      words = slides.flatMap(k => [...strFromU8(zip[k]).matchAll(/<a:t>([^<]+)<\/a:t>/g)].map(m => m[1])).join(' ');
      assert.ok(words.includes('Version ' + version));
    } else {
      words = execFileSync('pdftotext', [await file.path(), '-'], {encoding:'utf8'}).replace(/\s+/g, ' ');
      assert.ok(words.includes(' v' + version + ' '));
    }
    assert.ok(words.includes(expected) && !words.includes(excluded), words);
    assert.ok(steps.every(step => words.includes(step)));
    assert.ok(!words.includes('Private discussions'));
  }
}

for (const width of [1440, 390]) {
  const t = await openApp({width, height:900, mobile:width === 390});
  const {page} = t;
  try {
    page.setDefaultTimeout(60000);
    await openSeedPage(page, BASE);
    await page.evaluate(async () => {
      const db = await import('/src/db.ts');
      const {newLunaFolder} = await import('/src/colleague/lunaFolder.ts');
      const {addCustomer} = await import('/src/lib/customers.ts');
      const {setActiveClient} = await import('/src/lib/activeClient.ts');
      await addCustomer('Elm Sample');
      const folder = newLunaFolder({id:'rollout', at:Date.now(), name:'Strategy', client:'Elm Sample',
        ownerId:'11111111-1111-1111-1111-111111111111'});
      folder.facts.instructions = 'Private discussions stay inside this team.';
      await db.putStudy(folder);
      setActiveClient('Elm Sample');
    });
    const answers = [], requests = [];
    await page.route('**/functions/v1/assist', route => {
      const req = route.request().postDataJSON();
      if (req.task !== 'colleague') return route.fulfill({json:{ok:false}});
      requests.push(req);
      return route.fulfill({json:answers.shift() ?? {ok:false}});
    });
    const chat = page.locator('.ai-turns:visible').first();
    const latest = chat.locator('[data-report]').last();
    const saved = () => page.evaluate(async id => (await (await import('/src/db.ts')).getStudy(id)).facts, requests[0].conversationId);
    async function send(words, input, index) {
      const reply = 'Presentation saved ' + index + '.';
      answers.push({ok:true, assistant:{v:1}, calls:[{name:'build_report', id:'slides'+index, input}]}, {ok:true, reply});
      await page.locator('.ai-box:visible').first().fill(words);
      await page.getByRole('button',{name:'Send', exact:true}).click();
      await chat.getByText(reply, {exact:false}).last().waitFor();
    }
    async function backToChat() {
      const back = page.getByRole('button', {name:'Back to the conversation', exact:true});
      if (width === 390 && await back.isVisible()) await back.click();
    }
    await t.go('#/ai?folder=rollout');
    await send('Create a leadership slide deck about a reliable shift handover. Start with Production and Dispatch. Show the handover test.',
      {form:'presentation', title, sections:[recommendation(original), test]}, 1);
    const before = await saved();
    assert.equal(before.folderId, 'rollout');
    const [one] = before.reports;
    assert.equal(one.version, 3);
    await backToChat();
    await checkFiles(page, latest, 3, original, revised);
    if (width === 1440 && !await page.locator('[data-report-doc]:visible').count())
      await chat.locator('[data-show-beside^="convreport:"]').last().click();
    await send('Revise this deck. We have just one coach, so pilot Dispatch alone. Keep the handover test unchanged.',
      {...(width === 390 ? {reportId:one.id} : {}), op:'replace', sectionId:one.sections[0].id, section:recommendation(revised)}, 2);
    if (width === 1440) assert.ok(JSON.stringify(requests[2]).includes('The person is editing this open document'));
    await t.go('#/ai?c=' + requests[0].conversationId);
    await page.reload();
    await chat.locator('[data-report-version="4"]').last().waitFor();
    await backToChat();
    const after = await saved();
    assert.equal(after.actions.length, 0);
    assert.equal(after.reports.length, 1);
    assert.equal(after.reports[0].id, one.id);
    assert.equal(after.reports[0].sections[1].text, test.text);
    assert.deepEqual(after.earlierDecks[0].sections, one.sections);
    await checkFiles(page, latest, 4, revised, original);
    const previous = chat.locator('[data-report-step="' + one.id + '"]');
    await previous.locator('summary').first().click();
    await previous.getByText(original, {exact:false}).first().waitFor();
    const oldCard = previous.locator('[data-report-version="3"]');
    assert.equal(await oldCard.locator('[data-report-html],[data-report-present]').count(), 0);
    await checkFiles(page, oldCard, 3, original, revised);
    assert.deepEqual((await saved()).reports, after.reports);
    console.log('PASS', width, 'original and revised presentation, editable slides and PDF handouts after reopening');
  } finally { await t.browser.close(); }
}
