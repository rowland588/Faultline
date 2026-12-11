/* ACCEPTANCE — THE FIRST LOOK AT A WORKBOOK, IN CODE (12 November; docs/WORKBOOKS.md; src/lib/workbook/firstLook, screens/AiModeScreen
 * readWorkbookFile). Rowland, 12 November: "if we can nail the excel analysis thats a significant achievement"; "how much can we take
 * into code". An hour-by-hour labour workbook in the shape a packing site keeps (scripts/workbook/make-hourly-workbook.mjs — every name
 * and figure made up, its own totals kept as it writes) is attached through AI Mode's own attach control in a real browser, every
 * request to the `assist` gateway counted by the script:
 *
 *   1  attached and read on the device — and Luna's turn appears by itself: the first look, marked "Done in the app — no AI used",
 *      with NO request sent
 *   2  what it says is the generator's own totals: the sheet worth analysing with its rows; the figure taken, said as a choice; each
 *      month, the part-months said; the last part-month compared a day; the lines losing money and the best; the biggest mover between
 *      the last two whole months; the downtime with no reason given
 *   3  the next questions offered in the columns' own words; one tapped is put in the box and, sent, goes to Luna (one request), who is
 *      sent the first look
 *   4  the phone at 390: the turn inside the screen, the chips 44 px
 *
 *   node scripts/acceptance/ai-first-look.mjs   (SMOKE_BASE, as smoke) */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { savedWorkbookReading } from '../lib/workbookReading.mjs';
import { basename } from 'node:path';
import { openApp } from '../lib/tocBrowser.mjs';

const dir = mkdtempSync(join(tmpdir(), 'wbl-'));
const file = join(dir, 'Packing labour hour by hour.xlsx');
execFileSync('node', ['scripts/workbook/make-hourly-workbook.mjs', file], { stdio: 'ignore' });
const exp = JSON.parse(readFileSync(`${file}.expected.json`, 'utf8'));
const money = v => { const r = Math.round(v); return `${r < 0 ? '−' : ''}£${Math.abs(r).toLocaleString('en-GB')}`; };

const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
await t.seed();
const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
let trend = 0;
await page.route('**/functions/v1/assist', async r => {
  const body = r.request().postDataJSON();
  if (body?.task === 'budget') return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: false, why: 'not here' }) });
  asks.push(body);
  /* the trend question (3b): Luna asks the workbook month by month and answers in words only — she draws nothing */
  if (trend === 1) { trend = 2; return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: '', calls: [{ id: 'q1', name: 'query_workbook', input: { sheet: 'Hourly archive', time: { column: 'Date', by: 'month' }, filters: [{ column: 'Shift', op: 'eq', value: 'Lates' }], measures: [{ op: 'sum', column: 'Direct P&L £ (fav +)' }] } }], assistant: { v: 1 } }) }); }
  /* 3c: a plain count by line — a result, no picture asked for; 3d: Jason introduced — the reply says who is in the room */
  if (trend === 10) { trend = 11; return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: '', calls: [{ id: 'q2', name: 'query_workbook', input: { sheet: 'Hourly archive', groupBy: ['Line'], measures: [{ op: 'count' }] } }], assistant: { v: 1 } }) }); }
  if (trend === 11) { trend = 12; return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: 'Each line has the same number of rows.', suggestions: ['Which line is worst?'] }) }); }
  if (trend === 20) { trend = 21; return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: 'Hello Jason — good to have you with us.', room: ['Jason — COO of Branston'] }) }); }
  if (trend === 2) { trend = 3; return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: 'Lates held up until October.' }) }); }
  return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: 'Line 2 on the red tray is where October fell away.' }) });
});
await t.go('#/ai', 3000);

/* ---- 1 · attached, and the first look appears by itself ---- */
await page.locator('input[aria-label="Choose a factory document"]').setInputFiles(file);
await page.waitForSelector('.ai-turn.is-colleague [data-ai-code]', { timeout: 60000 }).catch(() => undefined);
await page.waitForTimeout(600);
const turn = page.locator('.ai-turn.is-colleague').last();
const said = t.norm(await savedWorkbookReading(page, basename(file)));
ok((await turn.innerText()).includes('What would you like to do with it'), '1 the file is acknowledged with the upload receipt');
ok(asks.length === 0, `1 NOTHING was sent to the AI service (${asks.length} requests)`);

