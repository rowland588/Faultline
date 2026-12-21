import {readFile} from 'node:fs/promises';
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

    await db.updateWorkspace({...actual,id:'line-elsewhere',name:'Foreign filler',clientName:'Sample Produce'});
    setActiveClient(client);
  },{client,line});
  const tree={id:randomUUID(),owner_id:owner,customer:'sample bakery',revision:1,title:'Handover',
    plan:{kind:'tree',status:'Active',next:'',review:'',note:'',dashboard:'',history:[],actions:[],
      outcome:'Pass each decision to the next shift',conditions:[{id:'check',text:'Issues have an owner'}],
      steps:[{id:'tell',condition:'check',what:'Write the decision'}]}};
  rows.push(tree);
  let offline=false;
  await page.route('**/rest/v1/consultant_workstreams*',r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    if(offline&&req.method()==='POST')return r.abort();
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
    if(req.method()!=='PATCH')return r.abort();
    if(!row)return r.fulfill({status:406,json:{code:'PGRST116',message:'The result contains 0 rows'}});
    Object.assign(row,req.postDataJSON());
    return r.fulfill({json:row});
  });
  await t.go('#/ai');await open();
  const click=(name,scope=panel)=>button(scope,name).click({timeout:17000});
  const title='Decision record';
  const first='Time\nIssue\nOwner';
  const second='Line\nGap\nResponse';
  const editor=page.getByRole('dialog',{name:'Form editor'});
  const fields=editor.getByLabel('Column headings');
  const library=panel.getByRole('region',{name:'Workspace creations'});
  const entries=library.locator(':scope > details');
  const make=async(columns,fail=false)=>{
    await click('New blank form');
    await editor.getByLabel('Form name').fill(title);
    await fields.fill('Issue\nissue');
    assert.ok(await button(editor,'Save form').isDisabled());
    await fields.fill(columns);
    assert.deepEqual(await editor.locator('th').allTextContents(),columns.split('\n'));
    assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(fail){
      offline=true;await click('Save form',editor);
      await editor.getByRole('alert').waitFor({timeout:15000});
      assert.equal(collections.length,0);offline=false;
      await page.reload();await open();await click('Documents');await click('New blank form');
      assert.equal(await fields.inputValue(),columns);
    }
    await click('Save form',editor);await editor.waitFor({state:'hidden'});
  };
  await click('Documents');
  await make(first,true);
  await make(second);
  assert.equal(await entries.count(),2);
  const [one,two]=collections;
  const original=structuredClone(two.plan.materials[0]);
  const ref=original.id.slice(0,8).toUpperCase();
  const target=entries.filter({hasText:ref});
  await target.locator(':scope > summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),click('Document',target)]);
  const exported=await readFile(await download.path(),'utf8');
  assert.match(exported,/<th[^>]*>Line<\/th>.*<th[^>]*>Gap<\/th>.*<th[^>]*>Response<\/th>/s);
  assert.doesNotMatch(exported,/<th[^>]*>Issue<\/th>/);
  await click('Save to Evidence',target);
  await target.getByText(/Saved privately in Evidence/).waitFor({timeout:14000});
  const evidence=collections[2];
  const snapshot=structuredClone(evidence.plan.collection.entries[0]);
  assert.equal(snapshot.key,'material|'+JSON.stringify([two.id,original.id]));
  assert.deepEqual(snapshot.workspaceDocument.pages[0].columns,second.split('\n'));
  await click('Save to Evidence',target);
  await target.getByText(/Already in Evidence/).waitFor();
  assert.equal(evidence.plan.collection.entries.length,1);
  console.log('PASS offline draft and same-name forms filed once',width);
  await click('Evidence');
  const group=panel.getByRole('group',{name:'Lever Tree links for '+snapshot.name});
  await click('Attach to Lever Tree',group);
  await group.getByLabel('Lever Tree',{exact:true}).selectOption(tree.id);
  await group.getByLabel('Goal, condition or step').selectOption('tell');
  await click('Attach evidence',group);
  await group.getByRole('status').filter({hasText:/Linked to/}).waitFor({timeout:12000});
  assert.deepEqual(tree.plan.evidenceLinks,{tell:[snapshot.key]});
  assert.deepEqual(tree.plan.actions,[]);
  await page.reload();await open();await click('Documents');
  await target.locator(':scope > summary').click();
  await click('Revise form',target);
  assert.equal(await fields.inputValue(),second);
  await fields.fill(second+'\nDue');
  await click('Save new edition',editor);
  await editor.waitFor({state:'hidden'});
  assert.equal(two.plan.materials.length,2);
  assert.deepEqual(two.plan.materials[1],original);
  assert.deepEqual(two.plan.materials[0].pages[0].columns,['Line','Gap','Response','Due']);
  assert.equal(one.revision,1);
  // Another session saves an edition after this editor has opened.
  await page.reload();await open();await click('Documents');
  await target.locator(':scope > summary').click();
  await click('Revise form',target);
  await fields.fill(second+'\nAction');
  const remote=structuredClone(two.plan.materials[0]);
  remote.id=randomUUID();remote.origin.revision=++two.revision;
  remote.pages[0].columns=['Line','Gap','Response','Decision'];
  two.plan.materials.unshift(remote);
  const before=structuredClone(two);
  await click('Save new edition',editor);
  const alert=editor.getByRole('alert');
  await alert.filter({hasText:/newer edition is already saved/}).waitFor();
  assert.match(await alert.innerText(),/Decision/);
  assert.equal(await fields.inputValue(),second+'\nAction');
  assert.deepEqual(two,before);
  await click('Save as separate edition',editor);
  await editor.waitFor({state:'hidden'});
  assert.equal(two.revision,4);
  assert.deepEqual(two.plan.materials.slice(1),before.plan.materials);
  assert.deepEqual(two.plan.materials[0].pages[0].columns,['Line','Gap','Response','Action']);
  console.log('PASS concurrent form edit kept both editions');
  assert.deepEqual(evidence.plan.collection.entries,[snapshot]);
  await page.reload();await open();await click('Lever Trees');await click('Open visual tree');
  const proof=panel.locator('.vt-step .mw-tree-evidence');
  await proof.locator(':scope > summary').click();
  await proof.getByText('Open filed edition',{exact:true}).click({timeout:12000});
  assert.deepEqual(await proof.locator('.wa-visual-key span').allTextContents(),['1 · Line','2 · Gap','3 · Response']);
  assert.ok(!(await proof.innerText()).includes('Due'));
  assert.deepEqual(tree.plan.evidenceLinks,{tell:[snapshot.key]});
  await page.reload();await open();await click('Lever Trees');
  await panel.locator('.mw-tree-heading .mw-options summary').click();
  await click('Preview for client');
  await panel.getByText(/Filed documents on 1.1 stay private/).waitFor();
  assert.equal(await panel.getByRole('checkbox',{name:/Decision record/}).count(),0);
  await click('Preview selection');
  assert.doesNotMatch(await panel.textContent(),/Decision record|Filed documents|Response/);
  assert.deepEqual(evidence.plan.collection.entries,[snapshot]);
  await page.evaluate(async()=>{(await import('/src/lib/activeClient.ts')).setActiveClient('Sample Produce');});
  await page.reload();await workspaceDoor(page,'Sample Produce');await click('Documents');
  await button(panel,'New blank form').waitFor();
  assert.equal(await entries.count(),0);
  await click('New blank form');assert.equal(await fields.inputValue(),'');
  assert.equal(calls.length,0);
  console.log('PASS saved step shows original after revision, second customer isolated',width);
}catch(e){console.log((await page.locator('body').innerText()).slice(-1100));throw e}finally{await t.browser.close();}
