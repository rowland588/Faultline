// Isolated chat → visual process document → Word file. No real provider or customer records.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync, strFromU8} from 'fflate';
import {openApp} from '../lib/tocBrowser.mjs';
for(const width of [1440,390]){
const t=await openApp({width,height:900,mobile:width===390});
const {page}=t;
const cid='word-process-guide';
const title='Incoming shift: batch ticket pairing';
const steps=['Match each batch ticket with its tub.','Place unmatched tickets in the amber tray.','Ask the incoming lead to check the pairing.'];
try {
  page.setDefaultTimeout(65000);
  await t.seed();
  await page.evaluate(async id=>{
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    await db.putStudy(newConversation({id,name:'Handover design',at:Date.now()}));
  },cid);
  const plan=[{ok:true,assistant:{v:1},calls:[{id:'draft-guide',name:'build_report',input:{title,sections:[
    {kind:'text',heading:'Purpose',text:'Keep the batch identity during handover. The team owns the method.'},
    {kind:'process',heading:'The team sequence',text:steps.join('\n')},
    {kind:'text',heading:'Review',text:'Test the routine with the incoming shift. Agree an adjustment together.'},
  ]}}]},{ok:true,reply:'The handover guide is ready.'}];
  await page.route('**/functions/v1/assist',r=>r.fulfill({json:plan.shift()??{ok:false,why:'Unexpected request'}}));
  await t.go('#/ai?c='+cid);
  await page.locator('.ai-box:visible').fill('Create a short training guide for the batch ticket pairing routine, with an illustrated process sequence.');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  const doc=page.locator('[data-report-doc]:visible').first();
  await doc.getByText('The team sequence',{exact:true}).waitFor({timeout:30000});
  const proc=doc.locator('.lm-process').first();
  await proc.waitFor();
  assert.deepEqual(await proc.locator('li strong').allTextContents(),steps);
  const saved=()=>page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts,cid);
  const before=await saved();
  assert.equal(before.reports.length,1);
  const [guide]=before.reports;
  assert.equal(guide.title,title);
  assert.equal(guide.id,await doc.getAttribute('data-report-doc'));
  assert.deepEqual(guide.sections.map(s=>s.kind),['text','process','text']);
  assert.equal(guide.sections[1].text,steps.join('\n'));
  assert.equal(before.actions.length,0);
  await page.reload();
  const ref='convreport:'+guide.id+'@'+guide.version;
  await page.locator('.ai-turns:visible [data-report="'+guide.id+'"]').first().waitFor();
  if(!await doc.isVisible()) await page.locator('[data-show-beside="'+ref+'"]').first().click();
  await proc.waitFor();
  assert.equal(await doc.getAttribute('data-report-doc'),guide.id);
  assert.deepEqual(await proc.locator('li strong').allTextContents(),steps);
  await doc.locator('.ai-report-download summary').click();
  const word=doc.locator('[data-report-docx]');
  assert.ok(await word.isVisible(), 'Word missing from the reopened guide');
  const [dl]=await Promise.all([page.waitForEvent('download'),word.click()]);
  const bytes=await readFile(await dl.path());
  const xml=strFromU8(unzipSync(new Uint8Array(bytes))['word/document.xml']);
  assert.equal((xml.match(/<w:tr>/g)||[]).length,steps.length);
  const rows=[...xml.matchAll(/<w:tr>([\s\S]*?)<\/w:tr>/g)].map(row=>[...row[1].matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map(cell=>cell[1].match(/<w:t\b[^>]*>([^<]*)<\/w:t>/)?.[1]));
  assert.deepEqual(rows,steps.map((text,i)=>[String(i+1),text]));
  assert.ok(xml.includes('Version '+guide.version+' · '));
  assert.ok(dl.suggestedFilename().endsWith(' v'+guide.version+'.docx'));
  assert.deepEqual((await saved()).reports,before.reports);
  assert.equal(plan.length,0);
  if(process.env.LUNA_WORD_PROCESS_FILE)await dl.saveAs(process.env.LUNA_WORD_PROCESS_FILE.replace(/\.docx$/, '-'+width+'.docx'));
  console.log(width,guide.id,guide.version,'PASS ordinary chat → illustrated process preview → editable Word cells, exact saved ordering');
}finally{await t.browser.close();}
}