/* ---- 2 · what it says is the generator's own totals ---- */
const has = (x, m) => ok(said.includes(t.norm(x)), `2 ${m}: "${x.slice(0, 110)}"`);
has(`The one worth analysing is “Hourly archive” — ${exp.rows.toLocaleString('en-GB')} rows`, 'the sheet worth analysing, with its rows');
has('I have led with “Direct P&L £ (fav +)” — it is the one this workbook’s own reports are built on. Is that the one the business manages by?', 'the figure led with said as a choice from where the workbook’s own reports draw their numbers, and confirmed with the person');
has('24 formulas on “Board report” draw on it', 'the board report’s formulas followed to the column they add up');
has(`“Fin var £” ${money(exp.fin)} (filled on ${exp.finRows.toLocaleString('en-GB')} rows — only where “Wrong line flag” is 1`, 'a result column filled only under a flag said so, with its total, and not led with');
has('has 5 sheets — 2 hold rows of data, the other 3 read as reports, lists or grids', 'the data sheets told from the reports');
has(`By “Shift” (2): Days ${money(exp.plByShift.Days)}, Lates ${money(exp.plByShift.Lates)} — none stands out.`, 'the shifts said though none stands out');
has(`July (part — from the 27th, ${exp.daysByMonth['2026-07']} days): ${money(exp.plByMonth['2026-07'])}`, 'a part-month said as part');
has(`August: ${money(exp.plByMonth['2026-08'])} · September: ${money(exp.plByMonth['2026-09'])} · October: ${money(exp.plByMonth['2026-10'])}`, 'each whole month');
has(`November is only 9 days in, so it is compared a day: ${money(exp.plByMonth['2026-11'] / 9)} a day so far, against ${money(exp.plByMonth['2026-10'] / 31)} a day in October.`, 'the part-month compared a day');
const asc = Object.entries(exp.plByLine).sort((a, b) => a[1] - b[1]);
has(`By “Line” (6): losing most ${asc[0][0]} ${money(asc[0][1])}, ${asc[1][0]} ${money(asc[1][1])}; best ${asc.at(-1)[0]} ${money(asc.at(-1)[1])}.`, 'the lines losing money and the best');
has(`The biggest single mover is Line 2 on “Line”: ${money(exp.plByLineMonth['Line 2|2026-10'] - exp.plByLineMonth['Line 2|2026-09'])}`, 'the biggest mover, September to October');
has(`${exp.dtBlank.toLocaleString('en-GB')} of “Unplanned DT (mins)” on “Hourly archive” (${Math.round((exp.dtBlank / exp.dt) * 100)}% of ${exp.dt.toLocaleString('en-GB')}) has no reason`, 'the downtime with no reason');
ok(!said.includes(t.norm('By “Shift” (2): losing')) && !said.includes(t.norm('By “Shift” (2): lowest')), '2 a split that does not stand out (the two shifts) is never ranked');
has('By “Description” (from “Product master”, by “SKU”) (6): losing most Red 2kg tray — retail pack', 'a code said by its description from the product master');
has(`“Wrong line flag” marks ${exp.wrongRows.toLocaleString('en-GB')} rows of ${exp.rows.toLocaleString('en-GB')}`, 'a flag counted, with what sits on it');
has(`None of the ${exp.logMinutes.toLocaleString('en-GB')} of “Minutes” on “Downtime log” has a reason: every row’s “Reason” is “Unclassified”.`, 'time lost with no reason at all said plainly');

