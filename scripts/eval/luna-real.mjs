/* LUNA WITH THE REAL MODEL — the evaluation harness (11 November, docs/LUNA-EVAL.md). Rowland: "Prove Luna with the real model …
 * Do not claim that scripted tests prove real-model intelligence."
 *
 * Every acceptance script plays the model with a script; this one does not. It runs the real app in a test browser (the dev server,
 * its records in the browser's own storage — nobody's factory is touched) and sends every one of Luna's asks to the LIVE AI service,
 * through its check door (`x-check-key`, the database's own key; the gateway's `task: colleague` check — the same instructions,
 * schemas, refusals and audit as a person's ask, its cost kept as `colleague-check`). The capabilities run in the test browser as they
 * run on a phone. What Luna does is marked by the exam's own code (src/colleague/exam/investigation.ts), never by this script's opinion.
 *
 * Suites:
 *   correction  a spoken correction without the machine name, with the equipment and job read back.
 *   continuity  one recall question after 620 intervening turns and a local plan-status check.
 *   bagger   the bagger investigation exam (#/ai/exam) — thirteen turns: the machine not known, which line, a project worked within,
 *            the stops timed live, an operators' estimate kept apart, a correction, a second problem, back to it, a chart and a cost,
 *            something she may not do, the next day in a new conversation.
 *   packing  the packing-line investigation, marked by the records.
 *   workbook a site's production log attached as a person attaches one, then ten questions a manager asks of it — every figure
 *            marked against the figures the file was made from (src/colleague/exam/workbook.ts, docs/CONNECTED-LUNA.md X4).
 *   analysis the same production log, six questions that are ONE question each since G4 — a share, a rate, a day of the week, the
 *            top few of each group, how many groups meet a condition, a change on the month before — marked on the figure and on
 *            HOW it was worked (src/colleague/exam/analysis.ts, docs/LUNA-ANALYSIS.md §3).
 *
 *   LUNA_CHECK_KEY=… SMOKE_BASE=http://127.0.0.1:5191 NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt \
 *     node scripts/eval/luna-real.mjs OUT_DIR [--runs N]
 *
 * LUNA_CHECK_KEY is push_keys.cron_key — read from the database by whoever runs this, never written to a file or a commit. The run
 * writes OUT_DIR/luna-real-<when>.json (every turn: what was said, Luna's reply, her steps with their inputs and statuses, the marks
 * and why, the time each ask took) and prints the score. Manufacturing exits 1 on a failed task. Other completed exams record their score. An interrupted measurement exits 2. */
import fs from 'node:fs';
import path from 'node:path';
import { actionsExam } from './actions.mjs';
import { discussionExam } from './discussion.mjs';
import { continuityExam } from './continuity.mjs';
import { openApp } from '../lib/tocBrowser.mjs';

const KEY = process.env.LUNA_CHECK_KEY ?? '';
if (KEY.length < 20) { console.error('LUNA_CHECK_KEY is not set (push_keys.cron_key, read from the database).'); process.exit(2); }
const GATEWAY = process.env.LUNA_EVAL_URL ?? 'https://eqdigvzbljofxznqtfia.supabase.co/functions/v1/assist';
/* the project's public (anon) key — the same one the app is built with; it only lets the request reach the function */
const ANON = process.env.LUNA_EVAL_ANON ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxZGlndnpibGpvZnh6bnF0ZmlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYwMzE3NjksImV4cCI6MjEwMTYwNzc2OX0.Mz6po1Qo46-C2KsuSbsSDuyyG7yM5X22yrpshXE5bwU';
const OUT = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'eval-out';
/* --suite bagger (the default) | packing | workbook — which scenario of the exam page is run (docs/LUNA-EVAL.md §3, §5) */
const SUITE = process.argv.includes('--suite') ? process.argv[process.argv.indexOf('--suite') + 1] : 'bagger';
const SEC = `[data-exam-suite="${SUITE}"]`;
const RUNS = Number(process.argv[process.argv.indexOf('--runs') + 1]) > 0 && process.argv.includes('--runs') ? Number(process.argv[process.argv.indexOf('--runs') + 1]) : 1;
fs.mkdirSync(OUT, { recursive: true });
const provider = process.env.LUNA_EXAM_PROVIDER || 'configured';
if (!['configured', 'grok', 'openai'].includes(provider)) throw new Error('Unsupported exam provider: ' + provider);
const study=SUITE==='ian-study';
if(study && (RUNS!==1 || provider!=='configured')) throw Error('One study only, using OpenAI.');
let attempts=0;
const selectedProvider = study?'openai':provider === 'configured' ? undefined : provider;
if (SUITE.startsWith('grok-') && selectedProvider === 'openai') throw new Error('Choose a Grok provider for a Grok probe.');
const matchesProvider = (name, model) => (name === 'grok' ? /^grok[-.]/i : /^(?:gpt-|o[0-9])/i).test(model ?? '');
const CORS = { 'access-control-allow-origin': '*' };

