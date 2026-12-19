import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

// A single study belongs to the named step of an ordinary saved tree. All replies are simulated.
const tree={id:randomUUID(),title:'Bakery losses',revision:4,customer:'sample bakery',owner_id:'11111111-1111-1111-1111-111111111111',
  plan:{kind:'tree',status:'Active',history:[],next:'',review:'',dashboard:'',note:'PRIVATE NOTE',actions:[],
    outcome:'Reduce waste on the bread line',conditions:[{id:'loss',text:'The team can locate waste by run'}],
    steps:[{id:'scope',condition:'loss',what:'Choose comparable runs'},{id:'weigh',condition:'loss',what:'Measure waste on the line'}],
    materials:[{id:randomUUID(),title:'Earlier edition',pages:[{heading:'Earlier study',body:'PRIVATE STUDY',question:'',answer:''}]}]}};
const original=structuredClone(tree);
const title='Bread line waste study';
const turns=[
  ['Make me a line study for branch 1.2',['Run','Waste (kg)']],
  ['Add a location column and split bread and dough in kg',['Run','Location','Bread (kg)','Dough (kg)']],
  ['Actually, use grams for both',['Run','Location','Bread (g)','Dough (g)']],
];
const sent=[],writes=[],rows=[tree];
const width=Number(process.env.WIDTH)||390;
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
try{
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await t.seed();
  await privateDrafts(page);
  await (t.audit??page).evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');setActiveClient('Sample Bakery');
  });
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    const same=key=>query.get(key)==='eq.'+tree[key];
    const scope=same('owner_id')&&same('customer');
    if(req.method()==='GET')return r.fulfill({json:scope?rows:[]});
    writes.push(req.method());
    if(req.method()==='POST'){
      const folder={id:randomUUID(),revision:1,...req.postDataJSON()};
      rows.push(folder);
      return r.fulfill({json:folder});
    }
    if(!scope||!same('id')||!same('revision')||req.method()!=='PATCH')return r.abort();
    Object.assign(tree,req.postDataJSON());
    return r.fulfill({json:tree});
  });
  await page.route('**/functions/v1/assist',async r=>{
    const columns=turns[sent.length]?.[1];
    sent.push(r.request().postDataJSON());
    const material={title,pages:[{heading:'Waste by run',body:'Weigh each loss once. Leave missing readings blank.',columns}]};
    return r.fulfill({json:{ok:true,reply:JSON.stringify({reply:'Use one row per run.',material})}});
  });
  await t.go('#/ai');
  await workspaceDoor(page);
  const panel=page.locator('dialog.mw'),rail=panel.locator('.wa-panel');
  await panel.getByRole('button',{name:'Luna',exact:true}).click();
  const send=async words=>{
    const box=rail.getByLabel('Ask about this workspace');
    await box.fill(words);await box.press('Enter');
    await rail.getByRole('log').getByText('You · '+words,{exact:true}).waitFor({timeout:12000});
  };
  await send('Open the Bakery losses lever tree');
  await rail.getByText(/Opened “Bakery losses”/).waitFor({timeout:6000});
  await send('Make me a line study for branch 1.9');
  await rail.getByRole('log').getByText(/^Luna · .*branch/i).last().waitFor({timeout:6000});
  assert.deepEqual(sent,[]);
  assert.deepEqual(writes,[]);
  for(const [i,[words,columns]] of turns.entries()){
    await send(words);
    assert.equal(sent[i].workspace,'objective');
    const data=JSON.parse(sent[i].turns[0].text.split('\n').at(-1));
    assert.equal(data.question,words);
    assert.equal(data.focus,'1.2');
    assert.deepEqual(data.prior?.[0].columns,turns[i-1]?.[1]);
    const closed=rail.locator('details:not([open]) > summary').filter({hasText:'Review draft'});
    if(await closed.isVisible())await closed.click();
    const draft=rail.getByRole('list',{name:'Draft pages'});
    await draft.waitFor({timeout:6000});
    assert.deepEqual(await draft.locator('.wa-visual-key span').allTextContents(),columns.map((name,k)=>(k+1)+' · '+name));
    assert.deepEqual(writes,[]);
    assert.deepEqual(tree,original);
  }
  assert.doesNotMatch(JSON.stringify(sent),/PRIVATE|Earlier edition/);
  await send('Save it');
  await rail.getByText(/materials are also in Documents/).waitFor({timeout:9000});
  assert.deepEqual(writes,['PATCH']);
  assert.equal(tree.revision,5);
  const [study,...older]=tree.plan.materials;
  assert.deepEqual(older,original.plan.materials);
  for(const key of ['objective','steps','actions','conditions','note'])assert.deepEqual(tree.plan[key],original.plan[key]);
  assert.equal(study.origin.node,'weigh');
  assert.equal(study.origin.subject,tree.plan.steps[1].what);
  assert.deepEqual(study.pages.map(p=>p.columns),[turns[2][1]]);

  await page.reload();await workspaceDoor(page);
  await panel.getByRole('button',{name:'Luna',exact:true}).click();
  await send('Open the lever tree called Bakery losses');
  const edition=rail.locator('.wa-result details').filter({has:page.locator('summary',{hasText:'Print or revise'})});
  await edition.locator(':scope > summary').click({timeout:10000});
  await edition.getByRole('button',{name:'Prepare client copy'}).click();
  const picker=page.getByRole('dialog',{name:'Client copy'});
  await picker.getByRole('checkbox',{name:/Waste by run/}).check();
  await picker.getByRole('button',{name:/Approve client copy/}).click();
  const paper=page.context().waitForEvent('page',{timeout:12000});
  await picker.getByRole('button',{name:'Print A3'}).click();
  const sheet=await paper;
  await sheet.locator('main.sheet').waitFor();
  const pdf=await sheet.pdf({preferCSSPageSize:true,printBackground:true});
  const printed=execFileSync('pdftotext',['-raw','-','-'],{input:pdf,encoding:'utf8'}).replace(/\s+/g,'');
  assert.match(printed,/Wastebyrun.*Location.*Bread\(g\).*Dough\(g\)/i);
  assert.doesNotMatch(printed,/\(kg\)|PRIVATE|Earlieredition|Bakerylosses/i);

  // Fill the actual printed table with synthetic readings. Simulate a transcription with one unclear digit.
  const ref=study.id.replaceAll('-','').slice(0,8).toUpperCase();
  assert.ok(printed.includes(ref));
  await sheet.setViewportSize({width:1450,height:1050});
  const cells=['A7','Packing','125','0'];
  await sheet.locator('tbody tr').first().locator('td').evaluateAll((fields,values)=>{
    fields.forEach((field,i)=>field.textContent=values[i]);
  },cells);
  const photo=await sheet.locator('main.sheet').screenshot();
  await sheet.close();
  await picker.getByRole('button',{name:'Back to private edition'}).click();
  let uploads=0,reads=0;
  await page.route('**/storage/v1/object/**',async r=>{
    const req=r.request();
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    if(req.method()==='POST'){
      uploads++;
      assert.ok(req.postDataBuffer().includes(photo));
      return r.fulfill({json:{Key:new URL(req.url()).pathname,Id:randomUUID()}});
    }
    return r.fulfill({body:photo,contentType:'image/png'});
  });
  await page.route('**/functions/v1/assist',async r=>{
    const data=r.request().postDataJSON();
    reads++;
    assert.equal(data.images?.length,1);
    assert.ok(!JSON.stringify(data.turns).includes(ref));
    const reply={reference:ref,fields:['','','',''],columns:turns[2][1],rows:[[1,'A7','Packing','?','0']]};
    return r.fulfill({json:{ok:true,reply:JSON.stringify(reply)}});
  });
  await edition.getByRole('button',{name:'Return a sheet'}).click();
  const scan=rail.getByRole('dialog',{name:'Return a study sheet'});
  await scan.getByLabel('Photo of completed sheet').setInputFiles({name:'study.png',mimeType:'image/png',buffer:photo});
  await scan.getByRole('button',{name:'Read photo with Luna'}).click();
  await scan.getByText(/1\.2 · Measure waste on the line/).waitFor({timeout:10000});
  const confirm=scan.getByLabel(/I checked the photo/);
  assert.ok(await confirm.isDisabled());
  await scan.getByLabel('Row 1 Bread (g)').fill('125');
  await scan.getByText('Bread (g) · 125 g recorded (1/1 rows)',{exact:true}).waitFor({timeout:5000});
  await scan.getByText('Dough (g) · 0 g recorded (1/1 rows)',{exact:true}).waitFor({timeout:5000});
  await confirm.check();
  assert.equal(uploads,0);
  assert.deepEqual(writes,['PATCH']);
  await scan.getByRole('button',{name:'File in Evidence and link to branch'}).click();
  await rail.getByText(/checked readings filed in Evidence and linked to branch 1\.2/).waitFor({timeout:12000});
  assert.deepEqual(writes,['PATCH','POST','PATCH']);
  const [finding]=rows.find(r=>r.plan.collection?.type==='evidence').plan.collection.entries;
  assert.equal(finding.receipt.document,study.id);
  assert.equal(finding.receipt.node,'weigh');
  assert.equal(finding.receipt.original[0].cells[2],'?');
  assert.deepEqual(finding.receipt.rows[0].cells,cells);
  assert.deepEqual(tree.plan.evidenceLinks,{weigh:[finding.key]});
  assert.deepEqual(tree.plan.actions,[]);
  assert.equal(uploads,1);
  assert.equal(reads,1);
  await send('What came back on branch 1.2?');
  const checked=await rail.getByRole('log').getByText(/^Luna · Branch check/).last().innerText({timeout:10000});
  assert.match(checked,/Bread 125 g/i);
  assert.match(checked,/Dough 0 g/i);
  assert.doesNotMatch(checked,/125 kg|PRIVATE/);
  assert.deepEqual(writes,['PATCH','POST','PATCH']);
  assert.equal(sent.length,3);
  assert.deepEqual(t.errors,[]);
  console.log('PASS unknown branch refused, revised study on 1.2, approved print in grams and checked return to the same branch');
}finally{await t.browser.close();}
