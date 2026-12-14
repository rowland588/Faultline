import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {syntheticVoice} from '../lib/syntheticVoice.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
const seen=[];
try{
  await t.seed();
  await page.addInitScript(syntheticVoice);
  await page.route('**/api/luna-speak',r=>r.fulfill({json:{ok:false,key:false}}));
  await page.route('**/functions/v1/assist',r=>{
    seen.push(r.request().postDataJSON().turns.map(t=>t.text).join(' '));
    return r.fulfill({json:{ok:true,reply:seen.length===1?'Trace the first double.':'Match the same tin at prover exit.'}});
  });
  const home=async()=>{
    await t.go('#/ai');
    await page.evaluate(syntheticVoice);
    await page.locator('[data-partner-start]:visible').waitFor();
  };
  await home();
  page.setDefaultTimeout(18000);
  const input=page.locator('.ai-box:visible');
  await input.fill('I’m going on a waste walk');
  await page.locator('button[aria-label="Send"]:visible').click();
  await page.getByText(/Let’s work through it together/).first().waitFor();
  assert.ok(!await page.evaluate(()=>window.__ear?.running));
  await input.fill('Doubles at the prover');
  await page.locator('button[aria-label="Send"]:visible').click();
  await page.getByText('Trace the first double.').first().waitFor();
  await page.getByRole('button',{name:'Voice conversation',exact:true}).click();
  const thread=page.locator('.voice-thread:visible');
  await thread.getByText('Trace the first double.').waitFor();
  if(!await page.evaluate(()=>window.__ear?.running))await page.locator('[data-voice-main]:visible').click();
  await page.waitForFunction(()=>window.__ear?.running);
  await page.evaluate(()=>window.__say('What should we check first?'));
  await thread.getByText('Match the same tin at prover exit.').waitFor();
  assert.match(seen[1],/Doubles at the prover/);
  assert.match(seen[1],/Trace the first double/);
  await page.getByRole('button',{name:'Photo',exact:true}).waitFor();
  await page.waitForFunction(()=>window.__ear?.running);
  await page.evaluate(()=>window.__say('What should I check next?'));
  await thread.getByText(/Trace where the first double appears/).waitFor();
  await page.locator('[data-voice-chat]:visible').click();
  await page.locator('.ai-turns:visible').getByText('Match the same tin at prover exit.').waitFor();
  await input.fill('Why that one?');
  await page.locator('button[aria-label="Send"]:visible').click();
  await page.locator('.ai-turns:visible').getByText(/Walk note — “Doubles at the prover”/).first().waitFor();
  await input.fill('Give me a shift handover');
  await page.locator('button[aria-label="Send"]:visible').click();
  await page.locator('.ai-turns:visible').getByText(/Latest walk observations.*Doubles at the prover/s).first().waitFor();
  await input.fill('Did the actions work?');
  await page.locator('button[aria-label="Send"]:visible').click();
  await page.locator('.ai-turns:visible').getByText(/couldn’t verify the linked actions|No completed actions are linked/).last().waitFor();
  assert.equal(seen.length,2,'grounded checks and their source need no further model request');
  console.log('PASS typed opening, quiet mic, follow-up in voice, transcript and return to chat');
}catch(e){console.error((await page.locator('body').innerText()).slice(-900));throw e;}
finally{await t.browser.close();}
