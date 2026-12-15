import { openSeedPage } from './lib/seedPage.mjs';
import { smokeSupabaseRef } from './lib/smokeRef.mjs';
/* SMOKE TEST: load every screen in the app with realistic data and fail on any
 * error the browser reports.
 *
 *   npx vite --port 5191 --strictPort &
 *   node scripts/smoke.mjs
 *
 * WHY THE SEED IS TYPESCRIPT (src/dev/seed.ts) AND NOT PART OF THIS FILE: the
 * first two attempts wrote plain objects here, which nothing typechecks. Both
 * were wrong in ways that looked exactly like app bugs — an Observation missing
 * its required `media` crashed CaptureScreen, and a pace line with `lineKey`
 * instead of `key` produced a React missing-key warning. Neither was a bug in
 * the app. tsc now rejects that class of mistake before this ever runs.
 *
 * Supabase is blocked outright: this tests the app, not the network, and every
 * screen must render from the local database alone. */
import pkg from 'playwright';
const { chromium } = pkg;

const BASE = process.env.SMOKE_BASE ?? 'http://127.0.0.1:5191';

/* A session planted in localStorage, so the invite-only front door opens without
 * a real sign-in. The key is sb-<project-ref>-auth-token, and the ref comes from
 * whatever VITE_SUPABASE_URL the dev server was started with. */
const REF = smokeSupabaseRef();
const SESSION = {
  access_token: 'smoke', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 31_536_000, refresh_token: 'smoke',
  user: {
    id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated',
    email: 'smoke@example.com', app_metadata: {}, user_metadata: {},
    created_at: new Date().toISOString(),
  },
};

/* Noise that is expected and says nothing about the app's health. */
const IGNORE = /Supabase|net::ERR|Failed to fetch|ERR_FAILED|aborted|Download the React DevTools/i;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
await ctx.route('**://*.supabase.co/**', r => r.abort());
await ctx.addInitScript(([key, s]) => {
  try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* private mode */ }
}, [`sb-${REF}-auth-token`, SESSION]);

const page = await ctx.newPage();
const bootErrors = [];
page.on('pageerror', e => bootErrors.push(e.message.split('\n')[0]));
await openSeedPage(page, BASE);

const seeded = await page.evaluate(async () => {
  const { seedForSmokeTest, seedChecksForTest } = await import('/src/dev/seed.ts');
  const sd = await seedForSmokeTest();
  /* the check logs (FC-236): each definition's worked example, made into a log on the line */
  return { ...sd, logs: await seedChecksForTest(sd.wsId, sd.projectId) };
});
console.log('seeded:', JSON.stringify(seeded));
if (bootErrors.length) console.log('errors during boot/seed:', bootErrors);

