// Deterministic request and saved-answer regression. No provider call.
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {walkComparisonExam} from '../eval/walk-comparison.mjs';
const t=await openApp({width:1280,height:850});
const {page}=t;
try {
  await t.seed();
  let prompt='';
  await page.route('**/functions/v1/assist',r=>{
    prompt=r.request().postDataJSON().turns.map(t=>t.text).join('\n');
    return r.fulfill({json:{ok:true,reply:'Bread waste fell from 16 kg to 12 kg, a drop of 4 kg. The loaf changed, so the guide adjustment might not explain it. Repeat with the same loaf at comparable throughput.'}});
  });
  const run=await walkComparisonExam(t);
  assert.equal(run.auditScore,'6/6',JSON.stringify(run.audit));
  assert.match(prompt,/"verifiedChanges":\[\{[^}]*"from":16,"to":12,"unit":"kg","difference":4,"direction":"lower"/);
  assert.match(prompt,/rye/);
  assert.match(prompt,/different loaf/);
  assert.equal(run.score,'5/5',run.turns[0].reply);
  // Identical wording is not sufficient if the physical line moved.
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {addLineToFactory}=await import('/src/lib/lines.ts');
    const line=await addLineToFactory('North wrapper 2');
    await db.updateWorkspace({...line,clientName:'Juniper Bakery'});
    const previous=await addLineToFactory('North wrapper 1');
    await db.updateWorkspace({...previous,clientName:'Juniper Bakery'});
    for(const [id,ws] of [['earlier',previous],['current',line]]){
      await db.patchStudy(id,s=>({workspaceId:ws.id}));
    }
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.route('**/functions/v1/assist',r=>{
    prompt=r.request().postDataJSON().turns.map(t=>t.text).join('\n');
    return r.fulfill({json:{ok:true,reply:'The readings are on different lines. We need a matched observation before attributing a change.'}});
  });
  await page.locator('.ai-box:visible').first().fill('Luna, compare the bread waste with the previous walk again.');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText('The readings are on different lines.',{exact:false}).last().waitFor({timeout:25000});
  assert.match(prompt,/"verifiedChanges":\[\]/);
  assert.match(prompt,/confirm the same recorded line or machine/);
  console.log('PASS corrected walk context, customer isolation, verified change and saved advice (simulated reply)');
}finally{await t.browser.close();}
