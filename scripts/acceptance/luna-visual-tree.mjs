import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openApp} from '../lib/tocBrowser.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
const rows=[];
try {
  await t.seed();
  await page.evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
  });
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),method=req.method(),query=new URL(req.url()).searchParams;
    const equal=(key,value)=>query.get(key)==='eq.'+value;
    if(method==='OPTIONS')return r.fulfill({status:204});
    let data=rows.filter(s=>equal('customer',s.customer)&&equal('owner_id',s.owner_id));
    if(method==='POST'){
      const item={id:randomUUID(),revision:1,...req.postDataJSON()};rows.push(item);data=[item];
    }else if(method==='PATCH'){
      data=data.filter(s=>equal('revision',s.revision)&&equal('id',s.id));
      for(const s of data)Object.assign(s,req.postDataJSON());
    }
    await r.fulfill({json:method==='GET'?data:data[0]??null});
  });

  await t.go('#/ai');
  const panel=page.locator('dialog.mw');
  const click=name=>panel.getByRole('button',{name,exact:true}).click({timeout:10000});
  await page.locator('.mw-open').click();
  await click('+ New Lever Tree');
  await click('Open visual tree');
  await panel.getByLabel('Tree name').fill('Quality');
  const purpose=panel.getByLabel('Purpose',{exact:true});
  await purpose.fill('Reduce giveaway');await purpose.press('Enter');
  const focused=page.locator('textarea:focus');
  await focused.fill('Variation is measured');await focused.press('Enter');
  await focused.fill('Check a batch');await focused.press('Enter');
  await focused.fill('Compare shifts');
  assert.equal(await panel.locator('.vt-step').count(),2);
  assert.ok(await t.wide()<=0);
  await click('Fold all');assert.equal(await panel.locator('.vt-step').count(),0);
  await click('Expand all');await click('Fit tree');
  await click('Remove step 1.2');assert.equal(await panel.locator('.vt-step').count(),1);
  await click('Undo');assert.equal(await panel.locator('.vt-step').count(),2);
  await click('Branch from 1.1');await focused.fill('Weigh a sample');
  await click('Branch from 1.1.1');await focused.fill('Calibrate scales');
  await click('Add below 1.1.1.1');await focused.fill('Record calibration');
  await click('Toggle branch 1.1');assert.equal(await panel.locator('.vt-step').count(),2);
  await click('Toggle branch 1.1');assert.equal(await panel.locator('.vt-step').count(),5);
  for(let i=2;i<=5;i++){
    await click('+ Add condition');
    await panel.getByLabel('Condition '+i,{exact:true}).fill('Unselected objective '+i);
  }
  await click('A3 preview');await panel.locator('svg').getByText(/1\.1\.1\.2 +Record calibration/).waitFor();
  await panel.locator('svg').getByText(/Compare shifts/).waitFor();
  await click('Visual tree');await click('Save tree');
  await panel.getByText('Open visual tree').waitFor();
  assert.equal(rows[0].plan.actions.length,0);
  assert.equal(rows[0].plan.conditions.length,5);
  assert.equal(rows[0].plan.steps.length,5);
  await page.reload();await page.setViewportSize({width:1360,height:880});
  await page.locator('.mw-open').click();await click('Open visual tree');
  assert.equal(await panel.getByLabel('Step 1.2',{exact:true}).inputValue(),'Compare shifts');
  assert.equal(await panel.getByLabel('Step 1.1.1.2',{exact:true}).inputValue(),'Record calibration');
  await click('Back to editor');await click('Cancel');await click('My work');
  assert.equal(await panel.locator('.mw-row').count(),0);
  console.log('PASS mobile direct node editing, fold, undo, preview, save, desktop reopen and private separation');
  await click('Lever Trees');
  await click('Client review');
  await panel.getByLabel('Quality · Active').check();
  await panel.getByLabel(/Lever Tree · Reduce giveaway/).check();
  await panel.getByLabel(/Variation is measured/).check();
  await click('Preview selection');
  const popup=page.waitForEvent('popup');
  await click('Approve and present');
  const view=await popup;
  await view.locator('svg').getByText(/Compare shifts/).waitFor();
  assert.doesNotMatch(await view.content(),/Unselected objective/);
  await view.getByText('Record an agreement').click();
  await view.getByLabel('Agreed action or update').fill('Repeat check at handover');
  await view.getByLabel(/Owner/).fill('Sam');
  await view.locator('select').selectOption({index:1});
  await view.getByText('Save and show').click();
  await view.getByText(/Repeat check at handover · Sam/).waitFor();
  await view.getByText('End review').click();
  await view.close();
  const [business]=rows;
  assert.equal(business.plan.actions.length,1);
  assert.equal(business.plan.actions[0].condition,business.plan.conditions[0].id);
  const proposed=structuredClone(business.plan.steps);
  const agreed=structuredClone(business.plan.actions[0]);
  const reopenPlan=async()=>{
    await page.reload();
    await page.locator('.mw-open').click();
    await panel.locator('summary').filter({hasText:'Meeting actions'}).click();
  };
  await reopenPlan();
  const done=panel.getByRole('checkbox',{name:/Repeat check at handover/});
  await done.click({timeout:6000});
  await panel.getByText('Action completed.',{exact:true}).waitFor({timeout:5000});
  assert.deepEqual(business.plan.actions,[{...agreed,done:true}]);
  assert.deepEqual(business.plan.steps,proposed);
  await reopenPlan();
  assert.equal(await done.isChecked(),true);
  await done.click();
  await panel.getByText('Action reopened.',{exact:true}).waitFor({timeout:5000});
  assert.deepEqual(business.plan.actions,[agreed]);
  assert.deepEqual(business.plan.steps,proposed);
  await click('My work');
  assert.equal(await panel.locator('.mw-row').count(),0);
  await click('Lever Trees');
  business.revision++;
  if(!await done.isVisible())await panel.locator('summary').filter({hasText:'Meeting actions'}).click();
  await done.click();
  await panel.getByRole('alert').filter({hasText:/changed elsewhere/}).waitFor({timeout:6000});
  assert.equal(await done.isChecked(),false);
  await click('Reload workspace');
  await panel.getByText('Open visual tree').waitFor();
  await click('My work');
  await click('+ New workstream');
  await panel.getByLabel('Workstream name').fill('Private check');
  await panel.getByLabel('Private notes').fill('Personal draft only');
  await panel.getByLabel(/Business step this work supports/).selectOption({index:1});
  await click('Save workstream');
  await panel.locator('.mw-row').first().waitFor();
  assert.equal(rows[1].plan.supports,business.id+'/'+business.plan.steps[0].id);
  assert.deepEqual(business.plan.steps,proposed);
  assert.deepEqual(business.plan.actions,[agreed]);
  await reopenPlan();
  await click('Preview for client');
  assert.doesNotMatch(await panel.innerText(),/Private check|Personal draft only/);
  console.log('PASS approved agreement retained across reload, completion and reopening without copying the proposal into My work');
} catch(e){console.error((await page.locator('body').innerText()).slice(-850));throw e;}
finally{await t.browser.close();}
