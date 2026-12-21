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
  await click('Edit tree');
  await panel.getByLabel('Tree name').fill('Quality');
  const purpose=panel.getByLabel('Purpose',{exact:true});
  await purpose.fill('Reduce giveaway');await purpose.press('Enter');
  const focused=page.locator('textarea:focus');
  await focused.fill('Variation is measured');await focused.press('Enter');
  await focused.fill('Check a batch');await focused.press('Enter');
  await focused.fill('Compare shifts');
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
  let requests=0;
  await page.route('**/functions/v1/assist',async r=>{
    requests++;
    assert.ok(r.request().postDataJSON().spoken);
    await new Promise(resolve=>setTimeout(resolve,1800));
    await r.fulfill({json:{ok:true,reply:'Late reply'}}).catch(()=>{});
  });
  await panel.locator('.vt-options>summary').click();await click('Ask Luna');
  await speak('Record a decision to repeat the night sample');
  await panel.locator('.luna-memory summary').click();
  await panel.getByLabel('Keep last 8 messages on save').check();
  await panel.getByLabel('Entry type').selectOption('Evidence');
  for(const v of ['5','4']){
    await panel.getByLabel('Memory entry').fill('Sample '+v);
    await panel.getByLabel('Record a reading').check();
    await panel.getByLabel('Measure',{exact:true}).fill('Giveaway');
    await panel.getByLabel('Unit',{exact:true}).fill('%');
    await panel.getByLabel('Value',{exact:true}).fill(v);
    await panel.getByLabel('Better direction').selectOption('Lower');
    await click('Add to draft');
  }
  await panel.getByText(/-1 percentage points/).waitFor();
  assert.ok(await t.wide()<=0);
  assert.equal(requests,0);
  const sent=page.waitForRequest('**/functions/v1/assist');
  await speak('How should we test that?');
  await sent;
  await click('Interrupt');
  await page.evaluate(()=>window.mockDictation.onresult({resultIndex:0,results:[{0:{transcript:'What did we decide?'},isFinal:true,length:1}]}));
  await click('Stop & send');
  await panel.locator('.vt-log').getByText(/Luna .*repeat the night sample/).waitFor();
  await page.waitForTimeout(2000);
  assert.doesNotMatch(await panel.innerText(),/Late reply/);
  await click('Save tree');await panel.getByText('Edit tree').waitFor();
  assert.equal(rows[0].plan.pins.length,3);
  assert.equal(rows[0].plan.actions.length,0);
  await page.reload();await page.setViewportSize({width:1360,height:880});
  await workspaceDoor(page);await click('Lever Trees');await click('Edit tree');
  await panel.getByLabel('Step 1.2',{exact:true}).click();
  await panel.locator('.vt-options>summary').click();await click('Ask Luna');
  await panel.getByText(/Decision added to the draft/).waitFor();
  const ask=async words=>{
    await panel.getByLabel('Ask about this tree').fill(words);await click('Send');
  };
  await ask('What did we decide?');
  await panel.locator('.vt-log').getByText(/Luna .*repeat the night sample/).nth(1).waitFor();
  await ask('What changed?');
  await panel.locator('.vt-log').getByText(/towards goal/).waitFor();
  await panel.getByLabel('Step 1.1',{exact:true}).click();
  await ask('What did we decide?');
  await panel.getByText(/No matching entries/).waitFor();
  assert.equal(requests,1);
  await panel.locator('.vt-options>summary').click();await click('A3 preview');
  assert.doesNotMatch(await panel.innerText(),/night sample|towards goal/);
  console.log('PASS private branch memory, comparison, restore, local recall and preview');
}finally{await t.browser.close();}
