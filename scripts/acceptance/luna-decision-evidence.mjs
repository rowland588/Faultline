import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {operationsReviewFiles} from '../workbook/operations-review-fixture.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
try {
  await t.seed();
  await page.evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
  });
  const read=()=>page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    return [(await db.getStudy('wrapper-walk')).facts,(await db.listAllPaceTodos()).filter(a=>a.what==='Inspect the seal alignment')];
  });
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {addLineToFactory}=await import('/src/lib/lines.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    for(const client of ['Sample Bakery','Sample Produce']){
      setActiveClient(client);
      const w=await addLineToFactory('Line B');
      await db.updateWorkspace({...w,clientName:client});
      const other=client==='Sample Produce';
      const midnight=new Date();midnight.setHours(0,0,0,0);
      const at=Math.max(+midnight,Date.now()-60000)+(other?2:0);
      const walk=newConversation({id:other?'foreign-walk':'wrapper-walk',at,name:'Line B',client,startedWalk:true,thread:{id:'trial',title:'Seal trial',scope:{lineId:w.id}}});
      walk.facts.turns=[{id:'obs',kind:'said',at,text:other?'PRIVATE-FOREIGN-STOP':'Wrapper stopped for 18 minutes at the seal.'},{id:'cor',kind:'typed',at:at+1,text:'Correction, 12 minutes not 18.'}];
      await db.putStudy(walk);
      const {assignAction}=await import('/src/capabilities/assignAction.ts');
      const result=await assignAction.run({conversationId:walk.id,now:at+5},
        {what:other?'PRIVATE-FOREIGN-TRIAL':'Inspect the seal alignment',owner:'Kim',lineId:w.id});
      if(!result.ok)throw Error(result.why);
      await db.patchPaceTodo(result.data.actionId,{state:'done'});
    }
    setActiveClient('Sample Bakery');
  });
  const original=await read();
  assert.equal(original[1].length,1);
  assert.equal(original[1][0].sources[0].id,'wrapper-walk');
  const asks=[];
  await page.route('**/functions/v1/assist',r=>{asks.push(r.request().postDataJSON());return r.fulfill({json:{ok:true,reply:'Evidence received '+asks.length+'.'}});});
  await page.route('**/rest/v1/consultant_workstreams*',r=>r.fulfill({json:[]}));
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
  const prepare=page.getByRole('button',{name:'Prepare meeting',exact:true});
  const panel=page.locator('dialog.consult-room');
  await prepare.tap();
  await panel.getByText(/Line A had the largest shortfall.*Line B had the most/).waitFor();
  await panel.locator('textarea').fill('PRIVATE-ROWLAND-947');
  await panel.getByText('Preview client figures').tap();
  assert.equal(await panel.locator('textarea').count(),0);
  const editions=()=>page.evaluate(async()=>{
    const {standingArtifacts}=await import('/src/colleague/htmlArtifacts.ts');
    return (await standingArtifacts()).filter(a=>a.approvedReview);
  });
  assert.equal((await editions()).length,0);
  const saveCopy=async()=>{
    await panel.getByText('Approve and save copy',{exact:true}).tap();
    await panel.getByText(/Approved copy saved in Artifacts/).waitFor({timeout:10000});
    assert.equal(await panel.getByText('Approve and save copy',{exact:true}).count(),0);
  };
  await saveCopy();
  const [first]=await editions();
  assert.equal(first.client,'Sample Bakery');
  assert.match(first.html,/325 of 370/);
  assert.doesNotMatch(JSON.stringify(first),/PRIVATE-ROWLAND|Packing plan.xlsx|Stop events.xlsx|product mix|Line A|<script/i);
  await panel.getByText('Close',{exact:true}).last().tap();
  const id=await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview');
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

  await page.getByRole('button',{name:'Back to the conversation'}).tap();
  const ask=async words=>{
    const box=page.getByRole('textbox',{name:'Ask Luna',exact:true});
    await box.fill(words);
    const n=asks.length;
    await page.getByRole('button',{name:'Send',exact:true}).tap();
    await page.getByText('Evidence received '+(n+1)+'.',{exact:false}).last().waitFor({timeout:20000});
    assert.equal(asks.length,n+1);
    assert.doesNotMatch(JSON.stringify(asks[n]),/PRIVATE-FOREIGN|PRIVATE-ROWLAND/);
    return asks[n].focus;
  };
  const focus=await ask('How has the shortfall moved since the approved review? Given our last walk and the action, can we tell management it worked?');
  assert.ok(focus.length<=12000);
  for(const word of ['325 of 370','340 of 370','Inspect the seal alignment','12 minutes at the seal','higher by 15 units','No linked comparison','45 units below','30 units below'])assert.ok(focus.includes(word),'Missing '+word);
  const again=await ask('Against the figures we showed the team, what is different now?');
  assert.match(again,/higher by 15 units/);
  assert.doesNotMatch(again,/Inspect the seal alignment/);
  const mixed=await ask('What did we see on our last walk and how does that fit with the original review?');
  assert.match(mixed,/higher by 15 units/);
  assert.match(mixed,/Inspect the seal alignment/);
  const missing=await ask('Did the action match what we saw on yesterday’s walk?');
  assert.match(missing,/No single matching walk/);
  assert.doesNotMatch(missing,/Inspect the seal alignment/);
  assert.deepEqual(await read(),original);
  assert.deepEqual((await editions()).find(a=>a.id===first.id),first);
  // Start from the normal home screen after the review has been closed.
  await page.evaluate(()=>{location.hash='/ai';});
  await page.reload();
  const home=page.locator('[data-associate-home]');
  await home.locator('.associate-date').getByText('Sample Bakery').waitFor();
  const count=asks.length;
  await page.locator('textarea[placeholder^="Ask Luna"]:visible').first().fill('Morning Luna, where are we?');
  await page.locator('button.ai-send:visible').first().click();
  const day=page.getByRole('dialog',{name:'My daily briefing'});
  const brief=day.getByRole('region',{name:'Saved production review'});
  await brief.getByText('340 of 370 units produced (91.89% of plan).',{exact:true}).waitFor();
  const visible=await brief.innerText();
  for(const term of ['higher by 15 units','Line B had the largest shortfall (20)','35 recorded stop minutes','12 minutes at the seal','Inspect the seal alignment','Impact still needs'])assert.ok(visible.includes(term),'Briefing missing '+term);
  assert.doesNotMatch(await day.innerText(),/PRIVATE-FOREIGN|PRIVATE-ROWLAND|18 minutes/);
  assert.equal(asks.length,count);
  await brief.locator('summary').click();
  await brief.getByText(/45 units below plan.*30 units below plan/).waitFor();
  assert.ok(await t.wide()<=0);
  await day.getByText('Discuss my day with Luna').click();
  assert.ok(await day.getByText('Back to Luna',{exact:true}).evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return rect.top>=0&&rect.bottom<=innerHeight&&document.elementFromPoint(rect.x+10,rect.y+10)===el;
  }));
  await day.getByLabel('Ask about my day').fill('What changed?');
  await day.getByRole('button',{name:'Send',exact:true}).click();
  await day.locator('.mw-discuss').getByText(/higher by 15 units/).waitFor();
  assert.equal(asks.length,count);
  await day.getByLabel('Ask about my day').fill('Has the team proved that the adjustment worked?');
  await day.getByRole('button',{name:'Send',exact:true}).click();
  await day.getByText('Evidence received '+(count+1)+'.',{exact:false}).last().waitFor();
  const context=asks[count].turns.map(t=>t.text).join('');
  for(const term of ['325 of 370','340 of 370','12 minutes at the seal','No linked comparison','Inspect the seal alignment'])assert.ok(context.includes(term),'Discussion missing '+term);
  assert.doesNotMatch(context,/PRIVATE-FOREIGN|PRIVATE-ROWLAND|wrapper-walk|<script|18 minutes/);
  assert.deepEqual(await read(),original);
  assert.deepEqual((await editions()).find(a=>a.id===first.id),first);
  // An edit on another screen invalidates the open briefing before dispatch.
  await page.evaluate(async id=>{
    const db=await import('/src/db.ts');
    await db.patchPaceTodo(id,{what:'Recheck alignment after the changeover'});
  },original[1][0].id);
  await day.getByLabel('Ask about my day').fill('Does the action still support that conclusion?');
  await day.getByRole('button',{name:'Send',exact:true}).click();
  await day.getByText(/evidence changed or is unavailable/).waitFor();
  assert.equal(asks.length,count+1);
  assert.match(await day.getByLabel('Ask about my day').inputValue(),/still support/);
  await brief.getByRole('button',{name:'Open dashboard'}).click();
  await review.getByText('340 of 370 units produced (91.89% of plan).',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview'),id);
  console.log('PASS home briefing, verified follow-up context, isolation and dashboard return');
  console.log('PASS approved figures, corrected Excel, previous walk, action and original records');
} catch(e){console.error((await page.locator('body').innerText()).slice(-500));throw e;}
finally{await t.browser.close();}
