/* ACCEPTANCE — client-office Luna (27 November): walk in, Hello Luna, then ask about their data.
 * Typed is enough (voice is luna-conversation-mode.mjs). Gateway played by the script; every figure from the seeded stops.
 *   node scripts/acceptance/luna-client-office.mjs   (SMOKE_BASE, as smoke) */
import { actionsExam } from '../eval/actions.mjs';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
await t.seed();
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

const answered = async (n, ms = 15000) => {
  for (const until = Date.now() + ms; plan.length && Date.now() < until;) await page.waitForTimeout(100);
  await page.waitForFunction(k => document.querySelectorAll('.ai-turn.is-colleague').length >= k && !document.querySelector('.ai-thinking'), n, { timeout: ms }).catch(() => undefined);
  await page.waitForTimeout(400);
};
const send = async words => { await page.locator('.ai-box').fill(words); await page.getByRole('button', { name: 'Send', exact: true }).click(); };
const calls = (...cs) => () => ({ ok: true, reply: '', assistant: { v: 1 }, calls: cs.map(([id, name, input]) => ({ id, name, input })) });
const then = reply => () => ({ ok: true, reply });

const L2 = await page.evaluate(async () => {
  const [{ addLineToFactory }, d] = await Promise.all([import('/src/lib/lines.ts'), import('/src/db.ts')]);
  const w = await addLineToFactory('Line 2');
  await d.updateWorkspace({ ...w, clientName: 'Acme Foods', siteName: 'Hull' });
  const rows = [
    [Date.UTC(2026, 10, 10, 8), 'Film', 20],
    [Date.UTC(2026, 10, 11, 8), 'Jam', 8],
    [Date.UTC(2026, 10, 17, 8), 'Jam', 25],
    [Date.UTC(2026, 10, 18, 8), 'Film', 5],
    [Date.UTC(2026, 10, 18, 9), 'Label', 12],
  ];
  for (const [at, cat, min] of rows) {
    await d.addObservation({
      id: crypto.randomUUID(), workspaceId: w.id, category: cat, asset: 'Bagger',
      startedAt: at, durationMs: min * 60_000, timing: 'stopwatch', count: 1, media: [],
      createdAt: at, updatedAt: at,
    });
  }
  return w.id;
});

await t.go('#/ai', 3000);
await page.locator('.ai-box').waitFor({ state: 'visible', timeout: 20000 });

ok((await page.locator('.ai-empty .ai-orb').count()) >= 1 && (await page.locator('.ai-empty-g').count()) === 0, '0 empty — the globe, no written name');
ok((await page.locator('.ai-empty .ai-sug').count()) === 0, '0 empty — no Faultline chips');

