/* ACCEPTANCE — A MACHINE'S MANUAL AND THE PM LIST FROM IT (13 November, docs/ASSET-DOCUMENTS.md D3; src/lib/manual, src/capabilities/manuals).
 * Rowland: "the oem manual is pdf. Luna reads the pdf and user ask luna to create a pm list based on the oem information"; "If there's a
 * possibility to do it through code … so it doesn't involve heavy AI costs." A made-up OEM manual (every name and figure invented) is
 * written as a real PDF by this script, with its own list of what it stipulates, and driven in a real browser, the gateway played by
 * the script and every request to it counted:
 *
 *   1  ATTACHED — the PDF through Luna's own attach control: first look in the chat (classified a machine manual, no extra sheet,
 *      NO request sent); then kept on the Bagger as a machine document so the PM list path still has its pages
 *   2  ASKED — "what speed is it rated for": find_in_document answers with the passage and its page
 *   3  THE PM LIST — draft_pm_list: every task the manual states with an interval, each with the manual's words and page; a task Luna
 *      adds whose words are on the page stands, one that is not in the manual is dropped and said
 *   4  MADE — make_pm_list a card, nothing made until Do it; then a Planned maintenance log on the line for the machine, a check a task,
 *      its interval the manual's, its criterion quoting the manual with the page; no hours invented
 *   5  WHERE IT SHOWS — the machine's page lists the manual with what was read; the log opens on its own page
 *   6  the gateway was never sent the PDF or its pages wholesale; a non-PDF is not offered as a manual; the phone
 *
 *   node scripts/acceptance/machine-manual.mjs   (SMOKE_BASE, as smoke) */
import { openApp } from '../lib/tocBrowser.mjs';
import { jsPDF } from 'jspdf';
import { paper } from '../lib/pageHeader.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* ---- the made-up manual, and what it stipulates (the script's own list — independent of the module) ---- */
const PAGES = [
  ['Northfield Packaging Machinery', 'VFB-240 Vertical Form Fill Seal Bagger', 'Operating and Maintenance Manual', 'Document NPM-VFB240-OM-03'],
  ['2 Technical data', 'Rated speed: up to 85 bags per minute, depending on product and film.', 'Bag width 80 to 240 mm. Bag length 100 to 380 mm.', 'Film: laminated polyethylene, maximum reel diameter 450 mm.', 'Compressed air: 6 bar. Do not exceed 8 bar.', 'Sealing jaw temperature: maximum 190 °C.',
    '5 Changing the film reel', 'WARNING — Keep hands clear of the splice knife.', '1. Press STOP when the splice mark reaches the splice table.', '2. Load the new reel so that it unwinds from the top. Re-apply the brake.', '3. Press START and look at the first ten bags.'],
  ['7 Maintenance', 'Carry out the work below at the intervals given. Isolate the machine first.', '', 'Daily', 'Clean the sealing jaws with the brass brush.', 'Check the film path for debris.', '', 'Weekly', 'Inspect the pull belts for wear and glazing.', 'Check the knife for nicks.'],
  ['7 Maintenance (continued)', 'Lubricate the jaw carriage linear bearings every 500 operating hours.', 'Replace the PTFE tape on the sealing jaws every 2 weeks.', 'Inspect the vacuum pump filter monthly.', 'Replace the pull belts annually.', 'Contact Northfield service if the jaws do not close squarely.'],
];
const WANT = [
  ['Clean the sealing jaws with the brass brush', 1, 'day', 3], ['Check the film path for debris', 1, 'day', 3],
  ['Inspect the pull belts for wear and glazing', 1, 'week', 3], ['Check the knife for nicks', 1, 'week', 3],
  ['Lubricate the jaw carriage linear bearings', 500, 'hour', 4], ['Replace the PTFE tape on the sealing jaws', 2, 'week', 4],
  ['Inspect the vacuum pump filter', 30, 'day', 4], ['Replace the pull belts', 365, 'day', 4],
];
const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
PAGES.forEach((lines, i) => { if (i) pdf.addPage(); pdf.setFontSize(11); lines.forEach((l, k) => { if (l) pdf.text(l, 56, 72 + k * 22); }); });
const BYTES = Buffer.from(pdf.output('arraybuffer'));
const FILE = { name: 'VFB-240 operating manual.pdf', mimeType: 'application/pdf', buffer: BYTES };

