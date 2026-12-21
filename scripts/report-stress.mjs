import { openSeedPage } from './lib/seedPage.mjs';
/* EVERY REPORT, AT EVERY SIZE, CHECKED PAGE BY PAGE.
 *
 * Rowland, 4 October: a report has to "handle large and small and still look
 * beautifully designed, regardless of how much information has been pulled
 * into it". This makes that a test rather than a hope. It builds the two jobs
 * in src/dev/reportSeeds.ts — TINY (just started) and HUGE (a long way in) —
 * plus the ordinary seed, downloads every stage-gate PDF from its real button
 * (and the 6M customer report and its one-page status from a 6M job at both edges, seedSixMJob),
 * and reads every page back with pdftotext's word boxes:
 *
 *   off the page   a word outside the page's safe margin
 *   overprinted    two words drawn over each other
 *   near-empty     a page, not the last, less than a fifth used
 *   lost           a fact the app's own models hold that never reached the paper
 *
 * --fuzz N makes N random jobs instead (seedRandomJob: any size, awkward names
 * and symbols — and a random 6M job for each, seedRandomSixMJob); --seeds 5,17
 * re-runs chosen ones. docs/REPORTS.md §4.
 *
 * Needs a dev server on 5191 (scripts/smoke.mjs's), Chromium, and poppler's
 * pdftotext. Prints a table; exits 1 if any page fails.
 *
 *     node scripts/report-stress.mjs [outDir] [--fuzz N | --seeds a,b] [--repeatable]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { find } from './lib/pageHeader.mjs';
import pkg from 'playwright';
const { chromium } = pkg;

const BASE = process.env.SMOKE_BASE ?? 'http://127.0.0.1:5191';
/* A long fuzz run can cross midnight between reading the model and downloading its paper.
   Keep their calendar day identical; the real timers used by the app still run normally. */
const PAPER_NOW = new Date();
PAPER_NOW.setHours(12, 0, 0, 0);
const OUT = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/tmp/report-stress';
const REPEATABLE = process.argv.includes('--repeatable');
const NARRATIVE_IN_MENUS = /commissioningNarrativePapersInMenus\s*=\s*true/.test(readFileSync(new URL('../src/lib/productStory.ts', import.meta.url), 'utf8'));
mkdirSync(OUT, { recursive: true });

const SESSION = { access_token: 'smoke', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 31536000, refresh_token: 'smoke',
  user: { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'smoke@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });

/** One fresh device per job, so the jobs never see each other. */
async function device() {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 }, locale: 'en-GB', acceptDownloads: true });
  /* Observe reads without changing their values or timing. The live-code baseline has no report readiness
     indicator; switching to Reports must finish its own reads before comparing the PDF with the board. */
  await ctx.addInitScript(() => {
    const state = globalThis.__faultlineDbReadState = { active: 0, last: performance.now() };
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args);
      if (tx.mode === 'readonly') {
        state.active++; state.last = performance.now();
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true; state.active--; state.last = performance.now();
        };
        for (const event of ['complete', 'abort', 'error']) tx.addEventListener(event, done, { once: true });
      }
      return tx;
    };
  });
  await ctx.route('**://*.supabase.co/**', r => r.abort());
  await ctx.addInitScript(([k, s]) => { try { localStorage.setItem(k, JSON.stringify(s)); } catch { /* fine */ } }, ['sb-testproj-auth-token', SESSION]);
  /* --repeatable: the same ids every run (scripts/paper-parity.mjs) — a record's id breaks ties when
     two rows sort equal, and fresh random ids swapped them from run to run on the same build */
  if (REPEATABLE) await ctx.addInitScript(() => {
    let n = 0;
    const hex = (v, w) => v.toString(16).padStart(w, '0');
    crypto.randomUUID = () => { n++; return `${hex(n, 8)}-0000-4000-8000-${hex(n * 2654435761 % 2 ** 32, 12)}`; };
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(PAPER_NOW);
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.split('\n')[0]));
  await openSeedPage(page, BASE);
  return { ctx, page, errors };
}

async function download(page, hash, file, steps = [['PDF']]) {
  await page.goto(`${BASE}/${hash}`);
  await page.waitForTimeout(3000);
  for (let i = 0; i < steps.length - 1; i++) {
    const label = steps[i][0];
    if (label === 'Reports') {
      // Machine labels live in the project sheet. The Now page also has a
      // singular Report menu with different papers, which can load first.
      await page.getByRole('button', { name: /^(?:Project reports|Reports)$/ }).filter({ visible: true }).first().click();
      await page.locator('.meet-reports').waitFor();
    } else {
      await (await find(page, 'Report', label, page.locator('body'))).click();
      await page.waitForTimeout(2000);
    }
  }
  /* the paper's own button, or Report ▾ on the page header since B3 (scripts/lib/pageHeader) */
  const last = await find(page, 'Report', steps.at(-1)[0], page.locator('body'));
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    last.click(),
  ]);
  await dl.saveAs(file);
  return file;
}

/* ------------------------------- the checks ------------------------------- */

