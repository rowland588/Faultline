import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openApp} from '../lib/tocBrowser.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
const rows=[];
try {
  await t.seed();
  await page.evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
  });
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),method=req.method(),query=new URL(req.url()).searchParams;
    const equal=(key,value)=>query.get(key)==='eq.'+value;
    if(method==='OPTIONS')return r.fulfill({status:204});
    let data=rows.filter(s=>equal('customer',s.customer)&&equal('owner_id',s.owner_id));
    if(method==='POST'){
      const item={id:randomUUID(),revision:1,...req.postDataJSON()};rows.push(item);data=[item];
    }else if(method==='PATCH'){
      data=data.filter(s=>equal('revision',s.revision)&&equal('id',s.id));
      for(const s of data)Object.assign(s,req.postDataJSON());
    }
    await r.fulfill({json:method==='GET'?data:data[0]??null});
  });
  let prompt='',reply;
  await page.route('**/functions/v1/assist',async r=>{
    prompt=r.request().postDataJSON().turns.map(t=>t.text).join('');
    return r.fulfill({json:{ok:true,reply:JSON.stringify(reply)}});
  });
  await t.go('#/ai');
  const panel=page.locator('dialog.mw');
  const click=name=>panel.getByRole('button',{name,exact:true}).click({timeout:10000});
  const ask=async value=>{
    await panel.getByLabel('Ask about my work').fill(value);await click('Send');
    await panel.getByText('Luna · '+reply.reply,{exact:false}).last().waitFor({timeout:9000});
  };
  await workspaceDoor(page);await click('My work');await click('Start with Luna');
  await panel.getByLabel('Private notes').fill('NEVER INCLUDE');
  await page.evaluate(()=>{window.SpeechRecognition=class{
    start(){window.mic=this;}stop(){this.onend?.();}abort(){this.onend?.();}
  };});
  const speak=async words=>{
    await click('Talk');
    await page.evaluate(w=>window.mic.onresult({resultIndex:0,results:[{0:{transcript:w},isFinal:true,length:1}]}),words);
    await click('Stop & send');
  };
  reply={reply:'I suggest a dough weight review.',changes:{title:'Dough weights',progress:'Line visited',next:'Compare shifts',review:'2026-12-17',actions:[{what:'Check the log',who:'Sam',due:'2026-12-16'}]}};
  await speak('Start dough weights. I visited the line. Compare shifts next and review on 17 December. Sam to check the log by the 16th.');
  await panel.getByText('Apply changes',{exact:true}).waitFor({timeout:9000});
  assert.doesNotMatch(prompt,/NEVER INCLUDE|Sample Produce/);
  assert.equal(await panel.getByLabel('Workstream name').inputValue(),'');
  await speak('Apply changes');
  assert.equal(await panel.getByLabel('Workstream name').inputValue(),'Dough weights');
  assert.equal(rows.length,0);
  reply={reply:'Which shifts are you comparing?'};
  await ask('What is missing?');
  assert.match(prompt,/Sam/);assert.match(prompt,/Line visited/);
  reply={reply:'Change the owner.',changes:{actions:[{number:1,who:'Alex'}]}};
  await ask('Actually Alex owns that check');await click('Apply changes');
  assert.equal(await panel.getByLabel('Owner',{exact:true}).inputValue(),'Alex');
  await click('Undo Luna’s changes');
  assert.equal(await panel.getByLabel('Owner',{exact:true}).inputValue(),'Sam');
  reply={reply:'A practical shift briefing.',changes:{material:{title:'Recording waste',pages:[
    {heading:'Weigh at the point of loss',body:'Use the agreed method on each shift.',question:'What do we compare?',answer:'The same sample.'},
    {heading:'Review the result',body:'Check the records together.'}
  ]}}};
  await ask('Make a two slide training lesson about weighing waste.');await click('Apply changes');
  await click('Save workstream');
  await panel.locator('.mw-row').first().click();
  assert.equal(rows[0].plan.materials.length,1);assert.equal(rows[0].plan.actions.length,1);
  assert.equal(rows[0].plan.history[0].text,'Line visited');
  await click('Ask Luna');await click('Private preview');
  await page.evaluate(()=>{
    window.speechSynthesis.speak=u=>{window.slideSpeech={text:u.text,volume:u.volume};u.onend?.();};
  });
  await click('Read slide');
  const slide=await page.evaluate(()=>window.slideSpeech);
  assert.equal(slide.volume,1);
  assert.match(slide.text,/Weigh at the point of loss/);
  assert.doesNotMatch(slide.text,/The same sample/);
  await click('Reveal answer');await panel.getByText('The same sample.',{exact:true}).last().waitFor();
  await click('Next');await click('End presentation');
  for(const [button,ext] of [['Document','html'],['PowerPoint','pptx'],['Video · WebM','webm']]){
    const got=page.waitForEvent('download',{timeout:45000});await click(button);
    const file=await got;assert.ok(file.suggestedFilename().endsWith('.'+ext));
    const path=await file.path();
    const data=await (await import('node:fs/promises')).readFile(path);
    assert.ok(data.length>100);assert.ok(!data.includes('NEVER INCLUDE'));
    if(ext==='webm'){
      const played=await page.evaluate(async b=>{
        const v=document.createElement('video');v.muted=true;
        v.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:'video/webm'}));
        await v.play();await new Promise(resolve=>setTimeout(resolve,600));return v.videoWidth===1280&&v.currentTime>0;
      },data.toString('base64'));
      assert.ok(played);
    }
    console.log(ext,data.length);
  }
  console.log('PASS private discussion, voice, correction, undo, persistence, lesson, downloads and video playback');
} catch(e){console.error((await page.locator('body').innerText()).slice(-600));throw e;}
finally{await t.browser.close();}
