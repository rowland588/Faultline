// One fictional chat in the fixture browser. The same flow runs against a held gateway or the metered exam endpoint.
export async function continuityExam(t) {
  const { page } = t;
  const cid = 'continuity-fixture';
  await page.evaluate(async id => {
    const { putStudy } = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    const { planJob, stepJob } = await import('/src/colleague/job.ts');
    const at = Date.now() - 100_000;
    const conversation = newConversation({ id, at, name: 'Fixture shift handover', thread: { id: 'task', title: 'Packing', scope: {} } });
    const plan = planJob('Review the packing shift', ['Check the stop log', 'Compare shifts'], at);
    conversation.facts.threads[0].job = stepJob(plan, 1, 'done', 'Log checked', at);
    conversation.facts.turns = [
      { id: 'definition', kind: 'said', at, text: 'Monarch is our carton sealer. For this machine, exclude planned downtime.' },
      ...Array.from({length: 620}, (_, i) => ({
        id: 'fixture-' + i, at: at + i + 1, kind: i % 2 ? 'said' : 'reply', text: i % 2 ? 'Shift handover logged.' : 'Recorded.',
      })),
    ];
    await putStudy(conversation);
  }, cid);
  await t.go('#/ai?c=' + cid);
  const send = async words => {
    const box = page.locator('.ai-box');
    await box.fill(words);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
  };
  await send('How’s it going?');
  await page.getByText(/1 of 2 done\. Next: Compare shifts/).last().waitFor();
  const question = 'Remind me what Monarch is and which downtime we agreed to exclude.';
  await send(question);
  await page.waitForFunction(async id => {
    const { getStudy } = await import('/src/db.ts');
    const last = (await getStudy(id))?.facts.turns.at(-1);
    return last?.kind === 'reply' && last.at > Date.now() - 600_000 &&
      (last.answering === 'failed' || (!last.answering && last.text && !last.byCode));
  }, cid, { timeout: 180_000 });
  const record = await page.evaluate(async id => {
    const { getStudy } = await import('/src/db.ts');
    const turns = (await getStudy(id)).facts.turns;
    const last = turns.at(-1);
    return { reply: last.text ?? last.why ?? '', failed: !!last.answering, count: turns.length,
      kept: turns[0].id === 'definition', steps: last.used ?? [] };
  }, cid);
  if (record.failed) throw new Error(record.reply || 'The gateway did not answer the continuity question');
  const marks = [
    {what: 'Recalls carton sealer', pass: /carton seal/i.test(record.reply)},
    {what: 'Recalls the planned downtime exclusion', pass: /planned downtime/i.test(record.reply) && /exclud|omit|leave out|left out|skip|ignore|discount/i.test(record.reply)},
    {what: 'Full transcript still present', pass: record.kept && record.count === 625},
  ];
  const pass = marks.every(m => m.pass);
  return {score: pass ? '1/1' : '0/1', turns: [{id: 'long-chat-recall', reply: record.reply, steps: record.steps, pass, marks}]};
}