const beforeHello = asks.length;
await send('Hello Luna');
await answered(1);
ok(asks.length === beforeHello, '1 hello — no gateway');
ok((await page.locator('[data-ai-code]').count()) >= 1, '1 hello — answered in the app');
const hello = await t.words('.ai-turn.is-colleague');
ok(/good to (meet|see) you/i.test(hello) && /I'm Luna/i.test(hello), `1 hello — meeting, not a dead Hello: "${hello.slice(0, 80)}"`);
ok(!/\d/.test(hello.replace(/\d{1,2}:\d{2}/g, '').replace(/I'm Luna/g, '')), '1 hello — no figure');
ok((await page.locator('.ai-turn.is-colleague .ai-sug').count()) === 0, '1 hello — no Faultline chips');

const beforeLoss = asks.length;
plan = [
  calls(['discover', 'query_data', { source: `stops:${L2}`, title: 'Recorded downtime', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], order: { by: 0, desc: true } }]),
  then('Here are the losses I can see at Hull. Jam accounted for 33 minutes, Film for 25, and Label for 12. Which should I investigate?'),
];
await send('What are the top losses in the current site?');
await answered(2);
const discovery = page.locator('.ai-turn.is-colleague').last();
await discovery.getByRole('button',{name:'Jam',exact:true}).waitFor();
ok(asks.length > beforeLoss && (await discovery.locator('.ai-sug').allTextContents()).join('|') === 'Jam|Film|Label', 'discovery offers only the losses present in the queried site records');
plan = [
  calls(['detail', 'query_data', { source: `stops:${L2}`, title: 'Loss events by reason and day', groupBy: ['category', 'day'], measures: [{ op: 'sum', column: 'minutes' }] }]),
  calls(['q', 'query_data', { source: `stops:${L2}`, title: 'Top losses', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], order: { by: 0, desc: true }, limit: 5 }]),
  then('Jam led the minutes at Hull. Of the 33 minutes recorded against jams, 25 fell on 17 November. The stop records show when the time was lost. They do not establish the mechanical cause.'),
];
await discovery.getByRole('button', {name:'Jam', exact:true}).click();
await answered(3);
ok(asks.filter(a => a.turns?.at(-1)?.text?.includes('for Jam using saved result')).length >= 1, '2 top losses — went to the gateway');
ok((await page.locator('[data-step="query_data"]').count()) >= 1, '2 top losses — she started work');
await page.locator('.ai-turn.is-colleague').last().getByRole('button', {name:'Graphs', exact:true}).waitFor();
const offer = await t.words('.ai-turn.is-colleague:last-of-type');
ok(/Jam led the minutes[\s\S]*Would you like/i.test(offer), `2 top losses — organic offer: "${offer.slice(0, 120)}"`);
const chips = await page.locator('.ai-turn.is-colleague:last-of-type .ai-sug').allInnerTexts();
ok(chips.includes('Graphs') && chips.includes('A table') && chips.includes('A report'), `2 top losses — graphs chips: ${chips.join(' | ')}`);
ok((await page.locator('[data-chart]').count()) === 0, '2 top losses — no graph until they choose');
const o1 = await page.evaluate(async () => {
  const d = await import('/src/db.ts');
  const s = (await d.listAllStudies()).filter(x => x.tool === 'talk' && x.facts?.colleague).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return s?.facts?.results?.find(r => r.title === 'Top losses')?.result?.groups?.map(g => [g.key[0], g.values[0]]) ?? [];
});
ok(JSON.stringify(o1) === JSON.stringify([['Jam', 33], ['Film', 25], ['Label', 12]]), `2 top losses — app figures, never invented: ${JSON.stringify(o1)}`);

ok(chips.includes('All formats'), 'the complete pack is offered after the evidence');
const detail = await page.evaluate(async () => {
  const { listAllStudies } = await import('/src/db.ts');
  const saved = (await listAllStudies()).flatMap(s => s.facts?.results ?? []).find(r => r.title === 'Loss events by reason and day');
  return saved?.result.groups.filter(g => g.key[0] === 'Jam').map(g => g.values[0]).sort((a,b) => a-b);
});
ok(JSON.stringify(detail) === '[8,25]', 'the drill-down ties the ranked 33 minutes back to the individual days');
const beforeGraph = asks.length;
const chartCount = () => page.evaluate(async () => {
  const { listAllStudies } = await import('/src/db.ts');
  return (await listAllStudies()).reduce((count, study) => count + (study.facts?.charts?.length ?? 0), 0);
});
const beforeChoice = await chartCount();
await send('yes please');
await answered(4);
const clarification = await page.locator('.ai-turn.is-colleague').last().innerText();
ok(/graph/i.test(clarification) && /table/i.test(clarification) && /report/i.test(clarification) && clarification.includes('?')
  && asks.length === beforeGraph && await chartCount() === beforeChoice, 'A spoken-style yes after multiple formats asks which one, with no extra chart or model call');
await page.locator('.ai-sug', { hasText: 'Graphs' }).last().click();
await answered(5);
ok(asks.length === beforeGraph, '3 Graphs — drawn in the app, no gateway');
ok((await page.locator('[data-chart]').count()) >= 1, '3 Graphs — a chart from the app’s result');
const alt = await page.locator('[data-chart] img').last().getAttribute('alt') ?? '';
ok(/Jam 33/.test(alt) && /Film 25/.test(alt), `3 Graphs — picture says the app’s figures: "${alt.slice(0, 120)}"`);

plan = [
  calls(['w', 'query_data', { source: `stops:${L2}`, title: 'Minutes by week', time: { column: 'day', by: 'week' }, measures: [{ op: 'sum', column: 'minutes' }] }]),
  then('Last week was heavier.'),
];
await send('what happened last week compared to the week before as a graph');
await answered(6);
const weeklyResult = await page.evaluate(async () => {
  const { listAllStudies } = await import('/src/db.ts');
  return (await listAllStudies()).some(s => s.facts?.colleague && s.facts?.results?.some(r => r.title === 'Minutes by week'));
});
ok(weeklyResult, '4 the new question saves a new weekly result');
const weekReply = await t.words('.ai-turn.is-colleague:last-of-type');
ok(!/How would you like it/i.test(weekReply), '4 last week — they named graphs, so she did not ask again');
ok((await page.locator('[data-chart]').count()) >= 2, '4 last week — a graph from the app’s result');

const stored = await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const chat = (await db.listAllStudies()).find(s => s.facts?.colleague && s.facts?.results?.some(r => r.title === 'Top losses'));
  const result = chat.facts.results.find(r => r.title === 'Top losses');
  return { id: chat.id, result: result.id, chart: chat.facts.charts.find(c => c.versions.at(-1).resultId === result.id).id };
});
const beforeWeeklyReport = asks.length;
await send('Put that in a report');
await answered(7);
const weeklyReportSources = await page.evaluate(async id => {
  const {getStudy} = await import('/src/db.ts');
  const {reports, turns} = (await getStudy(id)).facts;
  return {sections:reports.at(-1)?.sections.map(s=>s.heading), selected:turns.find(t=>t.text==='Put that in a report')?.presentationResultIds};
}, stored.id);
ok(weeklyReportSources.selected?.length === 1 && weeklyReportSources.sections?.includes('Minutes by week') && asks.length === beforeWeeklyReport,
  'A spoken-style report request refers to the weekly answer even when it offered no format choices');
