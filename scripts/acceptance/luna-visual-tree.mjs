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
  await click('A3 preview');await panel.locator('svg').getByText(/1\.1\.1\.2 +Record calibration/).waitFor();
  await panel.locator('svg').getByText(/Compare shifts/).waitFor();
  await click('Visual tree');await click('Save tree');
  await panel.getByText('Open visual tree').waitFor();
  assert.equal(rows[0].plan.actions.length,0);
  assert.equal(rows[0].plan.steps.length,5);
  await page.reload();await page.setViewportSize({width:1360,height:880});
  await page.locator('.mw-open').click();await click('Open visual tree');
  assert.equal(await panel.getByLabel('Step 1.2',{exact:true}).inputValue(),'Compare shifts');
  assert.equal(await panel.getByLabel('Step 1.1.1.2',{exact:true}).inputValue(),'Record calibration');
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
  await click('Save private follow-up');
  await panel.getByText('Saved in My work.').waitFor({timeout:8000});
  assert.equal(rows[1].plan.actions[0].what,'Prepare the sample log');
  assert.equal(rows[1].plan.supports,rows[0].id+'/'+rows[0].plan.steps[1].id);
  assert.equal(rows[0].plan.actions.length,0);
  await click('Hide Luna');
  await click('Back to editor');await click('Cancel');await click('My work');
  assert.equal(await panel.locator('.mw-row').count(),1);
  console.log('PASS mobile direct node editing, fold, undo, preview, save, desktop reopen and private separation');
} catch(e){console.error((await page.locator('body').innerText()).slice(-850));throw e;}
finally{await t.browser.close();}
