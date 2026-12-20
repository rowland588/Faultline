// Exercise the workspace conversation and storage. The assistant replies and customer records are synthetic.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const review='Luna, what do you think of the Lever Tree? Is it good enough? What’s missing? What should we add?';
const request='Luna, I want to create a design for a whiteboard for branch 1.1. Lines are Mixing and Packing. KPIs are Output (units) and Waste (kg). Something simple. Draw it out for me.';
const shortRequest='Draw a whiteboard for branch 1.1.';
const clarification='Which lines and KPIs should go on the whiteboard?';
const labels='Mixing and Packing. Output (units) and Waste (kg).';
const revision='Add Downtime (min) to that board. Keep both lines and the existing measures.';
const advice='Give each line a place to show its shift result. Under 1.1, add a check on who will respond to the gap.';
const lines=['Mixing','Packing'],kpis=['Output (units)','Waste (kg)'],updated=[...kpis,'Downtime (min)'];
const title='Shift performance whiteboard';
const material=measures=>JSON.stringify({reply:'A blank row for each line.',material:{title,pages:[
  {heading:'Shift results',body:'Write the readings at handover.',question:'Which gap needs a response?',board:{lines,kpis:measures}},
]}});
const width=Number(process.env.WIDTH)||390;
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
page.setDefaultNavigationTimeout(150000);
const tree={id:randomUUID(),owner_id:'11111111-1111-1111-1111-111111111111',customer:'sample bakery',revision:4,title:'Shift basics',
  plan:{kind:'tree',status:'Active',history:[],next:'',review:'',dashboard:'',actions:[],note:'PRIVATE NOTE',
    outcome:'Each shift knows which gap to address',
    conditions:[{id:'visible',text:'Every line sees its shift result'},{id:'response',text:'The next shift knows the decision'}],
    steps:[{id:'board',condition:'visible',what:'Display the line results at handover'},{id:'handover',condition:'response',what:'Check the next shift'}]}};
const rows=[tree,{...structuredClone(tree),id:randomUUID(),title:'Unrelated design'},
  {...structuredClone(tree),id:randomUUID(),customer:'sample produce',title:'Different business'}];