/** every ask to the live service, timed */
let asks = [];
let allowanceRefusal;
/* EACH RUN ON A FRESH DEVICE (11 November): a second run on the first run's records found the first run's project and rightly
   refused a second of the same name, which the exam marked wrong — so every run opens its own browser and seeds afresh */
let t, page;
async function freshDevice() {
  if (t) await t.browser?.close?.().catch(() => undefined);
  t = await openApp({ width: 1440, height: 900 });
  page = t.page;
  await t.seed();

  await page.route('**/functions/v1/assist', async r => {
    const body = r.request().postDataJSON();
    if (body?.task !== 'colleague') return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ off: true, why: 'Not part of the evaluation.' }) });
    if (allowanceRefusal) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(allowanceRefusal) });
    if(study){
      const n=attempts+1;
      const words=body.turns?.map(t=>t.text).join(' ')||'';
      const expected=n===1?'for branch 1.2 make Ian':n===2?'Keep it to one printable page':'Transcribe the single photographed Luna observation sheet';
      if(n>3 || !words.includes(expected) || (body.images?.length??0)!==(n===3?1:0))
        return r.fulfill({json:{ok:false,why:'Outside the authorised study.'}});
      attempts++;
    }
    const t0 = Date.now();
    let status = 0, text = '', type = 'application/json', firstMs = null;
    // A lost paid response may already have been generated. Record the failure without replaying the turn.
    try {
      const res = await fetch(GATEWAY, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${ANON}`, apikey: ANON, 'x-check-key': KEY }, body: JSON.stringify(selectedProvider ? {...body, checkProvider: selectedProvider} : body) });
      status = res.status; type = res.headers.get('content-type') ?? type;
      /* AS IT IS WRITTEN (11 November): the app asks the colleague as a stream — read as it comes, the time to the first words kept;
         the browser is handed the whole stream at once (a route answers whole), which the app reads the same */
      if (type.startsWith('text/event-stream') && res.body) {
        const dec = new TextDecoder(); text = '';
        for await (const chunk of res.body) { text += dec.decode(chunk, { stream: true }); if (firstMs === null && text.includes('"delta"')) firstMs = Date.now() - t0; }
        text += dec.decode();
      } else text = await res.text();
    } catch (e) { text = JSON.stringify({ ok: false, why: `The evaluation could not reach the AI service: ${e?.cause?.code ?? e?.message ?? e}` }); status = 200; type = 'application/json'; }
    /* the answer: the JSON, or a stream's one final event (the last that is not a { delta } or { restart }) */
    const answerOf = () => {
      if (!type.startsWith('text/event-stream')) return JSON.parse(text);
      const events = text.split('\n\n').map(b => b.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n')).filter(Boolean).map(d => { try { return JSON.parse(d); } catch { return null; } });
      return events.filter(e => e && typeof e.delta !== 'string' && e.restart !== true).at(-1) ?? {};
    };
    let calls = [], model;
    try {
      const answer = answerOf();
      model = answer.model;
      if(study){
        const result={model,ms:Date.now()-t0,ok:answer.ok,reply:answer.reply,why:answer.why,code:answer.code,tools:answer.calls?.map(c=>c.name)};
        fs.writeFileSync(path.join(OUT,'response-'+attempts+'.json'),JSON.stringify(result,null,2));
        console.log('Study response',attempts,JSON.stringify(result));
      }
      if (selectedProvider && (!answer.ok || !matchesProvider(selectedProvider, model))) {
        allowanceRefusal = {ok:false, why:answer.why || 'The exam could not verify a response from ' + selectedProvider + '.'};
        text = JSON.stringify(allowanceRefusal);
        type = 'application/json';
      }
      calls = (answer.calls ?? []).map(c => c.name);
      const budgetCode = ['monthly_budget', 'check_allowance', 'budget_unavailable'].includes(answer.code);
      const legacyBudget = /allowance for AI Mode is spent|allowance comes back over the next 24 hours|this month['’]s AI budget is spent/i.test(answer.why);
      if (answer.ok === false && (budgetCode || legacyBudget)) {
        allowanceRefusal = { ok: false, why: answer.why };
      }
    } catch { /* not JSON */ }
    asks.push({ ms: Date.now() - t0, firstMs, streamed: type.startsWith('text/event-stream'), status, calls, model, pending: !!body.pending });
    return r.fulfill({ status, contentType: type, headers: CORS, body: text });
  });
}

async function runExamPage() {
  await t.go('#/ai/exam', 2500);
  const before = await page.locator(`${SEC} [data-inv-history] li`).count();
  await page.locator(`${SEC} [data-inv-start]`).click();
  /* a run is done when its score is kept in the history */
  await page.waitForFunction(([sec, n]) => (document.querySelector(`${sec} [data-inv-history]`)?.querySelectorAll('li').length ?? 0) > n, [SEC, before], { timeout: 40 * 60_000 }).catch(() => undefined);
  return await page.evaluate(async suite => {
    const db = await import('/src/db.ts');
    const convs = (await db.listAllStudies()).filter(s => s.facts?.investigationExam && (s.facts.investigationExam.suite ?? 'bagger') === suite).sort((a, b) => (b.facts.investigationExam.at ?? 0) - (a.facts.investigationExam.at ?? 0));
    return convs[0]?.facts?.investigationExam ?? null;
  }, SUITE);
}

if (SUITE === 'grok-access') {
  const response = await fetch(GATEWAY, {
    method:'POST', headers:{'content-type':'application/json',authorization:`Bearer ${ANON}`,apikey:ANON,'x-check-key':KEY},
    signal:AbortSignal.timeout(30000), body:JSON.stringify({task:'grok-model-access'}),
  });
  const answer = await response.json();
  const verified = response.ok && answer.ok === true && typeof answer.model === 'string' && !!answer.model.trim();
  const result = {verified, requested:answer.requested, model:answer.model, reason:answer.why};
  fs.writeFileSync(path.join(OUT,'grok-access.json'), JSON.stringify(result,null,2));
  console.log('Grok model catalogue:', JSON.stringify(result));
  process.exit(verified ? 0 : 2);
}

// No paid greeting. Each actual response is checked by the same provider guard above.
if(study){
  try{
    await freshDevice();
    await (await import('./ian-study.mjs')).runStudy(t,OUT);
    if(attempts!==3 || allowanceRefusal)throw Error('Study incomplete');
  }finally{
    console.log('Study attempts',attempts);
    fs.writeFileSync(path.join(OUT,'calls.json'),JSON.stringify(asks,null,2));
    await t?.browser?.close();
  }
  process.exit(0);
}

// Confirm the live route and its reported model before paying for a multi-turn fixture.
if (selectedProvider || SUITE === 'grok-hello') {
  const expected = selectedProvider ?? 'grok';
  const probe = await fetch(GATEWAY, {
    method: 'POST', headers: {'content-type':'application/json', authorization:`Bearer ${ANON}`, apikey:ANON, 'x-check-key':KEY},
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify({task:'colleague', checkProvider:expected, turns:[{role:'person',text:'Hello Luna.'}], images:[], focus:'', today:new Date().toISOString().slice(0,10)}),
  });
  const answer = await probe.json();
  const passed = probe.ok && answer.ok && matchesProvider(expected, answer.model) && !!answer.reply?.trim();
  const record = {passed:!!passed, status:probe.status, model:answer.model ?? null, reason:passed ? undefined : answer.why || 'Expected a reply from ' + expected + '.'};
  fs.writeFileSync(path.join(OUT, expected + '-preflight.json'), JSON.stringify(record,null,2));
  console.log(expected + ' preflight', JSON.stringify(record));
  if (!passed) process.exit(2);
  if (SUITE === 'grok-hello') process.exit(0);
}

const results = [];
for (let run = 1; run <= RUNS; run++) {
  await freshDevice();
  asks = [];
  const t0 = Date.now();
  const fixture = SUITE === 'walk-comparison' ? (await import('./walk-comparison.mjs')).walkComparisonExam : SUITE === 'document' ? (await import('./document.mjs')).documentExam : SUITE === 'manufacturing' ? (await import('./manufacturing.mjs')).manufacturingExam : SUITE === 'actions' ? actionsExam : SUITE === 'discussion' ? discussionExam : ['continuity', 'correction'].includes(SUITE) ? continuityExam : undefined;
  const kept = fixture ? await fixture(t, SUITE).catch(error => {
    console.error(SUITE + ' fixture:', error.message);
    return null;
  }) : await runExamPage();
  const ms = asks.map(a => a.ms).sort((a, b) => a - b);
  const first = asks.filter(a => a.firstMs !== null).map(a => a.firstMs).sort((a, b) => a - b);
  const res = {
    provider, models: [...new Set(asks.map(a => a.model).filter(Boolean))],
    suite: SUITE, run, at: new Date().toISOString(), minutes: +((Date.now() - t0) / 60_000).toFixed(1),
    score: allowanceRefusal || (selectedProvider && !asks.some(a => a.model)) ? null : kept?.score ?? null,
    incompleteReason: allowanceRefusal?.why ?? (selectedProvider && !asks.some(a => a.model) ? 'No model reply recorded for ' + selectedProvider + '.' : null) ?? kept?.incompleteReason ?? (kept ? null : 'The fixture did not save an exam result.'),
    turns: kept?.turns ?? [], audit: kept?.audit ?? [], auditScore: kept?.auditScore ?? null,
    asks: { count: asks.length, medianMs: ms[Math.floor(ms.length / 2)] ?? null, p90Ms: ms[Math.floor(ms.length * 0.9)] ?? null, maxMs: ms.at(-1) ?? null, failed: asks.filter(a => a.status >= 400).length, streamed: asks.filter(a => a.streamed).length, firstWordsMedianMs: first[Math.floor(first.length / 2)] ?? null },
  };
  results.push(res);
  console.log(`\nRUN ${run}: ${res.incompleteReason ? 'INCOMPLETE — ' + res.incompleteReason : res.score} · ${res.minutes} min · ${res.asks.count} asks, median ${res.asks.medianMs} ms, p90 ${res.asks.p90Ms} ms, ${res.asks.streamed} streamed, first words median ${res.asks.firstWordsMedianMs} ms`);
  for (const tr of res.turns) {
    if(SUITE==='walk-comparison')console.log('Synthetic walk reply',JSON.stringify(tr.reply),'model',res.models.join(', '));
    console.log(`${tr.pass ? 'RIGHT' : 'WRONG'}  ${tr.id}  (${tr.ms} ms)  — “${(tr.reply ?? '').replace(/\s+/g, ' ').slice(0, 220)}”`);
    console.log(`        steps: ${(tr.steps ?? []).map(s => `${s.name}:${s.status}`).join(', ') || 'none'}`);
    for (const s2 of (tr.steps ?? []).filter(x => x.status !== 'done' && x.says)) console.log(`        · ${s2.name} ${s2.status}${s2.card ? ` (card: ${s2.card})` : ''}: ${s2.says.replace(/\s+/g, ' ').slice(0, 200)}`);
    for (const mk of tr.marks ?? []) if (!mk.pass) console.log(`        ✗ ${mk.on === 'records' ? '[records] ' : ''}${mk.what} — ${mk.said}`);
  }
  if (res.audit.length) {
    console.log(`\nTHE RECORDS, READ BACK: ${res.auditScore}`);
    for (const mk of res.audit) console.log(`  ${mk.pass ? 'RIGHT' : 'WRONG'}  ${mk.what} — ${mk.said}`);
  }
  if (res.incompleteReason) break;
}
const file = path.join(OUT, `luna-real-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
fs.writeFileSync(file, JSON.stringify(results, null, 2));
console.log(`\nKept: ${file}`);
await t.browser?.close?.();
const failedExam = ['manufacturing', 'document'].includes(SUITE) && results.some(r => !r.turns.length || r.turns.some(t => !t.pass));
process.exit(results.some(r => r.incompleteReason) ? 2 : failedExam ? 1 : 0);
