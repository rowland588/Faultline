// Exercise what the model can actually see. The response is a fixture, not an accuracy claim.
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {syntheticVoice} from '../lib/syntheticVoice.mjs';

async function exercise(width,source,correction,question){
  const t=await openApp({width,height:width===390?844:900,mobile:width===390});
  const {page}=t;
  try{
    await t.seed();
    await page.addInitScript(syntheticVoice);
    await page.evaluate(syntheticVoice);
    await page.route('**/api/luna-speak',r=>r.fulfill({json:{ok:false,key:false}}));
    const requests=[];
    await page.route('**/functions/v1/assist',r=>{
      requests.push(r.request().postDataJSON());
      return r.fulfill({json:{ok:true,reply:'Fixture response '+requests.length+'.'}});
    });
    const id='long-context-'+width;
    const original=await page.evaluate(async ({id,source,correction})=>{
      const db=await import('/src/db.ts');
      const {newConversation}=await import('/src/colleague/conversation.ts');
      const at=Date.now()-30000;
      const s=newConversation({id,at,name:'Production handover'});
      const texts=['Checks completed. '.repeat(950)+source+' Signatures collected.'.repeat(630),
        'Understood.',correction,'Thanks for correcting that.',
        ...Array.from({length:84},(_,i)=>i%2?'Acknowledged.':'Routine inspection logged.')];
      s.facts.turns=texts.map((text,i)=>({id:'entry-'+i,at:at+i,kind:i%2?'reply':'typed',text}));
      await db.putStudy(s);
      return texts;
    },{id,source,correction});
    await t.go('#/ai?c='+id);
    const box=page.locator('.ai-box:visible').first();
    await box.fill(question);
    const start=Date.now();
    const count=requests.length;
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.getByText('Fixture response '+(count+1)+'.',{exact:false}).last().waitFor();
    const elapsed=Date.now()-start;
    const turns=requests[count].turns;
    const match=turns.findIndex(r=>r.text.includes(source));
    const update=turns.findIndex(r=>r.text.includes(correction));
    const saved=await page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts.turns,id);
    assert.deepEqual(saved.slice(0,original.length).map(r=>r.text),original);
    assert.equal(saved.filter(r=>r.text===question).length,1);
    assert.ok(turns.every(r=>r.text.length<=12000));
    assert.equal(requests.length,count+1);
    const draft='Keep this draft until I finish checking the figures.';
    await box.fill(draft);
    await page.getByRole('button',{name:'Voice conversation',exact:true}).click();
    await page.locator('[data-voice-chat]:visible').click();
    await box.waitFor();
    const retained=await box.inputValue()===draft;
    await page.waitForFunction(()=>document.activeElement?.matches('.ai-box'),null,{timeout:4000});
    const focused=await box.evaluate(el=>document.activeElement===el);
    const result={width,match,update,retained,focused,elapsed,requests:requests.length-count,overflow:await t.wide()};
    console.log('Simulated delivery',result);
    assert.ok(match>=0 && update>match,'Original and correction must reach the model in order');
    assert.ok(retained && focused && result.requests===1 && result.overflow<=1,'Voice handover must preserve the draft and return focus');
    assert.deepEqual(t.errors,[]);
  }finally{await t.browser.close();}
}

for(const [width,source,correction,question] of [
    [390,'Wrapper stopped for 18 minutes during the roll change.','Correction, it was 12 minutes, not 18.', 'What did we say about downtime?'],
    [1440,'The anodising queue was 47 racks after the rinse stage.','Actually, 37 racks, not 47.', 'What did we say about waiting?'],
  ]) await exercise(width,source,correction,question);
