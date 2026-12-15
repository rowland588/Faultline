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
  const panel=page.getByRole('dialog',{name:'Client workspace',exact:true});
  const click=name=>panel.getByRole('button',{name,exact:true}).click({timeout:10000});
  const open=async()=>{await workspaceDoor(page);await panel.getByText('Sample Bakery',{exact:true}).waitFor({timeout:12000});};
  let requests=0;
  await page.route('**/functions/v1/assist',r=>{requests++;return r.abort();});
  await open();page.setDefaultTimeout(14000);await click('My work');
  const add=async name=>{
    await click('+ New workstream');await panel.getByLabel('Workstream name').fill(name);
    await click('Save workstream');
    await panel.getByRole('button',{name:new RegExp(name)}).first().waitFor();
  };
  await add('Blend checks');await add('Press capacity');
  const editor=page.getByRole('dialog',{name:'Schedule work'});
  const field=name=>editor.getByLabel(name,{exact:true});
  const save=()=>editor.getByRole('button',{name:'Save dates'}).click();
  const finish=async()=>{await save();await editor.waitFor({state:'hidden'});};
  const fits=async()=>assert.ok(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth+1));
  await click('Calendar');await click('+ Action');
  await editor.getByRole('combobox',{name:'Workstream'}).selectOption({label:'Blend checks'});
  await field('Action').fill('Weigh rejects');await field('Owner').fill('Sam');
  await field('Start date').fill('2028-03-02');await field('Due date').fill('2028-03-01');
  await save();await editor.getByRole('alert').waitFor();
  assert.equal(rows[0].plan.actions.length,0);
  await field('Start date').fill('2028-02-28');await finish();
  const id=rows[0].plan.actions[0].id;
  assert.equal(rows[1].plan.actions.length,0);
  await panel.getByText('March 2028').waitFor();await fits();
  const readable=async()=>assert.ok(await panel.locator('.mp-month button span:first-child').evaluateAll(days=>
    days.length>=28&&days.every(el=>{const range=document.createRange();range.selectNodeContents(el);
      return range.getClientRects().length===1&&el.scrollWidth<=el.parentElement.clientWidth;
    })));
  await readable();
  await page.setViewportSize({width:320,height:740});await fits();await readable();
  await page.setViewportSize({width:390,height:844});
  await click('Previous month');await click('29 Feb · 1 scheduled');
  await panel.locator('.mp-agenda').getByText('Weigh rejects',{exact:true}).waitFor();
  await click('Gantt');
  const bar=panel.locator('.mp-bar');
  await bar.first().waitFor();
  const width=await bar.locator('.mp-track span').evaluate(el=>parseFloat(el.style.width));
  assert.ok(Math.abs(width-200/29)<0.01);
  await fits();
  await bar.click();await field('Due date').fill('2028-03-03');await finish();
  assert.equal(rows[0].plan.actions[0].id,id);
  assert.equal(rows[0].plan.actions[0].due,'2028-03-03');
  await panel.getByRole('combobox',{name:'Workstream'}).selectOption({label:'Press capacity'});
  await bar.waitFor({state:'hidden'});
  await click('+ Action');await field('Action').fill('Cycle study');await field('Due date').fill('');await finish();
  await panel.getByText('Unscheduled · 1').click();await panel.getByText('Cycle study',{exact:true}).click();
  await field('Due date').fill('2028-03-02');await finish();
  assert.equal(rows[1].plan.actions.length,1);
  await click('Close');
  await panel.locator('.mw-home').waitFor();
  await click('My work');await panel.locator('.mp-chart').waitFor();
  await page.keyboard.press('Escape');
  await panel.locator('.mw-home').waitFor();
  await click('Exit workspace');
  await page.locator('[data-client-switch=""]').first().waitFor({state:'attached'});
  rows.push({...rows[1],id:randomUUID(),customer:'sample produce',title:'Other customer'});
  rows.push({...rows[1],id:randomUUID(),plan:{...rows[1].plan,kind:'tree'},title:'Business agreements'});
  rows[0].plan.review='2028-03-04';
  await page.reload();await page.setViewportSize({width:1360,height:900});await open();
  await click('My work');await click('Gantt');
  await panel.getByText('All matching dates · 3').click();
  await panel.getByText('Blend checks · Weigh rejects',{exact:true}).click();
  await bar.nth(2).waitFor();
  assert.equal(await bar.count(),3);await fits();
  assert.doesNotMatch(await panel.innerText(),/Business agreements|Other customer/);
  await panel.getByRole('combobox',{name:'Owner'}).selectOption({label:'Sam'});
  assert.equal(await bar.count(),1);
  await bar.click();await field('Done').check();await finish();
  assert.equal(rows[0].plan.actions[0].done,true);
  assert.equal(rows[0].plan.actions.length,1);
  assert.equal(rows[0].plan.actions[0].start,'2028-02-28');
  assert.equal(requests,0);
  await click('Close');await click('Exit workspace');
  await page.getByText('Personal',{exact:true}).first().waitFor();
  await page.route('**/functions/v1/assist',r=>r.fulfill({json:{ok:true,reply:'An independent exercise.'}}));
  await page.locator('.ai-box:visible').first().fill('Explain how to prepare a practice session for a new team.');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText('An independent exercise.',{exact:false}).last().waitFor();
  const personal=await page.evaluate(async()=>{
    const {listAllStudies}=await import('/src/db.ts');
    const {activeClientNow}=await import('/src/lib/activeClient.ts');
    const chats=(await listAllStudies()).filter(r=>JSON.stringify(r.facts).includes('practice session for a new team'));
    return {client:(await activeClientNow()).client,count:chats.length,owner:chats[0]?.facts.client,project:chats[0]?.projectId,line:chats[0]?.workspaceId};
  });
  assert.equal(personal.count,1);
  assert.ok(!personal.owner&&!personal.project&&!personal.line&&!personal.client);
  await open();
  await click('Conversations');
  await panel.getByText('No matching work saved for this customer yet.').waitFor();
  console.log('PASS personal chat has no customer, project or line after exit and stays out of the reopened workspace');
  console.log('PASS private planner, month boundaries, reschedule, isolation, unscheduled work, owner and completion');
}catch(e){console.error((await page.locator('body').innerText()).slice(-750));throw e;}
finally{await t.browser.close();}