const ROUTES = [
  /* since 8 November (docs/STORY.md S5) #/ is the Story — the one home — and the board of lines is the Factory's Lines tab at #/room; #/?present=1 the Story full screen */
  ['the environment — Luna at the centre (AI Mode on)', '#/'], ['the Story', '#/story'], ['the consultant’s home', '#/clients'], ['home — the Story, Present mode', '#/?present=1'], ['the board of lines — the Factory\'s Lines tab', '#/room'], ['guide', '#/guide'], ['portfolio', '#/portfolio'],
  ['projects', '#/projects'], ['snags', '#/snags'], ['line standard tool', '#/standards'], ['line balance tool', '#/balances'], ['capability studies', '#/capability'], ['control charts', '#/chart'], ['analyses', '#/analysis'], ['calculators', '#/calc'], ['documents', '#/doc'], ['charters', '#/doc/charter'], ['8D reports', '#/doc/eight-d'], ['kanban sizing, saved ones', '#/calc/kanban'], ['scored registers — the hub', '#/scored'], ['equipment criticality — its list', '#/scored/criticality'], ['value stream maps', '#/value-stream'], ['SMED', '#/smed'], ['SMED, an old link', '#/changeover'], ['work sampling', '#/sampling'], ['reliability studies', '#/reliability'], ['pace report', '#/pace-report'], ['process FMEA — its list', '#/scored/fmea'], ['control plan — its list', '#/scored/control-plan'], ['fault tree — its list', '#/scored/fault-tree'], ['optimising settings — its list', '#/scored/rsm'],
  ['project dashboard', `#/project/${seeded.projectId}`],
  /* THE FRONT DOOR: what you need, what is under way, the three kinds of change, the tools */
  ['the front door', '#/start'],
  /* the method builder's old addresses, deleted on 20 October (docs/DIRECTION.md), land on the front door */
  ['an old link to Methods', '#/methods'],
  ['an old link to the studio', '#/design?template=changeover-reduction'],
  ['video studies — every one', '#/video'],
  ['can this phone film a long study? — what it offers, the lengths', '#/video-check'],
  ['a video study — its footage elsewhere, its events reviewed, the line balance, takt', `#/video/${seeded.videoStudyId}`],
  ['Line Talk — every one on the line', `#/talk?line=${seeded.wsId}`],
  ['Line Talk — every one', '#/talk'],
  /* AI MODE (8 November, src/colleague): the colleague's conversation — a new one, and one opened on a line */
  ['AI Mode — a new conversation', '#/ai'], ['AI Mode — opened on a line', `#/ai?line=${seeded.wsId}`],
  ['a Line Talk — heard, corrected, a photo, typed, one waiting, one not heard, a report asked and answered', `#/talk/${seeded.talkId}`],
  ['a Line Talk document — opened, to edit and print', `#/talk/${seeded.talkId}?doc=seedt-8`],
  ['project setup', `#/project/${seeded.projectId}/setup`],
  ['a method project — DMAIC, its sections and tools', `#/project/${seeded.methodProjectId}`],
  ['lever tree', `#/project/${seeded.treeProjectId}/tree`],
  ['lever tree — front page', `#/project/${seeded.treeProjectId}`],
  ['lever tree — board', `#/project/${seeded.treeProjectId}/board`],
  ['lever tree — pareto', `#/project/${seeded.treeProjectId}/pareto`],
  ['lever tree — numbers', `#/project/${seeded.treeProjectId}?view=data`],
  ['lever tree — materials', `#/project/${seeded.treeProjectId}/materials`],
  ['6M board', `#/project/${seeded.projectId}/board`],
  ['6M board — actions', `#/project/${seeded.pacedProjectId}/board`],
  ['pareto', `#/project/${seeded.projectId}/pareto`],
  ['testing', `#/project/${seeded.projectId}/testing`],
  ['fixes', `#/project/${seeded.projectId}/fixes`],
  ['install', `#/project/${seeded.projectId}/install`],
  ['set up', `#/project/${seeded.projectId}/set-up`],
  ['hand over', `#/project/${seeded.projectId}/handover`],
  ['customer report', `#/project/${seeded.projectId}/report`],
  ['notes', `#/project/${seeded.projectId}/notes`],
  ['notes — 6M', `#/project/${seeded.pacedProjectId}/notes`],
  ['line standard', `#/project/${seeded.projectId}/standard`],
  ['line standard — a map', `#/project/${seeded.projectId}/standard/${seeded.standardId}`],
  /* A line's own map, on no job, opened from Line capacity at its balance. */
  ['line standard on a line — at its balance', `#/w/${seeded.wsId}/standards/${seeded.lineStandardId}?at=balance`],
  ['a capability study — thirty packs, passed, not capable', `#/capability/${seeded.studyId}`],
  ['a value stream map saved door to door before maps were only a line\'s — still opens', `#/value-stream/${seeded.mapId}`],
  ['a line\'s value stream map — what is done on Line 7 and who does it, departments included', `#/value-stream/${seeded.lineMapId}`],
  ['the line walked again — a map proving a fix raised from one of its steps', `#/value-stream/${seeded.mapProofId}`],
  ['work sampling — two people watched through the shift, a moment due now', `#/sampling/${seeded.samplingId}`],
  ['a reliability study — the wrapper watched two days, the watch running now, a stop struck, two remarks', `#/reliability/${seeded.reliabilityId}`],
  ['a calculation — kanbans for trays with its saved before: 8 now, 16 before', `#/calc/kanban/${seeded.calcKanbanId}`], ['a calculation — what a 125/3 plan protects, with its curve', `#/calc/oc-curve/${seeded.calcOcId}`], ['a calculation — trays in a chiller, 3 hours', `#/calc/littles-law/${seeded.calcLittleId}`], ['a document — a charter ready to agree', `#/doc/charter/${seeded.docCharterId}`], ['a document — a SIPOC', `#/doc/sipoc/${seeded.docSipocId}`], ['a document — an 8D report', `#/doc/eight-d/${seeded.docEightDId}`],
  ['an analysis — twelve fill times before and after a re-calibration: it fell by 0.5 s, the right way', `#/analysis/${seeded.analysisId}`],
  ['an analysis — three shifts’ give-away: B the worst', `#/analysis/${seeded.analysisGroupsId}`], ['an analysis — rejects by lane and fault type, linked', `#/analysis/${seeded.analysisTableId}`], ['an analysis — seal strength against jaw temperature, the line too straight', `#/analysis/${seeded.analysisRelateId}`],
  ['an analysis — a bench scale on its test weight: fit, reads 0.11 g high', `#/analysis/${seeded.analysisGaugeId}`], ['an analysis — a probe at five references: the bias changes with size', `#/analysis/${seeded.analysisRangeId}`], ['an analysis — the daily check weight: drifted from check 19', `#/analysis/${seeded.analysisDriftId}`], ['an analysis — minutes between short stops: a Weibull', `#/analysis/${seeded.analysisShapeId}`],
  ['a control chart — forty fill weights, the limits set from twenty, two beyond and a run, the CUSUM since reading 28', `#/chart/${seeded.chartId}`],
  /* THE CHECK LOGS (FC-236): the Logs hub, one kind's list, a line's Logs, and a log of each kind */
  ['the check logs — every kind, the factory\'s Logs', '#/logs'], ['the check logs — on one line', `#/logs?line=${seeded.wsId}`], ['the check logs — in a project', `#/logs?project=${seeded.projectId}`],
  ['a kind of check log — its logs and New', '#/log/metal-detection'], ['a kind of check log, on one line', `#/log/metal-detection?line=${seeded.wsId}`],
  ['a line\'s Logs — Stops timed and its check logs', `#/lines/${seeded.wsId}?view=logs`],
  ...Object.entries(seeded.logs).map(([k, id]) => [`a check log — ${k}`, `#/log/${k}/${id}`]),
  ...Object.entries(seeded.logs).map(([k, id]) => [`a check log — ${k}, its history`, `#/log/${k}/${id}?tab=history`]),
  ...Object.entries(seeded.logs).map(([k, id]) => [`a check log — ${k}, its checks`, `#/log/${k}/${id}?tab=checks`]),
  ['fixes — a fix raised from a value stream step, before → after', `#/project/${seeded.projectId}/fixes?open=${seeded.mapFixId}`],
  /* A SHIFT'S LOSSES (tool 7): every loss count; Shift 1 on Line 7 — the
     worked example, 9 min of slow running and short stops, the stops read
     from its window;
     the next shift counted as a countermeasure's proof; the countermeasure
     on the board with before → after; and a count in a window typed by hand
     on the stage-gate job. */
  ['loss counts', '#/losses'],
  ['a loss count — Shift 1 on Line 7, the stops in its window', `#/losses/${seeded.lossId}`],
  ['the next shift counted — proving a countermeasure', `#/losses/${seeded.lossProofId}`],
  ['6M board — a countermeasure from a loss count, before → after', `#/project/${seeded.pacedProjectId}/board?a=${seeded.lossActionId}`],
  ['a loss count in a typed window — on the stage-gate job', `#/losses/${seeded.lossStageId}`],
  ['the line balance — people, the work timed against takt', `#/w/${seeded.wsId}/standards/${seeded.lineStandardId}?at=balance&view=work`],
  /* THE CHANGEOVER (tool 6): Maris Piper to Express on Line 7 — eight steps,
     three external, the interval — and the product's standard it is into,
     where the agreed changeover and the branch to the study show. */
  ['a SMED — eight elements, who and where, three external, how the line runs, the interval', `#/smed/${seeded.changeoverId}`],
  ['the 6M job\'s SMED on Line 7 — its cost in pounds, two parts', `#/smed/${seeded.pacedChangeoverId}`],
  ['line standard on a line — the product a changeover is into', `#/w/${seeded.wsId}/standards/${seeded.lineOnJobId}`],
  ['line standard — none yet', `#/project/${seeded.pacedProjectId}/standard`],
  ['one install step', `#/project/${seeded.projectId}/testing/${seeded.stepId}`],
  /* The record's page is the card now; an old /card link must land on it. */
  ['install step card (old link)', `#/project/${seeded.projectId}/testing/${seeded.stepId}/card`],
  /* THE DRAWER (ui/RecordDrawer): a fix over the Fixes list, a step over the
     grid, a test over Commission, and one over the control room. */
  ['fixes — a fix open', `#/project/${seeded.projectId}/fixes?open=${seeded.fixId}`],
  ['install — a step open', `#/project/${seeded.projectId}/install?open=${seeded.stepId}`],
  ['testing — a test open', `#/project/${seeded.projectId}/testing?open=${seeded.testId}`],
  ['the board — a fix open', `#/room?open=${seeded.fixId}&job=${seeded.projectId}`],
  /* A machine opened whole (ui/MachinePanel, docs/FLOW.md item 2) — over
     the front page and over the plan. */
  ['a machine open', `#/project/${seeded.projectId}?open=${seeded.machineId}`],
  ['plan — a machine open', `#/project/${seeded.projectId}/plan?open=${seeded.machineId}`],
  ['fixes — a record gone', `#/project/${seeded.projectId}/fixes?open=no-such-record`],
  /* The day, today and a day in the past that has a story on it. */
  ['the day', `#/project/${seeded.projectId}/day`],
  /* The plan on a page of its own, and the old front-page link to it. */
  ['the plan', `#/project/${seeded.projectId}/plan`],
  ['old plan link', `#/project/${seeded.projectId}?view=plan`],
  ['a past day', `#/project/${seeded.projectId}/day?d=${seeded.pastDay}`],
  ['one test', `#/project/${seeded.projectId}/testing/${seeded.testId}`],
  ['trial card (old link)', `#/project/${seeded.projectId}/testing/${seeded.testId}/card`],
  // A test that is not there any more must say so, not render a screen about
  // nothing — the class of fault that took the whole app down once. And every
  // old /commissioning bookmark still lands on the list.
  ['test gone', `#/project/${seeded.projectId}/testing/no-such-test`],
  ['old commissioning link', `#/project/${seeded.projectId}/commissioning`],
  ['old deep link', `#/project/${seeded.projectId}/commissioning/asset/whatever`],
  ['project line', `#/project/${seeded.projectId}/line/${seeded.lineId}`],
  /* THE MEASURED PROJECT — the one on the board model, with the measures its own
     business defined, targets per period and real readings behind them. Every
     screen that draws a number is here rather than on the commissioning job,
     which has none of that surface. */
  ['measured project', `#/project/${seeded.pacedProjectId}`],
  ['measured setup', `#/project/${seeded.pacedProjectId}/setup`],
  ['measured numbers', `#/project/${seeded.pacedProjectId}?view=data`],
  ['measured lines', `#/project/${seeded.pacedProjectId}?view=lines`],
  ['measured line', `#/project/${seeded.pacedProjectId}/line/${seeded.pacedLineId}`],
  ['line capacity', `#/project/${seeded.pacedProjectId}/line/${seeded.pacedLineId}?view=capacity`],
  ['line numbers', `#/project/${seeded.pacedProjectId}/line/${seeded.pacedLineId}?view=data`],
  ['line success', `#/project/${seeded.pacedProjectId}/line/${seeded.pacedLineId}?view=wins`],
  ['materials', `#/project/${seeded.pacedProjectId}/materials`],
  ['materials — none yet', `#/project/${seeded.projectId}/materials`],
  ['programs', `#/project/${seeded.pacedProjectId}/programs`],
  ['programs — none yet', `#/project/${seeded.projectId}/programs`],
  ['a machine — its own page', `#/project/${seeded.projectId}/machine/${seeded.machineId}`],
  ['measured deck', `#/pace-report?project=${seeded.pacedProjectId}`],
  ['line deck', `#/pace-report?project=${seeded.pacedProjectId}&line=${seeded.pacedLineId}`],
  /* THE 6M JOURNEY — the fishbone of every problem on the line, one open
     and being acted on, one closed and holding, a cause sheet open, and a
     job with no problem yet (the lever tree job is refused by its model). */
  ['fishbone', `#/project/${seeded.pacedProjectId}/fishbone`],
  ['fishbone — a line', `#/project/${seeded.pacedProjectId}/fishbone?line=${seeded.pacedLineId}`],
  ['fishbone — acting', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.problemId}`],
  ['fishbone — holding', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.closedProblemId}`],
  ['fishbone — old whys', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.oldCaseId}`],
  ['fishbone — open a problem', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.problemId}&open=1`],
  /* The fishbone page as its own place: a cause's panel, the problem's
     panel, a link to a cause that has gone, and "Read it through". */
  ['fishbone — a cause panel', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.problemId}&cause=rail`],
  ['fishbone — the problem panel', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.problemId}&panel=problem`],
  ['fishbone — a cause gone', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.problemId}&cause=nope`],
  ['fishbone — read it through', `#/project/${seeded.pacedProjectId}/fishbone?problem=${seeded.closedProblemId}&view=read`],
  ['fishbone — not this method', `#/project/${seeded.treeProjectId}/fishbone`],
  /* a production line, its own page — its problems and its tools; and the lists opened on it */
  ['a production line, its own page', `#/lines/${seeded.wsId}`],
  ['your factory — the lines, edited', '#/factory'],
  /* every tool, the directory (src/catalogue) — and found by the problem */
  ['every tool — the directory', '#/tools'],
  ['the story — the client’s journey, its old address (an alias of #/)', '#/story'],
  ['the library — every paper made, the customer’s photos and working records (C4)', '#/library'],
  ['the business’s people — roles and where each may look (O2)', '#/business'],
  ['set up › data connections — the business’s own systems (docs/DATA-CONNECTIONS.md)', '#/factory/data'],
  ['a data connection opened — health, where to send, the latest rows', '#/factory/data?c=seed-conn-mes'],
  /* a method's own page (docs/METHODS.md §15) */
  ['a method — its own page', '#/methods/dmaic'],
  ['your factory — adding lines', '#/factory?add=1'],
  /* programs from the control room — every line's, one line's, planning one (BLUEPRINT Stage 2) */
  ['programs — every line', '#/programs'],
  ['programs — on one line', `#/programs?line=${seeded.wsId}`],
  ['programs — planning one on a line', `#/programs?line=${seeded.wsId}&add=1`],
  ['the problems, on one line, one open', `#/snags?line=${seeded.wsId}`],
  ['line capacity, on one line', `#/balances?line=${seeded.wsId}`],
  ['SMED, on one line', `#/smed?line=${seeded.wsId}`],
  ['capture', `#/w/${seeded.wsId}/capture`],
  ['analyse', `#/w/${seeded.wsId}/analyse`],
  ['present', `#/w/${seeded.wsId}/present`],
  ['meeting', `#/w/${seeded.wsId}/meeting`],
  ['log', `#/w/${seeded.wsId}/log`],
  ['settings', `#/w/${seeded.wsId}/settings`],
  ['people', `#/w/${seeded.wsId}/people`],
  ['evidence', `#/w/${seeded.wsId}/snaglist`],
  ['walk', `#/w/${seeded.wsId}/walk`],
  ['segment', `#/w/${seeded.wsId}/segment/${seeded.segmentId}`],
  ['asset', `#/w/${seeded.wsId}/asset/${seeded.assetId}`],
  ['trend', `#/w/${seeded.wsId}/trend`],
  ['history', `#/w/${seeded.wsId}/history`],
  ['report', `#/w/${seeded.wsId}/report`],
  ['case', `#/w/${seeded.wsId}/case/${seeded.caseId}`],
  /* THE ROUTES THE MAP LISTS THAT THIS NEVER OPENED (docs/MAP.md, 3 Oct): the
     lenses on the project and line pages, the tree job's setup, notes,
     programs and customer report, the workspace line and evidence screens, and
     an asset's history with its id — the one that took the app down once. */
  ['project — next steps', `#/project/${seeded.projectId}?view=next`],
  ['project — wins', `#/project/${seeded.projectId}?view=wins`],
  ['project — evidence', `#/project/${seeded.projectId}?view=snags`],
  ['project — lines', `#/project/${seeded.projectId}?view=lines`],
  ['measured — next steps', `#/project/${seeded.pacedProjectId}?view=next`],
  ['measured — wins', `#/project/${seeded.pacedProjectId}?view=wins`],
  ['measured — evidence', `#/project/${seeded.pacedProjectId}?view=snags`],
  ['line actions', `#/project/${seeded.pacedProjectId}/line/${seeded.pacedLineId}?view=next`],
  ['line evidence', `#/project/${seeded.pacedProjectId}/line/${seeded.pacedLineId}?view=snags`],
  ['lever tree — setup', `#/project/${seeded.treeProjectId}/setup`],
  ['lever tree — notes', `#/project/${seeded.treeProjectId}/notes`],
  ['lever tree — programs', `#/project/${seeded.treeProjectId}/programs`],
  ['lever tree — customer report', `#/pace-report?project=${seeded.treeProjectId}`],
  ['workspace line', `#/w/${seeded.wsId}/line`],
  ['workspace evidence tab', `#/w/${seeded.wsId}/snags`],
  ['asset history', `#/w/${seeded.wsId}/history/${seeded.assetId}`],
];