const t = await openApp({ width: 1440, height: 900 });
const { page, ok } = t;
await t.seed();
const LINE = 'Line 4 — bagging';
const line = await page.evaluate(async n => { const L = await import('/src/lib/lines.ts'); const w = await L.addLineToFactory(n); await L.machineOntoLine(w.id, 'Bagger'); await L.machineOntoLine(w.id, 'Checkweigher'); return w.id; }, LINE);
const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
let plan = [];
await page.route('**/functions/v1/assist', async r => {
  const body = r.request().postDataJSON(); asks.push(body);
  const next = plan.shift();
  return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(next ? next(body) : { ok: false, why: 'nothing planned' }) });
});
const answered = async n => { await page.waitForFunction(k => document.querySelectorAll('.ai-turn.is-colleague').length >= k && !document.querySelector('.ai-thinking'), n, { timeout: 12000 }).catch(() => undefined); await page.waitForTimeout(500); };
const send = async words => { await page.locator('.ai-box').fill(words); await page.getByRole('button', { name: 'Send', exact: true }).click(); };
let turns = 0;
const round = async (words, rounds, card) => {
  plan = rounds; await send(words);
  if (card) {
    await page.waitForSelector(`[data-card="${card}"][data-card-status="waiting"]`, { timeout: 10000 }).catch(() => undefined);
    await card.before?.();
  }
  return async () => {
    await page.locator('.ai-turn.is-colleague').filter({hasText: rounds[rounds.length - 1].expectedReply}).last().waitFor();
    turns = await page.locator('.ai-turn.is-colleague').count();
  };
};
const result = id => asks.flatMap(a => a?.pending?.results ?? []).filter(r => r.id === id).at(-1);
const calls = (...cs) => () => ({ ok: true, reply: '', calls: cs.map(([id, name, input]) => ({ id, name, input })), assistant: { v: 1 } });
const then = words => Object.assign(() => ({ ok: true, reply: words }), {expectedReply:words});
const docsOf = () => page.evaluate(async l => (await (await import('/src/lib/manual/store.ts')).listMachineDocs({ lineId: l })).map(d => ({ id: d.id, name: d.name, machine: d.machine, kind: d.docKind, pages: d.pageCount, blank: d.blank })), line);
const logsOf = () => page.evaluate(async l => (await (await import('/src/db.ts')).listAllStudies()).filter(s => !s.deletedAt && s.workspaceId === l && s.agreed?.log).map(s => ({ id: s.id, name: s.name, machine: s.machine, kind: s.agreed.log.kind ?? s.agreed.log.def ?? null, checks: s.agreed.log.checks })), line);

await t.go(`#/ai?line=${encodeURIComponent(line)}`, 3000);

/* ---- 1 · ATTACHED ---- */
const before = asks.length;
await page.locator('input[type="file"][aria-label="Choose a factory document"]').setInputFiles(FILE);
await page.waitForSelector('[data-document-look]', { timeout: 20000 }).catch(() => undefined);
const lookSaid = await t.words('[data-document-look]');
ok(/machine manual/i.test(lookSaid) && /4 pages/.test(lookSaid) && /maintenance tasks/i.test(lookSaid), `1 a PDF attached in chat is classified in the app: "${lookSaid.slice(0, 160)}"`);
ok(asks.length === before, '1 NO request sent to the AI to read it');
ok(await page.locator('[data-fdoc]').count() === 0, '1 no extra factory-document sheet — conversation is the door');
const kept = await page.evaluate(async ({ lineId, bytes, name }) => {
  const { keepMachineDoc } = await import('/src/lib/manual/store.ts');
  const file = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  return keepMachineDoc({ file, fileName: name, lineId, machine: 'Bagger', docKind: 'manual' });
}, { lineId: line, bytes: [...BYTES], name: FILE.name });
ok(kept?.ok, `1 kept on the Bagger through the machine document record (${kept?.why ?? 'ok'})`);
const docs = await docsOf();
const doc = docs[0];
ok(docs.length === 1 && doc.machine === 'Bagger' && doc.kind === 'manual' && doc.pages === 4 && doc.blank === 0, `1 kept once, on the Bagger, a manual of 4 pages all read (${JSON.stringify(docs)})`);
const mod = await page.evaluate(async id => { const S = await import('/src/lib/manual/store.ts'); const M = await import('/src/lib/manual/manual.ts'); const d = await S.getMachineDoc(id); return { said: S.docSaid(d), tasks: M.pmTasksOf(d.pages) }; }, doc?.id);
ok(/4 pages/.test(mod.said), `1 the machine record is the module's own sentence: "${mod.said.slice(0, 140)}"`);
await page.waitForTimeout(600);

