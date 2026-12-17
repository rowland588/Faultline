/* LUNA IN THE ROOM — TV, voice, Present (23 November, docs/LUNA-ROOM.md M4, docs/LUNA-ABILITIES.md M1–M4): mocked gateway —
 * attach a workbook, voice asks about it, a report is built on a card, Put on screen at #/ai/present with charts as the app draws them,
 * voice with spoken:true runs patch_report (October not September) while Present stays up — figure checked against the workbook. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp } from '../lib/tocBrowser.mjs';

const dir = mkdirSync(join(tmpdir(), `luna-room-${Date.now()}`), { recursive: true });
const wb = join(dir, 'packing line 2 downtime.xlsx');
execFileSync('node', ['scripts/workbook/make-workbook.mjs', wb, '400', '8'], { stdio: 'ignore' });
const exp = JSON.parse(readFileSync(`${wb}.expected.json`, 'utf8'));

const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
await page.addInitScript(() => {
  class FakeRec {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.onresult = null; this.onerror = null; this.onend = null; this.running = false; this.results = []; }
    start() { this.running = true; window.__ear = this; window.__earStarts = (window.__earStarts ?? 0) + 1; }
    stop() {
      if (!this.running) { setTimeout(() => this.onend?.(), 0); return; }
      this.running = false;
      const last = this.results[this.results.length - 1];
      if (last && !last.isFinal) { this.results[this.results.length - 1] = { 0: { transcript: last[0].transcript }, length: 1, isFinal: true }; this.onresult?.({ results: [...this.results] }); }
      setTimeout(() => this.onend?.(), 30);
    }
    abort() { this.running = false; setTimeout(() => this.onend?.(), 0); }
  }
  const res = (tx, isFinal) => ({ 0: { transcript: tx }, length: 1, isFinal });
  window.__FakeRec = FakeRec;
  window.SpeechRecognition = FakeRec; window.webkitSpeechRecognition = FakeRec;
  window.__say = (tx, final = true) => {
    const r = window.__ear; if (!r?.running) return false;
    if (r.results.length && !r.results[r.results.length - 1].isFinal) r.results.pop();
    r.results.push(res(tx, final)); r.onresult?.({ results: [...r.results] }); return true;
  };
  window.__spoken = []; window.__speakMs = 350;
  const synth = {
    speaking: false, cur: null, speak(u) {
      window.__spoken.push(u.text); this.cur = u; this.speaking = true;
      setTimeout(() => { this.cur = null; this.speaking = false; u.onend?.({}); }, window.__speakMs);
    },
    cancel() { this.cur = null; this.speaking = false; },
    getVoices: () => [{ voiceURI: 'gb-1', name: 'UK', lang: 'en-GB', localService: true, default: true }],
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  class U { constructor(tx) { this.text = tx; } }
  window.SpeechSynthesisUtterance = U;
});
await t.seed();
const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
let plan = [];
await page.route('**/functions/v1/assist', async r => {
  const body = r.request().postDataJSON();
  if (body.task === 'budget') return r.fulfill({ json: { ok: false } });
  asks.push(body);
  const next = plan.shift();
  const answer = next ? next(body) : { ok: true, reply: 'Noted.' };
  if (answer.delay) await new Promise(res => setTimeout(res, answer.delay));
  return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(answer) });
});
let replies = 0;
const answered = async (ms = 20000) => {
  replies++;
  for (const until = Date.now() + ms; plan.length && Date.now() < until;) await page.waitForTimeout(100);
  await page.waitForFunction(k => document.querySelectorAll('.ai-turn.is-colleague').length >= k && !document.querySelector('.ai-thinking'), replies, { timeout: ms }).catch(() => undefined);
  await page.waitForTimeout(700);
};
const send = async words => { await page.locator('.ai-box').fill(words); await page.getByRole('button', { name: 'Send', exact: true }).click(); };
const result = (b, i = 0) => b.pending?.results?.[i];
const calls = (...cs) => () => ({ ok: true, reply: '', assistant: { v: 1 }, calls: cs.map(([id, name, input]) => ({ id, name, input })) });
const then = reply => () => ({ ok: true, reply });
const outs = () => page.evaluate(async () => {
  const d = await import('/src/db.ts');
  const s = (await d.listAllStudies()).filter(x => x.tool === 'talk' && x.facts?.colleague).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return { id: s?.id, results: s?.facts?.results ?? [], charts: s?.facts?.charts ?? [], reports: s?.facts?.reports ?? [], sessionFocus: s?.facts?.sessionFocus, sources: s?.facts?.sources ?? [] };
});
const say = (tx, final = true) => page.evaluate(([a, f]) => window.__say(a, f), [tx, final]);
const waitVoice = async (s, ms = 10000) => page.waitForFunction(x => document.querySelector('[data-voice-mode]')?.getAttribute('data-voice-state') === x, s, { timeout: ms }).catch(() => undefined);

