/* ACCEPTANCE — F1 hello in the app at once (26 November, docs/LUNA-ROOM.md §2): a hello never waits on the gateway;
 * a real question still goes through capabilities.
 *   node scripts/acceptance/luna-fast-chat.mjs   (SMOKE_BASE, as smoke) */
import { continuityExam } from '../eval/continuity.mjs';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
const sd = await t.seed();
await page.reload();
await page.waitForTimeout(1500);

const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
let plan = [];
await page.route('**/functions/v1/assist', async r => {
  const body = r.request().postDataJSON();
  asks.push(body);
  const next = plan.shift();
  const answer = next ? next(body) : { ok: false, why: 'nothing planned' };
  return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(answer) });
});

const answered = async (n, ms = 12000) => {
  for (const until = Date.now() + ms; plan.length && Date.now() < until;) await page.waitForTimeout(100);
  await page.waitForFunction(k => document.querySelectorAll('.ai-turn.is-colleague').length >= k && !document.querySelector('.ai-thinking'), n, { timeout: ms }).catch(() => undefined);
  await page.waitForTimeout(300);
};
const lastColleague = async () => {
  const loc = page.locator('.ai-turn.is-colleague');
  const n = await loc.count();
  return n ? (await loc.nth(n - 1).innerText()).replace(/\s+/g, ' ').trim() : '';
};
const send = async words => { await page.locator('.ai-box').fill(words); await page.getByRole('button', { name: 'Send', exact: true }).click(); };

await t.go(`#/ai?line=${encodeURIComponent(sd.wsId)}`, 3000);
await page.locator('.ai-box').waitFor({ state: 'visible', timeout: 20000 });

const before = asks.length;
const helloAt = Date.now();
await send('Hello Luna');
await answered(1);
const helloMs = Date.now() - helloAt;
ok(asks.length === before, '1 hello — no gateway');
ok((await page.locator('[data-ai-code]').count()) >= 1, '1 hello — answered in the app');
ok(/Morning|Hello|Evening|good to (meet|see) you|I'm Luna|What are we on/i.test(await t.words('.ai-turn.is-colleague')), '1 hello — first words on the turn');
ok(helloMs < 2500, `1 hello — first words in ${helloMs} ms, not a gateway wait`);
ok(!(await page.locator('[data-ai-steps]').count()), '1 hello — no capability steps under the answer');

const savedGreeting = await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const {isConversation} = await import('/src/colleague/conversation.ts');
  const chat = (await db.listAllStudies()).find(s => isConversation(s) && s.facts.turns?.[0]?.text === 'Hello Luna');
  const [question, reply] = chat?.facts.turns ?? [];
  return !!question?.workBrief && question.workBrief.operation === question.id &&
    reply?.inReplyTo === question.id && reply.byCode && reply.timing?.rounds === 0 && chat.facts.turns.length === 2;
});
ok(savedGreeting, 'first greeting and local answer are linked and saved exactly once');

const beforeChit = asks.length;
await send('How are you?');
await answered(2);
ok(asks.length === beforeChit, '1b how-are-you — no gateway');
ok((await page.locator('[data-ai-code]').count()) >= 2, '1b how-are-you — answered in the app');

const beforeMeta = asks.length;
plan = [
  () => ({ ok: true, reply: "I'm Luna — your personal assistant and companion in Faultline. I'm linked to this customer's data: the files you've given me, and the lines and records in the app. Ask me to look something up, compare weeks, show the top losses, write a training, SOP or work instruction, make a report or a graph. What I make lives in Artifacts. I cannot invent a figure — the app works every number.", model: 'test' }),
];
await send('Luna, tell me what you are');
await answered(3);
ok(asks.filter(a => a.turns?.at(-1)?.text === 'Luna, tell me what you are').length >= 1, '1c tell-me-what-you-are — Luna, not a classifier');
ok((await page.locator('.ai-turn.is-colleague').last().locator('[data-ai-code]').count()) === 0, '1c tell-me-what-you-are — not swallowed as hello');
ok(/personal assistant and companion/i.test(await lastColleague()), '1c tell-me-what-you-are — the live product');
ok(/this customer's data|this customer’s data/i.test(await lastColleague()), '1c tell-me-what-you-are — linked to this customer');
ok(/SOP or work instruction/i.test(await lastColleague()), '1c tell-me-what-you-are — training and SOP');
ok(/cannot invent a figure/i.test(await lastColleague()), '1c tell-me-what-you-are — honest about what she cannot');

plan = [
  () => ({ ok: true, reply: 'I look things up, compare weeks, show the top losses, write a training or SOP, make a report or a graph, remind you, and keep what I make in Artifacts. I cannot invent a figure.', model: 'test' }),
];
await send('What can you do around here?');
await answered(4);
ok(asks.filter(a => /What can you do around here/.test(a.turns?.at(-1)?.text ?? '')).length >= 1, '1d what-can-you-do — Luna, not a phrase');
ok(/Artifacts/i.test(await lastColleague()), '1d what-can-you-do — Artifacts');
ok(/remind you/i.test(await lastColleague()), '1d what-can-you-do — reminders');
ok(asks.length > beforeMeta, '1d identity questions went to Luna');

plan = [
  () => ({ ok: true, reply: '', calls: [{ id: 'c1', name: 'list_problems', input: { lineId: sd.wsId } }], assistant: { v: 1, rounds: ['r1'] }, model: 'test' }),
  () => ({ ok: true, reply: 'Two open problems on the line.', model: 'test' }),
];
await send('What is open on this line?');
await answered(5);
ok(asks.filter(a => a.turns?.at(-1)?.text === 'What is open on this line?').length === 2, '2 a work question — gateway round with a read');
await page.locator('[data-step="list_problems"]').first().waitFor({state: 'attached', timeout: 5000}).catch(() => {});
ok((await page.locator('[data-step="list_problems"]').count()) >= 1, '2 work question — capability step shown');

const beforeRecall = asks.length;
plan = [body => {
  const recalled = body.turns.some(turn => turn.role === 'person' && turn.text.includes('Monarch is our carton sealer'));
  ok(body.turns.length < 65 && recalled, 'long chat sends the named definition with a bounded history');
  return {ok: true, reply: recalled ? 'Monarch is the carton sealer. Exclude planned downtime.' : 'Which machine?', model: 'fixture'};
}];
const recall = await continuityExam(t);
ok(asks.length === beforeRecall + 1, 'job progress came from the plan and the recall question went to the gateway once');
ok(recall.score === '1/1', 'recall and the complete saved chat survive the request');

const beforeHandover = asks.length;
plan = [body => {
  const detail = body.turns.find(turn => turn.text.includes('Monarch uses the Kestrel clutch'));
  const change = body.turns.findIndex(turn => turn.text.includes('One final correction: Line C.'));
  const previous = body.turns.findIndex(turn => turn.text.includes('Sorry, Line B.'));
  const retained = detail?.text.includes('XA-918') && previous >= 0 && change > previous;
  ok(retained && detail.text.length <= 12000 && body.turns.length < 65, 'a long pasted handover supplies the original passage and both corrections, in order');
  return {ok:true, reply:retained ? 'Kestrel clutch, supplier reference XA-918, on Line C.' : 'I need the handover again.'};
}];
const handover = await continuityExam(t, 'handover');
ok(asks.length === beforeHandover + 1 && handover.score === '1/1' && !handover.turns[0].steps.length,
  'one fixture request, zero tools, unchanged equipment and plan, full handover still saved');

await t.finish('F1 hello proved: first words in the app, no gateway; tell-me-what-you-are is Luna in her own words, not a classifier; a work question still runs a read.');