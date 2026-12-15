import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {syntheticVoice} from '../lib/syntheticVoice.mjs';
import {operationsReviewFiles} from '../workbook/operations-review-fixture.mjs';
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;

try {
  await t.seed();
  await page.addInitScript(syntheticVoice);
  await page.route('**/api/luna-speak',r=>r.fulfill({json:{ok:false,key:false}}));
  await page.route('**/functions/v1/assist',r=>r.fulfill({json:{ok:true,reply:'Recorded for this walk.'}}));
  await page.evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
  });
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


  const panel=page.locator('dialog.mw');
  const button=name=>panel.getByRole('button',{name,exact:true});
  const workspace=async tab=>{
    await page.goto('about:blank');
    await t.go('#/ai');
    await workspaceDoor(page);
    await button(tab).click();
    assert.equal(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1),true);
  };
  await workspace('Data & analysis');
  const book=panel.locator('.mw-book').filter({hasText:'Packing plan.xlsx'});
  const all=async()=>page.evaluate(async()=>{
    const {allSources}=await import('/src/capabilities/data.ts');
    return (await allSources()).filter(f=>f.facts.client==='Sample Bakery').map(f=>f.id).sort();
  });
  const ids=await all();
  assert.equal(ids.length,2);
  await book.locator('.mw-file').click();
  await book.getByRole('region',{name:'Workbook preview'}).waitFor({timeout:30000});
  assert.match(await book.locator('table').innerText(),/Line A.*80/s);
  assert.equal(await book.getByRole('button',{name:/Open dashboard/}).count(),1);
  assert.equal(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1),true);
  await book.getByRole('button',{name:/^Delete /}).click();
  await button('Cancel').click();
  assert.deepEqual(await all(),ids);
  await book.getByRole('button',{name:/^Delete /}).click();
  await book.getByText(/Refresh may stop/).waitFor();
  await button('Move to bin').click();
  await button('Workbook bin (1)').waitFor();
  assert.equal((await all()).length,1);
  assert.equal(await book.count(),0);
  await workspace('Data & analysis');
  await button('Workbook bin (1)').click();
  await book.getByRole('button',{name:/^Restore /}).click();
  await panel.getByText('The workbook bin is empty.').waitFor();
  assert.deepEqual(await all(),ids);
  await button('Back to data').click();
  await book.locator('.mw-file').click();
  await book.getByRole('region',{name:'Workbook preview'}).waitFor();
  await book.getByRole('button',{name:/Open dashboard/}).click();
  await review.getByText(/325 of 370/).waitFor();
  console.log('PASS open workbook, read rows, cancel delete, bin, reload, restore and reopen linked dashboard');
  await workspace('Line walks');
  await button('Start a walk').click();
  await page.locator('[data-voice-chat]:visible').click();
  await page.locator('.ai-box:visible').first().fill('Oven conveyor paused for seven minutes.');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText('Recorded for this walk.',{exact:false}).last().waitFor();
  const walk=await page.evaluate(async()=>{
    const {listAllStudies}=await import('/src/db.ts');
    return (await listAllStudies()).find(s=>s.facts.turns?.some(t=>t.text?.includes('Oven conveyor paused')));
  });
  assert.equal(walk.facts.client,'Sample Bakery');
  assert.equal(walk.facts.noteOrigin,'walk');
  await workspace('Line walks');
  await panel.locator('.mw-file').first().click();
  await page.getByText(/Oven conveyor paused/).first().waitFor();
  assert.equal(new URLSearchParams(page.url().split('?')[1]).get('c'),walk.id);
  await page.evaluate(async()=>(await import('/src/lib/activeClient.ts')).setActiveClient('Sample Produce'));
  await workspace('Line walks');
  await panel.getByText(/Start a walk to save/).waitFor();
  assert.equal(await panel.locator('.mw-file').count(),0);
  await button('Data & analysis').click();
  await panel.getByText('No matching work saved for this customer yet.').waitFor();
  assert.doesNotMatch(await panel.innerText(),/Packing plan|Stop events/);
  assert.deepEqual(t.errors,[]);
  console.log('PASS start in client, record, reopen, isolate after customer switch');
} catch(error){console.error((await page.locator('body').innerText()).slice(-950));throw error;}
finally{await t.browser.close();}
