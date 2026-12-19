import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';
import {openApp} from '../lib/tocBrowser.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';

// No browser storage is shared. The customer, walk and original tree are
// already available on both devices. Only drafts travel via the relay.
const cloud=[],cid=randomUUID(),entry=randomUUID();
const input='Why did the oven lose time on nights?';
const question='Check the packing return tomorrow';
const tree={id:randomUUID(),revision:3,owner_id:'11111111-1111-1111-1111-111111111111',
  customer:'sample bakery',title:'Tier meeting design',
  plan:{kind:'tree',status:'Active',next:'',review:'',note:'',dashboard:'',actions:[],history:[],
    objective:true,outcome:'A clear route for losses',conditions:[{id:'tier',text:'Decisions reach the line'}],
    steps:[{id:'first',condition:'tier',what:'Review yesterday'},{id:'second',condition:'tier',what:'Record waste by location'}]}};
async function uploaded(channel,text){
  for(let n=0;n<80;n++){
    const row=cloud.find(item=>item.channel===channel);
    if(row?.payload.draft.input===text)return;
    await wait(100);
  }
  assert.fail('Missing '+channel+' draft');
}

for(const device of ['phone','laptop','fresh phone']){
  const mobile=device!=='laptop',first=device==='phone',last=device==='fresh phone';
  const t=await openApp({width:mobile?390:1440,height:mobile?844:960,mobile});
  const {page}=t;
  try{
    await t.seed();
    await page.evaluate(async ([id,turn])=>{
      const {newConversation}=await import('/src/colleague/conversation.ts');
      const db=await import('/src/db.ts');
      const {addCustomer}=await import('/src/lib/customers.ts');
      const {setActiveClient}=await import('/src/lib/activeClient.ts');
      await addCustomer('Sample Bakery');setActiveClient('Sample Bakery');
      const at=Date.now();
      const record=newConversation({id,at,name:'Oven checks',client:'Sample Bakery',startedWalk:true});
      record.facts.turns=[{id:turn,kind:'typed',text:'An oven lost time',at}];
      await db.putStudy(record);
    },[cid,entry]);
    await privateDrafts(page,cloud);
    let calls=0,writes=0;
    await page.route('**/functions/v1/assist',r=>{calls++;return r.abort();});
    await page.route('**/rest/v1/consultant_workstreams*',async r=>{
      const req=r.request(),query=new URL(req.url()).searchParams;
      if(req.method()==='OPTIONS')return r.fulfill({status:204});
      if(req.method()!=='GET')writes++;
      const match=['customer','owner_id'].every(key=>query.get(key)==='eq.'+tree[key]);
      return r.fulfill({json:match?[tree]:[]});
    });
    await t.go('#/ai?c='+cid);
    const box=page.locator('.ai-box:visible').first();
    await box.waitFor();
    if(!first){
      assert.equal(await box.inputValue(),'');
      await page.getByRole('button',{name:/Continue typing/}).click();
      assert.equal(await box.inputValue(),last?input+' Shift B.':input);
    }
    if(!last){
      const words=first?input:input+' Shift B.';
      await box.fill(words);
      await uploaded('chat',words);
    }
    await page.reload();
    await t.go('#/ai');
    await workspaceDoor(page);
    const panel=page.locator('dialog.mw');
    if(first){
      await panel.getByRole('button',{name:'My work',exact:true}).click();
      await panel.locator('.obj-grid > article').filter({hasText:tree.title}).getByRole('button',{name:'Work with Luna'}).click();
    }else await panel.getByRole('button',{name:/Continue with Luna/}).click();
    const assistant=panel.getByRole('complementary',{name:'Private workspace assistant'});
    const ask=assistant.getByLabel('Ask about this workspace');
    if(first){
      await ask.fill('What changed on branch 1.2?');await ask.press('Enter');
    }else assert.equal(await ask.inputValue(),last?question+' Office edit':question);
    await assistant.locator('p').filter({hasText:/^Luna · Branch check.*1.2/}).waitFor();
    if(mobile)await assistant.locator('.od-toggle').getByText(/1.2 · Record waste/).waitFor();
    else await assistant.locator('nav [aria-pressed=true]').filter({hasText:'Record waste'}).waitFor();
    if(!last){
      const words=first?question:question+' Office edit';
      await ask.fill(words);
      await uploaded('work',words);
      await assistant.locator('[data-draft-sync="synced"]').waitFor();
    }
    await assistant.getByRole('button',{name:'Talk',exact:true}).waitFor();
    assert.equal(calls,0);assert.equal(writes,0);
    assert.deepEqual(t.errors,[]);
    console.log('PASS',device,'saved walk typing, objective 1.2, conversation, unsent words, no sends or work edits');
  }finally{await t.browser.close();}
}