/* the rules against the script's own list — independent of the module */
const got = mod.tasks.map(x => [x.task, x.every, x.unit, x.page]);
ok(JSON.stringify(got) === JSON.stringify(WANT), `1 the rules read exactly the eight tasks the manual stipulates, each with its interval and page (${got.length} read)`);
ok(!mod.tasks.some(x => /Contact Northfield|Isolate/.test(x.task)), '1 a line with no interval is not made a task');

/* ---- 2 · ASKED ---- */
let done = await round('What speed is the bagger rated for?', [calls(['l1', 'list_documents', { lineId: line, machine: 'Bagger' }], ['f1', 'find_in_document', { documentId: doc.id, topic: 'speed' }]), then('The manual gives up to 85 bags per minute (page 2), depending on product and film.')]);
await done();
const l1 = result('l1'), f1 = result('f1');
ok(l1?.ok && l1.says.includes(`[${doc.id}]`) && /manual, Bagger, 4 pages/.test(l1.says), `2 list_documents names the manual on the Bagger: "${(l1?.says ?? '').slice(0, 100)}"`);
ok(f1?.ok && /p\.2: .*Rated speed: up to 85 bags per minute/.test(f1.says) && /answer only from these, giving the page/.test(f1.says), '2 find_in_document gives the passage with its page, and the rule to answer only from it');
const f2 = await page.evaluate(async id => (await import('/src/capabilities/registry.ts')).runCall({ now: Date.now() }, { id: 'x', name: 'find_in_document', input: { documentId: id, words: 'torque setting' } }, { confirmed: false }), doc.id).catch(e => ({ err: String(e) }));
ok(f2?.ok && /says nothing a search finds/.test(f2.says) && /do not answer from memory/.test(f2.says), `2 what the manual does not say is said so, never answered from memory (${JSON.stringify(f2).slice(0, 90)})`);

/* ---- 3 · THE PM LIST ---- */
const ADD_OK = { task: 'Check the compressed air supply', every: 1, unit: 'day', oem: 'Daily', page: 2, quote: 'Compressed air: 6 bar. Do not exceed 8 bar.' };
const ADD_BAD = { task: 'Replace the gearbox oil', every: 2000, unit: 'hour', oem: 'every 2000 hours', page: 4, quote: 'Replace the gearbox oil every 2000 hours' };
done = await round('Create a PM list from what the OEM stipulates.', [calls(['d1', 'draft_pm_list', { documentId: doc.id, add: [ADD_OK, ADD_BAD] }]), then('Here are the tasks the manual states, each with its interval and page.')]);
await done();
const d1 = result('d1');
ok(d1?.ok && d1.data?.tasks?.length === 9, `3 draft_pm_list: the eight by rule and the one added whose words are on its page (${d1?.data?.tasks?.length})`);
ok(WANT.every(([task]) => d1.says.includes(task)) && /every 500 hours \(the manual: “every 500 operating hours”\), p\.4/.test(d1.says), '3 each task said with its interval in the manual’s own words and its page');
ok(/every 30 days \(the manual: “monthly”\)/.test(d1.says) && /every 365 days \(the manual: “annually”\)/.test(d1.says), '3 monthly and annually said as the days the log holds, the manual’s word beside it');
ok(d1.data.dropped.length === 1 && /Replace the gearbox oil/.test(d1.data.dropped[0]) && /Dropped, not in the manual as said/.test(d1.says), `3 a task that is not in the manual is dropped and said: ${d1.data.dropped[0]}`);
ok((await logsOf()).length === 0, '3 nothing made yet');

