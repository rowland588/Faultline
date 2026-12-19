import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

export const request="Luna, look at my operational business control objective. Help me design the Tier 1 meeting system, create the supporting documentation and connect everything to the relevant branches.";

export async function tierOne(t,out,revise=false,inspect){
  const {page}=t;
  const capture=(name,value)=>writeFileSync(out+'/'+name+'.json',JSON.stringify(value,null,2));
  const names=['The shift starts with one plan','Performance gaps are visible','Issues reach the right decision maker','Actions come back to the team','The routine works on every shift'];
  const tasks=['Set the Tier 1 line huddle cadence','Design the visual shift board','Define decision rights and the Tier 2 route','Record and feed back decisions','Verify the routine on the floor'];
  const tree={id:'ops-control',revision:1,title:'Operational business control',customer:'north mill bakery',
    owner_id:'11111111-1111-1111-1111-111111111111',
    plan:{kind:'tree',objective:true,status:'Active',actions:[],history:[],next:'',review:'',note:'',dashboard:'',
      outcome:'Every shift leaves the Tier 1 line huddle with a safe plan, clear decisions and a way to get help.',
      conditions:names.map((text,i)=>({id:'c'+i,text})),steps:tasks.map((what,i)=>({condition:'c'+i,id:'s'+i,what}))}};
  const original=structuredClone(tree);
  await privateDrafts(page);
  await (t.audit??page).evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('North Mill Bakery');setActiveClient('North Mill Bakery');
  });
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
  const assistant=panel.locator('.wa-panel');
  const open=async()=>{
    await workspaceDoor(page,'North Mill Bakery');
    await panel.getByRole('button',{name:'My work',exact:true}).click();
    await panel.locator('.obj-grid > article').filter({hasText:tree.title}).getByRole('button',{name:'Work with Luna'}).click();
  };
  try{
    await t.go('#/ai');await open();
    const ask=async (words,name)=>{
      const box=assistant.getByLabel('Ask about this workspace');
      await box.fill(words);await box.press('Enter');
      await assistant.getByRole('log').getByText('You · '+words,{exact:true}).waitFor({timeout:65000});
      const review=assistant.locator('summary').filter({hasText:'Review draft'}).first();
      if(await review.isVisible()&&!await review.evaluate(el=>el.parentElement.open))await review.click();
      const display=await assistant.innerText();
      capture(name,{words,display});
      console.log('Assistant',display.slice(-1700));
      await page.screenshot({path:out+'/'+name+'.jpg',quality:85});
      assert.deepEqual(tree,original);
    };
    await ask(request,'first');
    if(revise)await ask('Keep the branch links and forms. Compress the huddle to six minutes and revise the time allocations.','revision');
    await inspect?.(assistant);
    const save=assistant.getByRole('button',{name:'Save it',exact:true});
    await save.click({timeout:5000});
    await assistant.getByText(/materials are also in Documents/).last().waitFor({timeout:9000});
    capture('saved',tree);
    assert.equal(tree.plan.materials?.length,1);
    assert.deepEqual(tree.plan.actions,[]);
    assert.deepEqual(tree.plan.steps,original.plan.steps);
    const pack=tree.plan.materials[0];
    if(revise){
      const agenda=pack.pages[0].steps;
      assert.ok(agenda?.length);
      const timings=agenda.map(step=>step.match(/^(\d+)(?:[–-](\d+))?/));
      assert.ok(timings.every(Boolean));
      assert.equal(timings.reduce((sum,[,start,end])=>sum+(end?Number(end)-Number(start):Number(start)),0),6);
    }
    console.log('Saved',pack.title,pack.pages.map(p=>p.heading));
    await page.reload();await open();
    const nav=assistant.getByRole('navigation',{name:'Objective branches'});
    const found=[];
    for(const [i,what] of tasks.entries()){
      const toggle=assistant.locator('.od-toggle');
      if(!await nav.isVisible())await toggle.click();
      await nav.getByRole('button').filter({hasText:what}).click();
      if(!await nav.isVisible())await toggle.click();
      const match=assistant.locator('.od-study').filter({hasText:pack.title});
      if(!await match.count())continue;
      await match.locator(':scope > summary').click();
      const link=pack.origin?.pages?.find(l=>l.node==='s'+i);
      if(link&&await match.getByText(pack.pages[link.page].heading,{exact:true}).first().isVisible())found.push(i+1);
    }
    capture('coverage',found);
    console.log('Reopened from branches',JSON.stringify(found));
    await assistant.getByLabel('Close workspace assistant').click();
    await panel.getByRole('button',{name:'Documents',exact:true}).click();
    const entry=panel.locator('.wa-library summary').filter({hasText:pack.title}).first();
    await entry.click({timeout:10000});
    const edition=panel.locator('.wa-library .mw-pack').filter({hasText:pack.title}).first();
    await edition.getByRole('button',{name:'Prepare client copy'}).click({timeout:6000});
    const picker=page.getByRole('dialog',{name:'Client copy'});
    assert.equal(await picker.locator('input:checked').count(),0);
    for(const input of await picker.getByRole('checkbox').all())await input.check();
    await picker.getByRole('button',{name:/Approve client copy/}).click();
    const paper=page.context().waitForEvent('page',{timeout:12000});
    await picker.getByRole('button',{name:'Print A3'}).click();
    const sheet=await paper;
    await sheet.waitForLoadState('domcontentloaded');await sheet.emulateMedia({media:'print'});
    await sheet.evaluate(()=>document.fonts.ready);
    await sheet.pdf({path:out+'/Tier-1.pdf',printBackground:true,preferCSSPageSize:true});
    await sheet.close();
    assert.deepEqual(found,[1,2,3,4,5]);
  }catch(e){
    capture('diagnostic',{error:e.message,display:(await page.locator('body').innerText()).slice(-2200)});
    throw e;
  }
}
