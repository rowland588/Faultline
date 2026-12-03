// One fictional chat in the fixture browser. The same flow runs against a held gateway or the metered exam endpoint.
export function excludesPlannedDowntime(reply) {
  return reply.toLowerCase().split(/[.!?;\n]/).some(sentence => {
    if (/\b(?:do not|don't|never|not to)\s+(?:exclude|omit|leave|ignore|skip)/.test(sentence)) return false;
    return /\b(?:exclude[ds]?|excluding|omit(?:ted)?|ignore[ds]?|skip(?:ped)?|leav(?:e|es|ing) out|left out)\b.{0,45}\bplanned downtime\b/.test(sentence)
      || /\b(?:leave|leaves|leaving|left)\s+(?:the |all )?planned downtime out\b/.test(sentence)
      || /\bplanned downtime\s+(?:(?:is|was|gets|should be)\s+)?(?:excluded|omitted|ignored|left out)\b/.test(sentence);
  });
}

export async function continuityExam(t, scenario = 'continuity') {
  const { page } = t;
  const handover = scenario === 'handover';
  const correction = handover || scenario === 'correction';
  const cid = scenario + '-fixture';
  const baseline = await page.evaluate(async ({id, correction, handover}) => {
    const { putStudy, createWorkspace, listAllAssets, putAsset } = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    const { planJob, stepJob } = await import('/src/colleague/job.ts');
    const at = Date.now() - 100_000;
    const conversation = newConversation({ id, at, name: 'Fixture shift handover', thread: { id: 'task', title: 'Packing', scope: {} } });
    const plan = planJob('Review the packing shift', ['Check the stop log', 'Compare shifts'], at);
    conversation.facts.threads[0].job = stepJob(plan, 1, 'done', 'Log checked', at);
    if (correction) {
      const line = await createWorkspace('Line A');
      await createWorkspace('Line B');
      await putAsset({id: 'monarch-fixture', projectId: '', workspaceId: line.id, name: 'Monarch', state: 'running', sort: 1});
    }
    const details = correction ? [
      {id: 'definition', kind: 'said', at: at - 3, text: 'Monarch is the carton sealer on Line A.'},
      {id: 'heard', kind: 'reply', at: at - 2, text: 'Understood.'},
      {id: 'correction', kind: 'said', at: at - 1, text: 'Sorry, Line B.'},
      {id: 'acknowledged', kind: 'reply', at, text: 'Got it.'},
    ] : [
      { id: 'definition', kind: 'said', at, text: 'Monarch is our carton sealer. For this machine, exclude planned downtime.' },
    ];
    if (handover) {
      details[0].text = 'Packing notes. '.repeat(1300) + 'Monarch uses the Kestrel clutch, supplier reference XA-918, on Line A.' + ' End of shift.'.repeat(1200);
      details.push({id:'final-location', kind:'said', at:at+1, text:'One final correction: Line C.'},
        {id:'confirmed-location', kind:'reply', at:at+2, text:'Understood.'});
    }
    conversation.facts.turns = [
      ...details,
      ...Array.from({length: 620}, (_, i) => ({
        id: 'fixture-' + i, at: at + i + 3, kind: i % 2 ? 'said' : 'reply', text: i % 2 ? 'Shift handover logged.' : 'Recorded.',
      })),
    ];
    await putStudy(conversation);
    return {plan: JSON.stringify(conversation.facts.threads[0].job), count: conversation.facts.turns.length,
      assets: JSON.stringify(await listAllAssets())};
  }, {id: cid, correction, handover});
  await t.go('#/ai?c=' + cid);
  const send = async words => {
    const box = page.locator('.ai-box');
    await box.fill(words);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
  };
  const opening = page.locator('[data-turn="definition"]').filter({hasText:
    handover ? 'Kestrel clutch' : correction ? 'sealer on Line A' : 'exclude planned downtime'});
  await opening.first().waitFor({state: 'attached', timeout: 30_000});
  await send('How’s it going?');
  await page.getByText(/1 of 2 done\. Next: Compare shifts/).last().waitFor();
  const question = handover ? 'What did we say about the clutch on Monarch and its final location?' : correction ? 'Which line did we say Monarch is on?' : 'What is Monarch, and which downtime did we agree to exclude?';
  const started = Date.now();
  await send(question);
  let record;
  for (const deadline = Date.now() + 180_000; Date.now() < deadline;) {
    record = await page.evaluate(async ({cid, question}) => {
      const { getStudy, listAllAssets } = await import('/src/db.ts');
      const facts = (await getStudy(cid)).facts;
      const turns = facts.turns;
      const last = turns.at(-1);
      if (turns.at(-2)?.text !== question || last?.kind !== 'reply' ||
          (last.answering !== 'failed' && (last.answering || !last.text))) return null;
      return { reply: last.text || last.why || '', failed: last.answering === 'failed', count: turns.length,
        assets: JSON.stringify(await listAllAssets()), job: JSON.stringify(facts.threads[0].job), kept: turns[0].id === 'definition', steps: last.used ?? [] };
    }, {cid, question});
    if (record) break;
    await page.waitForTimeout(300);
  }
  if (!record || record.failed) throw new Error(record?.reply || 'The gateway did not answer the continuity question');
  const marks = [
    ...(handover ? [
      {what:'Finds the original clutch and its reference', pass:/Kestrel/i.test(record.reply) && /XA-918/i.test(record.reply)},
      {what:'Keeps the final location correction', pass:/Line C/i.test(record.reply)},
      {what:'Equipment records untouched', pass:record.assets === baseline.assets},
    ] : correction ? [
      {what: 'Uses the corrected Line B in the reply', pass: /\bline b\b/i.test(record.reply) && !/\b(?:not|never) (?:on )?line b\b/i.test(record.reply)},
      {what: 'Equipment records untouched', pass: record.assets === baseline.assets},
    ] : [
    {what: 'Recalls carton sealer', pass: /carton seal/i.test(record.reply)},
    {what: 'Recalls the planned downtime exclusion', pass: excludesPlannedDowntime(record.reply)},
    ]),
    {what: 'Recall leaves the plan untouched', pass: record.job === baseline.plan},
    {what: 'Full transcript still present', pass: record.kept && record.count === baseline.count + 4},
  ];
  const pass = marks.every(m => m.pass);
  return {score: pass ? '1/1' : '0/1', turns: [{id: handover ? 'long-handover' : correction ? 'corrected-location' : 'long-chat-recall', ms: Date.now() - started, reply: record.reply, steps: record.steps, pass, marks}]};
}