/* ---- 4 · MADE ---- */
plan = [calls(['m1', 'make_pm_list', { documentId: doc.id, leaveOut: ['Check the knife for nicks'] }]), then('The PM list is on Line 4 for the Bagger.')];
await send('Yes, make it — leave out the knife check, we do that every shift already.');
await page.waitForSelector('[data-card="make_pm_list"][data-card-status="waiting"]', { timeout: 10000 }).catch(() => undefined);
const card = page.locator('[data-card="make_pm_list"][data-card-status="waiting"]').last();
const cardSays = (await card.innerText().catch(() => '')).replace(/\s+/g, ' ');
ok(/Make a Planned maintenance list on Line 4 — bagging for Bagger from “VFB-240 operating manual”: 7 tasks/.test(cardSays), `4 the card says what it will make before it runs: "${cardSays.slice(0, 130)}"`);
ok((await logsOf()).length === 0, '4 nothing made while the card waits');
await card.getByRole('button', { name: 'Do it' }).click();
turns += 1; await answered(turns);
const logs = await logsOf();
const log = logs[0];
ok(logs.length === 1 && log.name === 'Bagger — PM from the manual' && log.machine === 'Bagger', `4 one Planned maintenance list on the line for the Bagger (${logs.map(l => l.name).join(', ')})`);
ok(log?.checks.length === 7 && !log.checks.some(c => /knife/i.test(c.name)), '4 seven checks, the one left out not among them');
const lub = log?.checks.find(c => /Lubricate/.test(c.name));
ok(lub && lub.when.every === 500 && lub.when.unit === 'hour' && lub.where === 'Bagger', '4 the lubrication due every 500 hours, on the Bagger');
ok(lub && lub.criterion === 'Done as the manual says — “Lubricate the jaw carriage linear bearings every 500 operating hours.” (VFB-240 operating manual, p.4; interval: “every 500 operating hours”)', `4 its criterion quotes the manual with the page: ${lub?.criterion}`);
ok(log.checks.every(c => c.stdHours === undefined), '4 no hours invented for any task');
const m1 = result('m1');
ok(m1?.ok && /Hours a task takes are not set — the manual gives none/.test(m1.says) && /counts clock hours/.test(m1.says), '4 Luna is told what is not set and that operating hours are counted as clock hours');

/* ---- 5 · WHERE IT SHOWS ---- */
await t.go(`#/lines/${line}/machine/${encodeURIComponent('Bagger')}`, 2500);
await page.locator('[data-machine-docs]').filter({ hasText: 'VFB-240 operating manual' }).first().waitFor();
let row = await t.words('[data-machine-docs]');
if (!row) { const href = await page.evaluate(() => [...document.querySelectorAll('a[href*="machine"]')].map(a => a.getAttribute('href'))[0] ?? ''); console.log('   (machine page address tried; links seen:', href, ')'); }
ok(/Its documents 1/.test(row) && /VFB-240 operating manual/.test(row) && /Manual · 4 pages · 8 maintenance tasks with an interval read in it/.test(row), `5 the machine's page lists the manual and what was read in it: "${row.slice(0, 150)}"`);
const href = await page.evaluate(async id => { const s = await (await import('/src/db.ts')).getStudy(id); return (await import('/src/lib/studyLinks.ts')).studyHref(s); }, log.id).catch(() => null);
if (href) {
  await t.go(`#${href}`, 2500);
  await page.getByText(/Lubricate the jaw carriage linear bearings/).first().waitFor();
  const body = t.norm(await page.locator('body').innerText());
  ok(/Bagger - PM from the manual/.test(body) && /Lubricate the jaw carriage linear bearings/.test(body), '5 the list opens on its own Planned maintenance page with its tasks');
} else ok(false, '5 the list’s own page could not be addressed');

