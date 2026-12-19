import {privateDrafts} from '../lib/returnPointFixture.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';

// Normalise by actual production. A smaller reject count can still be a worse rate.
const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
const tree={id:'closure',revision:1,title:'Moulding quality',customer:'alpine components',
  owner_id:'11111111-1111-1111-1111-111111111111',
  plan:{kind:'tree',status:'Active',steps:[],actions:[],history:[],next:'',review:'',note:'',dashboard:'',
    outcome:'Reduce moulding defects',conditions:[{id:'lids',text:'Caps pass final inspection'}]}};
let requests=0;
try{
  await t.seed();
  await privateDrafts(page);
  await (t.audit??page).evaluate(async()=>{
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
  await press('Open tree · Moulding quality');
  await branch.locator('.sm-name').click();
  const fill=(name,value)=>branch.getByLabel(name,{exact:true}).fill(value);
  for(const [source,amount,parts] of [['Run card A','12','600'],['Run card B','10','1000'],['Night shift call','9','300']]){
    await press('Check impact');
    const initial=source==='Run card A';
    if(initial){
      await fill('Measure','Cap rejects');
      await fill('Unit','parts');
      await fill('Compare per','cap moulded');
      await branch.getByLabel('Better direction').selectOption('lower');
      await branch.getByLabel('Comparison basis').fill('Press 9 · 38 mm cap · gauge G4');
    }else{
      await branch.getByLabel('What changed?').fill('Replaced guide');
      await branch.getByRole('checkbox').check();
    }
    if(source==='Night shift call')await branch.getByLabel('Evidence type').selectOption('Reported estimate');
    await branch.getByLabel('Measured amount').fill(amount);
    await branch.getByLabel('Exposure').fill(parts);
    await branch.getByLabel('Source reference').fill(source);
    await press(initial?'Save baseline':'Save comparison');
    await branch.locator('.sm-result').filter({hasText:source}).waitFor();
  }
  await press('Ask Luna');
  await map.getByLabel('Ask about this workspace').fill('Did the change help?');
  await press('Send');
  const log=branch.getByRole('log');
  await log.getByText(/0.02 → 0.01/).last().waitFor({timeout:9000});
  await press('Make a brief from this reply');
  const original=await branch.getByLabel('Decision and next check').inputValue();
  const save=map.getByRole('button',{name:'Save to Documents',exact:true});
  console.log('First review',original,'Save available',await save.isEnabled());
  assert.match(original,/Hold the rollout/);
  assert.match(original,/Night shift call/);
  assert.match(original,/opposite direction/);
  assert.match(original,/independent inspection/);
  assert.doesNotMatch(original,/0.03|Mixed results/);
  assert.ok(original.length>400);
  await save.click();
  await branch.getByText(/Saved in Documents/).first().waitFor();
  const material=structuredClone(tree.plan.materials[0]);
  const flat=s=>s.replace(/\s+/g,' ').trim();
  assert.equal(flat(material.pages.map(p=>p.body).join(' ')),flat(original));
  assert.equal(material.origin.node,'lids');
  // Leave the next handover open as the next shift verifies its figures.
  await press('Make a brief from this reply');
  await branch.getByLabel('Brief title').fill('My handover');
  const draft=branch.getByLabel('Decision and next check');
  await draft.fill(original+'\nRecheck gate 7.');
  await press('Check impact');
  const trial=tree.plan.readings[2].id;
  await branch.getByLabel('Record or correct',{exact:true}).selectOption(trial);
  await branch.getByLabel('Reason for correction').fill('PRIVATE · count and press counter verified');
  await branch.getByLabel('Evidence type').selectOption('Measured');
  await branch.getByLabel('Source reference').fill('Run card C');
  await press('Save correction');
  await branch.locator('.sm-result').filter({hasText:'Run card C'}).waitFor();
  assert.equal(tree.plan.readings[2].revisions[0].kind,'Reported estimate');
  assert.equal(tree.plan.readings[2].id,trial);
  assert.deepEqual(tree.plan.materials[0],material);
  assert.deepEqual(tree.plan.actions,[]);
  await press('Ask Luna');
  await branch.getByText(/The readings changed/).waitFor();
  assert.equal(await save.isEnabled(),false);
  assert.equal(await draft.inputValue(),original+'\nRecheck gate 7.');
  await press('Update the calculation and keep my notes');
  const updated=await draft.inputValue();
  assert.match(updated,/Mixed results/);
  assert.match(updated,/Run card C/);
  assert.ok(updated.endsWith('Recheck gate 7.'));
  assert.doesNotMatch(updated,/Night shift call|Reported estimate|PRIVATE/);
  await save.click();
  await branch.getByText(/Saved in Documents · My handover/).first().waitFor();
  assert.equal(tree.plan.materials.length,2);
  assert.deepEqual(tree.plan.materials[1],material);
  assert.equal(flat(tree.plan.materials[0].pages.map(p=>p.body).join(' ')),flat(updated));
  assert.equal(tree.plan.materials[0].origin.revision,tree.revision-1);
  await page.reload();
  await workspaceDoor(page,'Alpine Components');
  await panel.getByRole('button',{name:'Luna',exact:true}).click();
  const chat=panel.locator('.wa-panel');
  const question=chat.getByLabel('Ask about this workspace');
  await question.fill('Has the change helped on branch 1 of Moulding quality?');
  await question.press('Enter');
  await chat.getByRole('log').getByText(/Mixed results/).waitFor({timeout:9000});
  const decision=await chat.getByRole('log').innerText();
  assert.match(decision,/0.02 → 0.03 parts per cap moulded · Worse · Corrected trial/);
  assert.match(decision,/0.02 → 0.01 parts per cap moulded · Improved/);
  assert.doesNotMatch(decision,/PRIVATE|Night shift call|Reported estimate/);
  assert.equal(requests,0);
  assert.deepEqual(t.errors,[]);
  console.log('PASS estimate, retained brief, verified conflict on reload, no provider');
}finally{await t.browser.close();}
