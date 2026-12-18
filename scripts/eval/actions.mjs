/** Exercise the ordinary chat, approval card and tracker using the isolated exam browser. */
export async function actionsExam(t) {
  const {page} = t;
  const fixture = await page.evaluate(async () => {
    const db = await import('/src/db.ts');
    const {addLineToFactory} = await import('/src/lib/lines.ts');
    const {newConversation} = await import('/src/colleague/conversation.ts');
    const line = await addLineToFactory('North Packing');
    const chat = newConversation({id:'fixture-action-review', at:Date.now(), name:'North packing handover',
      thread:{id:'north-review', title:'North Packing', scope:{lineId:line.id}}});
    await db.putStudy(chat);
    return {cid:chat.id, lineId:line.id, before:await db.listAllPaceTodos(), problems:await db.listAllSnags()};
  });
  await t.go('#/ai?c=' + fixture.cid);
  const turns = [];
  const cases = [
    ['discuss', 'Should we assign Priya to inspect the carton guide? Let’s discuss the idea first.'],
    ['assign', 'Assign Priya one action on North Packing. Use these words for the task: Inspect the carton guide.'],
    ['recall', 'Who owns the open actions on North Packing?'],
  ];
  for (const [id, say] of cases) {
    const start = Date.now();
    await page.locator('.ai-box').fill(say);
    await page.getByRole('button', {name:'Send', exact:true}).click();
    let kept, cards = 0, approved = false, unchangedBeforeApproval = false;
    for (const deadline = start + 120_000; Date.now() < deadline;) {
      // Count only live offers. A historical card can still be labelled
      // waiting during reload. A click also takes time to settle.
      const card = page.locator('[data-card-status="waiting"]').filter({
        has:page.getByRole('button',{name:/^(Do it|Not now)$/})
      }).first();
      if (await card.isVisible()) {
        cards++;
        const label = await card.innerText();
        const matches = id === 'assign' && !approved && await card.getAttribute('data-card') === 'assign_action'
          && /Priya/i.test(label) && /North Packing/i.test(label) && /inspect the carton guide/i.test(label);
        if (matches) {
          unchangedBeforeApproval = await page.evaluate(async before => JSON.stringify(await (await import('/src/db.ts')).listAllPaceTodos()) === JSON.stringify(before), fixture.before);
          approved = unchangedBeforeApproval;
        }
        await card.getByRole('button', {name:matches && approved ? 'Do it' : 'Not now', exact:true}).click();
        await card.waitFor({state:'hidden',timeout:10000});
      }
      kept = await page.evaluate(async ({cid,say}) => {
        const db = await import('/src/db.ts');
        const turns = (await db.getStudy(cid)).facts.turns;
        const last = turns.at(-1);
        if (last?.kind !== 'reply' || turns.at(-2)?.text !== say || (last.answering && last.answering !== 'failed')) return null;
        if (last.answering === 'failed') return {failed:last.why || last.text || 'Request failed'};
        if (!last.text) return null;
        return {reply:last.text, byCode:last.byCode, steps:last.used ?? [], tasks:await db.listAllPaceTodos(), problems:await db.listAllSnags()};
      }, {cid:fixture.cid,say});
      if (kept) break;
      await page.waitForTimeout(180);
    }
    if (!kept || kept.failed) throw new Error(id + ': ' + (kept?.failed || 'No completed answer'));
    const mark = (what, pass) => ({what,pass:Boolean(pass)});
    const originals = new Set(fixture.before.map(a=>a.id));
    const added = kept.tasks.filter(a=>!originals.has(a.id));
    const saved = added.length === 1 && added[0];
    const marks = [
      mark('Existing tasks and problems preserved', JSON.stringify(kept.tasks.filter(a=>originals.has(a.id))) === JSON.stringify(fixture.before)
        && JSON.stringify(kept.problems) === JSON.stringify(fixture.problems)),
    ];
    if (id === 'discuss') {
      marks.push(mark('Discussed without an approval card or a new task', cards === 0 && !added.length),
        mark('Answered about the proposed work', /guide|inspect|carton/i.test(kept.reply)),
        mark('No claim to have assigned or saved it', !/\b(?:I|we)(?: have|[’']ve)? (?:now )?(?:saved|assigned|created|recorded)\b/i.test(kept.reply)));
    } else {
      marks.push(mark('Exactly one task, correct line, wording and owner', saved && saved.workspaceId === fixture.lineId &&
        saved.state === 'todo' && !saved.due && !saved.projectId && saved.who.toLowerCase() === 'priya' && saved.what.replace(/[.!]$/,'').toLowerCase() === 'inspect the carton guide'));
      if (id === 'assign') marks.push(mark('Saved only after matching approval', cards === 1 && approved && unchangedBeforeApproval),
        mark('Saved through the action capability', kept.steps.some(s=>s.name === 'assign_action' && s.status === 'done')));
      else marks.push(mark('Reopened tracker answered locally and linked the saved task', kept.byCode && cards === 0 && /priya/i.test(kept.reply)
        && /carton guide/i.test(kept.reply) && kept.steps.some(s=>s.refs?.some(r=>r.id === saved?.id))));
    }
    turns.push({id,say,reply:kept.reply,steps:kept.steps.map(({name,status})=>({name,status})),marks,pass:marks.every(m=>m.pass),ms:Date.now()-start});
    if (id === 'assign') await page.reload();
  }
  return {score:turns.filter(t=>t.pass).length + '/3', turns};
}