/* ---- 5b · THE MAINTENANCE SCHEDULE — the paper handed to the business (13 November; tools/checks/pmSchedule) ---- */
if (href) {
  const model = await page.evaluate(async id => { const s = await (await import('/src/db.ts')).getStudy(id); return (await import('/src/tools/checks/pmSchedule.ts')).pmSchedule(s, { line: 'Line 4 — bagging' }); }, log.id);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), paper(page, 'Maintenance schedule')]).catch(() => [null]);
  ok(!!dl, '5b Report › Maintenance schedule makes a file');
  if (dl) {
    const dir = mkdtempSync(join(tmpdir(), 'pm-schedule-')); const f = join(dir, 'schedule.pdf'); await dl.saveAs(f);
    const read = execFileSync('pdftotext', ['-raw', f, '-'], { encoding: 'utf8' }); const flat = read.replace(/\s+/g, '');
    const has = x => flat.includes(String(x).replace(/\s+/g, ''));
    ok(/schedule/i.test(dl.suggestedFilename()) && has('MAINTENANCE SCHEDULE') && has('Bagger — PM from the manual'), `5b it is the schedule, named for the list (${dl.suggestedFilename()})`);
    ok(has(model.sentence), `5b its sentence the module's: "${model.sentence.slice(0, 110)}"`);
    ok(model.groups.length >= 4 && model.groups.every(g => has(g.heading)), `5b a section for every interval, shortest first (${model.groups.map(g => g.heading).join(' · ')})`);
    const rows = model.groups.flatMap(g => g.rows);
    ok(rows.length === 7 && rows.every(r => has(r.task) && has(r.says) && r.page && has(r.page)), '5b every task on it with the manual’s own words for its interval and its page');
    ok(!/knife/i.test(read.replace(/What this schedule rests on[\s\S]*/, '')), '5b the task left out is not on it');
    ok(model.notes.length >= 3 && model.notes.every(n => has(n)) && has('VFB-240 operating manual — 7 tasks'), '5b what it rests on, and the manual it was drawn from');
    ok(!/\bTime\b|\bBy\b/.test(read.split('What this schedule rests on')[0].split('\n').filter(l => /^No\./.test(l)).join(' ')), '5b no column for hours or who — the manual gives neither');
  }
}

