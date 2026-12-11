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
let waste=workbook('Waste.xlsx','Kilograms',7);
let modelCalls=0;
try {
  await t.seed();
  await page.route('**/functions/v1/assist',r=>{modelCalls++;return r.abort();});
  await page.route('**/functions/v1/link',r=>r.fulfill({headers:{'content-type':'application/octet-stream','x-link-name':'Waste.xlsx','x-link-resource':'b'.repeat(64),'x-link-etag':encodeURIComponent('"week1"'),'access-control-expose-headers':'x-link-name,x-link-resource,x-link-etag'},body:waste.buffer}));
  await t.go('#/ai');
  await page.getByRole('button',{name:/^Add —/}).tap();
  await page.getByRole('menuitem',{name:'Make a dashboard'}).tap();
  const form=page.locator('.luna-source-flow');
  const input=form.getByLabel('Dashboard workbooks');
  await input.setInputFiles([output,stops]);
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(1).waitFor();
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
  await figure('Kilograms',7);
  await figure('Good units',90);
  assert.equal(await preview.getAttribute('data-artifact-preview'),id);
  const files=page.locator('.luna-update-files');
  await files.locator('summary').tap();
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
  await t.go('#/ai?c='+record.cid+'&work=artifact:'+id);
  await figure('Kilograms',7);
  waste=workbook('Waste.xlsx','Kilograms',9);
  await page.getByRole('button',{name:'Refresh now'}).tap();
  await figure('Kilograms',9);
  await figure('Minutes',20);
  await t.go('#/ai?dashboard=new');
  await form.getByText('Connect your data',{exact:true}).waitFor();
  assert.equal(modelCalls,0);
  console.log('PASS create from two real Excel workbooks; reject a renamed duplicate; add a linked third source; reopen the same mixed-source dashboard with independent delivery modes and exact figures.');
} catch(e) {
  console.error((await page.locator('body').innerText()).slice(-1800));
  throw e;
} finally {await t.browser.close();}
