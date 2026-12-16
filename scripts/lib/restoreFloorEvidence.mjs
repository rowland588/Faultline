import assert from 'node:assert/strict';
import { BASE } from './tocBrowser.mjs';

function savedEvidence(page, walkId) {
  return page.evaluate(async id => {
    const db = await import('/src/db.ts');
    const walk = await db.getStudy(id);
    const facts = walk?.facts;
    if (!facts?.walkReport) return null;
    const photo = facts.turns.find(turn => turn.media?.blobKey);
    const image = photo && await db.getBlob(photo.media.blobKey);
    const { getStandingArtifact } = await import('/src/colleague/htmlArtifacts.ts');
    const report = await getStandingArtifact(facts.walkReport.artifactId);
    const actions = await db.listAllPaceTodos();
    return {
      id: walk.id,
      turns: facts.turns.map(turn => [turn.id, turn.text, turn.media?.blobKey]),
      photograph: image && Array.from(new Uint8Array(await image.arrayBuffer())),
      report: [report?.id, report?.html],
      action: actions.find(action => action.what === 'Replace the damaged roll before the next shift')?.id,
    };
  }, walkId);
}

export async function restoreFloorEvidence(t, walkId, connect) {
  const expected = await savedEvidence(t.page, walkId);
  assert.ok(expected?.photograph?.length && expected.report.every(Boolean) && expected.action);
  const { token, client } = await t.page.evaluate(async () => {
    await (await import('/src/cloud/sync.ts')).syncNow();
    const key = Object.keys(localStorage).find(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
    const { storedClient } = await import('/src/lib/activeClient.ts');
    return { token: [key, localStorage.getItem(key)], client: storedClient() };
  });

  // A second device receives credentials only. Its IndexedDB and file storage start empty.
  const fresh = await t.browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' });
  try {
    await fresh.addInitScript(([key, value]) => localStorage.setItem(key, value), token);
    await connect(fresh);
    const page = await fresh.newPage();
    await page.route('**/api/luna-speak', route => route.fulfill({ json: { ok: false, key: false } }));
    await page.goto(BASE + '/#/ai/walks', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(async id => Boolean(await (await import('/src/db.ts')).getStudy(id)), walkId, { timeout: 60000 });
    await page.evaluate(async customer => (await import('/src/lib/activeClient.ts')).setActiveClient(customer), client);
    await page.locator('[data-walk-note="' + walkId + '"] [data-walk-note-open]').click({ timeout: 60000 });
    await page.getByText('Sam will replace the damaged roll before the next shift.', { exact: true }).last().waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('img.ai-photo')].some(img => img.complete && img.naturalWidth === 80));
    assert.deepEqual(await savedEvidence(page, walkId), expected);
    t.ok(true, 'A clean second device restores the same walk, original photo bytes, issued report and assigned action');
  } finally {
    // Drain the restore device’s mock requests before disposing Playwright response bodies.
    await fresh.unrouteAll({behavior: "wait"});
    await fresh.close();
  }
}
