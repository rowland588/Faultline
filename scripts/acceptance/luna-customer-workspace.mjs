import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {operationsReviewFiles} from '../workbook/operations-review-fixture.mjs';
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;

try {
  await t.seed();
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

  const retained=await page.evaluate(async()=>{
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {saveHtmlArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const db=await import('/src/db.ts');
    const {addLineToFactory}=await import('/src/lib/lines.ts');
    const bakery=await addLineToFactory('Oven A',undefined,undefined,{clientName:'Sample Bakery'});
    const produce=await addLineToFactory('Packing A',undefined,undefined,{clientName:'Sample Produce'});
    const records=[];
    for(const [client,title,lineId] of [
      ['Sample Bakery','Bakery pack review',bakery.id],['Sample Produce','Produce pack review',produce.id],
      ['Sample Bakery','Conflicting review',produce.id],['','Unassigned review',undefined],
    ]){
      const cid=crypto.randomUUID();
      records.push([cid,title]);
      await db.putStudy(newConversation({id:cid,name:title,client,at:Date.now(),thread:{id:crypto.randomUUID(),title,scope:{lineId}}}));
      await saveHtmlArtifact(cid,{id:crypto.randomUUID(),title,version:1},'<h1>'+title+'</h1>');
    }
    return records;
  });
  await page.goto('about:blank');
  await t.go('#/ai');
  const panel=page.locator('dialog.mw');
  await workspaceDoor(page);
  await panel.getByRole('button',{name:'Data & analysis'}).click();
  await panel.locator('.mw-file').first().waitFor({timeout:15000});
  assert.match(await panel.innerText(),/Packing Plan/);
  assert.match(await panel.innerText(),/Bakery pack review/);
  assert.doesNotMatch(await panel.innerText(),/Produce pack review|Conflicting review|Unassigned review/);
  await panel.getByText('Projects & tools',{exact:true}).click();
  await panel.getByRole('button',{name:'Open toolkit'}).waitFor();
  assert.equal(await panel.getByRole('button',{name:'Start a walk'}).count(),0);
  await panel.getByText('Conversations',{exact:true}).click();
  await panel.getByText('Bakery pack review',{exact:true}).waitFor();
  assert.doesNotMatch(await panel.innerText(),/Produce pack review|Conflicting review|Unassigned review/);
  await panel.getByText('Data & analysis',{exact:true}).click();
  await panel.locator('.mw-file').filter({hasText:/Dashboard/}).first().click();
  await page.frameLocator('[data-artifact-preview]').locator('[data-operations-review]').getByText(/325 of 370 units/).waitFor({timeout:16000});
  await page.goto('about:blank');await t.go('#/ai');
  await workspaceDoor(page);
  await panel.getByRole('button',{name:'Data & analysis'}).click();
  await panel.locator('.mw-file').filter({hasText:'Bakery pack review'}).first().click();
  await page.frameLocator('[data-artifact-preview]').getByText('Bakery pack review').waitFor({timeout:16000});
  const stored=await page.evaluate(async entries=>{
    const db=await import('/src/db.ts');
    const all=await db.listAllStudies();
    return entries.map(([id])=>all.find(s=>s.id===id)?.name);
  },retained);
  assert.deepEqual(stored,retained.map(([,title])=>title));
  // Same line name at two customers. A newer personal walk and a contradictory
  // old line assignment cannot take over either customer's Resume button.
  const walks=await page.evaluate(async()=>{
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {putStudy}=await import('/src/db.ts');
    const {addLineToFactory}=await import('/src/lib/lines.ts');
    const line=await addLineToFactory('Test conveyor',undefined,undefined,{clientName:'Sample Produce'});
    const ids=[];
    for(const [client,label,lineId] of [
      ['Sample Bakery','Bread',undefined],['Sample Produce','Onion',undefined],
      ['Sample Bakery','Conflict',line.id],['','Unassigned',undefined]
    ]){
      const id=crypto.randomUUID(),at=Date.now()+ids.length;
      const s=newConversation({id,client,at,name:label,startedWalk:true,thread:{id:crypto.randomUUID(),title:label,scope:{lineId}}});
      s.facts.turns=[{id:crypto.randomUUID(),at,kind:'typed',text:label+' check on Line 2'}];
      await putStudy(s);
      ids.push(id);
    }
    return ids;
  });
  for(const [i,client] of ['Sample Bakery','Sample Produce'].entries()){
    await page.evaluate(async name=>(await import('/src/lib/activeClient.ts')).setActiveClient(name),client);
    await page.goto('about:blank');await t.go('#/ai/walks');
    await page.locator('[data-walk-note="'+walks[i]+'"]').waitFor();
    assert.deepEqual(await page.locator('[data-walk-note]').evaluateAll(rows=>rows.map(row=>row.dataset.walkNote)),[walks[i]]);
  }
  await page.evaluate(async()=>(await import('/src/lib/activeClient.ts')).setActiveClient(''));
  await page.goto('about:blank');await t.go('#/ai/walks');
  await page.locator('[data-walk-note="'+walks[3]+'"]').getByText(/Unassigned · /).waitFor();
  assert.equal(await page.locator('[data-walk-note]').count(),4);
  console.log('PASS opposite customer, conflicting and personal walks excluded from named view, originals retained');
  console.log('PASS reopened dashboard and customer HTML, other customer excluded');
} catch(e){console.error((await page.locator('body').innerText()).slice(-850));throw e;}
finally{await t.browser.close();}
