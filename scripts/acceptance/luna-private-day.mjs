import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openApp} from '../lib/tocBrowser.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
const rows=[];
try {
  await t.seed();
  await page.evaluate(async()=>{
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
  const owner_id='11111111-1111-1111-1111-111111111111';
  const base={status:'Active',next:'',review:'',history:[],note:'Never send this',actions:[],steps:[],conditions:[]};
  rows.push({id:'t',customer:'sample bakery',title:'Reduce loss',revision:1,owner_id,plan:{...base,kind:'tree',outcome:'Reduce loss',conditions:[{id:'c',text:'Weigh consistently'}],steps:[{id:'s',condition:'c',what:'Use agreed method'}]}});
  const original=JSON.stringify(rows);
  let prompt='';
  await page.route('**/functions/v1/assist',async r=>{
    prompt=r.request().postDataJSON().turns.map(x=>x.text).join('');
    return r.fulfill({json:{ok:true,reply:'Check the method first.'}});
  });
  await t.go('#/ai');
  const home=page.locator('[data-associate-home]');
  await home.locator('.associate-date').getByText('Sample Bakery').waitFor();
  const panel=page.getByRole('dialog',{name:'My daily briefing'});
  const open=()=>home.getByRole('button',{name:/My daily briefing/}).click();
  const say=async words=>{
    await page.locator('textarea[placeholder^="Ask Luna"]:visible').first().fill(words,{timeout:8000});
    await page.locator('button.ai-send:visible').first().click();
  };
  await say('Morning Luna, where are we?');
  await panel.getByText(/1 proposed step across/).waitFor({timeout:12000});
  assert.doesNotMatch(await panel.innerText(),/Never send this/);
  assert.equal(await panel.locator('.day-stats b').allTextContents().then(v=>v.join(',')),'0,0,0');
  await panel.getByText('Back to Luna').click();
  await say('Update the Reduce loss tracker to Engineering visited today');
  await page.waitForTimeout(550);assert.equal(JSON.stringify(rows),original);
  rows.push({id:'w',owner_id,customer:'sample bakery',title:'Private investigation',revision:1,plan:{...base,kind:'work',next:'Compare shifts',supports:'t/s',actions:[{id:'a',what:'Check sample',who:'Sam',due:'2020-01-01',done:false}]}});
  rows.push({id:'x',owner_id,customer:'sample produce',title:'Other site',revision:1,plan:{...base,kind:'work'}});
  await open();
  await panel.getByText(/Supports · Reduce loss/).waitFor();
  await panel.getByText('Discuss my day with Luna').click();
  await panel.getByLabel('Ask about my day').fill('What is next?');
  await panel.getByRole('button',{name:'Send',exact:true}).click();
  await panel.getByText(/Check the method first/).waitFor({timeout:12000});
  assert.match(prompt,/Check sample/);assert.match(prompt,/Use agreed method/);
  assert.doesNotMatch(prompt,/Never send this|Other site/);
  assert.ok(await t.wide()<=0);
  await panel.getByText('Client preview',{exact:true}).click();
  const workspace=page.locator('dialog.mw');
  const workspaceHome=async()=>{
    await workspace.locator('.mw-home').waitFor();
    const sections=await workspace.locator('.mw-home button').evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-label')));
    assert.deepEqual(sections.sort(),['My work','Lever Trees','Data & analysis','Line walks','Conversations',
      'Projects & tools','Documents','Artifacts','Evidence'].sort());
  };
  await workspace.getByText('Approve and present').waitFor({timeout:8000});
  assert.doesNotMatch(await workspace.innerText(),/Check sample|Private investigation|Compare shifts|Never send this/);
  await workspace.getByText('Back',{exact:true}).click();await workspace.getByText('Back',{exact:true}).click();
  await workspace.getByText('Close',{exact:true}).click();
  await workspaceHome();
  await workspace.getByRole('button',{name:'Exit workspace',exact:true}).click();
  await workspace.waitFor({state:'hidden'});
  await page.locator('.nv-client-b:visible').first().click();
  await page.getByRole('menuitemradio',{name:'Sample Bakery'}).click();
  await home.locator('.associate-date').getByText('Sample Bakery').waitFor();
  await open();await panel.getByText('Private investigation',{exact:false}).last().click();
  assert.equal(await workspace.getByLabel('Workstream name').inputValue(),'Private investigation');
  await workspace.getByText('Cancel',{exact:true}).click();
  await workspace.getByText('Close',{exact:true}).click();
  await workspaceHome();
  await workspace.getByRole('button',{name:'Exit workspace',exact:true}).click();
  await workspace.waitFor({state:'hidden'});
  await page.locator('.nv-client-b:visible').first().click();
  await page.getByRole('menuitemradio',{name:'Sample Bakery'}).click();
  await home.locator('.associate-date').getByText('Sample Bakery').waitFor();
  await open();
  await page.evaluate(async()=> (await import('/src/lib/activeClient.ts')).setActiveClient('Sample Produce'));
  await panel.waitFor({state:'hidden'});await home.locator('.associate-date').getByText('Sample Produce').waitFor();
  await open();await panel.getByText(/Other site/).waitFor();
  assert.doesNotMatch(await panel.innerText(),/Reduce loss|Compare shifts|Private investigation/);
  console.log('PASS morning, same-name protection, private discussion, client preview, direct workstream and customer switch');
} catch(e){console.error((await page.locator('body').innerText()).slice(-660));throw e;}
finally{await t.browser.close();}