const firstOffer = page.locator('.ai-turn.is-colleague').filter({hasText:'Jam led the minutes at Hull.'}).first();
const beforeOlderTable = asks.length;
await firstOffer.getByRole('button', {name: 'A table', exact: true}).click();
await answered(8);
const tableReply = await page.locator('.ai-turn.is-colleague').last().innerText();
ok(/Here it is as a table.*Top losses/i.test(tableReply) && asks.length === beforeOlderTable,
  'Choosing a table on an earlier answer opens its original Top losses result after the weekly result exists');
const chartsBeforeReopening = await chartCount();
await firstOffer.getByRole('button', {name:'Graphs', exact:true}).click();
await answered(9);
ok((await page.locator('.ai-turn.is-colleague').last().innerText()).includes('Top losses')
  && await chartCount() === chartsBeforeReopening && asks.length === beforeOlderTable,
  'Choosing Graphs on the original answer reopens the existing graph and saves no duplicate');
await firstOffer.getByRole('button', {name:'A report', exact:true}).click();
await answered(10);
const reportChart = await page.evaluate(async id => {
  const {getStudy} = await import('/src/db.ts');
  const study = await getStudy(id);
  return study.facts.reports.at(-1)?.sections.find(section => section.kind === 'chart')?.chartId;
}, stored.id);
ok(reportChart === stored.chart && asks.length === beforeOlderTable, 'The saved report cites the original loss chart after a newer weekly chart');
const reportSources = await page.evaluate(async id => {
  const {getStudy} = await import('/src/db.ts');
  const {reports, charts, results} = (await getStudy(id)).facts;
  const ids = reports.at(-1).sections.flatMap(s => s.kind === 'chart' ? [charts.find(c=>c.id===s.chartId)?.versions.at(-1)?.resultId] : s.kind === 'table' ? [s.resultId] : []);
  return ids.map(id => results.find(r=>r.id === id)?.title).sort();
}, stored.id);
ok(JSON.stringify(reportSources) === JSON.stringify(['Loss events by reason and day','Top losses']),
  'The saved report contains the ranking and the daily evidence the selected answer used, each once');
