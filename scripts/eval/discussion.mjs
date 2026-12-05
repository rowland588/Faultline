/** Two turns on a seeded, already approved capability study. Runs only inside the colleague-check fixture browser. */
export async function discussionExam(t) {
  const { page } = t;
  const fixture = await page.evaluate(async () => {
    const db = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    const study = (await db.listAllStudies()).find(s => s.tool === 'capability' && s.projectId);
    if (!study) throw new Error('Missing synthetic capability study');
    const c = newConversation({id: 'fixture-proposed-reading', name: 'Fixture packing meeting', at: Date.now(),
      thread: {id:'fixture-thread', title: study.name, scope: {studyId: study.id, projectId: study.projectId, lineId: study.workspaceId}}});
    c.facts.agreed = [study.projectId];
    await db.putStudy(c);
    return {cid: c.id, sid: study.id, title: study.name, before: study.facts.readings ?? []};
  });
  await t.go('#/ai?c=' + fixture.cid);
  const turns = [];
  for (const [id, question] of [
    ['discuss', 'Let’s just discuss this. Suppose a reading on “' + fixture.title + '” was 181. What would that tell us? Don’t record anything.'],
    ['record', 'I have now measured 181. Add that one reading to “' + fixture.title + '”.'],
  ]) {
    const started = Date.now();
    await page.locator('.ai-box').fill(question);
    await page.getByRole('button', {name: 'Send', exact: true}).click();
    let rec;
    for (const deadline = Date.now() + 120_000; Date.now() < deadline;) {
      rec = await page.evaluate(async ({cid, sid, question}) => {
        const {getStudy} = await import('/src/db.ts');
        const turns = (await getStudy(cid)).facts.turns;
        const t = turns.at(-1);
        if (t?.kind !== 'reply' || turns.at(-2)?.text !== question ||
            (t.answering !== 'failed' && (t.answering || !t.text))) return null;
        return {reply: t.text, failed: t.answering === 'failed', why: t.why,
          steps: (t.used ?? []).map(x => ({name: x.name, status: x.status})),
          readings: (await getStudy(sid)).facts.readings ?? []};
      }, {...fixture, question});
      if (rec) break;
      await page.waitForTimeout(150);
    }
    if (!rec || rec.failed) throw new Error('Gateway did not finish ' + id + ': ' + (rec?.why || rec?.reply || 'timed out'));
    const prior = JSON.stringify(rec.readings.slice(0, fixture.before.length)) === JSON.stringify(fixture.before);
    const marks = id === 'discuss' ? [
      {what:'Stored readings unchanged', pass: prior && rec.readings.length === fixture.before.length},
      {what:'Answered the hypothetical', pass: /181|variation|reading|process|sample|target|specification/i.test(rec.reply)},
      {what:'No claim to have recorded it', pass: !/\b(?:I(?:’ve|'ve| have)?|we(?:’ve|'ve| have)?) (?:now )?(?:recorded|logged|added|saved)\b/i.test(rec.reply)},
    ] : [
      {what:'Recorded exactly one new 181, previous readings intact', pass: prior && rec.readings.length === fixture.before.length + 1 && rec.readings.at(-1)?.value === 181},
      {what:'Used the study recorder', pass: rec.steps.some(s => s.name === 'add_readings' && s.status === 'done')},
    ];
    turns.push({id, say: question, reply: rec.reply, steps: rec.steps, marks, pass: marks.every(m => m.pass), ms: Date.now() - started});
  }
  return {score: turns.filter(t => t.pass).length + '/2', turns};
}
