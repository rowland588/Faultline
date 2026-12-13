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

  await page.evaluate(async()=>{
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {saveHtmlArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const db=await import('/src/db.ts');
    for(const [client,title] of [['Sample Bakery','Bakery pack review'],['Sample Produce','Produce pack review']]){
      const cid=crypto.randomUUID();
      await db.putStudy(newConversation({id:cid,name:title,client,at:Date.now()}));
      await saveHtmlArtifact(cid,{id:crypto.randomUUID(),title,version:1},'<h1>'+title+'</h1>');
    }
  });
  await page.goto('about:blank');
  await t.go('#/ai');
  const panel=page.locator('dialog.mw');
  await page.locator('.mw-open').click();
  await panel.getByRole('button',{name:'Data & analysis'}).click();
  await panel.locator('.mw-file').first().waitFor({timeout:15000});
  assert.match(await panel.innerText(),/Packing Plan/);
  assert.match(await panel.innerText(),/Bakery pack review/);
  assert.doesNotMatch(await panel.innerText(),/Produce pack review/);
  await panel.getByText('Site work',{exact:true}).click();
  assert.doesNotMatch(await panel.innerText(),/Produce pack review/);
  await panel.getByText('Data & analysis',{exact:true}).click();
  await panel.locator('.mw-file').filter({hasText:/Dashboard/}).first().click();
  await page.frameLocator('[data-artifact-preview]').locator('[data-operations-review]').getByText(/325 of 370 units/).waitFor({timeout:16000});
  await page.goto('about:blank');await t.go('#/ai');
  await page.locator('.mw-open').click();
  await panel.getByRole('button',{name:'Data & analysis'}).click();
  await panel.locator('.mw-file').filter({hasText:'Bakery pack review'}).first().click();
  await page.frameLocator('[data-artifact-preview]').getByText('Bakery pack review').waitFor({timeout:16000});
  console.log('PASS reopened dashboard and customer HTML, other customer excluded');
} catch(e){console.error((await page.locator('body').innerText()).slice(-850));throw e;}
finally{await t.browser.close();}
