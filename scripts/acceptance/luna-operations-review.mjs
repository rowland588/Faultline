import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {operationsReviewFiles, expectedOperationsReview as expected} from '../workbook/operations-review-fixture.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
try {
  await t.seed();
  let modelCalls=0;
  await page.route('**/functions/v1/assist',r=>{modelCalls++;return r.abort();});
  await t.go('#/ai/dashboards');
  await page.locator('[data-dashboard-shelf]').getByRole('button',{name:'Make a dashboard'}).tap();
  const form=page.locator('.luna-source-flow');
  await form.getByLabel('Dashboard workbooks').setInputFiles(operationsReviewFiles());
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
  await form.getByRole('button',{name:'Create dashboard'}).tap();
  const canvas=page.frameLocator('[data-artifact-preview]');
  const review=canvas.locator('[data-operations-review]');
  await review.waitFor();
  await review.getByText('325 of 370 units produced (87.84% of plan).',{exact:true}).waitFor();
  await review.getByText(/45 units below plan overall/).waitFor();
  await review.getByText(/Start with Line A.*30 units/).waitFor();
  await review.getByText(/Line B recorded the most stop time \(35 min\)/).waitFor();
  const views=canvas.getByRole('group',{name:'Dashboard view'});
  await views.getByLabel('Downtime',{exact:true}).check();
  await canvas.locator('.metric-drill:visible summary strong').filter({hasText:/^55$/}).waitFor();
  assert.equal(await review.isVisible(),false);
  await views.getByLabel('Sources',{exact:true}).check();
  await canvas.getByRole('heading',{name:'What the figures rest on'}).waitFor();
  await views.getByLabel('Overview',{exact:true}).check();
  await review.locator('summary').tap();
  const rows=await review.locator('tbody tr').evaluateAll(rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent)));
  assert.deepEqual(rows,expected.lines.map(r=>[r.line,String(r.goodUnits),String(r.plannedUnits),String(-r.shortfall),String(r.recordedStopMinutes ?? 'No event recorded')]));
  const id=await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview');
  const context=await page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const {openDashboardContext}=await import('/src/colleague/openDashboardContext.ts');
    return openDashboardContext(await getStandingArtifact(id));
  },id);
  assert.match(context,/325 of 370/);
  assert.match(context,/Line B recorded the most stop time/);
  const updates=page.locator('.luna-update-files');
  if (await updates.getAttribute('open')===null) await updates.locator('summary').tap();
  const field=updates.locator('fieldset').filter({has:page.locator('legend').getByText(/Packing plan/)});
  await field.locator('input').setInputFiles(operationsReviewFiles(95)[0]);
  await field.locator('select').selectOption('correct');
  await updates.getByRole('button',{name:'Update dashboard'}).tap();
  await updates.getByRole('status').filter({hasText:'Dashboard updated'}).waitFor();
  await review.getByText('340 of 370 units produced (91.89% of plan).',{exact:true}).waitFor();
  await review.getByText(/Start with Line B.*20 units/).waitFor();
  assert.equal(await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview'),id);
  await updates.locator('summary').tap();
  await page.locator('.luna-filter-menu summary').tap();
  await page.getByRole('combobox',{name:'Line',exact:true}).selectOption('Line A');
  await review.getByText('105 of 120 units produced (87.5% of plan).',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Back to the conversation'}).tap();
  await page.getByRole('textbox',{name:'Ask Luna',exact:true}).fill('How are we doing against plan?');
  await page.getByRole('button',{name:'Send',exact:true}).tap();
  await page.getByText(/In the displayed dashboard, 105 of 120 units/).first().waitFor();
  const ask=async words=>{
    await page.getByRole('textbox',{name:'Ask Luna',exact:true}).fill(words);
    await page.getByRole('button',{name:'Send',exact:true}).tap();
  };
  await ask('Add a filter for Line');
  await page.getByText('The Line filter is ready on this dashboard.',{exact:true}).first().waitFor();
  await ask('Filter Line to Line A');
  await page.getByText('Showing Line = Line A on this dashboard.',{exact:true}).first().waitFor();
  await ask('Add a filter for Operator');
  await page.getByText(/no column matching “Operator”/).first().waitFor();
  const check=await page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    return (await getStandingArtifact(id)).recipe.columnFilters;
  },id);
  assert.deepEqual(check.map(f=>f.field),['Line']);
  assert.equal(modelCalls,0);
  console.log('PASS weighted attainment, separate production and downtime grains, missing event record and the same investigation in Luna’s conversation context');
} catch (e) {console.error((await page.locator('body').innerText()).slice(-1000));throw e;}
finally {await t.browser.close();}
