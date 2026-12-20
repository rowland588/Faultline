import {openPlanning,workspaceDoor} from '../lib/workspaceDoor.mjs';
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
  let prompt='';
  await page.route('**/functions/v1/assist',async r=>{
    prompt=r.request().postData()||'';
    return r.fulfill({json:{ok:true,reply:JSON.stringify([{condition:'Variation is measured by batch',steps:['Weigh ten pieces per batch']}])}});
  });
  await t.go('#/ai');
  const panel=page.getByRole('dialog',{name:'Client workspace',exact:true});
  const click=async name=>{
    const button=panel.getByRole('button',{name,exact:true});
    if(['Client review','Client pack','Strategy map','Open briefing →','Create with Luna','Preview for client','Delete Lever Tree'].includes(name)&&!await button.first().isVisible()){
      const group=['Preview for client','Delete Lever Tree'].includes(name)?'.mw-tree-heading':'.mw-launch';
      const more=panel.locator(group+' details.mw-options:not([open]) summary').first();
      if(await more.isVisible())await more.click();
    }
    await button.click({timeout:15000});
  };
  const open=async()=>{await page.locator('.associate-date').getByText('Sample Bakery').waitFor();await workspaceDoor(page);await panel.getByText('Sample Bakery',{exact:true}).waitFor({timeout:12000});};
  const say=async words=>{
    await page.locator('textarea[placeholder^="Ask Luna"]:visible').first().fill(words,{timeout:8000});
    await page.locator('button.ai-send:visible').first().click();
  };
  await open();
  await panel.getByRole('heading',{name:'My work',exact:true}).waitFor();
  assert.equal(await panel.locator('.mw-home [data-area=work]').getAttribute('aria-pressed'),'true');
  for(const section of ['My work','Lever Trees','Data & analysis','Line walks','Conversations','Projects & tools','Documents','Artifacts','Evidence']){
    await click(section);
    if(section==='Evidence')await click('Presentations');
    await click('Close');
    await panel.locator('.mw-home').waitFor();
    assert.equal(await panel.locator('.mw-home button').count(),9);
    assert.equal(await panel.locator('.mw-home button:focus').getAttribute('aria-label'),section);
    assert.equal(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth+1),true);
    assert.equal(rows.length,0);
  }
  console.log('PASS all nine sections return to the same private customer workspace');
  await click('My work');await openPlanning(panel,{initial:true});await click('+ New workstream');
  await panel.getByLabel('Workstream name').fill('Dough weights');
  await panel.getByLabel('My next step').fill('Compare batches');
  await panel.getByLabel('Review date').fill('2020-01-02');
  await panel.getByLabel('Private notes').fill('PRIVATE-2026');
  await click('+ Add action');
  await panel.getByLabel('Action',{exact:true}).fill('Review sample');
  await panel.getByLabel('Owner').fill('Me');
  await panel.getByLabel('Due date').fill('2020-01-01');
  await click('Lever Tree');
  await panel.getByLabel('Where we are now').fill('Weights vary between runs');
  await panel.getByLabel('What we want to achieve').fill('Consistent dough weights');
  await click('Draft with Luna');
  await click('Add this branch');
  assert.ok(prompt.includes('Weights vary between runs') && !prompt.includes('PRIVATE-2026'));
  assert.equal(rows.length,0);
  await click('+ Add condition');
  await panel.getByLabel('Condition 2').fill('The process follows an agreed standard');
  await panel.locator('.mw-branches section').last().getByText('+ Add step').click();
  await panel.getByLabel('Step 1').last().fill('Confirm the signed standard');
  await click('My actions');
  assert.equal(await panel.getByLabel('Action',{exact:true}).count(),1);
  await click('Save workstream');
  await panel.getByText('Overdue').waitFor({timeout:12000});
  const focus=panel.getByRole('region',{name:'Private priorities'});
  await focus.getByRole('heading',{name:'Review sample'}).waitFor();
  assert.match(await focus.innerText(),/Past due/);
  assert.match(await focus.innerText(),/1 action \+ 1 review due/i);
  assert.equal(rows[0].plan.steps.length,2);
  assert.equal(rows[0].plan.actions.length,1);
  const inline=panel.locator('.mw-work-actions').getByRole('checkbox',{name:/Review sample/});
  await inline.click();
  await panel.locator('.mw-work-actions input[type=checkbox]:checked').waitFor();
  assert.equal(rows[0].plan.actions[0].done,true);
  await focus.getByRole('heading',{name:'Compare batches'}).waitFor();
  await inline.click();
  await panel.locator('.mw-work-actions input[type=checkbox]:not(:checked)').waitFor();
  assert.equal(rows[0].plan.actions[0].done,false);
  assert.equal(rows[0].customer,'sample bakery');
  assert.equal(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth),true);
  await click('Close');
  await panel.getByRole('button',{name:'Exit workspace'}).waitFor();
  assert.equal(await panel.locator('.mw-home button').count(),9);
  assert.equal(await panel.locator('button:focus').getAttribute('data-area'),'work');
  await click('Conversations');await click('New chat');
  await say('Luna, update the Dough weights tracker to Engineering visited today');
  await page.getByText('Saved in My Work.',{exact:true}).first().waitFor({timeout:10000});
  assert.equal(rows[0].plan.history[0].text,'Engineering visited today');
  await say('On the Dough weights tracker, ask Sam to check batch records');
  await page.getByText(/Action recorded in My Work/).first().waitFor({timeout:10000});
  assert.equal(rows[0].plan.actions[1].who,'Sam');
  await page.reload();await page.setViewportSize({width:1360,height:900});await open();
  await click('Lever Trees');await click('Client review');await panel.getByLabel('Dough weights · Active').check();
  await panel.getByLabel(/Lever Tree · Consistent/).check();
  await panel.getByLabel(/Variation is measured by batch/).check();

  await panel.getByLabel(/check batch records/).check();await click('Preview selection');
  const popup=page.waitForEvent('popup');await click('Approve and present');const view=await popup;
  await view.getByText(/check batch records/).waitFor();
  await view.locator('svg').getByText(/Weigh ten pieces/).waitFor();
  assert.doesNotMatch(await view.content(),/Weights vary between runs|Confirm the signed standard|agreed standard/);
  assert.equal(await view.evaluate(()=>window.opener===null),true);
  assert.doesNotMatch(await view.content(),/PRIVATE-2026|Engineering visited|Compare batches|Review sample/);
  await view.evaluate(()=>{
    window.SpeechRecognition=class{
      start(){window.mockDictation=this;}
      stop(){this.onend?.();}
      abort(){this.onend?.();}
    };
  });
  await view.getByText('Record an agreement').click();
  await view.getByText('Dictate',{exact:true}).click();
  await view.evaluate(()=>window.mockDictation.onresult({resultIndex:0,results:[{0:{transcript:'Bring the batch log'},isFinal:true,length:1}]}));
  await view.getByText('Stop dictation').click();
  await view.getByLabel(/Owner/).fill('Sam');
  await view.locator('select').selectOption({index:1});
  assert.equal(rows[0].plan.actions.length,2);
  await view.getByText('Save and show').click();
  await view.getByText(/Bring the batch log[.]? · Sam/).waitFor({timeout:8000});
  assert.equal(rows[0].plan.actions[2].condition,rows[0].plan.conditions[0].id);
  assert.match(rows[0].plan.actions[2].what,/^Bring the batch log[.]?$/);
  await view.getByText('Record an agreement').click();
  await view.getByLabel('Agreed action or update').fill('Samples received');
  await view.getByText('Save and show').click();
  await view.getByText(/Samples received · Update/).waitFor({timeout:8000});
  assert.equal(rows[0].plan.history[0].text,'Meeting update — Samples received');
  assert.doesNotMatch(await view.content(),/PRIVATE-2026|Engineering visited|Compare batches|Review sample/);
  await view.getByText('End review').click();assert.doesNotMatch(await view.content(),/Dough weights/);await view.close();
  await click('Back');await click('Back');await click('My work');await openPlanning(panel);await panel.locator('.mw-row').first().click();
  await panel.getByText('Engineering visited today').waitFor();
  rows[0].revision++;
  await panel.getByLabel('My next step').fill('Outdated edit');await click('Save workstream');
  await panel.getByRole('alert').filter({hasText:/changed elsewhere/}).waitFor({timeout:8000});
  assert.equal(rows[0].plan.next,'Compare batches');
  await click('Cancel');await click('Close');
  await page.evaluate(async()=> (await import('/src/lib/activeClient.ts')).setActiveClient('Sample Produce'));
  await page.locator('.associate-date').getByText('Sample Produce').waitFor();
  await workspaceDoor(page);await click('My work');await panel.getByText(/Start with one piece/).waitFor();
  await openPlanning(panel);
  assert.doesNotMatch(await panel.innerText(),/Dough weights|PRIVATE-2026/);
  await click('Switch client');
  await click('+ Add client');
  await panel.getByLabel('Client name').fill('Sample New Client');
  await panel.getByLabel('Site or location (optional)').fill('North site');
  await click('Create client workspace');
  await panel.getByRole('heading',{name:'Sample New Client',exact:true}).waitFor();
  await panel.getByText(/Start with one piece/).waitFor();
  await openPlanning(panel);
  assert.doesNotMatch(await panel.innerText(),/Dough weights|PRIVATE-2026/);
  await click('+ New workstream');
  await panel.getByLabel('Workstream name').fill('Direct action workflow');
  await click('Save workstream');
  await panel.locator('.mw-work-card').filter({hasText:'Direct action workflow'}).waitFor();
  await click('+ Add action');
  const form=panel.locator('.mw-inline-action');
  await form.getByLabel('Action',{exact:true}).fill('Measure divider variation');
  await form.getByLabel('Owner').fill('Rowland');
  await form.getByLabel('Due date').fill('2026-12-18');
  await click('Save action');
  await panel.locator('.mw-work-actions').getByRole('checkbox',{name:/Measure divider variation/}).waitFor();
  assert.equal(rows.find(r=>r.title==='Direct action workflow').plan.actions[0].who,'Rowland');
  assert.equal(rows.find(r=>r.title==='Direct action workflow').plan.actions[0].due,'2026-12-18');
  console.log('PASS personal tracker, inline action updates, new client creation, client isolation, typed voice commands, reload, client preview, conflict');
} catch(e){console.error((await page.locator('body').innerText()).slice(-850));throw e;}
finally{await t.browser.close();}
