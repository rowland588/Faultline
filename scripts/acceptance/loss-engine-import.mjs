/* Loss Engine v3 — Line Performance import → immediate loss report (27 November 2026)
 * §2.2 CSV fixture; economics on the line; figures checked by hand below.
 *
 *   Idle labour £577.92 · contribution £714.36 · scrap £56.61 · OEE 0.6279375 — kept apart
 *
 *   node scripts/acceptance/loss-engine-import.mjs */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 1280, height: 900 });
const { page, ok } = t;
await t.seed();
await page.evaluate(() => localStorage.setItem('faultline.access.force', 'owner'));
await page.reload();
await page.waitForTimeout(1500);
const csv = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../fixtures/loss-engine-v32-shift.csv'), 'utf8');

const L = await page.evaluate(async () => {
  const [{ addLineToFactory }, d] = await Promise.all([import('/src/lib/lines.ts'), import('/src/db.ts')]);
  const w = await addLineToFactory('Loss Engine line');
  await d.updateWorkspace({
    ...w,
    crew: 8,
    labourRatePerHour: 21.8,
    labourBurden: 1,
    packsPerMin: 40,
    marginPerPack: 0.12,
    materialsPerPack: 0.37,
    lossEngineEconomics: {
      version: 1,
      savedAt: Date.now(),
      crew: 8,
      labourRatePerHour: 21.8,
      labourBurden: 1,
      packsPerMin: 40,
      marginPerPack: 0.12,
      scrapPerReject: 0.37,
      labourPerHourPence: 17440,
    },
  });
  return w.id;
});

await t.go(`#/lines/${encodeURIComponent(L)}?view=setup`, 2500);
ok((await page.locator('[data-line-economics]').count()) === 1, '1 Settings shows Line economics guide');
ok(/Line economics v\d+ ready/.test(await page.locator('[data-le-status]').innerText()), '1 economics status in words');

await t.go(`#/lines/${encodeURIComponent(L)}?view=performance`, 2500);
ok((await page.locator('[data-line-performance]').count()) === 1, '2 Performance tab — import door');
await page.locator('[data-le-file]').setInputFiles({
  name: 'loss-engine-v32-shift.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(csv),
});
await page.waitForSelector('[data-le-mapping]', { timeout: 10000 });
ok((await page.locator('[data-le-mapping]').count()) === 1, '3 mapping confirm after file chosen');
await page.locator('[data-le-confirm-map]').click();
await page.waitForSelector('[data-le-report]', { timeout: 10000 });

const oee = await page.locator('[data-le-oee]').innerText();
const labour = await page.locator('[data-le-labour]').innerText();
const contrib = await page.locator('[data-le-contribution]').innerText();
const scrap = await page.locator('[data-le-scrap]').innerText();
ok(oee === '0.6279375', `4 OEE ${oee}`);
ok(labour === '£577.92', `4 idle labour ${labour}`);
ok(contrib === '£714.36', `4 contribution ${contrib}`);
ok(scrap === '£56.61', `4 scrap ${scrap}`);
ok((await page.locator('[data-le-report]').innerText()).includes('kept apart from labour'), '4 report says money kept apart');

