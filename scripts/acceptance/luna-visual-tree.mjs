import {printCopy} from '../lib/workspacePrint.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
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
  await workspaceDoor(page);await click('Lever Trees');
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
  await panel.locator('.vt-tools button').filter({hasText:/^\d+%$/}).click();
  for(let n=0;n<3;n++)await click('Zoom out');
  await click('Branch from 1.1');await focused.fill('Weigh a sample');
  await click('Branch from 1.1.1');await focused.fill('Calibrate scales');
  await click('Add below 1.1.1.1');await focused.fill('Record calibration');
  await click('Toggle branch 1.1');assert.equal(await panel.locator('.vt-step').count(),2);
  await click('Toggle branch 1.1');assert.equal(await panel.locator('.vt-step').count(),5);
  for(let i=2;i<=5;i++){
    await click('+ Add condition');
    await panel.getByLabel('Condition '+i,{exact:true}).fill('Unselected objective '+i);
  }
  const scale=await panel.locator('.vt-tools button').filter({hasText:/^\d+%$/}).innerText();
  const longStep=panel.getByLabel('Step 1.1.1.1',{exact:true});
  await longStep.fill('Calibrate scales before every change of product and record the checks against the reference weight');
  const longCondition=panel.getByLabel('Condition 2',{exact:true});
  await longCondition.fill('Check measurements for each shift before the production meeting');
  await click('A3 preview');
  const fonts=await panel.locator('[data-purpose-sheet]').evaluate(svg=>{
    const texts=[...svg.querySelectorAll('text')];
    const size=prefix=>getComputedStyle(texts.find(t=>t.textContent.startsWith(prefix))).fontSize;
    return {steps:['1.1.1.1 ','1.2 '].map(size),conditions:['Variation','Check measurements'].map(size),
      overflow:texts.some(t=>t.getBBox().x+t.getBBox().width>svg.viewBox.baseVal.width+1||t.getBBox().y+t.getBBox().height>svg.viewBox.baseVal.height+1)};
  });
  console.log('Lever tree type',scale,fonts);
  assert.equal(scale,'64%');
  assert.equal(fonts.steps[0],fonts.steps[1]);
  assert.equal(fonts.conditions[0],fonts.conditions[1]);
  assert.equal(fonts.overflow,false);
  await printCopy(page,click,'Print A3',/reference weight.*Record calibration.*Compare shifts/,/Save tree|Back to editor/);
  await click('Visual tree');
  assert.equal(await panel.locator('.vt-tools button').filter({hasText:/^\d+%$/}).innerText(),scale);
  await longStep.fill('Calibrate scales');await longCondition.fill('Unselected objective 2');
  await click('A3 preview');await panel.locator('svg').getByText(/1\.1\.1\.2 +Record calibration/).waitFor();
  await panel.locator('svg').getByText(/Compare shifts/).waitFor();
  await printCopy(page,click,'Print A3',/Record calibration.*Compare shifts.*Unselected objective 5/,/Save tree|Back to editor/);
  await click('Visual tree');await click('Save tree');
  await panel.getByText('Open visual tree').waitFor();
  assert.equal(rows[0].plan.actions.length,0);
  assert.equal(rows[0].plan.conditions.length,5);
  assert.equal(rows[0].plan.steps.length,5);
  await page.reload();await page.setViewportSize({width:1360,height:880});
  await workspaceDoor(page);await click('Lever Trees');await click('Open visual tree');
  assert.equal(await panel.getByLabel('Step 1.2',{exact:true}).inputValue(),'Compare shifts');
  assert.equal(await panel.getByLabel('Step 1.1.1.2',{exact:true}).inputValue(),'Record calibration');
  assert.equal(rows.length,1);
  const replies=[
    {reply:'Check that each batch is weighed consistently.',edits:[]},
    {reply:'Add a second check?',edits:[{op:'add',at:'1.2',text:'Compare shift records'}]},
    {reply:'Create a private reminder?',privateTask:{at:'1.2',text:'Prepare the sample log'}}
  ];
  let context='';
  await page.route('**/functions/v1/assist',async r=>{
    context=r.request().postDataJSON().turns.at(-1).text;
    await r.fulfill({json:{ok:true,reply:JSON.stringify(replies.shift())}});
  });
  await page.evaluate(()=>{
    window.SpeechRecognition=class{
      start(){window.mockDictation=this;}
      stop(){this.onend?.();}
      abort(){this.onend?.();}
    };
  });
  const speak=async transcript=>{
    await click('Talk');
    await page.evaluate(words=>window.mockDictation.onresult({resultIndex:0,results:[{0:{transcript:words},isFinal:true,length:1}]}),transcript);
    await click('Stop & send');
  };
  await panel.getByLabel('Step 1.2',{exact:true}).click();
  await click('Ask Luna');
  await speak('What is missing from this branch');
  await panel.getByText(/Check that each batch/).waitFor({timeout:8000});
  assert.match(context,/"selected":"1.2"/);
  assert.match(context,/Record calibration/);
  assert.doesNotMatch(context,/actions":|history":\[\{|supports":|owner_id/);
  assert.equal(await panel.locator('.vt-step').count(),5);
  await panel.getByLabel('Ask about this tree').fill('Add the second check under this step');
  await click('Send');await panel.getByText('Apply changes',{exact:true}).waitFor({timeout:8000});
  assert.match(context,/each batch is weighed/);
  assert.equal(await panel.locator('.vt-step').count(),5);
  await speak('Apply changes');
  await panel.getByLabel('Step 1.2.1',{exact:true}).waitFor({timeout:8000});
  assert.equal(rows[0].plan.steps.length,5);
  await speak('Undo');
  assert.equal(await panel.locator('.vt-step').count(),5);
  await speak('Give me a private reminder to prepare the sample log');
  assert.equal(rows.length,1);
  await click('Save private follow-up');
  await panel.getByText('Saved in My work.').waitFor({timeout:8000});
  assert.equal(rows[1].plan.actions[0].what,'Prepare the sample log');
  assert.equal(rows[1].plan.supports,rows[0].id+'/'+rows[0].plan.steps[1].id);
  assert.equal(rows[0].plan.actions.length,0);
  await click('Hide Luna');
  await click('Back to editor');await click('Cancel');await click('My work');
  assert.equal(await panel.locator('.mw-row').count(),1);
  console.log('PASS mobile direct node editing, fold, undo, preview, save, desktop reopen and private separation');
  await click('Lever Trees');
  await click('Client review');
  await panel.getByLabel('Quality · Active').check();
  await panel.getByLabel(/Lever Tree · Reduce giveaway/).check();
  await panel.getByLabel(/Variation is measured/).check();
  await click('Preview selection');
  await printCopy(page,click,'Print selection',/Compare shifts/,/Unselected objective|Prepare the sample log/);
  const popup=page.waitForEvent('popup');
  await click('Approve and present');
  const view=await popup;
  await view.locator('svg').getByText(/Compare shifts/).waitFor();
  assert.doesNotMatch(await view.content(),/Unselected objective|Prepare the sample log/);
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
    await workspaceDoor(page);await click('Lever Trees');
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
  assert.equal(await panel.locator('.mw-row').count(),1);
  assert.equal(rows.length,2);
  assert.equal(rows[1].plan.actions[0].what,'Prepare the sample log');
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
  await panel.locator('.mw-row').filter({hasText:'Private check'}).waitFor();
  assert.equal(rows[2].plan.supports,business.id+'/'+business.plan.steps[0].id);
  assert.deepEqual(business.plan.steps,proposed);
  assert.deepEqual(business.plan.actions,[agreed]);
  await reopenPlan();
  await click('Preview for client');
  assert.doesNotMatch(await panel.innerText(),/Private check|Personal draft only|Prepare the sample log/);
  console.log('PASS approved agreement retained across reload, completion and reopening without copying the proposal into My work');

  await reopenPlan();
  const task=rows[1].plan.actions[0];
  const branch=business.plan.steps[1];
  const condition=business.plan.conditions[1];
  await page.setViewportSize({width:390,height:844});
  await click('Open visual tree');
  await click('Dependencies');
  const deps=panel.getByRole('region',{name:'Tree dependencies'});
  const attach=async(node,row,task)=>{
    await deps.getByLabel('Branch',{exact:true}).selectOption(node.id);
    await deps.getByLabel('Workstream',{exact:true}).selectOption(row.id);
    if(task)await deps.getByLabel('Depends on').selectOption(task.id);
    await deps.getByRole('button',{name:'Link work'}).click();
  };
  await attach(branch,rows[1],task);
  await deps.getByText('0 of 1 complete').waitFor();
  assert.ok(await deps.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().bottom<=innerHeight+1));
  await deps.getByLabel('Workstream',{exact:true}).selectOption(rows[1].id);
  await deps.getByLabel('Depends on').selectOption(task.id);
  assert.ok(await deps.getByRole('button',{name:'Already linked'}).isDisabled());
  await attach(condition,rows[2]);
  await click('Close dependencies');
  await click('Save tree');
  const details=panel.locator('.dep-attached');
  await details.locator('summary').filter({hasText:'0 of 2 complete'}).waitFor();
  assert.equal(rows.length,3);
  assert.equal(business.plan.dependencies.length,2);
  assert.deepEqual(business.plan.steps,proposed);
  assert.deepEqual(business.plan.actions,[agreed]);
  assert.doesNotMatch(JSON.stringify(business.plan.dependencies),/Private check|Prepare the sample log|Personal draft/);
  await click('My work');
  const sourceTask=panel.locator('.mw-work-actions').getByRole('checkbox',{name:/Prepare the sample log/});
  await sourceTask.click();
  await panel.getByText('Action completed.',{exact:true}).waitFor();
  assert.equal(await sourceTask.isChecked(),true);
  await page.setViewportSize({width:1360,height:880});
  await reopenPlan();
  await details.locator('summary').filter({hasText:'1 of 2 complete'}).click();
  assert.match(await details.innerText(),/Prepare the sample log/);
  assert.equal(rows[1].plan.actions[0].id,task.id);
  await click('Preview for client');
  await click('Preview selection');
  assert.doesNotMatch(await panel.innerText(),/Private check|Personal draft only|Prepare the sample log/);
  await click('Back');
  await panel.getByRole('checkbox',{name:/Show dependency.*Prepare the sample log/}).check();
  await click('Preview selection');
  await printCopy(page,click,'Print selection',/Prepare the sample log.*Complete/,/Private check|Personal draft only/);
  const shown=page.waitForEvent('popup');
  await click('Approve and present');
  const meeting=await shown;
  await meeting.getByText(/Prepare the sample log.*Complete/).waitFor();
  assert.doesNotMatch(await meeting.content(),/Personal draft only|Private check/);
  await meeting.close();
  await reopenPlan();await click('Open visual tree');
  await click('Dependencies for step 1.2');
  await click('Unlink Prepare the sample log');
  await click('Undo');
  await deps.getByText('1 of 1 complete').waitFor();
  await click('Unlink Prepare the sample log');
  await click('Save tree');
  await details.locator('summary').filter({hasText:'0 of 1 complete'}).waitFor();
  assert.equal(business.plan.dependencies.length,1);
  assert.equal(rows[1].plan.actions[0].done,true);
  console.log('PASS optional branch dependencies, live work status, explicit selection, print, undo and unlink');
} catch(e){console.error((await page.locator('dialog.mw').innerText().catch(()=> 'no workspace')).slice(-850));throw e;}
finally{await t.browser.close();}
