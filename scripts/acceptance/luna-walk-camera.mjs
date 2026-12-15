import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {syntheticVoice} from '../lib/syntheticVoice.mjs';
const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
try{
  await t.seed();
  await page.addInitScript(syntheticVoice);
  await page.route('**/api/luna-speak',r=>r.fulfill({json:{ok:false,key:false}}));
  let body,requests=0;
  await page.route('**/functions/v1/assist',r=>{
    body=r.request().postDataJSON();
    if(body.images?.length===2)return r.fulfill({json:{ok:true,reply:'Both images show a mark. Confirm the station.'}});
    if(requests++===0)return r.fulfill({json:{ok:true,reply:'',calls:[]}});
    return r.fulfill({json:{ok:true,reply:'A blue mark is visible. Check the roll.'}});
  });
  await t.go('#/ai');
  await page.evaluate(syntheticVoice);
  await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=180;c.height=112;
    const brush=c.getContext('2d');
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async options=>{
      if(options.audio!==false)throw Error('camera requested the microphone');
      window.testCamera=c.captureStream(12);
      const timer=setInterval(()=>{
        if(!window.testCamera.active){clearInterval(timer);return;}
        brush.fillStyle='blue';brush.fillRect(0,0,60,55);
      },60);
      return window.testCamera;
    }});
  });
  page.setDefaultTimeout(15000);
  if(process.env.HALL){
    await t.go('#/ai/walks');
    await page.locator('[data-walk-notes-start]').click();
  }else{
    await page.locator('.nv-top [data-ai-chats]:visible').click();
    await page.locator('[data-luna-drawer]:visible [data-walk-start]').click();
  }
  const ear=()=>page.waitForFunction(()=>window.__ear?.running);
  const say=async text=>{await ear();assert.ok(await page.evaluate(s=>window.__say(s),text));};
  const button=name=>page.getByRole('button',{name,exact:true});
  await button('Photo').waitFor();await page.waitForTimeout(900);
  if(!await page.evaluate(()=>window.__ear?.running))await page.locator('[data-voice-main]:visible').click();
  await say('Packing line');
  await page.waitForTimeout(3300);
  await say('Luna, just listen');
  await page.getByText('Listening, not replying',{exact:true}).first().waitFor();
  await page.getByLabel('Review new photos with Luna').check();
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=80;c.height=48;
    const brush=c.getContext('2d');brush.fillStyle='blue';brush.fillRect(0,0,52,22);
    return c.toDataURL().split(',')[1];
  });
  await say('The film has a blue mark');
  const chooser=page.waitForEvent('filechooser');
  await button('Photo').click();
  await (await chooser).setFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.getByText(/Couldn’t review this image/).waitFor();
  await button('Review photo').click();
  await button('Use review in report').waitFor();
  assert.equal(await page.getByLabel('Saved walk photos').locator('option').count(),1);
  assert.equal(body.images.length,1);
  assert.match(JSON.stringify(body.turns),/film has a blue mark/);
  await button('Use review in report').click();
  await button('Remove review from report').waitFor();
  await ear();
  console.log('PASS microphone resumed automatically after the picker');
  await say('There is a damaged roll');
  await page.waitForTimeout(2900);
  if(!process.env.HALL){
    await button('Live camera').click();
    await say('The mark is now at the second roll');
    await button('Capture').click();
    await button('Use review in report').waitFor();
    assert.ok(await page.evaluate(()=>window.__ear.running&&!window.testCamera.active));
    await page.waitForTimeout(2700);
    await say('Luna, compare photos one and two');
    await button('Use comparison in report').waitFor();
    assert.equal(body.images.length,2);
    assert.match(JSON.stringify(body.turns),/second roll/);
    await button('Use comparison in report').click();
    await button('Remove comparison from report').waitFor();
    await page.getByLabel('Saved walk photos').selectOption({index:0});
    console.log('PASS live camera, speech during capture and two-photo review');
  }
  await page.locator('[data-voice-chat]:visible,[data-conversation-chat]:visible').first().click();
  await page.locator(".ai-turns:visible").getByText(/There is a damaged roll/i).last().waitFor();
  await page.getByLabel('Saved walk photos').selectOption({index:0});
  await button('Remove review from report').waitFor();
  console.log('PASS speech, photo, linked review, approval, resume and Text');
}catch(e){console.error((await page.locator('body').innerText()).slice(-650));throw e;}
finally{await t.browser.close();}