function pagesOf(pdf) {
  const xml = execFileSync('pdftotext', ['-bbox', pdf, '-'], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  return [...xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map(m => ({
    w: +m[1], h: +m[2],
    words: [...m[3].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
      .map(w => ({ x0: +w[1], y0: +w[2], x1: +w[3], y1: +w[4], t: w[5] })),
  }));
}

/* In the order it was DRAWN (-raw), not the order the eye reads a page: two
   columns side by side read across, so a test's title came back with the
   machine beside it spliced into the middle — a "lost" that was the reader's. */
/* Each page's running foot (" · customer report · 4 Oct 2026  2 of 19") and the
   brand mark are drawn last on the page, so in drawn order they land in the
   middle of a paragraph that carries on overleaf — a step's long account came
   back "lost" when it was on the paper whole. The foot is taken off the end
   of each page before the pages are joined. So is a bullet on a line of its
   own: it is drawn after its paragraph's first lines, so a bulleted program
   broken over a page came back with "•" spliced into its middle. */
const textOf = pdf => execFileSync('pdftotext', ['-raw', pdf, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  .split('\f').map(page => {
    const lines = page.split('\n').filter(l => l.trim() && l.trim() !== '•');
    if (/^(?:Faultline|Luna)$/i.test(lines.at(-1)?.trim() ?? '')) lines.pop(); // the stamp's word (Luna since 11 November)
    if (/\b\d+ of \d+$/.test(lines.at(-1)?.trim() ?? '')) lines.pop();
    /* A numbered answer under Why is drawn before its number, so one broken
       over a page leaves its number at the page's end, after its first lines. */
    if (/^\d{1,2}$/.test(lines.at(-1)?.trim() ?? '')) lines.pop();
    /* A 6M problem that runs over a page opens the next with "Problem n — …
       (continued)" — drawn first on that page, so in drawn order it lands in
       the middle of a why-chain carried over. Taken off, like the foot. */
    return lines.join(' ').replace(/^\s*Problem \d+ — .*?\(continued\)\s*/, '');
  }).join(' ').replace(/\s+/g, ' ');

/* The pages that carry a picture of their own — a line standard's card is
   a full-page image with no text on it, and read as "near-empty" mid-way
   through a customer report with two of them (LINE_TOOLS.sql put a second
   one on the seeded job). A page that is a picture is not empty. */
const picturePages = pdf => {
  try {
    const out = execFileSync('pdfimages', ['-list', pdf], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return new Set(out.split('\n').slice(2).map(l => Number(l.trim().split(/\s+/)[0])).filter(n => n > 0));
  } catch { return new Set(); }
};

function check(pdf, mustSay = []) {
  const pages = pagesOf(pdf);
  const pictures = picturePages(pdf);
  const faults = [];
  pages.forEach((p, i) => {
    const n = i + 1;
    const edge = 8;
    const off = p.words.filter(w => w.x0 < edge || w.y0 < edge - 4 || w.x1 > p.w - edge || w.y1 > p.h - edge + 4);
    if (off.length) faults.push(`p${n} off the page: "${off.slice(0, 3).map(w => w.t).join(' ')}"`);
    // Overprint: two words whose boxes overlap by more than half the smaller.
    const ws = p.words.filter(w => w.t.trim());
    let over = 0, example = '';
    for (let a = 0; a < ws.length; a++) for (let b = a + 1; b < ws.length; b++) {
      const A = ws[a], B = ws[b];
      const ix = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), iy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
      if (ix <= 0 || iy <= 0) continue;
      const small = Math.min((A.x1 - A.x0) * (A.y1 - A.y0), (B.x1 - B.x0) * (B.y1 - B.y0));
      if (ix * iy > 0.5 * small) { over++; example ||= `"${A.t}" over "${B.t}"`; }
    }
    if (over) faults.push(`p${n} overprinted ×${over}: ${example}`);
    // Near-empty: the content's height as a share of the page, ignoring the
    // header strip and the footer line every page carries.
    if (n < pages.length && !pictures.has(n)) {
      const body = ws.filter(w => w.y0 > 60 && w.y1 < p.h - 30);
      const used = body.length ? (Math.max(...body.map(w => w.y1)) - 60) / (p.h - 90) : 0;
      if (used < 0.2) faults.push(`p${n} near-empty (${Math.round(used * 100)}% used)`);
    }
  });
  const all = textOf(pdf);
  // Spacing ignored: a long word broken across lines, or a line break, is still the same words.
  const flat = all.replace(/\s+/g, '');
  /* Twice over: what san() hands the PDF must be there character for
     character, AND san() must have dropped no letter or digit of what was
     TYPED (they must all still be there, in order — it may add "to" for an
     arrow, never lose an "Ł"). The second caught the font dropping Ł from
     "Łukasz": it dropped it from both sides of the first compare, so that
     one could not see it. */
  const letters = x => [...x.normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '')];
  const kept = (typed, sent) => { const have = letters(sent); let k = 0; for (const c of letters(typed)) { while (k < have.length && have[k] !== c) k++; if (k++ >= have.length) return false; } return true; };
  const lost = [...new Set(mustSay)].filter(([typed, sent]) => !flat.includes(sent.replace(/\s+/g, '')) || !kept(typed, sent)).map(([typed, , where]) => `${where}: ${typed}`);
  if (lost.length) faults.push(`lost ×${lost.length}:\n          ${lost.slice(0, 8).map(s => s.slice(0, 90)).join('\n          ')}`);
  return { pages: pages.length, faults, said: new Set(mustSay.map(m => m[0])).size };
}

/* -------------------------------- the run --------------------------------- */

const rows = [];
const fuzzAt = process.argv.indexOf('--fuzz'), seedsAt = process.argv.indexOf('--seeds');
const SIZES = seedsAt > 0 ? process.argv[seedsAt + 1].split(',').map(n => `random-${n}`)
  : fuzzAt > 0 ? Array.from({ length: Number(process.argv[fuzzAt + 1] ?? 10) }, (_, i) => `random-${i + 1}`)
  : ['tiny', 'ordinary', 'huge'];
for (const size of SIZES) {
  const { ctx, page, errors } = await device();
  const job = await page.evaluate(async size => {
    if (size === 'ordinary') {
      const sd = await (await import('/src/dev/seed.ts')).seedForSmokeTest();
      return { projectId: sd.projectId, testId: sd.testId };
    }
    const seeds = await import('/src/dev/reportSeeds.ts');
    if (size.startsWith('random-')) return seeds.seedRandomJob(Number(size.slice(7)));
    return seeds.seedReportJob(size);
  }, size);
  const fixId = job.fixId ?? await page.evaluate(async pid => (await (await import('/src/db/testing.ts')).listTests(pid)).find(t => t.kind === 'fix' && !t.deletedAt)?.id, job.projectId);
  /* WHAT MUST REACH THE PAPER — ACCURACY, NOT JUST LAYOUT. The app's own
     models are built here exactly as the screens build them (lib/clientReport,
     lib/trialCard, lib/day — each tested against the records in its own unit
     tests), and every word they say must be found on the paper. The plan
     pages are not included: on a long job they fold by design. */
  const must = await page.evaluate(async ({ pid, tid, fid }) => {
    const db = await import('/src/db/testing.ts');
    const P = await import('/src/db/projects.ts');
    const { san } = await import('/src/lib/reportKit.ts');
    // The PDF's own fonts, as a download loads them — san() keeps what they can draw.
    await (await import('/src/lib/savePdf.ts')).loadPdfLib();
    const { clientReport } = await import('/src/lib/clientReport.ts');
    const { trialCard } = await import('/src/lib/trialCard.ts');
    const { dayOf } = await import('/src/lib/day.ts');
    const { todayISO } = await import('/src/lib/weeks.ts');
    const { listMaterials } = await import('/src/db/materials.ts');
    const { listPrograms } = await import('/src/db/programs.ts');
    const project = await P.getProject(pid);
    const [tests, items, assets, materials, programs] = await Promise.all([db.listTests(pid), db.listTestItems(pid), db.listAssets(pid), listMaterials(pid), listPrograms(pid)]);
    const today = todayISO();
    const studies = await (await import('/src/db/studies.ts')).listStudies(pid);
    /* what a loss count reads beside its facts: its line's stops and cost model */
    const lossWs = [...new Set(studies.filter(s => (s.tool === 'losses' || s.tool === 'changeover') && s.workspaceId).map(s => s.workspaceId))];
    const { listObservations } = await import('/src/db/observations.ts');
    const { getWorkspace } = await import('/src/db/workspaces.ts');
    const studyContext = { observations: (await Promise.all(lossWs.map(id => listObservations(id)))).flat(), workspaces: (await Promise.all(lossWs.map(id => getWorkspace(id)))).filter(Boolean) };
    /* the job's lines as Your factory holds them — what a day late costs (the money tile) */
    const { jobFactoryLines } = await import('/src/lib/lineRecords.ts');
    const factoryLines = jobFactoryLines(pid, await (await import('/src/db/pace.ts')).allPaceLines(), await (await import('/src/db/workspaces.ts')).listWorkspaces());
    const r = clientReport({ project, projects: [project], assets, tests, items, materials, programs, standards: [], walk: [], studies, studyContext, factoryLines, today });
    const out = { client: [], card: [], fix: [], day: [], status: [], programs: [], handover: [], labels: [], commissioning: [], commissioningCards: [], journey: [] };
    const add = (k, ...xs) => { for (const x of xs) { const v = typeof x === 'number' ? String(x) : x; if (v && san(v)) out[k].push([v, san(v), from]); } };
    let from = '';
    /* ARE WE ON TARGET? leads the first page, the word and its reason
       (lib/onTarget); it says the handover against the date agreed, which the
       slip line under the sentence used to say a second time. */
    from = 'top'; add('client', r.name, r.sentence, r.onTarget.word, r.onTarget.reason);
    /* THE PACE SAYS WHEN (lib/pace) — under the answer, its sentence and its
       working, wherever the answer is printed. */
    from = 'top, the pace'; add('client', r.onTarget.pace?.text, r.onTarget.pace?.working);
    /* THE LEAN PAGE (docs/LEAN-PAGE.md): the job's five tiles — what each
       counts and its words — and the closing line, on the full report and the
       one-page status alike (lib/stageGateLean) */
    {
      const L = await import('/src/lib/stageGateLean.ts');
      from = 'the tiles';
      for (const t of L.stageGateTiles(r.figures)) for (const k of ['client', 'status']) add(k, t.k.toUpperCase(), t.v, t.of);
      /* the closing line on the full report; the one page leads with its verdict and closes on its lists */
      from = 'the closing line'; const c = L.stageGateClosing(r.onTarget, r.figures).text; add('client', c.length > 90 ? c.slice(0, 90) : c);
    }
    /* The code back to the live job, under its words (lib/report/codeHeader). */
    from = 'top, the code back to the job'; add('client', 'Scan for it now'); add('status', 'Scan for it now'); add('handover', 'Scan for it now');
    /* THE MACHINE LABELS — every machine's name on its label, whole (lib/machineLabels). */
    from = 'machine labels'; for (const a of assets.filter(x => !x.deletedAt)) add('labels', a.name.trim() || 'Machine not named');
    from = 'gates'; for (const g of r.gates) add('client', g.label, g.says);
    from = 'machines'; for (const mc of r.machines) add('client', mc.name, mc.at);
    for (const s2 of r.sections) {
      const said = s2.grid?.rows.length || s2.late.length || s2.problems.length || s2.failed?.length || s2.accounts?.length || s2.programs?.total || s2.tests?.length;
      if (!said) continue;
      from = `section ${s2.gate}`; add('client', s2.label, s2.says);
      for (const row of s2.grid?.rows ?? []) add('client', row.machine);
      /* Late, and a problem that lost no time — two lists (lib/install lateOrProblem). */
      if (s2.gate !== 'commission') add('client', ...s2.late, ...s2.problems);
      /* What was said to have failed — a part's status, with what was seen. */
      from = `section ${s2.gate} didn't pass`; add('client', ...(s2.failed ?? []));
      /* The programs — every one, its state and what was seen, and the
         statuses said before it, in the full report and its own report alike. */
      if (s2.programs) {
        from = `section ${s2.gate} programs`;
        for (const k of ['client', 'programs']) {
          add(k, s2.programs.says);
          /* the programs paper no longer prints the 'On the line', 'In Commission' and 'Before' lines (Rowland, 3 November: "most of that writing is pointless") */
          for (const l of s2.programs.lines) add(k, l.what, l.word, l.note);
          for (const m of s2.programs.machines) add(k, m.name);
        }
      }
      /* How each stage went: every account whole — to its last word — with
         the step it is about, its day and its state. */
      from = `section ${s2.gate} account`; for (const a of s2.accounts ?? []) add('client', a.machine, a.stage, a.when, a.state, a.said);
      from = `section ${s2.gate} account, its end`; for (const a of s2.accounts ?? []) if (a.said.length > 120) add('client', a.said.slice(-60));
      /* Its parts — each to its last word, a status's commentary included. */
      from = `section ${s2.gate} account, a part`; for (const a of s2.accounts ?? []) add('client', ...(a.parts ?? []));
      /* Its files, by name (docs/PANELS.md) — the whole list, to its last name. */
      from = `section ${s2.gate} account, its files`; for (const a of s2.accounts ?? []) add('client', a.files);
      from = `section ${s2.gate} test`; for (const t of s2.tests ?? []) add('client', t.title, t.passesIf, t.result, t.outcome);
      /* The performance runs: every product, its figures and its verdict (lib/run). */
      from = `section ${s2.gate} performance run`; for (const rr of s2.runs ?? []) add('client', rr.product, rr.net, rr.rejects, rr.outcome, rr.say);
      /* The climb to rate (lib/rampUp): each product's runs on a machine, a line each. */
      from = `section ${s2.gate} the climb to rate`; for (const cl of s2.climbs ?? []) add('client', cl.text);
    }
    from = 'fixes'; for (const fx of [...r.fixes.open, ...r.fixes.done]) add('client', fx.title, fx.when);
    for (const fx of r.fixes.open) add('client', fx.problem, fx.machine, fx.who);
    /* A fix's studies (lib/studyLinks): before → after, or how we know. */
    from = 'a fix\'s studies'; for (const fx of r.fixes.open) add('client', fx.proved);
    /* EVIDENCE — every study on the job, its title, what it is used for, and what it says. */
    from = 'evidence'; if (r.evidence.length) add('client', 'Evidence'); for (const e of r.evidence) add('client', e.title, `Used for: ${e.used}`, e.line);
    /* A value stream on paper (lib/report/streamTable): every step, who and
       where, the record raised from a step, and the lead time at the foot. */
    from = 'a value stream, step by step';
    for (const e of r.evidence) if (e.stream) { for (const x of e.stream.rows) add('client', x.what, x.who, x.where, x.branch ? `Being made better: ${x.branch}` : undefined); add('client', e.stream.total.lead); }
    /* SMED on paper (lib/report/changeoverTable): the grid as a table — every
       element, who and where, I or E, its plan, its time, the elapsed, how it
       is known, the record raised from an element — the totals, and the
       ladder, what the changeovers cost and the interval in words. */
    from = 'SMED, element by element';
    for (const e of r.evidence) if (e.changeover) {
      for (const x of e.changeover.rows) add('client', x.name, x.who, x.where, x.side, x.plan, x.minutes, x.elapsed, x.how, x.branch ? `Being made better: ${x.branch}` : undefined);
      add('client', e.changeover.total.minutes, e.changeover.total.labour, ...e.changeover.lines);
    }
    /* A shift's losses on paper (lib/report/lossTable): how the planned
       minutes and the rate are known and what was made, every bar's cause,
       minutes and its pounds in two parts, and the total lost. */
    from = 'a shift\'s losses, cause by cause';
    for (const e of r.evidence) if (e.losses) {
      add('client', e.losses.head);
      for (const x of e.losses.rows) add('client', x.cause, x.minutes, x.labour || undefined, x.contribution || undefined);
      add('client', e.losses.total.minutes, e.losses.total.labour || undefined, e.losses.total.contribution || undefined);
    }
    /* A work sampling on paper (lib/report/samplingTable): who was watched at
       how many moments, every person's taps, each share and its margin — or
       too early, said. */
    from = 'a work sampling, person by person';
    for (const e of r.evidence) if (e.sampling) {
      add('client', e.sampling.head, ...e.sampling.activities);
      for (const x of e.sampling.rows) add('client', x.who, String(x.n), x.early, ...x.cells.flatMap(c => (c.share === '—' ? [] : [c.share, c.margin])));
    }
    /* What is marked on a fix's photo (ui/Evidence), when that photo is the
       picture printed — not pinned on a walk frame. */
    from = 'a fix photo\'s marks'; for (const fx of r.fixes.open) if (!fx.pin) add('client', ...(fx.photoPins ?? []).map(p => p.note));
    from = 'waiting'; for (const w of r.waiting) add('client', w.what, w.open, w.whose);
    /* …and which ones, by name, under each count — the first eight. */
    from = 'waiting: which'; for (const w of r.waiting) add('client', ...(w.names ?? []).slice(0, 8));
    /* The lead's commentary, whole, on the full report; on the one page whole
       too, or its first part and where the rest is. */
    from = 'commentary'; if (r.commentary) add('client', r.commentary.text, r.commentary.by);
    /* THE STATUS REPORT (lib/statusReport) — every line its reading says the
       one page carries, and the "and N more" when there are more. */
    /* At the smallest lists the page steps down to on a very busy job, so
       what is checked is always on the paper. */
    const { statusReport, STATUS_STEPS } = await import('/src/lib/statusReport.ts');
    const st = statusReport(r, STATUS_STEPS.at(-1));
    from = 'status: where we are'; add('status', st.name, st.verdict.word, st.verdict.reason); for (const g of st.gates) add('status', g.label, g.says);
    from = 'status: the pace'; add('status', st.verdict.pace?.text, st.verdict.pace?.working);
    from = 'status: why'; for (const w of st.why) add('status', w.tag, w.what, w.detail);
    from = 'status: what next'; for (const n of st.next) add('status', n.what, n.who, n.when);
    from = 'status: waiting'; for (const w of st.waiting) add('status', w);
    from = 'status: runs'; for (const rr of st.runs) add('status', rr.product, rr.net, rr.outcome, rr.say);
    from = 'status: programs'; add('status', st.programs);
    from = 'status: commentary'; if (st.commentary) add('status', st.commentary.text);
    /* THIS WEEK AND NEXT (lib/journey weekLine) — the one line on the status and the customer report, and
       THE JOURNEY REPORT (lib/journeyPdf, docs/JOURNEY.md J3): this week and next, every day's lines as the
       module says them, the tiles, the closing line */
    {
      const J = await import('/src/project/journey/journey.ts');
      const { listPaceTodos } = await import('/src/db/pace.ts');
      const { listAllSnags } = await import('/src/db.ts');
      const steps = await listPaceTodos(pid);
      const register = (await listAllSnags()).filter(s => s.projectId === pid && !s.deletedAt);
      const input = { gate: { tests, items, assets, materials, programs, studies }, steps, register, notes: items, studies };
      const started = (await import('/src/lib/weeks.ts')).isoDay(project.createdAt);
      const w = J.weekLine(input, today, started);
      from = 'this week and next'; add('status', w.text); add('client', w.text);
      const range = J.rangeOf('thisAndNext', today, started);
      const j = J.journeyOf(input, range, today);
      from = 'journey: the range'; add('journey', J.rangeLabel(range, today));
      from = 'journey: the tiles'; for (const t of J.journeyTiles(j, today)) add('journey', t.k.toUpperCase(), t.v, t.of);
      from = 'journey: the days'; for (const d of j.days) { add('journey', d.label); for (const l of d.lines) add('journey', l.text, l.detail); for (const n of d.commentary) add('journey', n.what); }
      from = 'journey: the tools'; for (const p of J.toolPlansOf(steps)) add('journey', p.name, p.what);
      from = 'journey: the closing line'; add('journey', J.journeyClosing(j, project.name, today).text);
    }
    /* "and N more" only when even the longest lists cannot hold them all. */
    from = 'status: more'; if (statusReport(r).whyMore) add('status', 'more — in the full report');
    /* THE HANDOVER REPORT (lib/handoverReport, docs/HANDOVER.md) — the line as
       it was really handed over: the verdict and the sentence, every machine
       with where it is and what it went with, every test against what it
       had to show and what was seen, every hand-over line with its state and
       its account (a sign-off's is what it accepted), and everything still
       open, on a machine or on the line. */
    const { handoverReport } = await import('/src/lib/handoverReport.ts');
    const ho = handoverReport({ project, assets, tests, items, materials, programs, studies, today });
    /* The sentence under the verdict until it is handed over; then the
       verdict's reason says it. */
    from = 'handover: top'; add('handover', ho.name, ho.verdict.word, ho.verdict.reason, ho.handedOver ? '' : ho.sentence, ho.machinesSaid, ...ho.sign);
    for (const m of ho.machines) {
      from = 'handover: a machine'; add('handover', m.name, m.at, m.with.length ? `Handed over with ${m.with.join(' · ')}` : '');
      from = 'handover: a test'; for (const t of m.tests) add('handover', t.title, t.word, t.when, t.passesIf ? `Had to show: ${t.passesIf}` : '', t.said ? `Seen: ${t.said}` : '', t.proved);
      from = 'handover: a test, its end'; for (const t of m.tests) if ((t.said ?? '').length > 120) add('handover', t.said.slice(-60));
      from = 'handover: a hand-over line'; for (const i of m.items) add('handover', i.title, i.state, i.who, i.said);
      /* What was handed over, by name — each test's and each line's files. */
      from = 'handover: files'; for (const x of [...m.tests, ...m.items]) add('handover', x.files);
      from = 'handover: still open'; add('handover', ...m.open);
    }
    from = 'handover: open on the line'; add('handover', ...ho.line);
    /* the lean page (lib/stageGatePages): its tiles and closing line, the job's money as the screen passes it */
    {
      const P = await import('/src/lib/stageGatePages.ts'), L = await import('/src/lib/stageGateLean.ts');
      const money = L.moneyTile(r.figures);
      const hc = { machines: ho.machines.length, handed: ho.machines.filter(m => !!m.on).length, open: ho.machines.reduce((n, m) => n + m.open.length, 0) + ho.line.length, handedOver: ho.handedOver };
      from = 'handover: the tiles'; for (const t of P.handoverTiles(hc, money)) add('handover', t.k.toUpperCase(), t.v, t.of);
      from = 'handover: the closing line'; const c = P.handoverClosing(hc, money).text; add('handover', c.length > 90 ? c.slice(0, 90) : c);
    }
    /* THE COMMISSIONING REPORT AND CARDS (lib/commissioningReport, 14
       October) — every machine with its word and its tests in a line, each
       test with its word and what was seen, why and what we are doing, the
       tests booked next, what is still open; on the cards, a machine a page:
       its name, its word, its tests and what is open. */
    const { commissioningReport } = await import('/src/lib/commissioningReport.ts');
    const { commissionPrograms } = await import('/src/lib/commissionPrograms.ts');
    const cm = commissioningReport({ client: r, handover: ho, assets, tests, programs: commissionPrograms(programs, [], assets, tests), today });
    from = 'commissioning: top'; add('commissioning', cm.name, 'Scan for it now'); add('commissioningCards', cm.name.toUpperCase());
    /* the lean page (lib/stageGatePages): Commission's tiles and closing line, on its paper too */
    from = 'commissioning: the tiles'; for (const t of cm.tiles) add('commissioning', t.k.toUpperCase(), t.v, t.of);
    from = 'commissioning: the closing line'; add('commissioning', cm.closing.text.length > 90 ? cm.closing.text.slice(0, 90) : cm.closing.text);
    for (const m of cm.machines) {
      from = 'commissioning: a machine'; add('commissioning', m.name, m.verdict.word, m.testsSaid, m.next ? `Next: ${m.next}` : '');
      from = 'commissioning: a test'; for (const t of m.tests) add('commissioning', t.title, t.word, t.passesIf ? `Had to show: ${t.passesIf}` : '', t.said ? `Seen: ${t.said}` : '');
      from = 'commissioning: still open'; add('commissioning', ...m.open);
      /* each program's journey — every test of it, the speed and the time (lib/programJourney) */
      from = 'commissioning: a program\'s journey'; for (const j of m.journeys ?? []) add('commissioning', j.what, j.best, ...j.steps.map(st => st.text));
      from = 'commissioning card: a machine'; add('commissioningCards', m.name, m.verdict.word, m.next ? `Next: ${m.next}` : '');
      from = 'commissioning card: a test'; for (const t of m.tests) add('commissioningCards', t.title, t.word);
      from = 'commissioning card: still open'; add('commissioningCards', ...m.open);
    }
    from = 'commissioning: the line itself\'s journeys'; for (const j of cm.lineJourneys ?? []) add('commissioning', j.what, j.best, ...j.steps.map(st => st.text));
    from = 'commissioning: why'; for (const l of cm.why) add('commissioning', l.text, l.meta);
    from = 'commissioning: doing'; for (const l of cm.doing) add('commissioning', l.text, l.meta);
    from = 'commissioning: booked next'; for (const l of cm.booked) add('commissioning', l.text);
    const cardOf = (id, k) => {
      const t = tests.find(x => x.id === id); if (!t) return;
      const c = trialCard(t, tests, items, assets, studies);
      from = 'card'; add(k, c.title, c.passesIf, c.result, c.plannedProduct, c.product);
      /* What a study says of it (lib/studyLinks recordProvedLine). */
      from = 'card: how we know'; add(k, c.proved);
      /* A performance run's products, a row each — the whole name, its figures, its verdict. */
      from = 'card: the run'; add(k, c.run?.say); for (const p of c.run?.products ?? []) add(k, p.product, p.agreed, p.net, p.rejects, p.word, p.gap);
      from = 'card: the climb to rate'; for (const cl of c.run?.climbs ?? []) add(k, cl.text);
      from = 'finding'; for (const fd of c.findings) add(k, fd.what, fd.owner, fd.action);
      from = 'next'; for (const n of c.next) add(k, n.what, n.owner);
      /* The first picture always prints: what is marked on it, by number. */
      const first = [...(t.media ?? []), ...items.filter(i => i.testId === t.id && i.kind === 'found' && !i.deletedAt).flatMap(i => i.media ?? [])][0];
      from = 'its picture\'s marks'; if (first?.kind === 'photo') add(k, ...(first.pins ?? []).map(p => p.note));
    };
    cardOf(tid, 'card'); if (fid) cardOf(fid, 'fix');
    /* THE RUN WITH THE MOST PRODUCTS gets its own card read back. */
    const { isRunTest, productRuns } = await import('/src/lib/run.ts');
    const runTest = tests.filter(t => !t.deletedAt && isRunTest(t)).sort((a, b) => productRuns(b).length - productRuns(a).length)[0];
    out.runCard = []; out.runTestId = runTest && productRuns(runTest).length ? runTest.id : undefined;
    if (out.runTestId) cardOf(out.runTestId, 'runCard');
    const d = dayOf({ tests, items, assets, materials, programs, studies }, today, today);
    const { stageGateOnTarget } = await import('/src/lib/onTarget.ts');
    const ot = stageGateOnTarget({ project, tests, items, assets, materials, programs, today });
    from = 'day, are we on target?'; add('day', ot.word, ot.reason);
    from = 'day, the pace'; add('day', ot.pace?.text, ot.pace?.working);
    from = 'day'; add('day', d.headline);
    from = 'the day\'s first picture, its marks'; if (d.media[0]?.kind === 'photo') add('day', ...(d.media[0].pins ?? []).map(p => p.note));
    for (const sec of d.sections) for (const l of sec.lines) add('day', l.text, l.detail);
    /* THE LEAN PAGE (lib/dayLean): the story's tiles and its closing line (the money joins on the page) */
    const { dayTiles, dayClosing } = await import('/src/lib/dayLean.ts');
    from = 'day, the tiles'; for (const t of dayTiles(d)) add('day', t.k.toUpperCase(), t.v, t.of);
    from = 'day, the closing line'; add('day', dayClosing(d).text);
    return out;
  }, { pid: job.projectId, tid: job.testId, fid: fixId });

  const reports = [
    /* The report screen offers the one-page status report first; the full
       report is the other choice (docs/SIMPLE.md). */
    ['status', `#/project/${job.projectId}/report`, [['Status — 1 page'], ['Download']], must.status],
    ['client', `#/project/${job.projectId}/report`, [['Full report'], ['Download']], must.client],
    /* The programs, a report of their own (8 October). */
    ['programs', `#/project/${job.projectId}/report`, [['Programs report'], ['Download']], must.programs],
    /* The handover (9 October), the commissioning report and its cards (14 October) — pressed from the Reports menu, so only while
       the menu offers them: since 29 October the default product leaves them out (src/lib/productStory.ts
       commissioningNarrativePapersInMenus = false; the code and the lib/*Report tests stay). Read from the source so the check
       comes back the day the flag does. */
    ...(NARRATIVE_IN_MENUS ? [
      ['handover', `#/project/${job.projectId}/report`, [['Handover report'], ['Download']], must.handover],
      ['commissioning', `#/project/${job.projectId}/report`, [['Commissioning'], ['Download']], must.commissioning],
      ['commissioning cards', `#/project/${job.projectId}/report`, [['Commissioning'], ['Commissioning cards — a page a machine']], must.commissioningCards],
    ] : []),
    /* The machine labels, from the Reports index's own door (ui/ReportsSheet). */
    ...(must.labels.length ? [['machine labels', `#/project/${job.projectId}`, [['Reports'], [/^Machine labels/]], must.labels]] : []),
    /* The card is the record's own page now (screens/TestScreen); its button
       says what it makes — "Test card — PDF", "Fix card — PDF", "Install step
       card — PDF" — so it is pressed by that name, whichever face it wears. */
    ['test card', `#/project/${job.projectId}/testing/${job.testId}`, [[/ card — PDF$/]], must.card],
    ...(fixId ? [['fix card', `#/project/${job.projectId}/testing/${fixId}`, [[/ card — PDF$/]], must.fix]] : []),
    ...(must.runTestId ? [['run card', `#/project/${job.projectId}/testing/${must.runTestId}`, [[/ card — PDF$/]], must.runCard]] : []),
    /* The day's button says what it does (screens/DayScreen, 5 October). */
    ['day', `#/project/${job.projectId}/day`, [['Today’s update']], must.day],
    /* The journey report — this week and next, from the Journey's Report ▾ (docs/JOURNEY.md, J3). */
    ['journey', `#/project/${job.projectId}/journey`, [[/^Journey report — /]], must.journey],
  ];
  for (const [name, hash, steps, mustSay] of reports) {
    const file = `${OUT}/${size}-${name.replace(/ /g, '-')}.pdf`;
    try {
      await download(page, hash, file, steps);
      const r = check(file, mustSay ?? []);
      /* The status report is ONE page — that is the whole point of it. */
      if (name === 'status' && r.pages > 1) r.faults.push(`${r.pages} pages — the status report must be one`);
      rows.push({ size, report: name, pages: r.pages, faults: r.faults, said: r.said });
    } catch (e) {
      writeFileSync(`${OUT}/${size}-${name.replace(/[^a-z0-9-]/gi, '-')}-error.json`, JSON.stringify({ error: e.message, url: page.url(), pageErrors: errors, body: await page.locator('body').innerText().catch(() => '') }, null, 2));
      rows.push({ size, report: name, pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  /* EVERY STUDY LIST ON PAPER (lib/studiesPdf; 13 October audit, bar 3:
     "I'm always asking for reports, or cards") — each tool's list, every
     study shown, its title on the paper and nothing off the page. */
  for (const [tool, hash] of [['capability', '#/capability'], ['map', '#/value-stream'], ['changeover', '#/smed'], ['losses', '#/losses'], ['sampling', '#/sampling']]) {
    const mustStudies = await page.evaluate(async tool => {
      const { san } = await import('/src/lib/reportKit.ts'); await (await import('/src/lib/savePdf.ts')).loadPdfLib();
      const L = await import('/src/lib/studyLinks.ts');
      const all = (await (await import('/src/db.ts')).listAllStudies()).filter(s => s.tool === tool && !s.deletedAt);
      return all.map(s => [L.studyTitle(s), san(L.studyTitle(s)), 'a study shown']);
    }, tool);
    if (!mustStudies.length) continue;
    const file = `${OUT}/${size}-studies-${tool}.pdf`;
    try {
      await download(page, hash, file, [[/every one shown/]]);
      const r = check(file, mustStudies);
      rows.push({ size, report: `studies: ${tool}`, pages: r.pages, faults: r.faults, said: r.said });
    } catch (e) {
      rows.push({ size, report: `studies: ${tool}`, pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  /* THE PROBLEMS REPORT (lib/snagsReportPdf; 12 October: "Snags need its
     own report", then the register — "every single problem ... a journey of
     improvement ... I want a fresh start") — seeded after the job's own
     reports, so the problems assigned to the job cannot change them (the
     status report is one page): problems on two lines taken every way, every
     state, some with a picture, a plan and a journey, some assigned to the
     job (lib/dev seedSnagsFor). The page opens on Open: every open problem's
     words, what we will do and every step of its journey — on a day, what we
     did and what came of it — must be on the paper, read off the records by
     the page's own module (lib/snagsReport, the register). */
  {
    const mustSnags = await page.evaluate(async ({ size, pid }) => {
      await (await import('/src/dev/reportSeeds.ts')).seedSnagsFor(size, pid);
      const { san } = await import('/src/lib/reportKit.ts');
      await (await import('/src/lib/savePdf.ts')).loadPdfLib();
      const db = await import('/src/db.ts'); const R = await import('/src/lib/snagsReport.ts');
      const [every, ws, projects] = await Promise.all([db.listAllSnags(), db.listWorkspaces(), (await import('/src/db/projects.ts')).allProjects()]);
      const all = (await import('/src/lib/demo.ts')).withoutDemo(every, ws).filter(s => !s.deletedAt && !s.archivedAt);
      const lineName = id => ws.find(w => w.id === id)?.name ?? 'A line';
      const r = R.snagsReading({ snags: all, lineName, jobName: id => projects.find(p => p.id === id)?.name, became: new Map(), register: true });
      /* the open ones; and the done ones, which the paper carries when nothing is open (the button prints what is shown) */
      const said = done => {
        const out = [];
        const add = (from, v) => { if (v && san(v)) out.push([v, san(v), from]); };
        /* the lean tiles (lib/problemsLean) — their names, always on the paper */
        if (!done) for (const k of ['CRITICAL', 'HIGH', 'LOW', 'LATE', 'DONE']) add('a tile', k);
        for (const l of r.lines) for (const x of l.rows) if ((x.status === 'closed') === done) {
          add('problem', x.what); add('its plan', x.plan);
          for (const j of x.journey) { add('a step of its journey', j.did); add('what came of it', j.result); }
        }
        return out;
      };
      return { open: said(false), done: said(true) };
    }, { size, pid: job.projectId });
    const file = `${OUT}/${size}-snags.pdf`;
    try {
      /* Nothing open: the report prints the Done ones once Done is pressed —
         and with no problem at all the button stays greyed, saying so. */
      const doneOnly = !mustSnags.open.length;
      await page.goto(`${BASE}/#/snags`); await page.waitForTimeout(3000);
      if (doneOnly && mustSnags.done.length) { await page.locator('.qsl-f .chip', { hasText: /^Done/ }).click(); await page.waitForTimeout(800); }
      /* Report ▾ on the page header since B3 (scripts/lib/pageHeader) — the paper's own control, greyed when there is nothing to put on it */
      const btn = await find(page, 'Report', 'Problems report');
      if (doneOnly && !mustSnags.done.length) {
        rows.push({ size, report: 'problems', pages: 0, faults: (await btn.isDisabled()) ? [] : ['no problem at all, yet the report button could be pressed'] });
      } else {
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), btn.click()]);
        await dl.saveAs(file);
        const r = check(file, doneOnly ? mustSnags.done : mustSnags.open);
        rows.push({ size, report: doneOnly ? 'problems (done)' : 'problems', pages: r.pages, faults: r.faults, said: r.said });
      }
    } catch (e) {
      rows.push({ size, report: 'problems', pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  if (errors.length) rows.push({ size, report: '(console)', pages: 0, faults: errors });
  await ctx.close();
}
/* THE 6M CLIENT REPORT — a running line's root cause story (docs/SIXM.md),
   at both edges: a job just started (no problem yet, which it must say in a
   line, not in empty sections) and one a long way in (six problems in every
   phase, one with thirty causes, sixty actions, the walk). What must reach
   the paper is taken from the records and the engine's own views
   (lib/useProblems loadProblems → lib/fishbone buildView), not from the
   report's model: every problem, every cause on every bone, every why of
   every chain — its last answer with how it is known, "(told)" and the rest,
   and " — the root" on a root — and each root's "therefore" read-back, where
   a problem came from and the reason a bar outside the vital few was opened,
   every countermeasure with what it was expected to do and what happened,
   every action on the board, every snag, every Pareto category and every
   station of the line balance. And each problem must be told in its four
   parts, in order, before the next problem starts: Problem · Why · Fix · Did
   it work (docs/SIXM.md, the working method). */
/* With --fuzz or --seeds, a random 6M job for each number too
   (seedRandomSixMJob) — any shape, every check the same. */
const SIXM_SIZES = fuzzAt > 0 || seedsAt > 0 ? SIZES : ['tiny', 'huge'];
for (const size of SIXM_SIZES) {
  const { ctx, page, errors } = await device();
  const job = await page.evaluate(async size => {
    const seeds = await import('/src/dev/reportSeeds.ts');
    return size.startsWith('random-') ? seeds.seedRandomSixMJob(Number(size.slice(7))) : seeds.seedSixMJob(size);
  }, size);
  /* The project's report, and one line's own deck (?line=) — the same
     drawer scoped to a line: its problems, its board and the actions for
     every line, its walk, its Pareto and its constraint. */
  let journeyMustOf = [];
  for (const lineId of [undefined, ...(job.lineId ? [job.lineId] : [])]) {
    const must = await page.evaluate(async ({ pid, lineId }) => {
      const { san } = await import('/src/lib/reportKit.ts');
      await (await import('/src/lib/savePdf.ts')).loadPdfLib();
      const { loadProblems, viewsOf } = await import('/src/lib/useProblems.ts');
      const { therefore } = await import('/src/lib/fishbone.ts');
      const { KNOWN_WORD } = await import('/src/lib/sixm.ts');
      const { PHASE_WORD } = await import('/src/lib/problems.ts');
      const { listPaceTodos } = await import('/src/db/pace.ts');
      const SL = await import('/src/lib/studyLinks.ts');
      const { getProject } = await import('/src/db/projects.ts');
      const project = await getProject(pid);
      const loaded = await loadProblems(pid);
      /* what a loss count reads: the lines' stops and cost models, as the report reads them */
      const ctx = { observations: loaded.data.observations, workspaces: loaded.data.workspaces };
      const views = viewsOf(loaded, pid, lineId, Date.now());
      const lines = loaded.data.lines.filter(l => !lineId || l.id === lineId);
      const ws = new Set(lines.map(l => l.workspaceId).filter(Boolean));
      const todos = (await listPaceTodos(pid)).filter(t => !lineId || (t.lineId ? t.lineId === lineId : ws.has(t.workspaceId)));
      const out = [];
      let from = '';
      const add = (...xs) => { for (const x of xs) { const v = typeof x === 'number' ? String(x) : x; if (v && san(v)) out.push([v, san(v), from]); } };
      const words = t => (t.state !== 'done' && !t.due ? t.when?.trim() : undefined);
      from = 'top'; add(project.name, project.lead);
      from = 'lines'; for (const l of lines) add(l.name);
      from = 'pareto';
      const end = new Date().setHours(0, 0, 0, 0) + 86_400_000;
      for (const o of loaded.data.observations) if ((!lineId || ws.has(o.workspaceId)) && o.startedAt >= end - 28 * 86_400_000 && o.startedAt < end && (o.durationMs > 0 || o.count > 0)) add((o.category || 'Uncategorised').trim());
      from = 'constraint'; for (const l of lines) if ((l.capacity?.stations.length ?? 0) >= 2) for (const st of l.capacity.stations) add(st.name);
      for (const v of views) {
        from = `problem`; add(v.problem.title, PHASE_WORD[v.phase]);
        from = `cause of ${v.problem.title.slice(0, 30)}`; for (const c of v.problem.causes ?? []) add(c.text);
        from = `why`; for (const c of v.roots) { for (const w of c.whys) add(w.text); for (const t of therefore(c, v.problem.title)) add(t); }
        /* Every chain, to its last answer, with how that answer is known. */
        from = 'a chain\'s last answer';
        for (const c of v.problem.causes ?? []) {
          const said = c.whys.filter(w => w.text.trim());
          const last = said.length ? said[said.length - 1] : { text: c.text, grade: c.grade };
          const isRoot = !!c.root && c.status === 'confirmed';
          for (const w of said) add(w.text);
          if (last.text.trim()) add(`${last.text}${last.grade ? ` (${KNOWN_WORD[last.grade]})` : ''}${isRoot ? ' — the root' : ''}`);
        }
        from = 'opened for'; if (v.problem.source?.why?.trim()) add(`opened for ${v.problem.source.why.trim().replace(/[.;:,\s]+$/, '')}`);
        /* The old five whys, read back from the root to the problem — each
           why after the first starts lower-case, as every "therefore" does. */
        from = 'written before the fishbone';
        if (!(v.problem.causes ?? []).length) {
          const clean = x => x.trim().replace(/[.;:,\s]+$/, '');
          const low = x => (x.length > 1 && /[a-z]/.test(x[1]) ? x[0].toLowerCase() + x.slice(1) : x);
          const chain = (v.problem.whys ?? []).map(clean).filter(Boolean).reverse();
          if (chain.length) add(`${[...chain, clean(v.problem.title)].map((x, i) => (i ? low(x) : x)).join(', therefore ')}.`);
        }
        from = `countermeasure`;
        for (const a of v.actions) { const t = todos.find(x => x.id === (a.uid ?? a.ref)); if (t) add(t.what, t.expect, t.state === 'done' ? t.outcome : undefined, words(t)); }
        /* What a study says of it (lib/studyLinks provedLine) — before → after,
           what proved it, or how we know it was needed. */
        from = 'a countermeasure\'s study';
        for (const a of v.actions) { const id = a.uid ?? a.ref; if (id) add(SL.provedLine(loaded.data.studies, id, 'action', ctx)); }
        from = 'hold'; if (v.problem.hold) add(v.problem.hold.what, v.problem.hold.who);
      }
      from = 'board'; for (const t of todos) add(t.what, t.who, t.why, words(t));
      /* the board carries what proved each action too — one raised from a
         value stream step on no problem shows its before → after there */
      from = 'a board action\'s study'; for (const t of todos) add(SL.provedLine(loaded.data.studies, t.id, 'action', ctx));
      from = 'walk'; for (const sn of loaded.data.snags) if (!lineId || ws.has(sn.wsId)) add(sn.what, sn.state !== 'closed' ? sn.owner : undefined);
      /* Every study on the job (on the line, for a line's deck) — its title
         and what it says — and a value stream's steps as a table. */
      from = 'evidence';
      const { streamRows } = await import('/src/tools/valuestream/steps.ts');
      const { changeoverSheet, agreedFor, moneyOf } = await import('/src/tools/changeover/changeover.ts');
      const { lossRows } = await import('/src/tools/losses/losses.ts');
      const { samplingRows } = await import('/src/tools/sampling/sampling.ts');
      for (const st of loaded.data.studies.filter(x => !x.deletedAt && (!lineId || (x.workspaceId && ws.has(x.workspaceId))))) {
        add(SL.studyTitle(st), SL.studyLine(st, ctx).text);
        if (st.tool === 'map') { const t = streamRows(st.facts.flow, st.agreed?.map); for (const x of t.rows) add(x.what, x.who, x.where); add(t.total.lead); }
        /* a SMED's grid as a table, and its ladder, cost and interval in words —
           the pounds from the line's cost settings, as the report reads them */
        if (st.tool === 'changeover' && (st.facts.sequence ?? []).length) {
          const c = changeoverSheet(st.facts, agreedFor(loaded.data.standards.find(x => !x.deletedAt && x.id === st.standardId)?.capacity?.changeovers, st.facts.fromProduct), new Map(),
            moneyOf(loaded.data.workspaces.find(w => w.id === st.workspaceId)));
          for (const x of c.rows) add(x.name, x.who, x.where, x.side, x.plan, x.minutes, x.elapsed, x.how); add(c.total.minutes, c.total.labour, ...c.lines);
        }
        /* a shift's losses: the table, cause by cause, and the total lost */
        if (st.tool === 'losses') { const t = lossRows(SL.lossFiguresOf(st, ctx), st.facts.losses); if (t) { add(t.head); for (const x of t.rows) add(x.cause, x.minutes, x.labour || undefined, x.contribution || undefined); add(t.total.minutes, t.total.labour || undefined, t.total.contribution || undefined); } }
        /* a work sampling: each person's taps, shares and margins, or too early */
        if (st.tool === 'sampling' && !st.agreed?.sampling?.walk) { const t = samplingRows(st.agreed?.sampling, st.facts.taps ?? []); if (t) { add(t.head, ...t.activities); for (const x of t.rows) add(x.who, String(x.n), x.early, ...x.cells.flatMap(c => (c.share === '—' ? [] : [c.share, c.margin]))); } }
      }
      /* THE LEAN PAGE (lib/sixmLean): the tiles and the closing line, from the report's own model */
      {
        const { sixmReport } = await import('/src/lib/sixmReportPdf.ts');
        const L = await import('/src/lib/sixmLean.ts');
        const now = Date.now();
        const f = L.sixmFigures(sixmReport({ project: { name: project.name, lead: project.lead }, data: loaded.data, problems: viewsOf(loaded, pid, lineId, now), todos: await listPaceTodos(pid), lineId, now }));
        from = 'the tiles'; for (const t of L.sixmTiles(f)) add(t.k.toUpperCase(), t.v, t.of);
        from = 'the closing line'; const c = L.sixmClosing(f).text; add(c.length > 90 ? c.slice(0, 90) : c);
      }
      return out;
    }, { pid: job.projectId, lineId });
    /* Each problem in its four parts, in order, before the next one starts. */
    /* THIS WEEK AND NEXT and THE JOURNEY REPORT on a 6M project (lib/journey, docs/JOURNEY.md J3) */
    const journeyMust = await page.evaluate(async ({ pid }) => {
      const { san } = await import('/src/lib/reportKit.ts');
      const J = await import('/src/project/journey/journey.ts');
      const db = await import('/src/db.ts'); const W = await import('/src/lib/weeks.ts');
      const project = await db.getProject(pid);
      const today = W.todayISO();
      const steps = await db.listPaceTodos(pid);
      const items = await db.listTestItems(pid);
      const register = (await db.listAllSnags()).filter(s => s.projectId === pid && !s.deletedAt);
      const studies = await db.listStudies(pid);
      const input = { steps, register, notes: items, studies, materials: await db.listMaterials(pid), programs: await db.listPrograms(pid) };
      const started = W.isoDay(project.createdAt);
      const w = J.weekLine(input, today, started);
      const range = J.rangeOf('thisAndNext', today, started);
      const j = J.journeyOf(input, range, today);
      const out = [];
      const add = (from, ...xs) => { for (const x of xs) if (x && san(x)) out.push([x, san(x), from]); };
      add('journey: the range', J.rangeLabel(range, today));
      for (const t of J.journeyTiles(j, today)) add('journey: the tiles', t.k.toUpperCase(), t.v, t.of);
      for (const d of j.days) { add('journey: the days', d.label); for (const l of d.lines) add('journey: the days', l.text, l.detail); }
      add('journey: the closing line', J.journeyClosing(j, project.name, today).text);
      return { week: [w.text, san(w.text), 'this week and next'], journey: out, lines: (await db.loadPaceLines(pid)).length };
    }, { pid: job.projectId });
    const includeProjectWeek = !lineId || journeyMust.lines === 1;
    if (includeProjectWeek) must.push(journeyMust.week);
    journeyMustOf = journeyMust.journey;
    const heads = await page.evaluate(async ({ pid, lineId }) => {
      const { loadProblems, viewsOf } = await import('/src/lib/useProblems.ts');
      const { san } = await import('/src/lib/reportKit.ts');
      const { PHASE_ORDER } = await import('/src/lib/portfolio.ts');
      const views = viewsOf(await loadProblems(pid), pid, lineId, Date.now());
      return views.slice().sort((a, b) => PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase) || a.problem.openedAt - b.problem.openedAt)
        .map((v, i) => san(`Problem ${i + 1} — ${v.problem.title}`));
    }, { pid: job.projectId, lineId });
    const label = lineId ? '6M line' : '6M client';
    const file = `${OUT}/6m-${size}-${lineId ? 'line' : 'client'}.pdf`;
    try {
      /* the full report — the one-page status is offered first (below) */
      await download(page, `#/pace-report?project=${job.projectId}${lineId ? `&line=${lineId}` : ''}`, file, [['Full report'], ['Download']]);
      const r = check(file, must);
      const flat = textOf(file).replace(/\s+/g, '');
      const at = heads.map(h => flat.indexOf(h.replace(/\s+/g, '')));
      heads.forEach((h, i) => {
        if (at[i] < 0) { r.faults.push(`a problem's heading is not on the paper: ${h.slice(0, 60)}`); return; }
        const end = at.slice(i + 1).find(x => x > at[i]) ?? flat.length;
        let pos = at[i] + h.replace(/\s+/g, '').length;
        for (const part of ['Problem', 'Why', 'Fix', 'Diditwork']) {
          const k = flat.indexOf(part, pos);
          if (k < 0 || k >= end) { r.faults.push(`${h.slice(0, 50)}: its part "${part}" is missing or out of order`); return; }
          pos = k + part.length;
        }
      });
      r.said += heads.length * 4;
      /* A client-safe document: no record's internal id on the paper. */
      const ids = textOf(file).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [];
      if (ids.length) r.faults.push(`an internal id on the paper ×${ids.length}: ${ids[0]}`);
      rows.push({ size: `6m-${size}`, report: label, pages: r.pages, faults: r.faults, said: r.said });
    } catch (e) {
      rows.push({ size: `6m-${size}`, report: label, pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
    /* THE ONE PAGE beside it (flow audit #17; docs/SIMPLE.md): the 6M status
       — one page whatever the job holds, its band's sentence and every
       abnormal thing it names on the paper (lib/sixmStatus). */
    const sLabel = lineId ? '6M line status' : '6M status';
    const sMust = await page.evaluate(async ({ pid, lineId }) => {
      const { san } = await import('/src/lib/reportKit.ts');
      const { loadProblems, viewsOf } = await import('/src/lib/useProblems.ts');
      const { sixmReport } = await import('/src/lib/sixmReportPdf.ts');
      const { sixmStatus, SIXM_STATUS_STEPS } = await import('/src/lib/sixmStatus.ts');
      const { listPaceTodos } = await import('/src/db/pace.ts');
      const { getProject } = await import('/src/db/projects.ts');
      const project = await getProject(pid); const loaded = await loadProblems(pid); const now = Date.now();
      const r = sixmReport({ project: { name: project.name, lead: project.lead }, data: loaded.data, problems: viewsOf(loaded, pid, lineId, now), todos: await listPaceTodos(pid), lineId, now });
      /* what the tightest step still carries — the page may step its lists down to fit */
      const st = sixmStatus(r, SIXM_STATUS_STEPS[SIXM_STATUS_STEPS.length - 1]);
      /* the lean page (lib/sixmLean): the one page carries the full report's tiles */
      const L = await import('/src/lib/sixmLean.ts');
      const tiles = L.sixmTiles(L.sixmFigures(r)).flatMap(t => [t.k.toUpperCase(), t.v, t.of]);
      return [st.sentence, ...st.why.map(w => w.what), ...tiles].filter(Boolean).map(v => [v, san(v), 'the status']);
    }, { pid: job.projectId, lineId });
    const sFile = `${OUT}/6m-${size}-${lineId ? 'line' : 'client'}-status.pdf`;
    try {
      await download(page, `#/pace-report?project=${job.projectId}${lineId ? `&line=${lineId}` : ''}`, sFile, [['Status — 1 page'], ['Download']]);
      const rs = check(sFile, includeProjectWeek ? [...sMust, journeyMust.week] : sMust);
      if (rs.pages !== 1) rs.faults.push(`the status is ${rs.pages} pages — it is one page, always`);
      rows.push({ size: `6m-${size}`, report: sLabel, pages: rs.pages, faults: rs.faults, said: rs.said });
    } catch (e) {
      rows.push({ size: `6m-${size}`, report: sLabel, pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  /* the journey report of the 6M project — this week and next, from the Journey's Report ▾ */
  {
    const file = `${OUT}/6m-${size}-journey.pdf`;
    try {
      await download(page, `#/project/${job.projectId}/journey`, file, [[/^Journey report — /]]);
      const r = check(file, journeyMustOf);
      rows.push({ size: `6m-${size}`, report: '6M journey', pages: r.pages, faults: r.faults, said: r.said });
    } catch (e) {
      rows.push({ size: `6m-${size}`, report: '6M journey', pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  if (errors.length) rows.push({ size: `6m-${size}`, report: '(console)', pages: 0, faults: errors });
  await ctx.close();
}
/* THE CONTROL ROOM REPORT — every job on one page (lib/controlRoomReport,
   docs/CONTROLROOM.md), downloaded from its door on the control room: the
   ordinary seed's three jobs, and the board at its busiest (the ordinary
   seed, both long jobs and seven random ones of every method — or, with
   --fuzz or --seeds, eight of the random jobs and four random 6M jobs). What
   must reach the paper is what the board itself shows: its sentence, every
   job's name and its verdict. And it is ONE page, whatever the board holds. */
const CR_SIZES = fuzzAt > 0 || seedsAt > 0 ? ['random-many'] : ['ordinary', 'many'];
for (const size of CR_SIZES) {
  const { ctx, page, errors } = await device();
  await page.evaluate(async ({ size, random }) => {
    const seeds = await import('/src/dev/reportSeeds.ts');
    if (size !== 'random-many') await (await import('/src/dev/seed.ts')).seedForSmokeTest();
    if (size === 'many') {
      await seeds.seedReportJob('huge'); await seeds.seedSixMJob('huge');
      /* 1 November: the ordinary seed now holds a project of every method (seven more), so the board's busiest is made up with fewer random jobs — the same total as before (docs/GUIDE-FINDINGS.md: past about this many the paper is two pages). */
      for (const n of [11]) await seeds.seedRandomJob(n);
      for (const n of [21]) await seeds.seedRandomSixMJob(n);
    }
    if (size === 'random-many') {
      /* --seeds 5,17 names two: the rest are made up to eight, so the board is busy. */
      const pick = [...random, 101, 102, 103, 104, 105, 106, 107, 108].slice(0, 8);
      for (const n of pick) await seeds.seedRandomJob(n);
      for (const n of pick.slice(0, 4)) await seeds.seedRandomSixMJob(n);
    }
  }, { size, random: SIZES.map(s => Number(s.slice(7))).filter(Boolean) });
  const file = `${OUT}/control-room-${size}.pdf`;
  try {
    await page.goto(`${BASE}/#/snags`); await page.waitForTimeout(500);
    await page.goto(`${BASE}/#/room`);
    /* the board is one fold since 10 November ("Every project — the control room", shut until opened) */
    { const summary = page.locator('[data-fold="factory-summary"]'); await summary.waitFor({ timeout: 30000 }); if (!(await summary.evaluate(e => e.classList.contains('is-open')))) { await summary.locator(':scope > .fold-h .fold-toggle').click(); await page.waitForTimeout(400); } } /* the board sits inside Factory summary since 18 November */
    await page.locator('[data-fold="control-room"] .fold-toggle').waitFor({ timeout: 30000 }); if (!(await page.locator('[data-fold="control-room"].is-open').count())) { await page.locator('[data-fold="control-room"] .fold-toggle').click(); await page.waitForTimeout(400); }
    await page.locator('.jb-says').filter({ hasNotText: 'Reading every project' }).waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
    /* the money tile reads the jobs' lines from Your factory — wait for it */
    await page.waitForFunction(() => !document.querySelector('.jb-stat.is-money')?.textContent?.includes('…'), null, { timeout: 15000 }).catch(() => {});
    const must = await page.evaluate(async () => {
      const { san } = await import('/src/lib/reportKit.ts');
      await (await import('/src/lib/savePdf.ts')).loadPdfLib();
      const out = [];
      const add = (from, v) => { if (v && san(v)) out.push([v, san(v), from]); };
      add('the sentence', document.querySelector('.jb-says')?.textContent?.trim());
      /* THE LEAN PAGE (lib/roomLean): what each of the band's numbers is
         of, the money, and the closing line — the paper's tiles and foot. */
      for (const s of document.querySelectorAll('.jb-hero .jb-of')) add('a tile', s.textContent?.trim());
      add('the money', document.querySelector('.jb-stat.is-money b')?.textContent?.trim());
      add('the closing line', document.querySelector('.jb > .ln-close span:last-child')?.textContent?.trim());
      /* A job's name runs on one line on paper (lib/onTarget nameIn, 60):
         a longer one is checked to its first forty characters. */
      for (const row of document.querySelectorAll('.jb-row-h')) {
        const name = row.querySelector('.jb-name')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        add('a job', name.length > 60 ? name.slice(0, 40) : name);
        add(`${name.slice(0, 30)}: its verdict`, row.querySelector('.jb-ot-w')?.textContent?.trim());
      }
      return out;
    });
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      (await find(page, 'Report', 'Control room report — 1 page', page.locator('body'))).click(),
    ]);
    await dl.saveAs(file);
    const r = check(file, must);
    if (r.pages > 1) r.faults.push(`${r.pages} pages — the control room report must be one`);
    if (must.filter(m => m[2] === 'a job').length < 3) r.faults.push('fewer than three jobs on the control room — the seed did not load');
    rows.push({ size: `cr-${size}`, report: 'control room', pages: r.pages, faults: r.faults, said: r.said });
  } catch (e) {
    rows.push({ size: `cr-${size}`, report: 'control room', pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
  }
  if (errors.length) rows.push({ size: `cr-${size}`, report: '(console)', pages: 0, faults: errors });
  await ctx.close();
}
/* LINE CAPACITY ON PAPER (lib/capacityPaper, lib/capacityPaperPdf;
   docs/AUDIT.md, bar 3) — a product's own page from the PDF on Line
   capacity's page, and every product shown from the list's PDF (all shown),
   at every size: TINY (a product with nothing written and one with a single
   station — src/dev/capacitySeeds.ts), the ordinary seed's Line 7 products,
   HUGE (three lines, seven products, one twenty stations long in four units
   with four what-ifs, shifts that differ, the walk and the work timed); with
   --fuzz or --seeds, random ones. What must reach the paper is read off the
   records by lib/capacity itself, as the page says it — every product and
   its finding, the module's sentence, the V's, every station counted, every
   one not counted and why, every unit to check, a shift's sentence and every
   shift, the cost a pack and one more person, every what-if's comparison,
   its changes and its labour, the walk's verdict, the people's work. The
   ordinary product's page is ONE page. And Line standard's PDF (all shown):
   a card a page for every product the list shows. */
for (const size of SIZES) {
  const { ctx, page, errors } = await device();
  const sd = await page.evaluate(async size => {
    if (size === 'ordinary') { const s = await (await import('/src/dev/seed.ts')).seedForSmokeTest(); return { one: { wsId: s.wsId, id: s.lineStandardId } }; }
    return (await import('/src/dev/capacitySeeds.ts')).seedCapacityFor(size);
  }, size);
  const capMust = ids => page.evaluate(async ids => {
    const { san } = await import('/src/lib/reportKit.ts');
    await (await import('/src/lib/savePdf.ts')).loadPdfLib();
    const db = await import('/src/db.ts'); const C = { ...(await import('/src/tools/linebalance/capacity.ts')), ...(await import('/src/tools/linebalance/capacityWords.ts')), ...(await import('/src/tools/linebalance/capacitySays.ts')) };
    const { changeoverIn } = await import('/src/tools/changeover/changeover.ts');
    const { walkVerdict } = await import('/src/lib/ie/walk.ts');
    const B = await import('/src/tools/linework/balance.ts');
    const { currentBalance } = await import('/src/lib/studyLinks.ts');
    const S = await import('/src/tools/linestandard/standard.ts');
    const [all, wss, studies] = await Promise.all([db.listAllStandards(), db.listWorkspaces(), db.listAllStudies()]);
    const list = ids ?? all.filter(s => !s.deletedAt && S.inCapacityTool(s)).map(s => s.id);
    const out = []; let from = '';
    const add = (...xs) => { for (const x of xs) { const v = typeof x === 'number' ? String(x) : x; if (v && san(v)) out.push([v, san(v), from]); } };
    const nm = x => x.station.name.trim() || `Station ${x.index + 1}`;
    for (const id of list) {
      const s = all.find(x => x.id === id); if (!s) continue;
      const w = wss.find(x => x.id === s.workspaceId), cap = s.capacity ?? { stations: [] }, r = C.analyse(cap);
      from = 'a product'; add(s.product, w?.name);
      from = `${s.product.slice(0, 24)}: its finding`; add(C.shortSays(r), r.sentence);
      from = `${s.product.slice(0, 24)}: a station`; for (const x of r.ok) add(nm(x));
      from = `${s.product.slice(0, 24)}: to check`; for (const k of r.skipped) add(`${k.station.name.trim() || `Station ${k.index + 1}`} is not counted: ${k.why}.`); add(...r.notes);
      /* the V, along each line when several feed one place (each its own V and sentence) */
      if (r.lanes) { from = `${s.product.slice(0, 24)}: a line's V`; for (const x of [...r.lanes.sections.map(q => q.result), ...(r.lanes.merged ? [r.lanes.merged] : [])]) if (x.ok.length >= 2) add(C.vCurve(x, cap.vMarginPct).sentence); }
      else if (r.ok.length >= 2) { from = `${s.product.slice(0, 24)}: the V`; add(C.vCurve(r, cap.vMarginPct).sentence); }
      if (w && r.limit) {
        from = `${s.product.slice(0, 24)}: a shift`;
        const sc = C.shiftCapacity(r, C.shiftsIn(w.shifts), changeoverIn(cap.changeovers, studies, s.id));
        if (sc) { add(sc.sentence); for (const x of sc.rows) add(x.name); }
      }
      const li = C.labourInputs(cap, S.headcount(s), w);
      const cost = C.labourCost(r, li.people, li.rate);
      from = `${s.product.slice(0, 24)}: labour`; if (cost) add(`${C.fmtMoney(cost.perPack)} a ${C.oneOf(r.unit)}`); add(C.oneMorePerson(cap, r, li.people, li.rate)?.sentence);
      from = `${s.product.slice(0, 24)}: a what-if`;
      for (const wi of cap.whatIfs ?? []) {
        const wc = C.whatIfCapacity(cap, wi), wr = C.analyse(wc);
        add(C.compareSays(r, wr, wi.name), ...C.changedWords(cap.stations, C.whatIfStations(cap.stations, wi)), C.whatIfLabour(cap, r, wc, wr, li.people, li.rate)?.sentence);
      }
      const walk = studies.filter(x => !x.deletedAt && x.tool === 'sampling' && x.agreed?.sampling?.walk && x.standardId === s.id).sort((a, b) => b.startedAt - a.startedAt)[0];
      if (walk && r.ok.length >= 2) { from = `${s.product.slice(0, 24)}: the walk`; add(walkVerdict(walk.agreed.sampling.who, walk.facts.taps ?? [], r.limit ? nm(r.limit) : undefined).sentence); }
      const b = currentBalance(studies, s.id), f = b?.agreed?.balance ? B.balance(b.facts.steps, b.agreed.balance) : undefined;
      if (f && f.people.length) { from = `${s.product.slice(0, 24)}: the work`; const said = B.balanceSays(f, S.peopleOf(s).length || undefined); add(said.text, ...said.lines.map(l => l.text)); }
    }
    return out;
  }, ids);
  /* a product's own page */
  {
    const file = `${OUT}/capacity-${size}-one.pdf`;
    try {
      const must = await capMust([sd.one.id]);
      await download(page, `#/w/${sd.one.wsId}/standards/${sd.one.id}?at=balance`, file, [[/^Line capacity — /]]);
      const r = check(file, must);
      if (size === 'ordinary' && r.pages > 1) r.faults.push(`${r.pages} pages — an ordinary product's capacity must be one`);
      rows.push({ size: `cap-${size}`, report: 'line capacity', pages: r.pages, faults: r.faults, said: r.said });
    } catch (e) {
      rows.push({ size: `cap-${size}`, report: 'line capacity', pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  /* every product the list shows */
  {
    const file = `${OUT}/capacity-${size}-all.pdf`;
    try {
      const must = await capMust(null);
      await download(page, '#/balances', file, [[/every product shown/]]);
      const r = check(file, must);
      rows.push({ size: `cap-${size}`, report: 'capacity (all)', pages: r.pages, faults: r.faults, said: r.said });
    } catch (e) {
      rows.push({ size: `cap-${size}`, report: 'capacity (all)', pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  /* Line standard's cards, a page for every product the list shows — or, with none, the button greyed */
  {
    const file = `${OUT}/standards-${size}-cards.pdf`;
    try {
      await page.goto(`${BASE}/#/standards`); await page.waitForTimeout(2500);
      const shown = await page.locator('.lt-rows .lt-li').count();
      const btn = await find(page, 'Report', /every product shown/, page.locator('body'));
      if (!shown) rows.push({ size: `cap-${size}`, report: 'standard cards', pages: 0, faults: (await btn.isDisabled()) ? [] : ['no product shown, yet the cards button could be pressed'] });
      else {
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), btn.click()]);
        await dl.saveAs(file);
        const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [file], { encoding: 'utf8' }))?.[1]);
        /* a card a product — and after a card that had to cut what was written, its notes page(s) (lib/standardCard cardPages) */
        const want = await page.evaluate(async () => {
          const db = await import('/src/db.ts'); const C = await import('/src/tools/linestandard/standardCard.ts'); const S = await import('/src/tools/linestandard/standard.ts');
          const list = (await db.listAllStandards()).filter(x => !x.deletedAt && S.inMapTool(x));
          let n = 0; for (const x of list) n += (await C.cardPages(x, 'x', 'today')).length;
          return { n, cards: list.length };
        });
        const notes = want.n - want.cards;
        rows.push({ size: `cap-${size}`, report: 'standard cards', pages, faults: pages === shown + notes ? [] : [`${pages} pages for ${shown} products shown and ${notes} notes page${notes === 1 ? '' : 's'}`], said: shown });
      }
    } catch (e) {
      rows.push({ size: `cap-${size}`, report: 'standard cards', pages: 0, faults: [`could not make it: ${e.message.split('\n')[0]}`] });
    }
  }
  if (errors.length) rows.push({ size: `cap-${size}`, report: '(console)', pages: 0, faults: errors });
  await ctx.close();
}
await browser.close();

let bad = 0;
for (const r of rows) {
  const ok = r.faults.length === 0;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.size.padEnd(9)} ${r.report.padEnd(10)} ${String(r.pages).padStart(2)} page${r.pages === 1 ? ' ' : 's'}  ${String(r.said ?? 0).padStart(4)} facts checked${ok ? '' : '\n        ' + r.faults.join('\n        ')}`);
}
writeFileSync(`${OUT}/result.json`, JSON.stringify(rows, null, 2));
console.log(`\n${rows.length - bad} of ${rows.length} reports clean — PDFs in ${OUT}`);
process.exit(bad ? 1 : 0);