/* ---- 5c · A PROCEDURE FROM THE MANUAL — an SOP on the line, each step with its page (13 November; lib/manual proceduresOf,
   capabilities list_procedures · make_procedure — Rowland: "SOP and work instruction from a manual, with the page cited per step") ---- */
{
  await t.go(`#/ai?line=${encodeURIComponent(line)}`, 2500);
  turns = await page.locator('.ai-turn.is-colleague').count();
  const docsNow = () => page.evaluate(async l => (await (await import('/src/db.ts')).listAllStudies()).filter(s => !s.deletedAt && s.workspaceId === l && s.tool === 'doc').map(s => ({ id: s.id, name: s.name, def: s.agreed?.doc?.def, machine: s.machine, v: s.facts.docValues, notes: (s.facts.remarks ?? []).map(r => r.text) })), line);
  done = await round('Make me an SOP for changing the film reel from the manual.', [calls(['p1', 'list_procedures', { documentId: doc.id, procedure: 'film reel' }]), then('The manual gives three steps on page 2.')]);
  await done();
  const p1 = result('p1');
  ok(p1?.ok && /“Changing the film reel” in “VFB-240 operating manual” \(p\.2\), 3 steps/.test(p1.says) && /2\. Load the new reel so that it unwinds from the top\. Re-apply the brake\. \(p\.2\)/.test(p1.says) && /WARNING — Keep hands clear of the splice knife\. \(p\.2\)/.test(p1.says), `5c list_procedures: the manual's own steps, each with its page, and its warning: "${(p1?.says ?? '').slice(0, 110)}"`);
  ok((await docsNow()).length === 0, '5c nothing made by reading');
  plan = [calls(['p2', 'make_procedure', { documentId: doc.id, procedure: 'Changing the film reel', as: 'sop' }]), then('The procedure is on Line 4 as a draft.')];
  await send('Yes, make it.');
  await page.waitForSelector('[data-card="make_procedure"][data-card-status="waiting"]', { timeout: 10000 }).catch(() => undefined);
  const pc = page.locator('[data-card="make_procedure"][data-card-status="waiting"]').last();
  const pcSays = (await pc.innerText().catch(() => '')).replace(/\s+/g, ' ');
  ok(/Make a Standard operating procedure on Line 4 — bagging for Bagger from “Changing the film reel” in “VFB-240 operating manual” \(p\.2\): 3 steps in the manual’s own words, each saying its page, and the manual’s warning kept as notes\. It is a draft/.test(pcSays), `5c the card says what it will make before it runs: "${pcSays.slice(0, 150)}"`);
  ok((await docsNow()).length === 0, '5c nothing made while the card waits');
  await pc.getByRole('button', { name: 'Do it' }).click();
  turns += 2; await answered(turns);
  const made = await docsNow();
  const sop = made[0];
  ok(made.length === 1 && sop.def === 'sop' && sop.name === 'Changing the film reel — Bagger' && sop.machine === 'Bagger', `5c one Standard operating procedure on the line for the Bagger (${made.map(m => m.name).join(', ')})`);
  const rows = (sop?.v?.steps ?? []).map(r => r.c);
  ok(JSON.stringify(rows) === JSON.stringify([
    { do: 'Press STOP when the splice mark reaches the splice table', from: 'VFB-240 operating manual, p.2' },
    { do: 'Load the new reel so that it unwinds from the top', how: 'Re-apply the brake.', from: 'VFB-240 operating manual, p.2' },
    { do: 'Press START and look at the first ten bags', from: 'VFB-240 operating manual, p.2' },
  ]), `5c a step a row in the manual's own words, each saying the manual and its page (${JSON.stringify(rows).slice(0, 120)})`);
  ok(sop?.v?.owner === undefined && sop?.v?.use === 'changeover' && sop?.v?.where === 'Bagger, Line 4 — bagging', '5c what the manual does not say is not supplied — who keeps it left for the person');
  ok(JSON.stringify(sop?.notes) === JSON.stringify(['From VFB-240 operating manual, p.2: WARNING — Keep hands clear of the splice knife.']), `5c the manual's warning kept as a note with its page (${sop?.notes})`);
  const shref = await page.evaluate(async id => { const s = await (await import('/src/db.ts')).getStudy(id); return (await import('/src/lib/studyLinks.ts')).studyHref(s); }, sop.id).catch(() => null);
  await t.go(`#${shref}`, 2500);
  const body = t.norm(await page.locator('body').innerText());
  ok(/Draft/.test(body) && /Kept by/.test(body), '5c its own page says it is a draft and what it still needs');
  const [sd] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), paper(page, / — on paper$/)]).catch(() => [null]);
  ok(!!sd, '5c its paper is made from its own Report menu');
  if (sd) {
    const dir = mkdtempSync(join(tmpdir(), 'sop-')); const f = join(dir, 'sop.pdf'); await sd.saveAs(f);
    const flat = execFileSync('pdftotext', ['-raw', f, '-'], { encoding: 'utf8' }).replace(/\s+/g, '');
    const has = x => flat.includes(String(x).replace(/\s+/g, ''));
    ok(has('Press STOP when the splice mark reaches the splice table') && has('Load the new reel so that it unwinds from the top') && has('Re-apply the brake.'), '5c on paper: every step in the manual’s words');
    ok(has('From') && (flat.match(/VFB-240operatingmanual,p\.2/g) ?? []).length >= 3, '5c on paper: the manual and its page beside each step');
    ok(has('WARNING — Keep hands clear of the splice knife.'), '5c on paper: the manual’s warning under its notes');
  }
  /* AT THE MACHINE — the one sheet read where the work is done (tools/doc/floorSheet, lib/report/floorPaper — Rowland, 13 November:
     "We don't want clutter. We want clarity. That's the design") */
  await t.go(`#${shref}`, 2500);
  const floor = await page.evaluate(async id => { const s = await (await import('/src/db.ts')).getStudy(id); return (await import('/src/tools/doc/floorSheet.ts')).floorSheet(s); }, sop.id);
  const [fd] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), paper(page, /^At the machine/)]).catch(() => [null]);
  ok(!!fd && /at-the-machine/.test(fd.suggestedFilename()), `5c Report › At the machine makes its own file (${fd?.suggestedFilename()})`);
  if (fd) {
    const dir = mkdtempSync(join(tmpdir(), 'floor-')); const f = join(dir, 'floor.pdf'); await fd.saveAs(f);
    const read = execFileSync('pdftotext', ['-raw', f, '-'], { encoding: 'utf8' }); const flat = read.replace(/\s+/g, '');
    const has = x => flat.includes(String(x).replace(/\s+/g, ''));
    const pagesN = Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [f], { encoding: 'utf8' }))?.[1]);
    ok(pagesN === 1, `5c at the machine: one page (${pagesN})`);
    ok(has('STANDARD OPERATING PROCEDURE') && has(floor.title) && has(floor.where) && has('DRAFT') && has('Not agreed yet') && ['MACHINE AND LINE', 'VERSION', 'KEPT BY', 'READ AGAIN BY', 'AGREED', 'PRINTED'].every(has), '5c at the machine: a title block — the job, where, that it is a draft, and the sheet’s boxes');
    ok(floor.warnings.length === 1 && has('TAKE CARE') && has('BEFORE YOU START') && has(floor.warnings[0]) && flat.indexOf('TAKECARE') < flat.indexOf(floor.steps[0].do.replace(/\s+/g, '')), '5c at the machine: what to take care of first, before step 1');
    ok(floor.steps.length === 3 && floor.steps.every(st => has(st.do)) && has('Re-apply the brake.') && ['WHAT TO DO', 'KEY POINT', 'PICTURE'].every(has) && floor.steps.every(st => has(`Photo of step ${st.n}`)), '5c at the machine: the step table — what to do, the key point, and a frame where each step’s picture goes');
    ok(['WRITTEN BY', 'CHECKED AT THE MACHINE BY', 'AGREED BY'].every(has), '5c at the machine: the sign-off boxes');
    ok(has(floor.source) && floor.source === 'Steps from VFB-240 operating manual, page 2.', `5c at the machine: where the steps come from said once, at the foot ("${floor.source}")`);
    ok(!/Filled in|With a photo|What it says|In money|What this does not say|Action plan|Take care of\b|Seconds/.test(read), '5c at the machine: no tiles, no checks, no money, no admin — only the procedure');
  }
  await t.go(`#/lines/${line}`, 2500);
  const madeRows = await page.locator('[data-produced] [data-made]').allInnerTexts().catch(() => []);
  ok(madeRows.some(x => /Changing the film reel — Bagger/.test(x)), `5c the line's page lists it under What we produced (${madeRows.length} rows)`);
}

