// Two actual replies from the isolated North Mill example in run 50518380931.
// Replay without a provider. A green navigation test once printed the old ten-minute agenda.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {tierOne} from '../eval/tier-one.mjs';
import {openApp} from '../lib/tocBrowser.mjs';

const replies=JSON.parse(readFileSync(new URL('../eval/tier-one-example.json',import.meta.url),'utf8'));
const out=mkdtempSync(join(tmpdir(),'tier-revision-'));
console.log('Revision files',out);
const t=await openApp({width:390,height:844,mobile:true});
try{
  await t.seed();
  let calls=0;
  await t.page.route('**/functions/v1/assist',async route=>{
    const body=route.request().postDataJSON();
    assert.equal(body.workspace,'objective');
    const reply=replies[calls++]??{material:{pages:[{heading:'Broken',body:'Rejected',steps:['Only one']}]},reply:'Incomplete.'};
    return route.fulfill({json:{ok:true,reply:JSON.stringify(reply)}});
  });
  await tierOne(t,out,true,async assistant=>{
    const box=assistant.getByLabel('Ask about this workspace');
    await assistant.getByText('Agree one safe plan in six minutes',{exact:true}).first().waitFor({timeout:6000});
    // A third malformed edit must not silently save the previous version.
    await box.fill('Change the board again');await box.press('Enter');
    const restore=assistant.getByRole('button',{name:'Keep earlier draft',exact:true});
    await restore.waitFor({timeout:6000});
    assert.equal(await assistant.getByRole('button',{name:'Save it',exact:true}).count(),0);
    await box.fill('Save it');await box.press('Enter');
    await assistant.getByText(/latest edit failed.*before saving/).last().waitFor({timeout:6000});
    await restore.click();
  });
  assert.equal(calls,3);
  const [pack]=JSON.parse(readFileSync(join(out,'saved.json'),'utf8')).plan.materials;
  const expected=replies[1].material;
  assert.equal(pack.title,expected.title);
  assert.equal(pack.pages.length,expected.pages.length);
  const flat=s=>s.replace(/\s+/g,'');
  const info=execFileSync('pdfinfo',[join(out,'Tier-1.pdf')],{encoding:'utf8'});
  assert.match(info,/Pages:\s+5\b/);
  assert.match(info,/Page size:.*A3/);
  const paper=flat(execFileSync('pdftotext',['-raw',join(out,'Tier-1.pdf'),'-'],{encoding:'utf8'}));
  for(const [i,{at,...page}] of expected.pages.entries()){
    assert.equal(pack.origin.pages.find(link=>link.page===i)?.node,'s'+(Number(at.split('.')[0])-1));
    assert.deepEqual(pack.pages[i],{answer:'',...page});
    for(const text of [page.heading,...page.steps??[],...page.columns??[]])assert.ok(paper.includes(flat(text)),text);
  }
  assert.equal(pack.pages[0].steps.reduce((total,s)=>total+parseInt(s,10),0),6);
  for(const i of [1,3,4])assert.ok(pack.pages[i].columns.includes('Issue ID'));
  console.log('PASS saved and printed six-minute plan, shared issue IDs and revision recovery');
}finally{await t.browser.close();}
