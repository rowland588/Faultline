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

  await t.go('#/ai');
  const panel=page.locator('dialog.mw');
  const click=name=>panel.getByRole('button',{name,exact:true}).click({timeout:10000});
  await page.locator('.mw-open').click();await click('Lever Trees');
  await click('+ New Lever Tree');
  await click('Open visual tree');
  await panel.getByLabel('Tree name').fill('Quality');
  const purpose=panel.getByLabel('Purpose',{exact:true});
  await purpose.fill('Reduce giveaway');await purpose.press('Enter');
  const focused=page.locator('textarea:focus');
  await focused.fill('Variation is measured');await focused.press('Enter');
  await focused.fill('Check a batch');await focused.press('Enter');
  await focused.fill('Compare shifts');
  assert.equal(await panel.locator('.vt-step').count(),2);
  assert.ok(await t.wide()<=0);
  const img=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64');
  const uploads=[];
  // One second of synthetic blue frames, 128x72 VP8, with no audio.
  const video=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAKOEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggJ47AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAj0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WI2rTzQPO9me+cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QJ7yGq4JCwgYC6gUiagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WI2rTzQPO9me9nyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z1QM/ngQCjzYEAAIDQBACdASqAAEgAAEcIhYWIhYSIAgICdaoD+AIGpxka6m9xF5YBrqb3EXlgGupvbQD+/00S//xYV/FhX8WFf/FhX/z8zu3F/OYAo5eBAKcA8QEABRCsABgAGFgv9AAIgaaAAKOXgQFNAPEBAAUQrAAYABhYL/QACIGmgACjl4EB9ADxAQAFEKwAGAAYWC/0AAiBpoAAo5eBApsA8QEABRCsABgAGFgv9AAIgaaAAKOXgQNBAPEBAAUQrAAYABhYL/QACIGmgAAcU7trkbuPs4EAt4r3gQHxggGj8IED','base64');
  await page.route('**/storage/v1/object/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    assert.match(path,/\/consultant-evidence\//);
    if(req.method()==='OPTIONS')return route.fulfill({status:204});
    if(req.method()==='POST'){
      uploads.push(path);
      return route.fulfill({json:{Key:path,Id:randomUUID()}});
    }
    if(path===uploads[1])return route.fulfill({body:video,contentType:'video/webm'});
    return route.fulfill({body:img,contentType:'image/png'});
  });
  const attach=async(box,name)=>{
    const details=box.locator('.mw-tree-evidence');
    await details.locator('summary').click();
    await details.locator('input[type=file]').setInputFiles(name==='scales.webm'?{name,mimeType:'video/webm',buffer:video}:{name,mimeType:'image/png',buffer:img});
    await details.getByText(name,{exact:true}).first().waitFor();
    await details.locator('summary').click();
  };
  await attach(panel.locator('.vt-condition').first(),'check-weight.png');
  await click('Branch from 1.1');await focused.fill('Recheck the scales');
  await attach(panel.locator('.vt-step').filter({has:page.getByLabel('Step 1.1.1',{exact:true})}),'scales.webm');
  await attach(panel.locator('.vt-step').filter({has:page.getByLabel('Step 1.2',{exact:true})}),'PRIVATE.png');
  const grade=async(name,percent,practice)=>{
    await click('Status '+name);
    const modal=page.getByRole('dialog',{name:'Grade progress'});
    await modal.getByLabel('Completion (%)').fill(percent);
    await modal.getByRole('combobox',{name:'Practice'}).selectOption({label:practice});
    await modal.getByRole('button',{name:'Apply grade'}).click();
  };
  await grade('Condition 1','10','In its infancy');
  await grade('Step 1.1.1','100','Daily practice');
  await grade('Step 1.2','37','In progress');
  await click('Save tree');
  await panel.getByText('Open visual tree').waitFor();
  const saved=rows.find(s=>s.plan.kind==='tree');
  assert.equal(Object.keys(saved.plan.evidenceLinks).length,3);
  assert.equal(saved.plan.actions.length,0);
  assert.equal(Object.keys(saved.plan.grades).length,3);
  assert.equal(uploads.length,3);
  console.log('PASS uploads linked to stable condition, nested branch and step IDs');
  await click('Evidence');
  await panel.getByRole('heading',{name:'scales.webm'}).waitFor();
  await click('Presentations');
  await panel.getByLabel('Presentation name').fill('Friday review');
  await click('New presentation');
  await click('Add finding');
  await panel.getByRole('button',{name:/scales.webm/}).click();
  await panel.getByLabel(/Include in preview/).check();
  await click('Preview selection (1)');
  assert.doesNotMatch(await panel.innerText(),/PRIVATE\.png|check-weight/);
  assert.equal(uploads.length,3);
  await click('Back to draft');
  await panel.locator('input[type=file]').setInputFiles({name:'review.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\n%%EOF')});
  await panel.getByRole('heading',{name:'review.pdf'}).waitFor();
  assert.equal(rows.find(r=>r.plan.collection?.type==='presentation').plan.collection.entries.length,2);
  console.log('PASS copied reference, separate draft selection and direct file upload');
  await page.goto('about:blank');
  await page.setViewportSize({width:1360,height:880});await t.go('#/ai');
  await page.locator('.mw-open').click();await click('Lever Trees');
  await click('Client review');
  await panel.getByLabel('Quality · Active').check();
  await panel.getByLabel(/Lever Tree · Reduce giveaway/).check();
  await panel.getByLabel(/Variation is measured/).check();
  const boxes=panel.getByRole('checkbox',{name:/Show evidence/});
  await boxes.nth(2).waitFor();
  assert.equal(await boxes.count(),3);
  assert.equal(await panel.locator('input:checked').count(),3);
  await panel.getByLabel(/Show grade 1 · 10%/).check();
  await panel.getByLabel(/Show grade 1.1.1 · 100%/).check();
  await panel.getByLabel(/Show evidence on 1 · check-weight/).check();
  await panel.getByLabel(/Show evidence on 1.1.1 · scales/).check();
  await click('Preview selection');
  assert.equal(await panel.locator('svg [role=button]').count(),2);
  const popup=page.waitForEvent('popup');
  await click('Approve and present');
  const view=await popup;
  await view.getByText('100% · Daily practice',{exact:true}).waitFor();
  await view.getByText('10% · In its infancy',{exact:true}).waitFor();
  assert.doesNotMatch(await view.locator('svg').textContent(),/37%|In progress/);
  for(const [label,file] of [['Variation is measured','check-weight.png'],['1.1.1 Recheck the scales','scales.webm']]){
    await view.getByRole('button',{name:'Evidence for '+label}).click();
    if(file==='scales.webm'){
      const clip=view.locator('dialog video');
      await clip.waitFor();
      await clip.evaluate(async v=>{v.muted=true;await v.play();});
      await view.waitForFunction(()=>document.querySelector('dialog video').currentTime>0);
      console.log('PASS actual WebM playback in nested branch on meeting screen');
    }else{
      await view.locator('dialog img').waitFor();
    assert.equal(await view.locator('dialog img').getAttribute('alt'),file);
    }
    assert.doesNotMatch(await view.content(),/PRIVATE|review.pdf|consultant-evidence/);
    await view.getByRole('button',{name:'Close evidence'}).click();
    await view.locator('dialog').waitFor({state:'detached'});
  }
  await view.close();
  await click('Back');await click('Back');
  await click('My work');await click('+ New workstream');
  await panel.getByLabel('Workstream name').fill('Operations delivery goals');
  await panel.getByLabel('Private notes').fill('PRIVATE PLAN');
  await panel.getByLabel('Finding',{exact:true}).fill('The night shift used a different check weight.');
  await panel.getByLabel('My next step').fill('Run the same weight on both shifts.');
  const support=panel.getByRole('combobox',{name:/Business step/});
  const option=await support.locator('option').filter({hasText:'Recheck the scales'}).first().getAttribute('value');
  await support.selectOption(option);
  await click('Lever Tree');
  assert.equal(await panel.locator('[data-purpose-sheet]').count(),0);
  await panel.getByLabel('What we want to achieve').fill('Make the process repeatable');
  await click('+ Add condition');
  await panel.getByLabel('Condition 1').fill('Verify the first batch');
  await attach(panel.locator('.mw-branches section').first(),'delivery.png');
  await click('Save and present this tree');
  const proof=panel.getByRole('checkbox',{name:/Show evidence on 1 · delivery.png/});
  await proof.waitFor();
  assert.equal(await proof.isChecked(),false);
  await panel.getByLabel(/Verify the first batch/).uncheck();
  assert.equal(await panel.getByRole('button',{name:'Preview selection'}).isDisabled(),true);
  await panel.getByLabel(/Verify the first batch/).check();
  await proof.check();
  await click('Preview selection');
  assert.equal(await panel.locator('svg [role=button]').count(),1);
  assert.doesNotMatch(await panel.innerText(),/PRIVATE PLAN|Quality|check-weight/);
  await click('Back');await click('Back');await click('Cancel');
  await panel.locator('.mw-row').filter({hasText:'Operations delivery goals'}).click();
  await click('Lever Tree');await click('Present this tree');
  await proof.waitFor();assert.equal(await proof.isChecked(),false);
  assert.equal(rows.filter(r=>r.title==='Operations delivery goals').length,1);
  console.log('PASS My work to its own Lever Tree and evidence, no blank review, no duplicate or prior approval reused');
  await click('Back');await click('Cancel');await click('Close');
  await click('Director review');
  await panel.getByText(/The night shift used/).waitFor();
  await panel.getByText(/100% · Daily practice/).waitFor();
  await panel.getByLabel('Include this update').check();
  const show=panel.getByRole('checkbox',{name:/Show scales.webm/});
  await show.waitFor();assert.equal(await show.isChecked(),false);await show.check();
  await click('Preview updates (1)');
  const room=page.waitForEvent('popup');
  await click('Approve and present');const director=await room;
  await director.getByText(/Variation is measured.*Recheck the scales/).waitFor();
  await director.getByText(/The night shift used/).waitFor();
  await director.getByText(/Run the same weight/).waitFor();
  assert.doesNotMatch(await director.content(),/PRIVATE|check-weight.png|delivery.png|consultant-evidence/);
  await director.getByRole('button',{name:'scales.webm'}).click();
  await director.locator('dialog video').waitFor();
  await director.getByText('Close evidence').click();
  await director.getByText('End review').click();
  console.log('PASS director update shows linked need, status, finding, next check and selected clip only');
  assert.deepEqual(t.errors,[]);
  console.log('PASS approval starts empty, tree markers open the selected photo and clip and close on same tree, private files absent');
} catch(e){console.error((await page.locator('body').innerText()).slice(-900));throw e;}
finally{await t.browser.close();}