/* ---- 6 · WHAT WAS SENT, WHAT IS NOT A MANUAL, THE PHONE ---- */
const sent = JSON.stringify(asks);
ok(!sent.includes('JVBERi0') && !sent.includes('Northfield Packaging Machinery'), '6 the gateway was never sent the PDF, nor its pages wholesale — only the answers to what was asked');
await t.go(`#/ai?line=${encodeURIComponent(line)}`, 2500);
await page.locator('input[type="file"][aria-label="Choose a factory document"]').setInputFiles({ name: 'site notes.txt', mimeType: 'text/plain', buffer: Buffer.from('The packing hall has two lines.') });
await page.waitForSelector('[data-fdoc]', { timeout: 8000 }).catch(() => undefined);
ok(await page.locator('[data-fdoc]').count() === 1 && await page.locator('[data-fdoc-what]').count() === 0 && await page.locator('[data-fdoc-read]').count() === 1, '6 a file that is not a PDF is read as before, not offered as a manual');
await page.keyboard.press('Escape'); await page.waitForTimeout(500);

await page.setViewportSize({ width: 390, height: 800 });
await t.go(`#/ai?line=${encodeURIComponent(line)}`, 2500);
await page.locator('input[type="file"][aria-label="Choose a factory document"]').setInputFiles(FILE);
await page.waitForSelector('[data-document-look]', { timeout: 20000 }).catch(() => undefined);
const phone = await page.evaluate(() => {
  const el = document.querySelector('[data-document-look]'); if (!el) return null;
  const w = document.documentElement.clientWidth;
  const off = [...el.querySelectorAll('*')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1); }).length;
  const small = [...el.querySelectorAll('button, select, input')].filter(x => { const r = x.getBoundingClientRect(); return r.height > 0 && r.height < 43.5; }).map(x => `${x.tagName}:${Math.round(x.getBoundingClientRect().height)}`);
  return { off, small };
});
ok(phone && phone.off === 0, `6 the phone: nothing off the side (${phone?.off})`);

await t.finish('a machine’s manual kept and read in code, asked of, and its PM list made from the maker’s own words');
