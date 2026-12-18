import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';

export async function runTree(t,out){
 const {page}=t;
 const rows=[];
 const capture=(name,value)=>writeFileSync(out+'/'+name+'.json',JSON.stringify(value,null,2));
 let step=0;
 page.setDefaultTimeout(24000);
 try {
  await page.evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Northbank Crates');await addCustomer('Sample Metals');setActiveClient('Northbank Crates');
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
  const panel=page.locator('dialog.mw');
  const click=name=>panel.getByRole('button',{name,exact:true}).click({timeout:10000});
  await workspaceDoor(page);
  {
    const requestTree=panel.getByLabel('Ask about this workspace');

    await click('Luna');
    const chat=panel.getByRole('log');
    const result=panel.locator('.wa-result');
    const ask=async text=>{
      ++step;
      await requestTree.fill(text);
      await requestTree.press('Enter');
      await chat.getByText('You · '+text,{exact:true}).last().waitFor({timeout:95000});
      await page.waitForTimeout(380);
      capture('turn-'+step,{question:text,display:await chat.innerText()});
      await page.screenshot({path:out+'/turn-'+step+'.jpg',quality:84});
    };
    await ask('I’m starting Northbank Crates. We wash and return reusable crates for two food producers. I want to promise 1,200 clean crates a week within 90 days, avoid taking on debt and win repeat orders. Help me think this through before we draw the lever tree. What should I challenge first and what do you need to know?');
    assert.equal(rows.length,0);
    await ask('I checked the orders. Correction: 900 a week in total, not 1,200. The other 300 are an enquiry. We have one washer and two people on one shift. The supplier says 60 crates an hour. We have 20 washing hours a week, no timed trial and no agreed hygiene release standard yet. We get £2 per accepted crate. I need at least 40p contribution per accepted crate. Costs are unknown. What would you test before I commit?');
    assert.equal(rows.length,0);
    await ask('Make that lever tree. Give me five things that must be true and practical steps under each. Keep it simple enough to use with the team. Show how we decide whether to promise the volume.');
    assert.equal(rows.length,0);
    await result.waitFor({timeout:7000});
    capture('draft',await result.textContent());
    await ask('Save it');
    await result.getByText('Lever Trees · Saved').waitFor({timeout:12000});
    assert.equal(rows.length,1);
    const first=rows[0];
    assert.equal(first.customer,'northbank crates');
    assert.equal(first.plan.kind,'tree');
    assert.deepEqual(first.plan.actions,[]);
    capture('saved',first);
    console.log('Saved',first.title,first.plan.conditions.length,'conditions and',first.plan.steps.length,'steps, no personal task');
    await page.reload();await workspaceDoor(page);await click('Lever Trees');
    const card=panel.locator('.mw-plan-page').filter({hasText:first.title}).first();
    await card.waitFor();
    capture('reopened',await card.innerText());
    const win=page.context().waitForEvent('page');
    await card.getByRole('button',{name:'Print A3',exact:true}).click();
    const paper=await win;
    await paper.locator('svg').first().waitFor({state:'attached'});
    await paper.emulateMedia({media:'print'});
    await paper.evaluate(()=>document.fonts.ready);
    await paper.pdf({path:out+'/Northbank-Lever-Tree.pdf',printBackground:true,preferCSSPageSize:true});
    await paper.close();
    await card.getByRole('button',{name:'Open visual tree',exact:true}).click();
    await page.waitForTimeout(700);
    await page.screenshot({path:out+'/visual.jpg',quality:92});
    console.log('Reopened saved tree, printed A3 and opened visual view');
  }
 }catch(e){
    capture('stop',{step,reason:e.message,text:(await page.locator('body').innerText()).slice(-2200)});
    await page.screenshot({path:out+'/stop.jpg'});
    throw e;
 }
}
