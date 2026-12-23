// Isolated chat → visual process document → Word file. No real provider or customer records.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync, strFromU8} from 'fflate';
import {openApp} from '../lib/tocBrowser.mjs';
const t=await openApp({width:1440,height:900});
const {page}=t;
const cid='word-process-guide';
const title='Incoming shift: batch ticket pairing';
const steps=['Match each batch ticket with its tub.','Place unmatched tickets in the amber tray.','Ask the incoming lead to check the pairing.'];
try {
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
  await doc.locator('.ai-report-download summary').click();
  const pending=page.waitForEvent('download',{timeout:30000});
  await doc.locator('[data-report-docx]').click();
  const dl=await pending;
  const bytes=await readFile(await dl.path());
  const xml=strFromU8(unzipSync(new Uint8Array(bytes))['word/document.xml']);
  assert.equal((xml.match(/<w:tr>/g)||[]).length,steps.length);
  let prior=-1;
  for(const step of steps){const at=xml.indexOf(step);assert.ok(at>prior,step);prior=at;}
  assert.equal(plan.length,0);
  if(process.env.LUNA_WORD_PROCESS_FILE)await dl.saveAs(process.env.LUNA_WORD_PROCESS_FILE);
  console.log('PASS ordinary chat → illustrated process preview → editable Word cells, exact saved ordering');
}finally{await t.browser.close();}