await t.go('#/ai', 2500);
await page.waitForSelector('input[aria-label="Choose a factory document"]', { state: 'attached', timeout: 30000 });

/* 1 · workbook attached — first look in the app */
await page.locator('input[aria-label="Choose a factory document"]').setInputFiles(wb);
await page.waitForSelector('.ai-turn.is-colleague [data-ai-code]', { timeout: 60000 }).catch(() => undefined);
await page.waitForFunction(async () => {
  const list = await (await import('/src/capabilities/data.ts')).allSources();
  return list.some(s => s.facts.fileName === 'packing line 2 downtime.xlsx');
}, null, { timeout: 30000 });
await page.waitForTimeout(400);
let WB = await page.evaluate(async () => {
  const list = await (await import('/src/capabilities/data.ts')).allSources();
  return list.find(s => s.facts.fileName === 'packing line 2 downtime.xlsx')?.id ?? '';
});
ok(WB, `1 workbook attached — source ${WB}`);
let R1 = '';
let RSEP = '';
let CSEP = '';
let REP = '';

plan = [
  calls(['q', 'query_data', { source: WB, sheet: 'Downtime', title: 'Minutes by reason', groupBy: ['Reason'], measures: [{ op: 'sum', column: 'Minutes' }] }]),
  b => { R1 = result(b)?.data?.resultId ?? ''; return then('September on screen would suit the TV — say yes and I will build it.')(); },
];

/* 2 · voice asks about the workbook */
await page.locator('[data-voice-open]').click();
await waitVoice('listening');
const beforeVoice = asks.length;
const voiceRequest = page.waitForRequest(r => r.url().includes('/functions/v1/assist') && r.method() === 'POST' && r.postDataJSON()?.spoken === true);
await say('what stands out in that workbook for the TV');
await voiceRequest;
await answered();
ok(asks.slice(beforeVoice).some(a => a.spoken === true), '2 the spoken workbook question reached the gateway');

ok(R1, '2 query kept from the voice ask');

/* 3 · yes — September chart and build_report on card */
plan = [
  calls(['qs', 'query_data', { source: WB, sheet: 'Downtime', title: 'September downtime by reason', filters: [{ column: 'Date', op: 'between', from: '2026-09-01', to: '2026-09-30' }], groupBy: ['Reason'], measures: [{ op: 'sum', column: 'Minutes' }] }]),
  b => { RSEP = result(b)?.data?.resultId ?? ''; return calls(['cs', 'make_chart', { resultId: RSEP, type: 'column', title: 'September downtime' }])(); },
  b => {
    CSEP = result(b)?.data?.chartId ?? '';
    return calls(['b', 'build_report', { title: 'Packing line 2 — downtime for the room', sections: [{ kind: 'chart', heading: 'September on screen', chartId: CSEP }] }])();
  },
  b => { REP = result(b)?.data?.reportId ?? ''; return then('The report is ready — Put on screen when you are.')(); },
];
await page.locator('[data-voice-chat]').click();
await page.waitForFunction(() => !document.querySelector('[data-voice-mode]'), null, { timeout: 5000 });
await send('Yes — create the report.');
await answered();
ok(REP, `3 build_report made report ${REP}`);

const presentBtn = page.locator('[data-put-on-screen], [data-report-present]').last();
ok((await presentBtn.count()) >= 1 && /Put on screen/.test(await presentBtn.innerText()), '3 the report card offers Put on screen');
// The shell mounts before the conversation is read from storage.
await page.evaluate(() => {
  window.reportMessages = [];
  const watch = new MutationObserver(() => {
    const el = document.querySelector('[data-luna-present]');
    if (!el) return;
    if (el.hasAttribute('data-report-present')) { watch.disconnect(); return; }
    window.reportMessages.push(el.querySelector('p')?.textContent);
  });
  watch.observe(document.body, { childList: true, subtree: true });
});
await presentBtn.click();
await page.waitForFunction(() => location.hash.startsWith('#/ai/present'), { timeout: 8000 });
const cid = (await outs()).id;
const hash = await page.evaluate(() => location.hash);
ok(hash.includes(`reportId=${REP}`) && hash.includes(`c=${encodeURIComponent(cid)}`), `4 Present opens #/ai/present — ${hash}`);

const stage = page.locator('[data-luna-present][data-report-present]');
await stage.waitFor({ state: 'visible', timeout: 8000 });
ok(await page.evaluate(() => window.reportMessages.every(s => s === 'Opening report…')), '4 no missing conversation warning during load');
ok((await stage.getAttribute('data-report-present')) === REP, '4 fullscreen names the report on screen');
const img = stage.locator('.ai-chart-img').first();
ok((await img.count()) === 1 && /September downtime/.test(await img.getAttribute('alt') ?? ''), '4 September chart readable at distance');

const stored = await outs();
ok(stored.sessionFocus?.reportId === REP, '4 session focus names the report (M1)');
ok((await page.locator('[data-voice-mic-present]').count()) >= 1, '4 microphone control on the present surface');
ok((await page.locator('[data-voice-mode], [data-voice-bar]').count()) >= 1, '4 voice bar available beside the report');