/* ---- 3 · the next questions; one tapped goes to Luna ---- */
ok((await turn.locator('.ai-sug').count()) === 0 && asks.length === 0, '3 the receipt leaves the next step open, and nothing was sent until it is asked');
await page.locator('.ai-box').fill('Why did “Direct P&L £ (fav +)” move from September to October?');
await page.getByRole('button', { name: 'Send', exact: true }).click();
await page.waitForFunction(() => document.querySelectorAll('.ai-turn.is-colleague').length >= 2 && !document.querySelector('.ai-thinking'), null, { timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(500);
ok(asks.length === 1, `3 the question goes to Luna (${asks.length} request)`);
ok(asks[0]?.focus?.includes('“Direct P&L £ (fav +)” comes to £202,928 over 10,176 rows of “Hourly archive”'), '3 Luna receives the saved figure and its source behind the quiet receipt');

/* ---- 3b · a trend asked for is drawn by the app itself, though Luna answered in words only (colleague/autoChart) ---- */
trend = 1;
await page.locator('.ai-box').fill('Show me the Lates trend month by month');
await page.getByRole('button', { name: 'Send', exact: true }).click();
await page.waitForFunction(() => [...document.querySelectorAll('.ai-turn.is-colleague')].some(e => (e.textContent ?? '').includes('Lates held up')), null, { timeout: 20000 }).catch(() => undefined);
await page.locator('.ai-turn.is-colleague').last().locator('svg').first().waitFor({ timeout: 10000 }).catch(() => undefined);
const last = page.locator('.ai-turn.is-colleague').last();
ok(trend === 3 && asks.length === 3, `3b the trend took two requests and no third for the chart (${asks.length - 1})`);
ok((await last.locator('svg').count()) >= 1 && /line chart|Chart C/i.test(t.norm(await last.innerText()) + (await last.innerHTML())), '3b a chart is on Luna’s turn, drawn by the app');
const drawn = await page.evaluate(() => { const raw = [...document.querySelectorAll('.ai-turn.is-colleague')].pop(); return raw ? raw.querySelectorAll('svg path, svg polyline, svg circle').length : 0; });
ok(drawn >= 3, `3b the line is drawn from the result’s months (${drawn} marks)`);

/* ---- 3c · a result with no picture asked for: the graph is OFFERED, and "yes please" is answered by the app — no request ---- */
/* the answer waited for is a NEW turn of hers carrying the words — the same words said earlier in the conversation must not end the wait
   before the request is even sent (15 November: under load the check read the request before it was made) */
const sendSaid = async (words, until) => {
  const before = await page.locator('.ai-turn.is-colleague').count();
  await page.locator('.ai-box').fill(words);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.waitForFunction(([x, n]) => [...document.querySelectorAll('.ai-turn.is-colleague')].slice(n).some(e => (e.textContent ?? '').includes(x)) && !document.querySelector('.ai-thinking'), [until, before], { timeout: 30000 }).catch(() => undefined);
  await page.waitForTimeout(700);
};
trend = 10;
await sendSaid('How many rows does each line have?', 'Each line has the same number of rows');
let lastTurn = page.locator('.ai-turn.is-colleague').last();
ok((await lastTurn.locator('svg path, svg rect').count()) === 0 || !(await lastTurn.innerHTML()).includes('Chart C'), '3c no chart drawn unasked for a plain count');
ok((await lastTurn.locator('.ai-sug').allInnerTexts())[0] === 'Show that as a graph', `3c the graph is offered first among the follow-ups: ${(await lastTurn.locator('.ai-sug').allInnerTexts()).join(' | ')}`);
const sentBefore = asks.length;
await sendSaid('Yes please', 'Here it is as a graph');
lastTurn = page.locator('.ai-turn.is-colleague').last();
ok(asks.length === sentBefore, `3c "Yes please" answered by the app — no request sent (${asks.length - sentBefore})`);
ok((await lastTurn.locator('[data-ai-code]').count()) === 1 && (await lastTurn.locator('svg').count()) >= 1, '3c the chart on a turn marked Done in the app — no AI used');

/* ---- 3d · who is in the room: introduced, greeted, kept on the conversation and told back with the next turn ---- */
trend = 20;
await sendSaid('We’ve got Jason here, he’s the COO of the business', 'Hello Jason');
ok(/Jason — COO of Branston/.test(await t.words('[data-ctx-room]')), `3d In the room on the context panel: "${(await t.words('[data-ctx-room]')).slice(0, 80)}"`);
ok(!/In the room:/.test(t.norm(await page.locator('.ai-turn.is-colleague').last().innerText())), '3d the room line is not shown in her words');
await sendSaid('Jason, ask Luna what you would like to know', 'Line 2 on the red tray');
ok(JSON.stringify(asks[asks.length - 1] ?? {}).includes('In the room with them now: Jason — COO of Branston'), '3d the next turn tells Luna who is in the room');

/* ---- 4 · the phone ---- */
await page.setViewportSize({ width: 390, height: 800 });
await page.waitForTimeout(700);
ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '4 nothing off the side at 390');
const small = await page.evaluate(() => [...document.querySelectorAll('.ai-sug')].filter(e => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 44).length);
ok(small === 0, `4 the chips are a thumb’s height (${small} under 44 px)`);

await t.finish('ai-first-look');
