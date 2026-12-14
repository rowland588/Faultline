import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {syntheticVoice} from '../lib/syntheticVoice.mjs';
const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
try{
  await t.seed();
  await page.addInitScript(syntheticVoice);
  await page.route('**/api/luna-speak',r=>r.fulfill({json:{ok:false,key:false}}));
  const requests=[];
  await page.route('**/functions/v1/assist',r=>{
    const body=r.request().postDataJSON();
    requests.push(body.turns.map(t=>t.text).join(''));
    return r.fulfill({json:{ok:true,reply:requests.length===1?'Check which lane first produces doubles.':'Trace a tin through proving to distinguish creation from detection.'}});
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
  const heard=async needle=>{
    await page.waitForFunction(s=>window.__spoken.some(t=>t.includes(s)),needle);
    await page.waitForTimeout(1150);
  };
  await say("Luna, I'm going on a waste walk. I'll send pictures and we'll make a report.");
  await heard('work through this');
  await say('We are getting doubles at the prover');
  await heard('which lane');
  await say('What should we check first?');
  await heard('Trace a tin');
  assert.match(requests[1],/getting doubles/);
  assert.match(requests[1],/which lane/);
  assert.match(requests[1],/residence time/);
  await say('Luna include that in the report');
  await heard('Kept as a suggestion');
  await say('Luna just listen');
  await page.getByText('Listening, not replying',{exact:true}).first().waitFor();
  await say('The skip was taken away without weighing');
  await page.waitForTimeout(3200);
  assert.equal(requests.length,2);
  await say('Luna complete the waste walk report');
  await heard('is finished');
  assert.equal(requests.length,2);
  console.log('PASS natural opening, follow-up, discussion, inclusion, quiet capture and spoken finish');
}catch(e){console.error(await page.evaluate(()=>window.__spoken), (await page.locator('body').innerText()).slice(-650));throw e;}
finally{await t.browser.close();}
