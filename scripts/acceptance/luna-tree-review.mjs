import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openApp} from '../lib/tocBrowser.mjs';

const width=Number(process.env.WIDTH)||390;
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
const rows=['Shift basics','Unrelated design'].map(title=>({title,id:randomUUID(),customer:'sample bakery',owner_id:'11111111-1111-1111-1111-111111111111',revision:4,plan:{kind:'tree',actions:[],status:'Active',history:[],next:'',review:'',dashboard:'',outcome:'Shifts resolve recurring faults before handover',note:'PRIVATE SENTINEL',conditions:[{id:'loss',text:'Stops are visible'},{id:'work',text:'Run a shift meeting'}],steps:[{id:'old',condition:'loss',what:'List repeat stops'},{id:'old2',condition:'work',what:'Review repeat stops'},{id:'close',condition:'work',parent:'old2',what:'Check next shift for recurrence'}]}}));
try {
  await t.seed();
  await (t.audit??page).evaluate(async()=>{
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
  const panel=page.locator('dialog.mw');
  const click=name=>panel.getByRole('button',{name,exact:true}).click({timeout:10000});
  await workspaceDoor(page);
  {
    await click('Luna');
    const rail=panel.locator('.wa-panel');
    const box=rail.getByLabel('Ask about this workspace');
    const sent=[];
    await page.route('**/functions/v1/assist',async r=>{
      const body=r.request().postDataJSON();
      sent.push({mode:body.workspace,text:body.turns.map(t=>t.text).join('')});
      const answer=sent.length===1?'Branch 2 describes a meeting. Use “Repeat stops stay resolved across shifts”. Add a handover step so the next team knows when to escalate.':JSON.stringify({reply:'Proposed wording.',edits:[{op:'rename',at:'2',text:'Repeat stops stay resolved across shifts'},{op:'add',at:'2',text:'At handover name the next check and who to call if the fault recurs.'}]});
      await r.fulfill({json:{ok:true,reply:answer}});
    });
    const send=async text=>{await box.fill(text);await box.press('Enter');await rail.getByRole('log').getByText('You · '+text,{exact:true}).last().waitFor({timeout:12000});};
    const original=structuredClone(rows);
    await send('Open the Unrelated design lever tree');
    await rail.getByText(/Opened “Unrelated design”/).waitFor({timeout:7000});
    await send('What do you think of the Shift basics lever tree?');
    assert.deepEqual(rows,original);
    assert.match(sent[0].text,/Shift basics/);
    assert.equal(sent[0].mode,'discussion');
    const review=sent[0].text;
    console.log('Snapshot',review.length,'characters. Contains missing evidence priority',review.includes('No direct evidence linked'));
    assert.doesNotMatch(review,/PRIVATE SENTINEL|Unrelated design|priorityExamples|No direct evidence linked|fileLinks|agreements|privateWork|savedReview/);
    assert.match(review,/Shifts resolve recurring faults before handover/);
    assert.match(review,/2.1.1.*Check next shift for recurrence/);
    assert.match(review,/Run a shift meeting/);
    assert.match(review,/Write a proposed condition and the practical steps/);
    assert.match(review,/condition.*step/i);
    await send('Yes, do that.');
    assert.equal(sent[1].mode,'tree');
    assert.match(sent[1].text,/Repeat stops stay resolved/);
    assert.doesNotMatch(sent[1].text,/PRIVATE SENTINEL|Unrelated design/);
    assert.deepEqual(rows,original);
    const preview=rail.getByRole('list',{name:'Proposed tree'});
    await preview.waitFor({timeout:6000});
    assert.match(await preview.innerText(),/Check next shift for recurrence/);
    assert.match(await preview.innerText(),/2\.2/);
    assert.deepEqual(await preview.locator('small').allTextContents(),['Reworded','Added']);
    const field=await box.boundingBox();
    assert.ok(field&&field.y>=0&&field.y+field.height<=await page.evaluate(()=>innerHeight));
    assert.ok(await t.wide()<=0);
    await rail.getByText('Review changes (2)',{exact:true}).click();
    await rail.getByText(/Run a shift meeting → Repeat stops/).waitFor();
    await rail.getByText('Review changes (2)',{exact:true}).click();
    await send('Save the changes');
    await rail.getByText('Lever Trees · Saved').waitFor({timeout:9000});
    assert.equal(await rail.locator('details.wa-tree[open]').count(),0);
    assert.equal(rows[0].plan.conditions[1].text,'Repeat stops stay resolved across shifts');
    assert.deepEqual(rows[0].plan.steps.slice(0,3),original[0].plan.steps);
    assert.equal(rows[0].plan.steps.length,4);
    assert.equal(rows[0].plan.steps[3].condition,'work');
    assert.match(rows[0].plan.steps[3].what,/At handover/);
    assert.deepEqual(rows[0].plan.actions,[]);
    assert.deepEqual(rows[1],original[1]);
    assert.equal(sent.length,2);
    assert.deepEqual(t.errors,[]);
    console.log('PASS scoped design review, simulated reply, proposed change, separate confirmation, retained children');
  }
}finally{await t.browser.close();}