const original=structuredClone(rows);
const askFirst=width===390;
const sent=[],writes=[],replies=[advice,...(askFirst?[JSON.stringify({reply:clarification})]:[]),material(kpis),material(updated)];
try{
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await t.seed();
  await privateDrafts(page);
  await (t.audit??page).evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
  });
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    const same=(row,key)=>query.get(key)==='eq.'+row[key];
    const scoped=rows.filter(row=>same(row,'owner_id')&&same(row,'customer'));
    if(req.method()==='GET'){
      if(query.get('select')==='*')return r.fulfill({json:scoped});
      return r.fulfill({json:scoped.map(({id,owner_id,customer,revision})=>({id,owner_id,customer,revision,removed:null,collection_type:null}))});
    }
    const row=scoped.find(s=>same(s,'id')&&same(s,'revision'));
    writes.push([req.method(),row?.id]);
    if(req.method()!=='PATCH'||!row)return r.abort();
    Object.assign(row,req.postDataJSON());
    return r.fulfill({json:row});
  });
  await page.route('**/functions/v1/assist',async r=>{
    const reply=replies[sent.length];
    sent.push(r.request().postDataJSON());
    return r.fulfill({json:{ok:true,reply}});
  });

  await t.go('#/ai');
  await page.locator('.ai-box:visible').first().waitFor({timeout:140000});
  await workspaceDoor(page);
  const panel=page.locator('dialog.mw');
  await panel.getByRole('button',{name:'Luna',exact:true}).click();
  const rail=panel.locator('.wa-panel'),box=rail.getByLabel('Ask about this workspace');
  const send=async words=>{
    await box.fill(words);await box.press('Enter');
    await rail.getByRole('log').getByText('You · '+words,{exact:true}).waitFor({timeout:12000});
  };
  const context=i=>JSON.parse(sent[i].turns[0].text.split('\n').at(-1));
  const inspect=async measures=>{
    const board=rail.getByRole('region',{name:'Whiteboard'});
    const grid=board.getByRole('table',{name:'Measures by line'});
    await grid.getByRole('columnheader',{name:measures.at(-1),exact:true}).waitFor({timeout:8000});
    assert.deepEqual(await grid.getByRole('columnheader').allTextContents(),['Line',...measures]);
    assert.deepEqual(await grid.getByRole('rowheader').allTextContents(),lines);
    assert.deepEqual(await grid.getByRole('cell').allTextContents(),Array(lines.length*measures.length).fill(''));
    const follow=board.getByRole('table',{name:'Follow-up'});
    assert.deepEqual(await follow.getByRole('columnheader').allTextContents(),['Issue','Action','Owner','Check time']);
    assert.deepEqual(await follow.getByRole('cell').allTextContents(),['','','','']);
    assert.ok(await t.wide()<=0);
  };

  await send('Open the Shift basics lever tree');
  await rail.getByText(/Opened “Shift basics”/).waitFor({timeout:6000});
  assert.equal(sent.length,0);
  await send(review);
  assert.equal(sent[0].workspace,'discussion');
  assert.deepEqual(context(0).trees.map(x=>x.title),[tree.title]);
  assert.ok(sent[0].turns[0].text.includes(tree.plan.steps[0].what));
  const first=askFirst?shortRequest:request;
  await send(first);
  assert.equal(sent[1].workspace,'objective');
  assert.equal(context(1).objective,tree.title);
  assert.equal(context(1).focus,'1.1');
  assert.equal(context(1).question,first);
  if(askFirst){
    await rail.getByRole('log').getByText(clarification,{exact:false}).waitFor({timeout:6000});
    assert.equal(await rail.getByRole('region',{name:'Whiteboard'}).count(),0);
    assert.deepEqual(writes,[]);
    assert.deepEqual(rows,original);
    await send(labels);
    assert.equal(sent[2].workspace,'objective');
    assert.equal(context(2).objective,tree.title);
    assert.equal(context(2).focus,'1.1');
    assert.ok(sent[2].turns[0].text.includes(shortRequest));
    assert.ok(sent[2].turns[0].text.includes(labels));
  }
  await inspect(kpis);
  assert.deepEqual(writes,[]);
  assert.deepEqual(rows,original);
  const edit=askFirst?3:2;
  await send(revision);
  assert.equal(sent[edit].workspace,'objective');
  assert.equal(context(edit).focus,'1.1');
  assert.deepEqual(context(edit).prior[0].board,{lines,kpis});
  assert.doesNotMatch(JSON.stringify(sent),/PRIVATE NOTE|Unrelated design|Different business/);
  await inspect(updated);
  assert.deepEqual(writes,[]);
  assert.deepEqual(rows,original);
  await rail.getByRole('button',{name:'Save it',exact:true}).click();
  await rail.getByText(/materials are also in Documents/).waitFor({timeout:9000});
  assert.deepEqual(writes,[['PATCH',tree.id]]);
  assert.equal(tree.revision,5);
  assert.deepEqual(rows.slice(1),original.slice(1));
  assert.deepEqual(tree.plan.actions,[]);
  assert.deepEqual(tree.plan.steps,original[0].plan.steps);
  assert.equal(tree.plan.materials.length,1);
  const [saved]=tree.plan.materials;
  assert.equal(saved.title,title);
  assert.equal(saved.origin.node,'board');
  assert.equal(saved.origin.subject,tree.plan.steps[0].what);
  assert.equal(saved.pages.length,1);
  assert.deepEqual(saved.pages[0].board,{lines,kpis:updated});
  assert.equal(sent.length,replies.length);
  assert.deepEqual(t.errors,[]);
  console.log('PASS scoped discussion, blank whiteboard, revision and single confirmed save on branch 1.1',width);
}finally{await t.browser.close();}