plan = [calls(['pack', 'build_report', { title: 'Packing line downtime', form: 'presentation', delivery: 'pack', sections: [
  { kind: 'finding', heading: 'Jams led the recorded downtime', text: 'Jams accounted for 33 minutes. Film accounted for 25 minutes.', evidence: [stored.result] },
  { kind: 'chart', heading: 'Recorded downtime by cause', chartId: stored.chart },
  { kind: 'recommendation', heading: 'Where to investigate', text: 'Observe the next bagger jam to establish its cause.', by: 'luna' },
]}]), then('The pack is ready.')];
await firstOffer.getByRole('button', {name:'All formats', exact:true}).click();
const pack = page.locator('[data-analysis-pack]').last();
await pack.waitFor();
ok(asks.some(a => a.turns?.some(turn => turn.role === 'person' && turn.text?.startsWith('All formats') && turn.text.includes(stored.result))), 'The full pack model request identifies the figures from the chosen answer');
for (const name of ['Charts', 'Written brief', 'Animated walkthrough', 'Board presentation']) {
  await pack.getByRole('button', {name, exact:true}).click();
  ok(await pack.getByRole('region', {name, exact:true}).isVisible(), name + ' opens its view');
}
await pack.getByRole('button', {name:'Present all'}).click();
await page.locator('[data-luna-present]').waitFor();
ok(true, 'Present all opens the structured pack');
await t.go('#/ai?c=' + encodeURIComponent(stored.id));
await page.reload();
await page.locator('[data-analysis-pack]').first().waitFor();
ok(true, 'the pack survives reopening the conversation');
const beforePresent = asks.length;
await send('Luna, show me it all in a structured presentation');
await page.locator('[data-luna-present]').waitFor();
ok(asks.length === beforePresent, 'the conversation reopens the existing presentation without rebuilding its figures');
await t.go('#/ai?c=' + encodeURIComponent(stored.id));
const assignment = {what:'Check the bagger guide',owner:'Priya',resultId:stored.result};
const assigned = () => page.evaluate(async what => (await (await import('/src/db.ts')).listAllPaceTodos()).filter(a=>a.what===what), assignment.what);
plan = [calls(['discuss-action','assign_action',assignment]),then('We can discuss it without assigning anyone.')];
await send('What if Priya checked the bagger guide? Just discuss the idea.');
await page.getByText('We can discuss it without assigning anyone.',{exact:true}).waitFor();
ok(!(await assigned()).length,'discussing an action leaves the tracker untouched');
plan = [calls(['assign-guide','assign_action',assignment]),then('Priya has the guide check.')];
await send('Assign Priya an action on Line 2 to check the bagger guide. Use the jam finding as evidence.');
const approval = page.locator('[data-card="assign_action"][data-card-status="waiting"]');
await approval.waitFor();
ok(/Priya/.test(await approval.innerText()) && /Line 2/.test(await approval.innerText()) && !(await assigned()).length, 'owner and line are visible before the confirmed write');
await approval.getByRole('button',{name:'Do it',exact:true}).click();
await page.getByText('Priya has the guide check.',{exact:true}).waitFor();
await page.reload();
const actions = await assigned();
ok(actions.length===1 && actions[0].who==='Priya' && actions[0].workspaceId===L2 &&
  actions[0].sources?.some(ref=>ref.kind==='result' && ref.id===stored.result),
  'the reopened action has its owner, original line and saved result');
const checkAction = {what:'Inspect the carton guide', owner:'Priya'};
plan = [calls(['hypothetical','assign_action',checkAction]),then('Inspecting the carton guide could help explain repeated jams.'),
  calls(['instructed','assign_action',checkAction]),then('Saved the action for Priya.')];
const beforeCheck = asks.length;
const exam = await actionsExam(t);
for (const turn of exam.turns) for (const mark of turn.marks) ok(mark.pass, turn.id + ' — ' + mark.what);
ok(asks.length === beforeCheck + 4 && !plan.length, 'the reopened tracker answers the follow-up without an API request');
await t.finish('Site losses: choose the measure, investigate the evidence, then reopen the complete presentation pack.');
