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
  console.log('PASS corrected walk context, customer isolation, verified change and saved advice (simulated reply)');
}finally{await t.browser.close();}
