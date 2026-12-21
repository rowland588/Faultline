import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const owner='11111111-1111-1111-1111-111111111111',client='Sample Bakery';
const name='Tier meeting',original='Agree the handover',added='Confidential staffing plan';
const row={id:randomUUID(),owner_id:owner,customer:'sample bakery',revision:1,title:name,
  plan:{kind:'tree',status:'Active',next:'',review:'',note:'Private shift notes',dashboard:'',history:[],actions:[],
    outcome:'Resolve shift gaps',conditions:[{id:'handover',text:original},{id:'reply',text:'Return a decision'}],
    steps:[{id:'card',condition:'reply',what:'Complete the decision card'}],situation:'Draft context'}};
const work={...row,id:randomUUID(),title:'Shift review',plan:{kind:'work',status:'Active',next:'Review the line card',review:'',note:'Private shift notes',actions:[],history:[]}};
const sessions=[],writes=[];
const btn=(s,name)=>s.getByRole('button',{name,exact:true});
async function session(width){
  const t=await openApp({width,height:844,mobile:width===390});
  sessions.push(t);
  const {page}=t;
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await page.route('**/api/luna-speak*',r=>r.abort());
  await page.route('**/functions/v1/assist',r=>r.abort());
  await t.seed();await privateDrafts(page);
  await page.evaluate(async client=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer(client);setActiveClient(client);
  },client);
  await page.route('**/rest/v1/consultant_workstreams*',r=>{
    const req=r.request(),q=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    const matches=(s,key)=>q.get(key)==='eq.'+s[key];
    const list=[row,work].filter(s=>matches(s,'owner_id')&&matches(s,'customer'));
    if(req.method()==='GET')return r.fulfill({json:list});
    if(req.method()!=='PATCH')return r.abort();
    const target=list.find(s=>matches(s,'id')&&matches(s,'revision'));
    writes.push([width,!!target]);
    if(!target)return r.fulfill({json:[]});
    Object.assign(target,req.postDataJSON());
    return r.fulfill({json:target});
  });
  const panel=page.locator('dialog.mw');
  const open=async()=>{
    await workspaceDoor(page,client);await btn(panel,'My work').click();
    await btn(panel,'Lever Trees').click();
    await btn(panel,name).waitFor();
  };
  await t.go('#/ai');await open();
  return {page,panel,open};
}
async function review({page,panel},updated){
  await panel.locator('.mw-tree-heading .mw-options summary').click();
  await btn(panel,'Preview for client').click();
  if(updated)await panel.getByRole('checkbox',{name:/Confidential staffing/}).uncheck();
  await btn(panel,'Preview selection').click();
  const [view]=await Promise.all([page.waitForEvent('popup'),btn(panel,'Approve and present').click()]);
  await view.setViewportSize({width:390,height:844});
  await view.locator('svg').getByText(/Complete the decision card/).waitFor();
  return view;
}
const action='Check issue 72 with the next shift';
async function enter(view){
  await view.getByText('Record an agreement').click();
  await view.getByLabel('Agreed action or update').fill(action);
  await view.getByLabel(/Owner/).fill('Sam');
  await view.getByLabel('Due date').fill('2026-12-23');
  await view.locator('select').selectOption({label:'Return a decision'});
  await btn(view,'Save and show').click();
}
async function checkPaper(view,expected){
  const input=await view.pdf({preferCSSPageSize:true,printBackground:true});
  const paper=execFileSync('pdftotext',['-raw','-','-'],{input,encoding:'utf8'}).replace(/\s+/g,' ');
  assert.match(paper,expected);
  assert.doesNotMatch(paper,/Unconfirmed private draft|Check issue 72|Private shift notes|Confidential staffing|End review|Save and show/);
}
try{
  const phone=await session(390);
  const view=await review(phone,false);
  const approved=await view.locator('article').innerText();
  assert.doesNotMatch(approved,/Private shift notes|Draft context/);
  const laptop=await session(1360);
  await btn(laptop.panel,'Open visual tree').click();
  await btn(laptop.panel,'Add condition below 1').click();
  await laptop.panel.getByLabel('Condition 2',{exact:true}).fill(added);
  await btn(laptop.panel,'Save tree').click();
  await btn(laptop.panel,name).waitFor();
  assert.deepEqual(row.plan.conditions.map(c=>c.text),[original,added,'Return a decision']);
  assert.equal(row.revision,2);
  assert.equal(await view.locator('article').innerText(),approved);
  const before=structuredClone(row);
  const left=await view.locator('article').evaluate(card=>{
    const sheet=card.querySelector('svg');
    const pan=sheet.parentElement;
    pan.scrollLeft=pan.scrollWidth;
    const rect=card.querySelector('summary').getBoundingClientRect();
    return [pan.scrollLeft,rect.left,rect.right];
  });
  assert.ok(left[0]>0&&left[1]>=0&&left[2]<=390,'Pan only the diagram: '+left);
  await enter(view);
  await view.getByRole('alert').filter({hasText:/changed elsewhere/}).waitFor();
  assert.equal(await btn(view,'Save and show').count(),0);
  assert.deepEqual(row,before);
  assert.deepEqual(writes,[[1360,true],[390,false]]);
  assert.doesNotMatch(await view.locator('body').innerText(),/Confidential staffing|Private shift notes/);
  const draft=view.getByLabel('Unsaved agreement text');
  const expected=[name,'Return a decision',action,'Sam','2026-12-23'].join(' · ');
  assert.equal(await draft.inputValue(),expected);
  // Exercise both browser permission paths without touching a real clipboard.
  await view.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('Unavailable');}},configurable:true}));
  await btn(view,'Copy agreement').click();
  await view.getByText(/Text selected/).waitFor();
  assert.equal(await draft.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),expected);
  await view.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}}));
  await btn(view,'Copy agreement').click();
  await view.getByText(/Copied\. The agreement is still unsaved/).waitFor();
  assert.equal(await view.evaluate(()=>window.copied),expected);
  assert.deepEqual(row,before);
  await checkPaper(view,/Complete the decision card/);
  console.log('PASS stale agreement retained for explicit copy, original approval unchanged');
  await btn(view,'End review').click();await view.close();
  await phone.page.reload();await phone.open();
  const fresh=await review(phone,true);
  assert.doesNotMatch(await fresh.locator('body').innerText(),/Confidential staffing|Private shift notes/);
  await enter(fresh);
  await fresh.getByText(/Check issue 72 with the next shift · Sam/).waitFor();
  assert.equal(row.revision,3);
  assert.deepEqual(row.plan.conditions,before.plan.conditions);
  assert.equal(row.plan.actions.length,1);
  const [saved]=row.plan.actions;
  assert.deepEqual([saved.condition,saved.what,saved.who,saved.due],['reply',action,'Sam','2026-12-23']);
  assert.deepEqual(writes,[[1360,true],[390,false],[390,true]]);
  await fresh.close();
  console.log('PASS fresh approval saves once against original condition ID');
  await btn(laptop.panel,'My work').click();
  await laptop.panel.locator('details.mw-planning summary').first().click();
  await laptop.panel.locator('details.mw-planning .mw-options summary').first().click();
  await btn(laptop.panel,'Client review').click();
  await laptop.panel.getByLabel('Shift review · Active').check();
  await laptop.panel.getByLabel(/Next step · Review the line card/).check();
  await btn(laptop.panel,'Preview selection').click();
  const [plain]=await Promise.all([laptop.page.waitForEvent('popup'),btn(laptop.panel,'Approve and present').click()]);
  await plain.getByText('Record an agreement').click();
  await plain.getByLabel('Agreed action or update').fill('Unconfirmed private draft');
  await checkPaper(plain,/Review the line card/);
  console.log('PASS workstream print excludes unconfirmed wording');
  await plain.close();
}finally{await Promise.all(sessions.map(t=>t.browser.close()));}
