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
      const other=newConversation({id:'other-'+id,at,name:'Separate line',client:'Synthetic Tools'});
      other.facts.turns=[{id:'other',at,kind:'typed',text:'Separate press handover.'}];
      await db.putStudy(other);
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
    // Synthetic cancel at the browser boundary. No operating-system picker is driven by CI.
    const cancel = async (item, moveAway=false) => {
      await page.locator('.ai-plus:visible').click();
      const [picker]=await Promise.all([page.waitForEvent('filechooser'),item.click()]);
      await page.locator('[data-attach-menu]').waitFor({state:'hidden'});
      if(moveAway)await page.locator('.ai-plus:visible').focus();
      await picker.element().evaluate(el=>el.dispatchEvent(new Event('cancel',{bubbles:true})));
    };
    const file=page.locator('[data-add-doc]:visible');
    await box.evaluate(el=>el.setSelectionRange(2,12));
    for (const item of [file,page.getByRole('menuitem',{name:/^Photos/})]) {
      await cancel(item);
      assert.deepEqual(await box.evaluate(el=>[el.value,el.selectionStart,el.selectionEnd,el===document.activeElement]),
        [draft,2,12,true], 'Return from file or photo selection to the same draft and selected words');
    }
    await cancel(file,true);
    assert.ok(await page.locator('.ai-plus:visible').evaluate(el=>el===document.activeElement),'Respect a deliberate focus change');
    await box.fill('');
    await cancel(file);
    assert.ok(await box.evaluate(el=>el!==document.activeElement),'Leave the keyboard closed for an empty draft');
    const result={width,match,update,retained,focused,elapsed,requests:requests.length-count,overflow:await t.wide()};
    console.log('Simulated delivery',result);
    assert.ok(match>=0 && update>match,'Original and correction must reach the model in order');
    assert.ok(retained && focused && result.requests===1 && result.overflow<=1,'Voice handover must preserve the draft and return focus');
    const note='Compare the guide rail in this photo with the previous run. Keep this private until I finish.';
    await box.fill(note);
    await box.evaluate(el=>el.setSelectionRange(12,22));
    const png=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=160;c.height=90;
      const ctx=c.getContext('2d');ctx.fillStyle='#225566';ctx.fillRect(0,0,160,90);ctx.fillStyle='white';ctx.fillText('Guide rail',20,40);
      return c.toDataURL().split(',')[1];
    });
    await page.locator('.ai-plus:visible').click();
    const [photos]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('menuitem',{name:/^Photos/}).click()]);
    await photos.setFiles({name:'guide.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    const picture=page.locator('img.ai-photo').last();
    await picture.waitFor({timeout:12000});
    const state=()=>box.evaluate(el=>[el.value,el.selectionStart,el.selectionEnd,el===document.activeElement]);
    assert.deepEqual(await state(),[note,12,22,true]);
    const revised=note.replace('guide rail','right guide rail');
    await box.fill(revised);
    const photoState=()=>page.evaluate(async id=>{
      const {getStudy}=await import('/src/db.ts');
      const {turns}= (await getStudy(id)).facts;
      return {photos:turns.filter(t=>t.kind==='photo').map(t=>t.media.blobKey),sent:turns.filter(t=>t.kind==='typed').map(t=>t.text)};
    },id);
    const first=await photoState();
    assert.equal(first.photos.length,1);
    assert.ok(first.photos[0]);
    assert.ok(!first.sent.includes(revised));
    if(width===1440){
      await t.go('#/ai?c=other-'+id);
      await page.getByText('Separate press handover.',{exact:false}).last().waitFor({timeout:8000});
      assert.equal(await box.inputValue(),'');
      assert.equal(await page.locator('img.ai-photo:visible').count(),0);
      await t.go('#/ai?c='+id);
    }else await page.reload();
    await picture.waitFor({timeout:12000});
    await page.waitForFunction(text=>document.querySelector('.ai-box')?.value===text,revised,{timeout:7000});
    await picture.evaluate(el=>el.decode());
    assert.equal(await picture.evaluate(el=>el.naturalWidth),160);
    assert.deepEqual(await photoState(),first);
    assert.equal(requests.length,count+1);
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.getByText('Fixture response '+(count+2)+'.',{exact:false}).last().waitFor({timeout:14000});
    assert.equal(requests.length,count+2);
    assert.equal(requests[count+1].images?.length,1);
    assert.ok(requests[count+1].turns.some(t=>t.text.includes(revised)));
    const answered=await photoState();
    assert.deepEqual(answered.photos,first.photos);
    assert.equal(answered.sent.filter(s=>s===revised).length,1);
    await page.reload();
    await picture.waitFor({timeout:12000});
    assert.equal(await box.inputValue(),'');
    assert.equal(requests.length,count+2);
    assert.deepEqual(await photoState(),answered);
    console.log('PASS',width,'saved photo, focused selection, edited draft restored, one send, no resurrection');
    assert.deepEqual(t.errors,[]);
  }finally{await t.browser.close();}
}

for(const [width,source,correction,question] of [
    [390,'Wrapper stopped for 18 minutes during the roll change.','Correction, it was 12 minutes, not 18.', 'What did we say about downtime?'],
    [1440,'The anodising queue was 47 racks after the rinse stage.','Actually, 37 racks, not 47.', 'What did we say about waiting?'],
  ]) await exercise(width,source,correction,question);
