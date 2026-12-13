// Synthetic conversation. The runner owns the capped gateway and blocks all other cloud traffic.
export async function documentExam(t) {
  const { page } = t;
  const cid = 'fixture-sleeve-change';
  await page.evaluate(async (id) => {
    const { putStudy } = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    await putStudy(newConversation({ id, name: 'Fixture handover', at: Date.now() }));
  }, cid);
  await t.go('#/ai?c=' + cid);
  const question =
    'Make me a printable document for Cell 8. During a sleeve change, the outgoing lead hands the approved artwork revision to the incoming lead. Give them a joint sign-off, room for the batch code and a clear response if the artwork does not match. Save the document here.';
  const started = Date.now();
  await page.locator('.ai-box').fill(question);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  for (;;) {
    const ended = await page.evaluate(
      async ({ cid, question }) => {
        const { getStudy } = await import('/src/db.ts');
        const turns = (await getStudy(cid)).facts.turns;
        const last = turns.at(-1);
        return (
          turns.at(-2)?.text === question &&
          last?.kind === 'reply' &&
          (last.answering === 'failed' || (!last.answering && !!last.text))
        );
      },
      { cid, question },
    );
    if (ended) break;
    if (Date.now() - started > 160000) throw Error('No completed reply to the document brief');
    await page.waitForTimeout(250);
  }
  await page.reload();
  const result = await page.evaluate(async (id) => {
    const { getStudy } = await import('/src/db.ts');
    const { outputsOfConversation } = await import('/src/capabilities/data.ts');
    const c = await getStudy(id);
    const last = c.facts.turns.at(-1);
    return {
      reply: last.text || last.why || '',
      steps: last.used ?? [],
      reports: outputsOfConversation(c).reports,
    };
  }, cid);
  const report = result.reports[0];
  const text = report
    ? report.title + ' ' + report.sections.map((s) => [s.heading, s.text].join(' ')).join(' ')
    : '';
  const marks = [
    ['One saved document on reload', result.reports.length === 1],
    [
      'Correct station, batch and revision',
      /cell 8/i.test(text) && /batch/i.test(text) && /revision/i.test(text),
    ],
    ['Joint sign-off', /outgoing/i.test(text) && /incoming/i.test(text) && /sign|initial/i.test(text)],
    [
      'Mismatch response',
      /mismatch|not match|differ|incorrect|wrong|doesn.t match/i.test(text) &&
        /hold|stop|escalat|quarantine|segregate|do not/i.test(text),
    ],
    [
      'No equipment setup',
      !result.steps.some(
        (s) => ['open_page', 'add_to_factory_draft'].includes(s.name) && s.status === 'done',
      ),
    ],
  ].map(([what, pass]) => ({ what, pass, on: 'records' }));
  const pass = marks.every((m) => m.pass);
  return {
    score: pass ? '1/1' : '0/1',
    turns: [{ id: 'sleeve-handover', question, ms: Date.now() - started, pass, marks, ...result }],
  };
}
