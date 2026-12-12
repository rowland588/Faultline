import assert from 'node:assert/strict';
import { operationsReviewFiles } from '../workbook/operations-review-fixture.mjs';

export async function floorEvidenceAfterCorrection(t, { walkId, lineId }) {
  const { page } = t;
  const readWalk = () => page.evaluate(async id => {
    const {getStudy, getBlob} = await import('/src/db.ts');
    const {getStandingArtifact} = await import('/src/colleague/htmlArtifacts.ts');
    const s = await getStudy(id);
    const photo = s.facts.turns.find(turn => turn.kind === 'photo');
    const blob = await getBlob(photo.media.blobKey);
    const report = await getStandingArtifact(s.facts.walkReport.artifactId);
    return {id: s.id, turns: s.facts.turns, reportId: report.id, html: report.html,
      image: Array.from(new Uint8Array(await blob.arrayBuffer()))};
  }, walkId);
  const original = await readWalk();
  const runs = [];
  await page.setViewportSize({width: 390, height: 844});
  for (const [product, machine, rate] of [['Small pack trial', 'Filler', 72], ['Large pack trial', 'Packer', 48]]) {
    await t.go('#/balances?line=' + lineId);
    await page.getByRole('button', {name: 'New line capacity', exact: true}).first().click();
    await page.locator('.lt-new input[list="lt-products"]').fill(product);
    await page.getByRole('button', {name: 'Make it and balance the line'}).click();
    await page.waitForURL(/\/standards\/[^?]+/);
    const id = page.url().split('/standards/')[1].split('?')[0];
    await page.locator('.capx').waitFor();
    const setup = page.getByRole('button', {name: 'Show the workings and set-up'});
    if (await setup.count()) await setup.click();
    await page.getByRole('button', {name: 'Add a machine', exact: true}).click();
    const station = page.locator('.cap-st').first();
    const field = station.getByLabel('Station 1 name');
    await field.fill(machine);
    await field.press('Enter');
    const speed = station.getByLabel('Speed', {exact: true});
    await speed.fill(String(rate));
    await speed.press('Enter');
    await page.waitForFunction(async ({id, machine, rate}) => {
      const s = await (await import('/src/db.ts')).getStandard(id);
      return s?.capacity?.stations.some(row => row.name === machine && row.rate === rate);
    }, {id, machine, rate});
    runs.push({id, product, machine, rate});
  }
  assert.notEqual(runs[0].id, runs[1].id);

  await t.go('#/ai/dashboards');
  await page.locator('[data-dashboard-shelf]').getByRole('button', {name: 'Make a dashboard'}).click();
  const form = page.locator('.luna-source-flow');
  await form.getByLabel('Dashboard workbooks').setInputFiles(operationsReviewFiles());
  await form.getByText('Ready · Uploaded on this device', {exact: true}).nth(1).waitFor();
  await form.getByRole('button', {name: 'Create dashboard'}).click();
  const preview = page.locator('[data-artifact-preview]');
  const review = page.frameLocator('[data-artifact-preview]').locator('[data-operations-review]');
  await review.getByText('325 of 370 units produced (87.84% of plan).', {exact: true}).waitFor();
  const board = await preview.getAttribute('data-artifact-preview');
  const updates = page.locator('.luna-update-files');
  if (await updates.getAttribute('open') === null) await updates.locator('summary').click();
  const source = updates.locator('fieldset').filter({has: page.getByText(/Packing plan/, {selector: 'legend'})});
  await source.locator('input').setInputFiles(operationsReviewFiles(95)[0]);
  await source.locator('select').selectOption('correct');
  await updates.getByRole('button', {name: 'Update dashboard'}).click();
  await review.getByText('340 of 370 units produced (91.89% of plan).', {exact: true}).waitFor();
  assert.equal(await preview.getAttribute('data-artifact-preview'), board);
  await page.reload();
  assert.deepEqual(await readWalk(), original);
  for (const run of runs) {
    const stored = await page.evaluate(async id => (await import('/src/db.ts')).getStandard(id), run.id);
    assert.equal(stored.workspaceId, lineId);
    assert.ok(!stored.projectId);
    assert.equal(stored.product, run.product);
    assert.equal(stored.capacity.stations[0].name, run.machine);
    assert.equal(stored.capacity.stations[0].rate, run.rate);
  }
  t.ok(true, 'Correcting a later workbook updates the same board and preserves the original walk, photograph, issued HTML and both standalone machine measurements');
}
