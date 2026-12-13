// Start with an empty conversation. Every source and dashboard is created through the UI.
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { openApp } from '../lib/tocBrowser.mjs';

function workbook(name,column,number) {
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Day','Line',column],[new Date(2026,5,1),'P1',number]]),'Daily');
  return {name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(book,{type:'buffer',bookType:'xlsx'})};
}
const t=await openApp({width:390,height:844,mobile:true,args:['--disable-gpu','--disable-webgl']});
const {page}=t;
page.setDefaultTimeout(25000);
const output=workbook('Production.xlsx','Good units',90);
const stops=workbook('Downtime.xlsx','Minutes',20);
let waste=workbook('Waste.xlsx','Waste kg',7);
let modelCalls=0;
try {
  await t.seed();
  await page.evaluate(async()=>{
    const {activeClientNow}=await import('/src/lib/activeClient.ts');
    const {startVisit}=await import('/src/lib/visits.ts');
    const {client}=await activeClientNow();
    await startVisit({client:client||'Sample factory',site:'Test site'});
  });
  await page.route('**/functions/v1/assist',r=>{modelCalls++;return r.abort();});
  await page.route('**/functions/v1/link',r=>r.fulfill({headers:{'content-type':'application/octet-stream','x-link-name':'Waste.xlsx','x-link-resource':'b'.repeat(64),'x-link-etag':encodeURIComponent('"week1"'),'access-control-expose-headers':'x-link-name,x-link-resource,x-link-etag'},body:waste.buffer}));
  await t.go('#/ai');
  const home=page.locator('[data-home-walk]');
  await home.getByRole('button',{name:/Start line walk/i}).waitFor();
  await home.getByRole('button',{name:/Dashboards/}).tap();
  const shelf=page.locator('[data-dashboard-shelf]');
  await shelf.getByText('Bring your Excel files together', {exact:false}).waitFor();
  await page.getByRole('button',{name:'Notes and chats'}).tap();
  await page.getByRole('dialog').getByRole('button',{name:'Dashboards',exact:true}).tap();
  await shelf.getByRole('button',{name:'Make a dashboard'}).tap();
  const form=page.locator('.luna-source-flow');
  const input=form.getByLabel('Dashboard workbooks');
  await input.setInputFiles([output,stops]);
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
  const header=page.locator('header.nv-top:visible');
  const account=header.getByRole('button',{name:/^Account/i});
  await account.tap();
  const profile=page.getByRole('dialog',{name:'Account',exact:true});
  await profile.getByRole('button',{name:'Close',exact:true}).tap();
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
  await account.tap();await profile.waitFor();await page.keyboard.press('Escape');
  await profile.waitFor({state:'detached'});
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:844});
    await header.getByRole('button',{name:'Notes and chats',exact:true}).tap();
    const chats=page.getByRole('dialog',{name:'Notes & chats',exact:true});
    await chats.getByRole('button',{name:'New chat',exact:true}).tap({trial:true});
    await chats.getByRole('button',{name:'Close',exact:true}).tap();
  }
  await header.getByRole('button',{name:'More options',exact:true}).tap();
  await page.getByRole('menuitem',{name:/^Settings/}).tap();
  const settings=page.getByRole('dialog',{name:'Settings',exact:true});
  await settings.getByRole('button',{name:'Close',exact:true}).tap();
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
  const visit=header.locator('[data-client-switch] button').first();
  const openVisit=page.getByRole('menuitem',{name:/Open visit report/i});
  for (const back of ['browser','header']) {
    await visit.tap();
    await openVisit.tap();
    await page.waitForURL(/#\/visit\//);
    await form.waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Record a problem',exact:true}).tap({trial:true});
    await page.getByRole('button',{name:'Finish collecting',exact:true}).first().tap({trial:true});
    if (back === 'browser') await page.goBack();
    else await header.getByRole('button',{name:/^Back/}).first().tap();
    await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
  }
  await form.getByRole('button',{name:'SharePoint or OneDrive'}).tap();
  const ms=page.getByRole('dialog',{name:'Connect to Microsoft'});
  await ms.waitFor();
  await ms.getByRole('button',{name:'Close',exact:true}).tap();
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
  await form.getByLabel('Dashboard name').fill('Monday operations');
  await form.getByRole('button',{name:'Create dashboard'}).tap();
  const preview=page.locator('[data-artifact-preview]');
  await preview.waitFor();
  const id=await preview.getAttribute('data-artifact-preview');
  const frame=page.frameLocator('[data-artifact-preview]');
  const figure=(label,value)=>frame.locator('.metric-drill').filter({has:frame.getByText(label,{exact:true})}).locator('summary strong').filter({hasText:new RegExp('^'+value+'$')}).first().waitFor();
  await figure('Good units',90);
  await figure('Minutes',20);
  const views=frame.getByRole('group',{name:'Dashboard view'});
  assert.equal(await views.getByLabel('Waste',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Add data',exact:true}).tap();
  await input.setInputFiles({...output,name:'Renamed workbook.xlsx'});
  await form.getByRole('button',{name:'Add to dashboard'}).tap();
  await form.getByRole('alert').filter({hasText:'already included'}).waitFor();
  await form.getByRole('button',{name:'Remove Renamed workbook.xlsx'}).tap();
  await form.getByRole('button',{name:'Paste a file link'}).tap();
  await form.getByLabel('File URL').fill('https://example.com/Waste.xlsx');
  await form.locator('[data-link-read]').tap();
  await form.getByText('Ready · File link',{exact:true}).waitFor();
  await form.getByRole('button',{name:'Add to dashboard'}).tap();
  await figure('Waste kg',7);
  await figure('Good units',90);
  assert.equal(await preview.getAttribute('data-artifact-preview'),id);
  const files=page.locator('.luna-update-files');
  if (await files.getAttribute('open') === null) await files.locator('summary').tap();
  await files.getByText('File link',{exact:true}).waitFor();
  assert.equal(await files.locator('input[type=file]').count(),2);
  const record=await page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const a=await getStandingArtifact(id);
    return {cid:a.conversationId,title:a.title,methods:Object.values(a.recipe.delivery).sort(),tracking:a.tracking};
  },id);
  assert.deepEqual(record.methods,['link','upload','upload']);
  assert.equal(record.tracking,'live');
  assert.equal(record.title,'Monday operations');
  await page.getByRole('button',{name:'Back to Dashboards'}).tap();
  const saved=shelf.getByRole('link',{name:/Monday operations/});
  await saved.waitFor();
  assert.equal(await saved.count(),1);
  await saved.tap();
  assert.equal(new URLSearchParams(page.url().split('?').pop()).get('c'),record.cid);
  await page.getByRole('button',{name:/Talk about this dashboard/i}).waitFor();
  assert.equal(await preview.getAttribute('data-artifact-preview'),id);
  await figure('Waste kg',7);
  await views.getByLabel('Waste',{exact:true}).check();
  assert.equal(await frame.locator('.metric-drill:visible').count(),1);
  waste=workbook('Waste.xlsx','Waste kg',9);
  await page.getByRole('button',{name:'Refresh now'}).tap();
  await figure('Waste kg',9);
  assert.equal(await views.getByLabel('Waste',{exact:true}).count(),1);
  assert.equal(await views.getByLabel('Waste',{exact:true}).isChecked(),true);
  assert.equal(await preview.getAttribute('data-artifact-preview'),id);
  await views.getByLabel('Overview',{exact:true}).check();
  await figure('Minutes',20);
  await page.setViewportSize({width:1440,height:900});
  await page.waitForFunction(()=>matchMedia('(min-width:1100px)').matches && document.querySelector('.ai-work.is-open').getBoundingClientRect().left<document.querySelector('section.ai-main').getBoundingClientRect().left);
  const canvas=await page.locator('.ai-work.is-open').boundingBox();
  const conversation=await page.locator('section.ai-main:visible').boundingBox();
  assert.ok(canvas.width>conversation.width*1.8 && canvas.x<conversation.x,'The dashboard has the main canvas alongside Luna ' + JSON.stringify({canvas,conversation}));
  await page.getByPlaceholder('Ask Luna about this dashboard…').waitFor();
  const askBoard=async (words,label)=>{
    await page.getByPlaceholder('Ask Luna about this dashboard…').fill(words);
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.getByText(label,{exact:true}).first().waitFor();
  };
  await askBoard('Move Waste.xlsx to a separate page called Shift handover','Moved the result and its linked figures to Shift handover.');
  await askBoard('Add film How Pack Weight Spread Creates Giveaway to page Shift handover','Added the film to Shift handover.');
  await askBoard('Add a process diagram to page Shift handover: Inspect -> Weigh -> Record','Added the process diagram to Shift handover.');
  await askBoard('Set page Shift handover to briefing','Applied the briefing layout to Shift handover.');
  await views.getByLabel('Shift handover',{exact:true}).check();
  await figure('Waste kg',9);
  assert.equal(await frame.locator('.metric-drill:visible').count(),1);
  await frame.getByText('Weigh',{exact:true}).waitFor();
  assert.match(await frame.locator('video:visible').getAttribute('src'),/factory-science\/e05\.mp4$/);
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Refresh now'}).tap();
  await figure('Waste kg',9);
  await frame.getByText('Weigh',{exact:true}).waitFor();
  const edition=await page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const a=await getStandingArtifact(id);
    return {id:a.id,pages:a.recipe.pages,html:a.html.includes('factory-science/e05.mp4')};
  },id);
  assert.equal(edition.id,id);
  assert.deepEqual(edition.pages.map(p=>[p.name,p.layout,p.films,p.steps]),[['Shift handover','briefing',['e05'],['Inspect','Weigh','Record']]]);
  assert.equal(edition.html,true);
  const receipt=await page.evaluate(async({id,cid})=>{
    const {runCall}=await import('/src/capabilities/registry.ts');
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const run=(edits,role={})=>runCall({conversationId:cid,now:Date.now(),...role},
      {id:crypto.randomUUID(),name:'compose_dashboard',input:{artifactId:id,edits}},{confirmed:false});
    const before=await getStandingArtifact(id);
    const refused=await run([{op:'create',page:'Unsaved'},{op:'move',subject:'Unknown',page:'Unsaved'}]);
    const denied=await run([{op:'create',page:'Read-only'}],{level:'client'});
    const after=await getStandingArtifact(id);
    const saved=await run([{op:'create',page:'Site meeting'},{op:'layout',page:'Site meeting',subject:'wallboard'}]);
    if (!saved.ok) throw new Error('Composition tool refused: '+saved.why);
    return {failed:!refused.ok,denied:!denied.ok,unchanged:JSON.stringify(before.recipe.pages)===JSON.stringify(after.recipe.pages),
      saved:saved.ok && saved.data.artifactId===id && saved.data.pages.some(p=>p.name==='Site meeting' && p.layout==='wallboard')};
  },{id,cid:record.cid});
  assert.deepEqual(receipt,{failed:true,denied:true,unchanged:true,saved:true});
  await page.setViewportSize({width:1440,height:900});
  await askBoard('Undo the last page edit','Restored the previous page layout using the current data.');
  await views.getByLabel('Site meeting',{exact:true}).waitFor({state:'detached'});
  await views.getByLabel('Shift handover',{exact:true}).check();
  await figure('Waste kg',9);
  const addition=await page.evaluate(async({id,cid})=>{
    const {runCall}=await import('/src/capabilities/registry.ts');
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const original=await getStandingArtifact(id);
    const binding=original.recipe.queries.find(q=>q.source.name==='Waste.xlsx');
    const ctx={conversationId:cid,now:Date.now()};
    const call=(name,input)=>runCall(ctx,{id:crypto.randomUUID(),name,input},{confirmed:false});
    const answer=await call('query_data',{source:binding.source.sourceId ?? binding.source.id,title:'Recorded waste by line',sheet:'Daily',groupBy:['Line'],measures:[{op:'sum',column:'Waste kg'}]});
    if(!answer.ok)throw Error(answer.why);
    const input={title:original.title,artifactId:id,resultIds:[answer.data.resultId]};
    const appended=await call('save_dashboard',input);
    if(!appended.ok)throw Error(appended.why);
    const repeat=await call('save_dashboard',input);
    if(!repeat.ok)throw Error(repeat.why);
    const newest=await getStandingArtifact(id);
    return {same:original.id===appended.data.artifactId && original.id===repeat.data.artifactId,
      count:newest.recipe.queries.filter(q=>q.id===answer.data.resultId).length,
      retained:newest.recipe.pages.some(p=>p.name==='Shift handover')};
  },{id,cid:record.cid});
  assert.deepEqual(addition,{same:true,count:1,retained:true});
  await t.go('#/ai?dashboard=new');
  await form.getByText('Connect your data',{exact:true}).waitFor();
  await visit.tap();await openVisit.tap();
  await page.waitForURL(/#\/visit\//);
  await page.getByRole('button',{name:'Finish collecting',exact:true}).first().waitFor();
  assert.equal(modelCalls,0);
  console.log('PASS create from two real Excel workbooks; reject a renamed duplicate; add a linked third source; reopen the same mixed-source dashboard with exact figures, a multimedia handover page, atomic layout edits, permission checks and undo on the same dashboard.');
} catch(e) {
  console.error((await page.locator('body').innerText()).slice(-1800));
  throw e;
} finally {await t.browser.close();}
