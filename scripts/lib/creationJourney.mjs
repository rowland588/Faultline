import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { jsPDF } from 'jspdf';
import assert from 'node:assert/strict';
export async function creationJourney(t) {
  const { page } = t;
  const cid = 'media-lifecycle-test';
  await page.evaluate(async (id) => {
    const { putStudy } = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    await putStudy(newConversation({ id, at: Date.now(), name: 'Fixture handover' }));
  }, cid);

  const queue = [],
    calls = [];
  await page.route('**/functions/v1/assist', (route) => {
    calls.push(route.request().postDataJSON());
    return queue.length ? route.fulfill({ json: queue.shift() }) : route.abort();
  });
  await t.go('#/ai?c=' + cid);
  page.setDefaultTimeout(45000);
  const send = async (text) => {
    await page.locator('.ai-box:visible').fill(text);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
  };
  const saved = () =>
    page.evaluate(async (id) => {
      const { getStudy } = await import('/src/db.ts');
      const { outputsOfConversation } = await import('/src/capabilities/data.ts');
      const { draftsOf } = await import('/src/capabilities/draftStore.ts');
      const chat = await getStudy(id);
      const { reports, artifacts } = outputsOfConversation(chat);
      return { reports, artifacts, drafts: draftsOf(chat) };
    }, cid);
  const waitFor = async (condition) => {
    for (let i = 0; i < 80; i++) {
      const data = await saved();
      if (condition(data)) return data;
      await page.waitForTimeout(350);
    }
    throw Error('Condition failed: ' + condition);
  };
  await send('Make a process confirmation document for a meeting');
  const meeting = await waitFor((data) =>
    data.reports.some((a) => a.title === 'Meeting process confirmation'),
  );
  assert.match(meeting.reports[0].sections[1].text, /Due date/);
  console.log('PASS saved six-column meeting confirmation');
  await send('Make an SPC sheet for coating thickness in mm');
  const coating = await waitFor((data) => data.reports.some((r) => r.title.includes('coating thickness')));
  assert.match(coating.reports.at(-1).sections[1].heading, /moving range/);
  console.log('PASS independent thickness chart and separate meeting report');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  [
    '5 Checking packaging labels',
    '1. Compare the label to the approved sample.',
    '2. Check all six lines of the date code.',
    '3. Record the result in the amber log.',
  ].forEach((line, i) => pdf.text(line, 42, 62 + i * 23));
  await page
    .locator('input[type=file][aria-label="Choose a factory document"]')
    .setInputFiles({
      name: 'Packing-check.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(pdf.output('arraybuffer')),
    });
  await page.locator('[data-document-look]').last().waitFor();
  await send('Turn this uploaded document into a work instruction and save as HTML');
  const instruction = await waitFor((data) => data.reports.some((r) => r.title.includes('work instruction')));
  assert.match(JSON.stringify(instruction.reports.at(-1)), /amber log/);
  assert.match(JSON.stringify(instruction.reports.at(-1)), /Packing-check.pdf/);
  const work = instruction.reports.at(-1);
  assert.equal(work.purpose, 'instruction');
  const artifact = () => page.evaluate(async (reportId) => {
    const { standingArtifacts } = await import('/src/colleague/htmlArtifacts.ts');
    return (await standingArtifacts()).filter(a => a.reportId === reportId);
  }, work.id);
  const preview = page.locator('[data-artifact-preview]');
  await preview.waitFor({state:'attached'});
  if (!await preview.isVisible()) {
    await page.locator('.luna-file-receipt').filter({hasText:'Packing-check'}).last().click();
  }
  await preview.waitFor();
  await page.frameLocator('[data-artifact-preview]').getByText(/Record the result in the amber log/).first().waitFor();
  const web = await artifact();
  assert.equal(web.length, 1);
  assert.match(web[0].html, /Draft work instruction/);
  assert.match(web[0].html, /amber log/);
  assert.doesNotMatch(web[0].html, /Lesson ·|1\. Compare the label|coating thickness|Meeting process confirmation/);
  await page.getByRole('button', { name: 'Close the work' }).click();
  await page.locator('.ai-work.is-open').waitFor({ state: 'hidden' });
  const card = page.locator('[data-report="' + work.id + '"]').first();
  await card.locator('.ai-report-download summary').click();
  const printed = await t.pdfText(() => card.locator('[data-report-pdf]').click(), 'instruction');
  assert.match(printed, /DRAFT WORK INSTRUCTION/);
  assert.match(printed, /amber log/);
  assert.doesNotMatch(printed, /1\s+1\. Compare/);
  console.log('PASS the uploaded PDF produced a single numbered draft, printable and saved as HTML');
  assert.equal(calls.length, 0);
  const sourceId = await page.evaluate(async (id) => {
    const { getStudy } = await import('/src/db.ts');
    return (await getStudy(id)).facts.actions.find((a) => a.name === 'document_look').refs[0].id;
  }, cid);
  await send('Write a briefing using Missing-check.pdf');
  await page
    .getByText(/couldn’t find every file named/)
    .last()
    .waitFor();
  assert.equal(calls.length, 0);
  assert.equal((await saved()).reports.length, 3);
  console.log('PASS wrong filename cannot use the previous upload');
  queue.push(
    {
      ok: true,
      assistant: { v: 1, rounds: ['evidence'] },
      calls: [{ id: 'evidence', name: 'find_in_document', input: { documentId: sourceId, words: 'amber' } }],
    },
    {
      ok: true,
      assistant: { v: 1, rounds: ['create'] },
      calls: [
        {
          id: 'create',
          name: 'build_report',
          input: {
            title: 'Packaging review',
            sections: [{ heading: 'Before handover', kind: 'text', text: 'Check the amber log.' }],
          },
        },
      ],
    },
    { ok: true, reply: 'Review saved.' },
  );
  await send('Write a briefing using Packing-check.pdf');
  const evidence = await waitFor((data) => data.reports.some((r) => r.title === 'Packaging review'));
  assert.match(evidence.reports.at(-1).sourceNote, /Packing-check.pdf/);
  assert.ok(calls.slice(1).some((call) => JSON.stringify(call).includes('amber log')));
  console.log('PASS source file was read, cited and reused for a different output');
  await page.getByRole('button', { name: 'Close the work' }).click();
  await page.locator('.ai-work.is-open').waitFor({ state: 'hidden' });
  calls.length = 0;
  const tool = (id, labels) => ({
    ok: true,
    assistant: { v: 1, rounds: [id] },
    calls: [
      {
        id,
        name: 'create_sheet',
        input: {
          title: 'Editable confirmation',
          purpose: 'Check the tier meeting',
          sections: [
            {
              title: 'Checks',
              fields: [
                {
                  name: 'checks',
                  type: 'list',
                  label: 'Checks',
                  columns: labels.map((label, i) => ({ name: 'value' + i, type: 'text', label })),
                },
              ],
            },
          ],
        },
      },
    ],
  });
  queue.push(
    tool('bad', ['Routine', 'Notes']),
    tool('corrected', ['Standard', 'Observed', 'Decision', 'Owner', 'Due date', 'Recheck']),
    { ok: true, reply: 'The editable draft is ready.' },
  );
  await send('Create an online process confirmation form for a meeting');
  const online = await waitFor((data) => data.drafts.length > 0);
  assert.equal(online.drafts.length, 1);
  assert.equal(online.drafts[0].status, 'draft');
  assert.equal(online.drafts[0].structure.sections[0].fields[0].columns.length, 6);
  assert.match(JSON.stringify(calls[1]), /an owner/);
  assert.equal(online.reports.length, 4);
  console.log(
    'PASS incomplete form rejected before save, corrected editable draft saved once, no record approved',
  );
  await page.reload();
  await page.locator('.ai-box:visible').waitFor();
  const reopened = await saved();
  assert.equal(reopened.drafts[0].id, online.drafts[0].id);
  assert.deepEqual(reopened.reports, online.reports);
  assert.deepEqual((await artifact()).map(a => a.id), [web[0].id]);
  console.log('PASS same four reports and one editable draft after reload');

  const beforeCopies = calls.length;
  await send('Make a team briefing from the work instruction');
  const brief = (await waitFor(data => data.reports.some(r => r.purpose === 'briefing'))).reports.at(-1);
  assert.equal(brief.derivedFrom.id, work.id);
  assert.equal(brief.derivedFrom.version, work.version);
  const handout = page.locator('[data-report="' + brief.id + '"]').last();
  await handout.locator('.ai-report-download summary').click();
  const briefing = await t.pdfText(() => handout.locator('[data-report-pdf]').click(), 'briefing');
  assert.match(briefing, /amber log/);
  assert.match(briefing, /Check understanding/);
  console.log('PASS team briefing from an earlier instruction and rendered PDF');
  await send('Turn this briefing into slides');
  const deck = (await waitFor(data => data.reports.some(r => r.form === 'presentation'))).reports.at(-1);
  assert.equal(deck.derivedFrom.id, brief.id);
  await send('Rename this presentation to Packing review');
  const revised = await waitFor(data => data.reports.some(r => r.title === 'Packing review'));
  assert.equal(revised.reports.at(-1).id, deck.id);
  assert.equal(revised.reports.at(-1).version, deck.version + 1);
  assert.deepEqual(revised.reports.slice(0, -1), [...reopened.reports, brief]);
  assert.deepEqual(revised.reports.at(-1).sections, deck.sections);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-report="' + deck.id + '"]').last().locator('[data-report-pptx]').click(),
  ]);
  const zip = unzipSync(await readFile(await download.path()));
  const slides = Object.keys(zip).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).map(k => strFromU8(zip[k])).join(' ');
  assert.match(slides, /Packing review/);
  assert.match(slides, /amber log/);
  assert.match(slides, /Check understanding/);
  await page.reload();
  await page.locator('.ai-box:visible').waitFor();
  assert.deepEqual((await saved()).reports, revised.reports);
  assert.deepEqual(await artifact(), web);
  assert.equal(calls.length, beforeCopies);
  console.log('PASS PowerPoint content and independent rename, original reports and HTML intact after reload');
  const earlierSlides = page.locator('.ai-turn').filter({ has: page.locator('[data-report="' + work.id + '"]') })
    .getByRole('button', { name: 'Slides', exact: true });
  await earlierSlides.click();
  const separate = await waitFor(data => data.reports.length === revised.reports.length + 1);
  assert.deepEqual(separate.reports.slice(0, -1), revised.reports);
  const fromInstruction = separate.reports.at(-1);
  assert.equal(fromInstruction.derivedFrom.id, work.id);
  assert.equal(fromInstruction.derivedFrom.version, work.version);
  assert.equal(fromInstruction.form, 'presentation');
  assert.equal(fromInstruction.sections.length, work.sections.length);
  assert.equal(calls.length, beforeCopies);
  console.log('PASS Slides on an earlier reply uses that instruction even with a newer briefing and deck');
}
