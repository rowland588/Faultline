import {privateDrafts} from '../lib/returnPointFixture.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';

// The first repeat improved from five rejects per lot to three. The other
// appeared worse at six until a second inspection found four duplicate marks.
const t=await openApp({width:1360,height:900});
const {page}=t;
const tree={id:'closure',revision:1,title:'Seal quality',customer:'alpine components',
  owner_id:'11111111-1111-1111-1111-111111111111',
  plan:{kind:'tree',status:'Active',steps:[],actions:[],history:[],next:'',review:'',note:'',dashboard:'',
    outcome:'Reduce seal faults',conditions:[{id:'lids',text:'Lids pass inspection'}]}};
let requests=0;
try{
  await t.seed();
  await privateDrafts(page);
  await page.evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Alpine Components');setActiveClient('Alpine Components');
  });
  await page.route('**/functions/v1/assist',route=>{requests++;return route.abort();});
  await page.route('**/rest/v1/consultant_workstreams*',async route=>{
    const req=route.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return route.fulfill({status:204});
    const same=key=>query.get(key)==='eq.'+tree[key];
    const scope=same('customer')&&same('owner_id');
    if(req.method()==='GET')return route.fulfill({json:scope?[tree]:[]});
    if(req.method()!=='PATCH'||!scope||!same('revision')||!same('id'))return route.abort();
    Object.assign(tree,req.postDataJSON());
    return route.fulfill({json:tree});
  });
  const panel=page.locator('dialog.mw');
  const map=page.getByRole('dialog',{name:'Strategy map'});
  const press=name=>map.getByRole('button',{name,exact:true}).click();
  const branch=map.locator('[data-pin=lids]');
  await t.go('#/ai');
  await workspaceDoor(page,'Alpine Components');
  await panel.getByRole('button',{name:'Lever Trees',exact:true}).click();
  await panel.getByRole('button',{name:'All trees',exact:true}).click();
  await press('Open tree · Seal quality');
  await branch.locator('.sm-name').click();
  const fill=(name,value)=>branch.getByLabel(name,{exact:true}).fill(value);
  for(const [source,amount,lots] of [['Register A','10','2'],['Register B','9','3'],['Register C','6','1']]){
    await press('Check impact');
    const base=source==='Register A';
    if(base){
      await fill('Measure','Seal rejects');
      await fill('Unit','parts');
      await fill('Compare per','lot');
      await branch.getByLabel('Better direction').selectOption('lower');
      await branch.getByLabel('Comparison basis').fill('Cell 4 · lid 80 mm');
    }else{
      await branch.getByLabel('What changed?').fill('New guide');
      await branch.getByRole('checkbox').check();
    }
    await branch.getByLabel('Measured amount').fill(amount);
    await branch.getByLabel('Exposure').fill(lots);
    await branch.getByLabel('Source reference').fill(source);
    await press(base?'Save baseline':'Save comparison');
    await branch.locator('.sm-result').filter({hasText:source}).waitFor();
  }
  await press('Ask Luna');
  await map.getByLabel('Ask about this workspace').fill('Did it work?');
  await press('Send');
  const log=branch.getByRole('log');
  await log.getByText(/Same change, conflicting runs/).waitFor();
  assert.match(await log.innerText(),/5 → 3 parts per lot · Improved/);
  assert.match(await log.innerText(),/5 → 6 parts per lot · Worse/);
  assert.match(await log.innerText(),/independent inspection/);
  assert.doesNotMatch(await log.innerText(),/weigh|tare/);
  await press('Check impact');
  await branch.getByLabel('Record or correct',{exact:true}).selectOption(tree.plan.readings[2].id);
  await branch.getByLabel('Reason for correction').fill('PRIVATE duplicate operator marks');
  await branch.getByLabel('Measured amount').fill('2');
  await branch.getByLabel('Source reference').fill('Independent count');
  await press('Save correction');
  await branch.locator('.sm-result').filter({hasText:'5 → 2 parts per lot'}).waitFor();
  const saved=tree.plan.readings;
  assert.equal(saved.length,3);
  assert.equal(saved[2].amount,2);
  assert.equal(saved[2].revisions[0].amount,6);
  assert.equal(saved[2].baseline,saved[0].id);
  assert.deepEqual(tree.plan.actions,[]);
  await page.reload();
  await workspaceDoor(page,'Alpine Components');
  await panel.getByRole('button',{name:'Luna',exact:true}).click();
  const chat=panel.locator('.wa-panel');
  const question=chat.getByLabel('Ask about this workspace');
  await question.fill('Has the change helped on branch 1 of Seal quality?');
  await question.press('Enter');
  await chat.getByRole('log').getByText(/Improved against baseline/).waitFor();
  const decision=await chat.innerText();
  assert.match(decision,/5 → 2 parts per lot · Improved · Corrected trial/);
  assert.match(decision,/5 → 3 parts per lot/);
  assert.doesNotMatch(decision,/Mixed results|5 → 6|Register C|PRIVATE|tare/);
  assert.equal(requests,0);
  assert.deepEqual(t.errors,[]);
  console.log('PASS seal rejects, mixed runs, corrected count, original retained, workspace review after reload, no AI call');
}finally{await t.browser.close();}
