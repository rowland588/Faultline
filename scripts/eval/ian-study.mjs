import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

import {writeFileSync} from 'node:fs';
// Real UI and provider, synthetic records only. The test never supplies a reply.
export async function runStudy(t,out){
 const {page}=t;
 const dir=out+'/ian-';
 const rows=[{id:randomUUID(),owner_id:'11111111-1111-1111-1111-111111111111',customer:'sample bakery',revision:1,title:'Waste reduction',
   plan:{kind:'tree',status:'Active',objective:true,next:'',review:'',note:'',dashboard:'',outcome:'Locate and reduce avoidable waste',actions:[],history:[],
    conditions:[{id:'loss',text:'Losses are visible at the point of waste'},{id:'tests',text:'Changes are tested on matched runs'}],
    steps:[{condition:'loss',id:'scope',what:'Agree the collection window'},{condition:'loss',id:'study',what:'Record waste by location'},
           {condition:'tests',id:'check',what:'Compare the same product and shift'}]}}];
 const record=(name,data)=>writeFileSync(dir+name+'.json',JSON.stringify(data,null,2));
 try{
  await page.evaluate(async()=>{await import('/src/db.ts');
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


  const shot=async name=>{await page.waitForTimeout(330);await page.screenshot({path:dir+name+'.jpg',quality:89});console.log(name)};
  page.setDefaultTimeout(24000);
  await page.goto('about:blank');await t.go('#/ai');
  await workspaceDoor(page);
  const panel=page.locator('dialog.mw');
  const click=async name=>{
    const button=panel.getByRole('button',{name,exact:true});
    if(['Client review','Client pack','Strategy map','Open briefing →','Create with Luna','Preview for client','Delete Lever Tree'].includes(name)&&!await button.first().isVisible()){
      const group=['Preview for client','Delete Lever Tree'].includes(name)?'.mw-tree-heading':'.mw-launch';
      const more=panel.locator(group+' details.mw-options:not([open]) summary').first();
      if(await more.isVisible())await more.click();
    }
    await button.click({timeout:15000});
  };
  await page.waitForTimeout(500);


  await click('My work');
  const objectives=panel.getByRole('region',{name:'My objectives'});
  const newPlan=()=>rows.find(r=>r.title==='Waste reduction').plan;
  const card=objectives.locator('.obj-grid > article').filter({hasText:'Waste reduction'});
  await card.waitFor();await shot('start');
  await card.getByRole('button',{name:'Work with Luna'}).click();
  const assistant=panel.getByRole('complementary',{name:'Private workspace assistant'});
  const box=assistant.getByLabel('Ask about this workspace');
  const sayObjective=async words=>{
    await box.fill(words);await box.press('Enter');
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.wa-panel textarea')).some(t=>t.value===''),undefined,{timeout:135000});
  };
  const desk=assistant.getByRole('region',{name:'Objective Lever Tree'});
  const toggle=desk.locator('.od-toggle');
  const seeTree=async()=>{if(await toggle.isVisible())await toggle.click();};


  const draft=assistant.locator('summary').filter({hasText:'Review draft'}).first();
  const discuss=async (words,name)=>{
    const response=page.waitForResponse(res=>res.url().endsWith('/functions/v1/assist'),{timeout:140000});
    await Promise.all([sayObjective(words),response]);
    await page.waitForTimeout(1200);
    if(await draft.isVisible()&&!await draft.evaluate(n=>n.parentElement.open))await draft.click();
    await shot(name);
    record(name,{request:words,display:await assistant.innerText()});
  };
  await discuss('Luna, for branch 1.2 make Ian a simple waste study sheet. I want to know where the waste is happening and how many kg.','first');
  await discuss('Keep it to one printable page. Make sure Ian can separate bread and dough. Use just three columns for location, waste type and waste in kg. One row per collection.','revision');
  await draft.waitFor();
  await sayObjective('Put that in documents and I’ll print it off');
  await assistant.locator('summary').filter({hasText:'Document, slides or video'}).first().waitFor();
  const issuedSheet=newPlan().materials[0],ref=issuedSheet.id.replaceAll('-','').slice(0,8).toUpperCase();
  record('issue',issuedSheet);
  console.log('Saved edition',ref,issuedSheet.title,JSON.stringify(issuedSheet.pages));
  const branchId=issuedSheet.origin.node;
  assert.equal(branchId,'study');
  await seeTree();
  const issuedStudy=desk.locator('.od-study').first();
  await issuedStudy.locator(':scope > summary').click();
  await issuedStudy.getByRole('button',{name:'Prepare client copy'}).click();
  const sheetPicker=issuedStudy.getByRole('dialog',{name:'Client copy'});

  const pageIndex=issuedSheet.pages.findIndex(p=>p.columns?.length);
  assert.ok(pageIndex>=0,'No observation table in the saved material');
  await sheetPicker.getByLabel(new RegExp('Include '+(pageIndex+1)+' ')).check();
  await sheetPicker.getByRole('button',{name:/Approve client copy/}).click();
  const [issuedDownload]=await Promise.all([page.waitForEvent('download'),sheetPicker.getByRole('button',{name:'Client document'}).click()]);
  const issuedHtml=await readFile(await issuedDownload.path(),'utf8');

  assert.ok(issuedHtml.includes(ref)&&issuedHtml.includes('<table'));
  writeFileSync(dir+'issued.html',issuedHtml);
  const print=await t.ctx.newPage();
  await print.setViewportSize({width:1496,height:1050});
  await print.setContent(issuedHtml);await print.emulateMedia({media:'print'});
  await print.pdf({preferCSSPageSize:true,format:'A3',landscape:true,printBackground:true,path:dir+'blank.pdf'});
  console.log(await print.locator('.sheet').innerText());
  const date=new Date(),due=new Date(date.getTime()+2*86400000).toISOString().slice(0,10);

  const fields=[date.toISOString().slice(0,10),'Unit 2','Days','Ian'];
  const entries=[['Packing','Bread','2.4'],['Sealer','Dough','1.1'],['Infeed','Bread','0']];
  const headings=issuedSheet.pages[pageIndex].columns;
  const map=headings.map(h=>/kg/i.test(h)?2:/where|area|location|point|place|station/i.test(h)?0:/waste|type|stream|bread|material/i.test(h)?1:-1);
  assert.deepEqual([...map].sort(),[0,1,2]);
  const lines=entries.map(row=>map.map(i=>row[i]));
  record('answer-key',{fields,ref,headings,lines});
  await print.evaluate(({fields,lines})=>{
    const ink=(cell,v)=>{const text=document.createElement('i');text.style.cssText='font-family:Georgia,serif;font-size:19px;color:#1c42ab;margin-left:18px';text.textContent=v;cell.appendChild(text)};
    document.querySelectorAll('.write span').forEach((el,i)=>ink(el,fields[i]));
    document.querySelectorAll('tbody tr').forEach((row,i)=>{if(lines[i])row.querySelectorAll('td').forEach((td,j)=>ink(td,lines[i][j]))});

  },{fields,lines});
  const returnPhoto=await print.locator('.sheet').screenshot({path:dir+'sample.jpg',quality:90});
  await print.close();
  await sheetPicker.getByRole('button',{name:'Back to private edition'}).click();
  await issuedStudy.getByText('Record handover').click();
  await issuedStudy.getByLabel('Who is doing this?').fill('Ian');
  await issuedStudy.getByLabel('Return date').fill(due);
  await issuedStudy.getByLabel('Handover status').selectOption('In progress');
  await issuedStudy.getByRole('button',{name:'Save handover'}).click();
  await issuedStudy.locator(':scope > summary').getByText(/In progress · Ian/).waitFor();
  if(await toggle.isVisible())await toggle.click();

  await shot('handover');
  await assistant.getByLabel('Close workspace assistant').click();
  await click('Documents');
  await panel.locator('.wa-library summary').filter({hasText:issuedSheet.title}).first().waitFor();
  await shot('documents');
  let uploads=0;
  await page.route('**/storage/v1/object/**',async r=>{
    const req=r.request();
    assert.match(req.url(),/consultant-evidence/);
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    if(req.method()==='POST'){
      uploads++;
      assert.ok(req.postDataBuffer().includes(returnPhoto));
      return r.fulfill({json:{Key:new URL(req.url()).pathname,Id:randomUUID()}});
    }
    return r.fulfill({body:returnPhoto,contentType:'image/jpeg'});
  });
  await page.clock.setFixedTime(new Date(date.getTime()+172800000));await page.reload();await workspaceDoor(page);await click('My work');
  await card.getByRole('button',{name:'Work with Luna'}).click();

  await assistant.getByRole('button',{name:'Return a sheet'}).click();
  const scan=assistant.getByRole('dialog',{name:'Return a study sheet'});
  const loadImage=async()=>{
    await scan.getByLabel('Photo of completed sheet').setInputFiles({name:'study.jpg',mimeType:'image/jpeg',buffer:returnPhoto});
    await scan.getByRole('button',{name:'Read photo with Luna'}).click();
  };
  await loadImage();

  await scan.getByText(/1.2 · Record waste by location/).waitFor({timeout:130000});
  await shot('read');
  const check=scan.getByLabel(/I checked the photo/);
  const comparisons=[];
  const compare=async (label,expected)=>{
    const field=scan.getByLabel(label,{exact:true});
    const actual=await field.inputValue();
    comparisons.push({label,expected,actual});
    if(expected!==actual)await field.fill(expected);
  };
  for(const [i,label] of ['Date','Area / line','Shift','Observer'].entries())await compare(label,fields[i]);
  for(const [n,line] of lines.entries())for(const [i,x] of line.entries())
    await compare('Row '+(n+1)+' '+headings[i],x);
  record('comparison',comparisons);
  console.log('Checked against the filled sheet',JSON.stringify(comparisons));
  assert.equal(await scan.locator('input[aria-label^="Row "]').count(),9);
  await scan.getByText(/3.5 kg recorded .3.3 rows./).waitFor();
  await check.scrollIntoViewIfNeeded();await shot('review');
  await check.check();
  assert.equal(uploads,0);
  await scan.getByRole('button',{name:'File in Evidence and link to branch'}).click();
  await assistant.getByText(/checked readings filed in Evidence and linked to branch 1.2/).waitFor({timeout:12000});
  const returned=rows.find(r=>r.plan.collection?.type==="evidence").plan.collection.entries.find(f=>f.receipt?.document===issuedSheet.id);
  assert.equal(returned.receipt.node,branchId);

  record('evidence',{excerpt:returned.excerpt,receipt:returned.receipt,handoffs:newPlan().handoffs,links:newPlan().evidenceLinks});
  assert.deepEqual(returned.receipt.rows.map(r=>r.cells),lines);
  assert.deepEqual(returned.receipt.fields,fields);
  assert.match(returned.excerpt,/3.5 kg recorded/);
  assert.deepEqual(newPlan().evidenceLinks[branchId],[returned.key]);
  assert.equal(newPlan().handoffs[0].status,'Returned');
  assert.equal(newPlan().handoffs[0].document,issuedSheet.id);
  assert.equal(uploads,1);
  await shot('filed');
  await page.reload();await workspaceDoor(page);await click('Evidence');
  await panel.getByText(/3.5 kg recorded/).first().scrollIntoViewIfNeeded();
  await shot('evidence');
  console.log('Verified the saved return against 1.2, total 3.5 kg, handover returned.');
 }catch(e){
   await page.screenshot({path:dir+'stop.jpg'}).catch(()=>{});
   record('stop',{reason:e.message,visible:(await page.locator('body').innerText()).slice(-2400)});
   throw e;
 }
}