/* 5 · patch_report — October not September, Present stays up (M2–M3) */
const months = Object.keys(exp.minutesByMonth ?? {}).sort();
const octKey = months.find(k => /-10$/.test(k)) ?? months[months.length - 1];
const [, oy, om] = octKey.match(/^(\d{4})-(\d{2})$/) ?? [];
const octLast = oy && om ? new Date(Number(oy), Number(om), 0).getDate() : 31;
const octFrom = `${octKey}-01`;
const octTo = `${octKey}-${String(octLast).padStart(2, '0')}`;
const v0 = Number(await stage.getAttribute('data-report-version'));
const beforePresent = asks.length;
const octBag = await page.evaluate(async ([sourceId, octFrom, octTo]) => {
  const { workbooks } = await import('/src/lib/workbook/client.ts');
  const src = (await (await import('/src/capabilities/data.ts')).allSources()).find(s => s.id === sourceId);
  if (!src?.facts.fileId) return null;
  const r = await workbooks().query(src.facts.fileId, {
    sheet: 'Downtime',
    filters: [{ column: 'Date', op: 'between', from: octFrom, to: octTo }, { column: 'Reason', op: 'eq', value: 'Bag presentation' }],
    measures: [{ op: 'sum', column: 'Minutes' }],
  });
  const v = r.totals[0];
  return typeof v === 'number' ? Math.round(v * 100) / 100 : v;
}, [WB, octFrom, octTo]);
plan = [
  calls(['p', 'patch_report', {
    reportId: REP,
    words: 'the chart September on screen',
    title: 'October downtime',
    query: { filters: [{ column: 'Date', op: 'between', from: octFrom, to: octTo }] },
  }]),
  then('October is on the report now — the chart on screen is updated.'),
];
await page.locator('[data-voice-mic-present]').click();
await waitVoice('listening', 8000);
await say('That chart is wrong — use October not September');
await page.waitForTimeout(3200);
await answered(60000);
const patched = asks.slice(beforePresent).flatMap(body => body.pending?.results ?? []).find(result => result.id === 'p');
ok(patched?.ok === true, `5 report amendment executed: ${patched?.says ?? patched?.why ?? 'no tool result'}`);
await page.waitForFunction(ver => {
  const el = document.querySelector('[data-luna-present]');
  const v = Number(el?.getAttribute('data-report-version') ?? 0);
  return v > ver && location.hash.startsWith('#/ai/present');
}, v0, { timeout: 25000 });
const onScreen = await page.evaluate(async ([repId, octMinutes]) => {
  const img = document.querySelector('[data-luna-present] .ai-chart-img');
  const alt = img?.getAttribute('alt') ?? '';
  const el = document.querySelector('[data-luna-present]');
  const d = await import('/src/db.ts');
  const s = (await d.listAllStudies()).find(x => x.tool === 'talk' && x.facts?.colleague);
  const rep = s?.facts?.reports?.find(r => r.id === repId);
  return { hash: location.hash, domV: el?.getAttribute('data-report-version'), repV: rep?.version, alt, focusV: s?.facts?.sessionFocus?.version, octMinutes };
}, [REP, octBag]);
ok(onScreen.hash.startsWith('#/ai/present') && Number(onScreen.domV) > v0 && Number(onScreen.repV) > v0,
  `5 report bumped on screen (dom v${onScreen.domV}, record v${onScreen.repV})`);
ok(/October downtime/i.test(onScreen.alt), `5 chart redrawn for October — ${onScreen.alt.slice(0, 120)}`);
ok(octBag != null && onScreen.alt.includes(String(octBag)), `5 figure matches workbook query (${octBag} in alt)`);
ok(Number(onScreen.focusV) === Number(onScreen.repV), '5 session focus version matches the report (M1)');
ok(asks.some((a, i) => i >= beforePresent && a.spoken === true), '5 a further spoken turn from the room');

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
const clipped = await page.$$eval('[data-voice-mic-present], .lr-present-exit', els => els.filter(e => e.getBoundingClientRect().width < 44 || e.getBoundingClientRect().height < 44).map(e => e.hasAttribute('data-voice-mic-present') ? 'Talk' : 'Exit'));
ok(clipped.length === 0, `6 on a phone Talk and Exit are 44px — ${clipped.join(', ')}`);

await page.evaluate(() => { location.hash = '#/ai/present?c=missing-study&reportId=unknown'; });
await page.locator('[data-luna-present-missing]').waitFor({ state: 'visible', timeout: 8000 });
ok((await page.locator('[data-luna-present]').innerText()).includes('That conversation is not here.') &&
   await stage.count() === 0, '7 a genuinely missing conversation shows no previous report');

await t.finish('Luna in the room: workbook, voice, report on screen for TV, patch_report October while Present stays up.');