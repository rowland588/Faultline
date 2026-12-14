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
    if(requests++===0)return r.fulfill({json:{ok:true,reply:'',calls:[]}});
    return r.fulfill({json:{ok:true,reply:'A blue mark is visible. Check the roll.'}});
  });
  await t.go('#/ai');
  await page.evaluate(syntheticVoice);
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
  await page.locator('[data-voice-main]:visible').click();
  await ear();
  await say('There is a damaged roll');
  await page.waitForTimeout(2900);
  await page.locator('[data-voice-chat]:visible,[data-conversation-chat]:visible').first().click();
  await page.getByText(/There is a damaged roll/i).last().waitFor();
  await button('Remove review from report').waitFor();
  console.log('PASS speech, photo, linked review, approval, resume and Text');
}catch(e){console.error((await page.locator('body').innerText()).slice(-650));throw e;}
finally{await t.browser.close();}
