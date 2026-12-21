// Manual customer visit. Only the signed-in storage boundary is simulated.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const width=Number(process.env.WIDTH)||390;
const client='Sample Bakery',owner='11111111-1111-1111-1111-111111111111';
const rows=[],collections=[],calls=[];
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
const panel=page.locator('dialog.mw');
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const open=async()=>{
  await workspaceDoor(page,client);
  await button(panel,'My work').click();
  await panel.getByRole('region',{name:'My objectives',exact:true}).waitFor();
};
try{
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await page.route('**/api/luna-speak*',r=>r.abort());
  await page.route('**/functions/v1/assist',r=>{calls.push(true);return r.abort();});
  const seed=await t.seed();
  const line=seed.line7WsId;
  await privateDrafts(page);
  await page.evaluate(async({client,line})=>{
    const db=await import('/src/db.ts');
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer(client);await addCustomer('Sample Produce');
    const actual=await db.getWorkspace(line);

    await db.updateWorkspace({...actual,name:'Foreign filler',clientName:'Sample Produce'});
    setActiveClient(client);
  },{client,line});
  await page.route('**/rest/v1/consultant_workstreams*',r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    if(req.method()==='POST'){
      const row={...req.postDataJSON(),id:randomUUID(),revision:1};
      assert.equal(row.owner_id,owner);assert.equal(row.customer,'sample bakery');
      (row.plan.collection?collections:rows).push(row);
      return r.fulfill({json:row});
    }
    const matches=(row,key)=>query.get(key)==='eq.'+row[key];
    const scope=[...rows,...collections].filter(s=>matches(s,'owner_id')&&matches(s,'customer'));
    if(req.method()==='GET')return r.fulfill({json:scope});
    const row=scope.find(s=>matches(s,'id')&&matches(s,'revision'));
    if(req.method()!=='PATCH'||!row)return r.abort();
    Object.assign(row,req.postDataJSON());
    return r.fulfill({json:row});
  });
  await t.go('#/factory?add=area');
  const add=page.getByRole('form',{name:'Add area'});
  await add.getByLabel('New area name').fill('Dispatch bench');
  await button(add,'Add area').click();
  await page.getByRole('form',{name:'Add lines'}).waitFor();
  await t.go('#/ai');await open();
  const click=name=>button(panel,name).click();
  await click('Projects & tools');await click('Open toolkit');
  const studyName='Handover check on pack weights';
  const act=async loc=>loc.first().click({timeout:19000});
  await act(button(page,'Capability — open tool'));
  await act(button(page,'New capability study'));
  await page.getByLabel('What is it of?').fill(studyName);
  await page.getByLabel(/On which machine/).fill('Filler 2');
  assert.equal(await page.getByLabel('Save study on line').count(),0);
  await act(button(page,'Start it'));
  await page.getByLabel('Lower limit',{exact:true}).fill('495');
  await page.getByLabel('Upper limit',{exact:true}).fill('505');
  await page.getByLabel('Unit',{exact:true}).fill('g');await act(button(page,'Agree these'));
  await page.locator('.ie-agreed').waitFor();
  const values=[499,501,500,503,497,499,501,502,498,500,506,494];
  for(const value of values){await page.keyboard.type(String(value));await page.keyboard.press('Enter');await page.waitForTimeout(150)}
  await page.getByText(/12 readings, mean 500 g/).first().waitFor();
  const id=decodeURIComponent(page.url().split('/capability/')[1]?.split('?')[0] ?? '');
  const study=await page.evaluate(async id=>(await import('/src/db.ts')).getStudy(id),id);
  assert.deepEqual(study.facts.readings.map(r=>r.value),values);
  assert.match((await page.locator('body').innerText()),/12 readings, mean 500 g .*2 outside/);
  assert.ok(!study.workspaceId);
  // A customer with only an area must never get a frame of other lines during loading.
  await page.evaluate(()=>{
    window.exposedLines=[];
    window.watchLines=new MutationObserver(changes=>{
      for(const change of changes)for(const node of change.addedNodes){
        if(!(node instanceof Element))continue;
        const line='[data-place-choice="line"]';
        if(node.matches(line)||node.querySelector(line))window.exposedLines.push('line');
      }
    });
    window.watchLines.observe(document.body,{childList:true,subtree:true});
  });
  await act(page.locator('.part-belongs-c'));
  await page.locator('[data-place-choice="area"]').filter({hasText:'Dispatch bench'}).waitFor();
  assert.equal(await page.locator('[data-place-choice="line"]').count(),0);
  assert.equal(await page.getByLabel('Attach it to which project').count(),0);
  await act(page.locator('[data-place-choice="area"]').filter({hasText:'Dispatch bench'}));
  await page.locator('.part-belongs').filter({hasText:'Dispatch bench'}).first().waitFor({timeout:12000});
  assert.deepEqual(await page.evaluate(()=>{window.watchLines.disconnect();return window.exposedLines;}),[]);
  console.log('PASS unfiled study assigned to area without line');assert.equal(study.machine,'Filler 2');
  await t.go('#/ai');await open();await click('Projects & tools');

  await panel.getByText(studyName,{exact:true}).first().waitFor({timeout:8500});
  const result=panel.locator('.mw-file').filter({hasText:studyName});
  await act(button(result.locator('..'),'Save to Evidence'));
  const dialog=page.getByRole('dialog',{name:'Save to Evidence'});
  await dialog.getByLabel(/What does it show/).fill('Two packs outside the 495–505 g limits.');
  await act(button(dialog,'Save finding'));await act(button(dialog,'Done'));
  await click('Evidence');
  const finding=collections[0].plan.collection.entries[0];
  assert.ok(finding.key.includes(id));assert.equal(finding.name,studyName);
  assert.equal(calls.length,0);console.log('PASS filed the exact area result with no project',finding.key);
}catch(e){console.log((await page.locator('body').innerText()).slice(-920));throw e}finally{await t.browser.close();}
