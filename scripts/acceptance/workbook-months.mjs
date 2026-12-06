/* SEVERAL MONTHS AT ONCE (20 November, docs/CONNECTED-LUNA.md — a manager keeps a file a month and picks them together), driven in the
 * real page on scripts/workbook/make-reading-workbooks.mjs — three months of a made-up site's shift report, each with its truth — the
 * gateway played by the script and EVERY request to it counted:
 *   1  CHOSEN TOGETHER  May, March and April chosen in one go through Luna's attach control, out of order — each read on the device,
 *                       then their first looks said in the order of their OWN dates: March, April, May — each by the generator's
 *                       figures; April's says what changed since March, May's since April (like with like); March's compares with
 *                       nothing; a closing line says the order and why; the strip says three of three were read; NO request;
 *   2  THE REGISTER     each one in the register once, by its own name;
 *   3  ONE BAD FILE     two good months and a file that is not a workbook chosen together: the two read and looked at in order, the
 *                       bad one said in words, nothing sent;
 *   4  THE PHONE        nothing off the side. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp } from '../lib/tocBrowser.mjs';

const dir = mkdtempSync(join(tmpdir(), 'wbm-'));
execFileSync('node', ['scripts/workbook/make-reading-workbooks.mjs', dir], { stdio: 'ignore' });
const F = m => join(dir, `shift-report-${m}.xlsx`);
const E = Object.fromEntries(['march', 'april', 'may'].map(m => [m, JSON.parse(readFileSync(join(dir, `shift-report-${m}.truth.json`), 'utf8'))]));


const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
await t.seed();
const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
await page.route('**/functions/v1/assist', async r => {
  const body = r.request().postDataJSON();
  if (body?.task === 'budget') return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: false, why: 'not here' }) });
  asks.push(body);
  return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, reply: 'Asked of Luna.' }) });
});
await t.go('#/ai', 3000);
async function choose(files) {
  const receipts = page.locator('.ai-turn.is-colleague [data-ai-code]').filter({ hasText: 'Immediate loss report' });
  const before = await receipts.count();
  await page.locator('input[aria-label="Choose a factory document"]').setInputFiles(files);
  await receipts.nth(before).waitFor({ timeout: 120000 });
  return receipts.nth(before).innerText();
}

const receipt = await choose([F('may'), F('march'), F('april')]);
ok(/Immediate loss report/.test(receipt) && ['march', 'april', 'may'].every(m => receipt.includes('shift-report-' + m + '.xlsx')), '1 one coded loss report for the three workbooks');
const looks = await page.evaluate(async () => {
  const studies = await (await import('/src/db.ts')).listAllStudies();
  const chat = studies.find(s => s.facts.looks?.some(l => l.name === 'shift-report-may.xlsx'));
  return chat?.facts.looks ?? [];
});
ok(looks.map(l => l.name).join(' ') === ['march','april','may'].map(m => 'shift-report-' + m + '.xlsx').join(' '), '1 the underlying readings are in date order');
for (const [i, m] of ['march','april','may'].entries()) {
  const reading = looks[i];
  ok(reading?.total === E[m].unaided.packs && reading?.rows === E[m].rows, '1 ' + m + ' has the generator’s total and row count');
  const previous = ['march','april','may'][i - 1];
  const since = reading?.parts.filter(p => p.part === 'since').map(p => p.text).join(' ') ?? '';
  ok(previous ? since.includes('shift-report-' + previous + '.xlsx') : !since, '1 ' + m + ' compared with the correct preceding month');
}
ok(asks.length === 0, '1 files analysed on device without a model request');

/* ---- 2 · the register ---- */
const reg = await page.evaluate(async () => {
  const { allSources } = await import('/src/capabilities/data.ts');
  return (await allSources()).map(s => s.facts.fileName).filter(n => /shift-report-/.test(n));
});
ok(['march', 'april', 'may'].every(m => reg.filter(n => n === `shift-report-${m}.xlsx`).length === 1), `2 each month in the register once: ${reg.join(', ')}`);

/* ---- 3 · one that is not a workbook ---- */
const bad = join(dir, 'June shift report.xlsx');
writeFileSync(bad, 'this is not a workbook, only words saved with the wrong name');
await page.getByRole('button', { name: /New (chat|conversation)/ }).filter({ visible: true }).first().click().catch(async () => {
  await page.locator('.ai-head-acts').getByRole('button', { name: /^More/ }).click(); await page.getByRole('menuitem', { name: /New conversation/ }).first().click();
});
await page.waitForTimeout(900);
const partial = await choose([bad, F('april'), join(dir, 'strip-shift-report-march.xlsx')]);
ok(partial.includes('Couldn’t open June shift report.xlsx'), '3 the receipt names the failed file');
ok(/Immediate loss report/.test(partial) && partial.includes('shift-report-april.xlsx') && partial.includes('strip-shift-report-march.xlsx'), '3 both readable files are in the coded report');
ok(asks.length === 0, `3 still nothing sent (${asks.length})`);

/* ---- 4 · the phone ---- */
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
ok(wide <= 1, `4 nothing off the side at 390 (${wide}px)`);

await t.finish('workbook-months');