const { recovery, folderId } = await page.evaluate(async id => {
  const db = await import('/src/db.ts');
  const { newConversation } = await import('/src/colleague/conversation.ts');
  const { runCall } = await import('/src/capabilities/registry.ts');
  const ctx = { now: Date.now(), conversationId: 'recovery-browser-chat', level: 'owner' };
  await db.putStudy(newConversation({ id: ctx.conversationId, at: ctx.now, name: 'Recovery brief' }));
  const found = await runCall(ctx, { id: 'found', name: 'start_luna_project', input: { name: 'Recovery visit' } }, { confirmed: false });
  if (!found.ok) throw Error(found.why);
  const call = { id: 'create', name: 'start_project', input: { name: 'Shift recovery', method: 'dmaic', program: 'line-recovery', lineIds: [id], linkToLuna: true } };
  const before = await runCall(ctx, call, { confirmed: false });
  if (before.ok) throw Error('Created a project before confirmation');
  const started = await runCall(ctx, call, { confirmed: true });
  if (!started.ok) throw Error(started.why);
  const folder = await db.getStudy(found.data.folderId);
  if (folder.id !== started.data.id || folder.facts.faultlineProjectId !== started.data.id) throw Error('Project link missing');
  return { recovery: started.data.id, folderId: folder.id };
}, L);
await t.go(`#/project/${recovery}/recovery`);
await page.getByRole('heading', { name: 'Start with Loss Engine' }).waitFor();
await page.locator('[data-le-file]').setInputFiles({ name: 'recovery-shift.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
await page.locator('[data-le-confirm-map]').click();
await page.locator('[data-le-report]').waitFor();
await page.getByRole('button', { name: 'Customer report' }).click();
await page.getByText(/Idle labour £577.92/).first().waitFor();
const customerPdf = await t.pdfText(() => page.getByRole('button', { name: 'Download', exact: true }).click(), 'recovery-shift');
ok(['recovery-shift.csv', '£577.92', '£714.36', '£56.61', '400 available minutes'].every(term => customerPdf.includes(term)), 'default customer PDF includes the imported shift and its original calculation basis');
await t.go(`#/project/${recovery}/method-report`);
await page.getByText('Shift losses', { exact: true }).first().waitFor();
ok((await page.locator('body').innerText()).includes('£577.92'), 'project report reconciles to the saved recovery shift');

await page.setViewportSize({ width: 390, height: 844 });
await page.reload();
await page.waitForTimeout(2000);
await page.getByText('Shift losses', { exact: true }).first().waitFor();
ok(await t.wide() <= 0, '5 phone — the customer report fits the viewport');
await page.setViewportSize({ width: 1440, height: 900 });
await t.go(`#/ai?folder=${folderId}`);
await page.getByRole('button', { name: 'Project overview' }).click();
await page.getByLabel('Track shift OEE').selectOption({ index: 1 });
await page.getByText(/Baseline 62.79%/).waitFor();
const kpi = await page.evaluate(async () => {
  const { runCall } = await import('/src/capabilities/registry.ts');
  return runCall({ now: Date.now(), conversationId: 'recovery-browser-chat' }, { id: 'read-watch', name: 'project_kpi', input: {} }, { confirmed: false });
});
ok(kpi.ok && kpi.says.includes('62.79%'), 'the conversational KPI reader reconciles with the dashboard');
ok(await page.getByText(/Latest saved shift 62.79%/).count() === 1, '6 Luna reads the same OEE and keeps the source filename');
await page.getByText('Visit observations', { exact: true }).click();
await page.getByLabel('What did you observe?').fill('Operators reported a late changeover');
await page.getByRole('button', { name: 'Save observation' }).click();
await page.getByText(/· Operators reported a late changeover/).waitFor();
await page.getByText('Manage project', { exact: true }).click();
await page.getByRole('button', { name: 'Archive project', exact: true }).click();
await page.getByRole('button', { name: 'Confirm', exact: true }).click();
const archiveState = async () => page.evaluate(async ({recovery, folderId, lineId}) => {
  const db = await import('/src/db.ts');
  return { method: !!(await db.getProject(recovery))?.archivedAt, conversation: !!(await db.getStudy(folderId))?.facts.projectArchivedAt,
    line: (await db.getWorkspace(lineId))?.name };
}, {recovery,folderId,lineId:L});
await page.getByRole('button', { name: 'Restore project', exact: true }).waitFor();
const archived = await archiveState();
ok(archived.method && archived.conversation && archived.line === 'Loss Engine line', 'Archive covers the whole project and preserves the production line');
await page.getByRole('button', { name: 'Restore project', exact: true }).click();
await page.getByRole('button', { name: 'Confirm', exact: true }).click();
await page.getByRole('button', { name: 'Archive project', exact: true }).waitFor();
const restored = await archiveState();
ok(!restored.method && !restored.conversation, 'Restore brings the complete project back');
const spoken = await page.evaluate(async () => {
  const { previewCall, runCall } = await import('/src/capabilities/registry.ts');
  const ctx = { now: Date.now(), conversationId: 'recovery-browser-chat', level: 'owner' };
  const archive = { id: 'spoken-delete', name: 'archive_luna_project', input: {} };
  const restore = { id: 'spoken-restore', name: 'restore_luna_project', input: {} };
  const preview = await previewCall(ctx, archive);
  const cancelled = await runCall(ctx, archive, { confirmed: false });
  const db = await import('/src/db.ts');
  const { folderIdOf } = await import('/src/colleague/lunaFolder.ts');
  const id = folderIdOf(await db.getStudy(ctx.conversationId));
  const state = async () => [!!(await db.getStudy(id)).facts.projectArchivedAt, !!(await db.getProject(id)).archivedAt];
  const before = await state();
  const archived = await runCall(ctx, archive, { confirmed: true });
  const during = await state();
  const denied = await runCall({ ...ctx, level: 'client' }, restore, { confirmed: true });
  const restored = await runCall(ctx, restore, { confirmed: true });
  return { preview, cancelled, before, archived, during, denied, restored, after: await state() };
});
ok(spoken.preview.ok && spoken.preview.says.includes('restore it later') && !spoken.cancelled.ok && spoken.before.every(v => !v), 'Delete request previews reversible archive and cancellation leaves project active');
ok(spoken.archived.ok && spoken.during.every(Boolean) && !spoken.denied.ok, 'Confirmed conversational archive covers chat and method, and a read-only member cannot restore');
ok(spoken.restored.ok && spoken.after.every(v => !v), 'Confirmed conversational restore brings both back');
await t.finish('Loss Engine import and recovery report');
