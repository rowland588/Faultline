// Synthetic stream so each scroll finishes before the next piece of the reply arrives.
import {openApp} from '../lib/tocBrowser.mjs';
import assert from 'node:assert/strict';
for (const width of [390,1440]){
  const t=await openApp({width,height:width===390?844:900,mobile:width===390});
  const {page}=t;
  try{
   await t.seed();
   const stream=()=>{
     const real=window.fetch.bind(window);
     window.fetch=async(input,init)=>{
       if(!String(input?.url??input).includes('/functions/v1/assist'))return real(input,init);
       window.streamCalls=(window.streamCalls??0)+1;
       const signal=init?.signal??input.signal;
       const stream=new ReadableStream({
         start(c){
           signal?.addEventListener('abort',()=>{window.abortSeen=true;c.error(new DOMException('Stopped','AbortError'))});
           window.part=(data)=>c.enqueue(new TextEncoder().encode('data: '+JSON.stringify(data)+'\n\n'));
           window.end=()=>c.close();
         }
       });
       return new Response(stream,{headers:{'content-type':'text/event-stream'}});
     }
   };
   await page.addInitScript(stream);await page.evaluate(stream);
   const id='stream-'+width;
   await page.evaluate(async id=>{
     const db=await import('/src/db.ts');
     const {newConversation}=await import('/src/colleague/conversation.ts');
     const at=Date.now()-30000;
     const s=newConversation({id,at,name:'Production handover'});
     s.facts.turns=Array.from({length:32},(_,i)=>({id:'entry-'+i,at:at+i,kind:i%2?'reply':'typed',text:i%2?'Recorded.':'Shift '+i+' received a clean inspection.'}));
     await db.putStudy(s);
   },id);
   await t.go('#/ai?c='+id);
   const box=page.locator('.ai-box:visible').first();
   const question='What would you investigate if our oven is losing heat at night?';
   const next='How does a rainbow form?';
   await box.fill(question);
   // Start the follow-up after Send, before the first typed turn commits.
   // Keep the real IndexedDB write and React input handler in the path.
   await box.evaluate((editor,{id,question,next})=>{
     const put=IDBObjectStore.prototype.put;
     IDBObjectStore.prototype.put=function(row,...rest){
       const request=put.call(this,row,...rest);
       const turn=row?.facts?.turns?.at(-1);
       if(this.name==='studies' && row.id===id && turn?.kind==='typed' && turn.text===question){
         IDBObjectStore.prototype.put=put;
         editor.focus({preventScroll:true});
         Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(editor,next);
         editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:next}));
       }
       return request;
     };
   },{id,question,next});
   const checkDraft=async stage=>{
     assert.equal(await box.inputValue(),next,'Keep the next draft '+stage);
     assert.ok(await box.evaluate(el=>document.activeElement===el),'Keep composer focus '+stage);
   };
   const begin=Date.now();
   await page.getByRole('button',{name:'Send',exact:true}).click();
   await page.waitForFunction(()=>!!window.part);
   await page.evaluate(()=>window.part({delta:'Investigate the overnight temperature log.'}));
   await page.getByText('Investigate the overnight temperature log.',{exact:false}).last().waitFor({timeout:15000});
   const ms=Date.now()-begin;
   await checkDraft('while streaming');
   const list=page.locator('.ai-turns:visible').first();
   const metrics=()=>list.evaluate(el=>[el.scrollTop,el.scrollHeight-el.clientHeight]);
   const atEnd=(previous=500)=>page.waitForFunction(limit=>{
     const el=[...document.querySelectorAll('.ai-turns')].find(el=>el.clientHeight>0);
     return el && el.scrollHeight>el.clientHeight+limit && el.scrollHeight-el.clientHeight-el.scrollTop<=48;
   },previous,{timeout:5000});
   await page.evaluate(()=>document.fonts.ready.then(()=>true));
   await atEnd();
   const initial=await metrics();
   await list.evaluate(el=>{el.scrollTo({top:172,behavior:'instant'})});
   await page.waitForTimeout(250);
   const before=await metrics();
   await page.evaluate(()=>window.part({delta:' Compare the gas readings.'}));
   await page.getByText('Compare the gas readings.',{exact:false}).last().waitFor({timeout:5000});
   await page.waitForTimeout(350);
   const after=await metrics();
   await list.evaluate(el=>el.scrollTo({top:el.scrollHeight,behavior:'instant'}));
   await atEnd();
   // Record the settled height immediately before adding more lines. Loading
   // fonts and the initial composer resize can shrink the first measurement.
   const baseline=await metrics();
   await page.evaluate(()=>window.part({delta:' Check the burner settings.'.repeat(85)}));
   await page.getByText('Check the burner settings.',{exact:false}).last().waitFor({timeout:5000});
   await atEnd(Math.max(baseline[1],initial[1]));
   const resumed=await metrics();
   await list.evaluate(el=>el.scrollTo({top:172,behavior:'instant'}));
   await page.waitForTimeout(150);
   await page.locator('.ai-send.is-stop:visible').first().click();
   await page.waitForFunction(()=>window.abortSeen,{},{timeout:3500});
   await page.waitForTimeout(550);
   const stop=await metrics();
   await page.getByText('Stopped, as you asked.',{exact:false}).last().waitFor();
   const saved=await page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts.turns,id);
   assert.equal(saved.length,34);
   assert.equal(saved.at(-2).text,question);
   assert.match(saved.at(-1).text,/^Stopped, as you asked/);
   assert.equal(await page.evaluate(()=>window.streamCalls),1);
   assert.ok(initial[1]>500 && initial[1]-initial[0]<=48,'A new question should follow the reply');
   assert.ok(Math.abs(before[0]-172)<=1 && Math.abs(after[0]-172)<=1,'Keep reading the earlier shift as words arrive');
   assert.ok(resumed[1]>Math.max(baseline[1],initial[1]) && resumed[1]-resumed[0]<=48,'Follow again after returning to the bottom');
   assert.ok(Math.abs(stop[0]-172)<=1,'Stop should preserve reading position');
   await checkDraft('after Stop');
   await page.getByRole('button',{name:'Send',exact:true}).click();
   await page.waitForFunction(()=>window.streamCalls===2);
   await page.evaluate(()=>{window.part({ok:true,reply:'Light bends in water droplets.'});window.end()});
   await page.getByText('Light bends in water droplets.',{exact:false}).last().waitFor();
   await atEnd();
   assert.deepEqual(t.errors,[]);
   console.log('PASS simulated stream, read back, follow, stop and send retained draft',{width,ms,initial,before,after,baseline,resumed,stop});
  }finally{await t.browser.close()}
}