const rows = [];
for (const [name, hash] of ROUTES) {
  const errs = [];
  const onErr = e => errs.push('THROWN: ' + e.message.split('\n')[0]);
  const onCon = m => {
    const t = m.text();
    if (IGNORE.test(t)) return;
    if (m.type() === 'error') errs.push('console.error: ' + t.replace(/\s+/g, ' ').slice(0, 220));
  };
  page.on('pageerror', onErr);
  page.on('console', onCon);

  // Each screen gets a fresh load, so one screen's crash cannot leave the error
  // boundary tripped for the next and report a fault that is not there.
  await page.goto(`${BASE}/${hash}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.waitForFunction(() => (document.body.innerText || '').trim().length >= 60, null, { timeout: 10000 }).catch(() => {});

  const st = await page.evaluate(() => {
    const text = (document.body.innerText || '').trim();
    /* OLD WORDS NEVER COME BACK (docs/BLUEPRINT.md §5.9): the app's old names for a
       line ("workspace"), the uploaded workbook ("tracker"), the old method ("3P")
       and a problem ("snag"). Allowed: "snag" meaning film that catches — the
       loss category "Film / packaging snag" — and the seed's own problem text.
       And, from the flow audit (docs/FLOW-AUDIT.md #20): a machine called an
       "asset", and Line capacity called "line balancing" or "Maps and balance"
       (Rowland, 12 October: "the line balancing is actually a capacity model").
       "Line balance" is a word again since 17 October: it is the people's tool
       of its own — each person's work timed against takt (Rowland: "line
       balance is about a more manual people process flow analysis"; CLAUDE.md,
       the naming rule) — so only the capacity's old names stay barred.
       And "job" for a project, since 21 October (docs/PROJECTS.md, P1: "I
       don't think a job should exist ... a project is the project"). Allowed:
       "job" meaning a piece of work — the ILO's rest "on every job", a
       station's "next job", "its job arrives by", and "do their job". */
    let said = text.replace(/packaging snag|film snags?|seeded snag|on every job|next job reaches|job arrives by|do their job|TWI job instruction|job instruction|action tracker/gi, '');   // "action tracker": Rowland's own name for a line's actions (7 November), not the old workbook   // TWI Job Instruction: a method's own name (Every tool)
    // Client workspace is the consultant's customer switchboard. Allow only
    // that visible control. A production line called a workspace still fails.
    const workspace = [...document.querySelectorAll('[data-luna-drawer] button.mw-open')].find(button => button.checkVisibility() && button.innerText.trim() === 'Client workspace');
    if (workspace)
      said = said.replace(/^Client workspace$/m, '');
    // Luna's drawer names its work folders Projects.
    // Remove one rendered line per matching control. Another use on the page still fails.
    if (['#/', '#/ai'].includes(location.hash.split('?')[0])) {
      const drawer = document.querySelector('[data-luna-drawer] [data-luna-projects]');
      for (const [selector, label] of [['.ai-list-h', 'Projects'], ['[data-luna-new-project]', 'New project']]) {
        const control = drawer?.querySelector(selector);
        if (control?.checkVisibility() && control.textContent.trim() === label) {
          said = said.replace(new RegExp('^' + label + '$', 'im'), '');
        }
      }
    }
    const old = [...new Set((said.match(/\b(workspaces?|tracker|3P|snags?|assets?|line balancing|maps and balances?|jobs?)\b/gi) ?? []).map(w => w.toLowerCase()))];
    /* ONE WORD FOR EACH THING (docs/STRUCTURE.md §5.7, B5): a page is named by the one word, the context
       bar saying whose — never the old names "Every action", "Control room problems", "Every tool" or a
       paper called "PDF (all shown)" as a page's title, a door or a button; and the filter for every
       line is "All lines", never "Every line" beside it. (In a sentence — "Every action is on the
       board" — the words are English, not a name, so only names are read: titles, doors, buttons, chips.) */
    const names = [...document.querySelectorAll('h1, h2, h3, button, [role="menuitem"], option, .chip, .nv-ctx')].map(e => (e.textContent ?? '').replace(/\s+/g, ' ').trim());
    for (const n of names) {
      const m = /^(Every action|Control room problems|Every tool)\b/.exec(n) ?? /PDF \(all shown\)/.exec(n) ?? (/^Every line(\s*\d+)?$/.test(n) ? [n] : null);
      if (m) old.push(`"${m[0]}"`);
    }
    return { chars: text.length, crash: /something broke|something went wrong/i.test(text), head: text.split('\n')[0]?.slice(0, 40) ?? '', old };
  });

  page.off('pageerror', onErr);
  page.off('console', onCon);
  rows.push({ name, hash, errs: [...new Set(errs)], ...st });
}
await browser.close();

console.log('\n' + 'screen'.padEnd(19) + 'chars  state           first line');
console.log('-'.repeat(86));
const bad = [];
for (const r of rows) {
  const why = r.crash ? 'ERROR BOUNDARY' : r.errs.length ? `${r.errs.length} error(s)` : r.chars < 60 ? 'NEARLY BLANK' : r.old?.length ? `OLD WORDS: ${r.old.join(', ')}` : 'ok';
  if (why !== 'ok') bad.push(r);
  console.log(r.name.padEnd(19) + String(r.chars).padStart(5) + '  ' + why.padEnd(16) + r.head);
}
if (bad.length) {
  console.log('\n=== detail ===');
  for (const r of bad) {
    console.log(`\n${r.name}  ${r.hash}`);
    if (r.crash) console.log('   rendered the error boundary');
    if (r.old?.length) console.log('   old words: '+r.old.join(', '));
    if (r.chars < 60) console.log(`   rendered almost nothing (${r.chars} characters)`);
    r.errs.forEach(e => console.log('   ' + e));
  }
}
console.log(`\n${bad.length ? `${bad.length} of ${rows.length} screens FAILED` : `all ${rows.length} screens clean`}`);
process.exit(bad.length ? 1 : 0);
