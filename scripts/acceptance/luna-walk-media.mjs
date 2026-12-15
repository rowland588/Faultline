// Voice recognition, photograph and clipboard are synthetic. Use the actual
// home screen, picker, local records, reload and report renderer.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {syntheticVoice} from '../lib/syntheticVoice.mjs';
const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
try{
  await t.seed();
  await page.addInitScript(syntheticVoice);
  await page.route('**/api/luna-speak',r=>r.fulfill({json:{ok:false,key:false}}));
  let requests=0;
  await page.route('**/functions/v1/assist',r=>{
    requests++;
    return r.fulfill({json:{ok:true,reply:'Unexpected model request.'}});
  });
  await t.go('#/ai');
  await page.evaluate(syntheticVoice);
  const ear=()=>page.waitForFunction(()=>window.__ear?.running,null,{timeout:16000});
  const say=async text=>{await ear();assert.ok(await page.evaluate(s=>window.__say(s),text));};
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.locator('[data-voice-open]:visible').first().click();
  await say('Luna, just listen.');
  await page.getByText('Listening, not replying',{exact:true}).first().waitFor({timeout:15000});
  const capture=async (name,label,n)=>{
    const png=await page.evaluate(label=>{
      const c=document.createElement('canvas');c.width=480;c.height=240;
      const ctx=c.getContext('2d');ctx.fillStyle='#123';ctx.fillRect(0,0,480,240);
      ctx.font='40px sans-serif';ctx.fillStyle='#fff';ctx.fillText(label,40,110);
      return c.toDataURL().split(',')[1];
    },label);
    const picker=page.waitForEvent('filechooser');
    await button(name).click();
    await (await picker).setFiles({name:'image.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.waitForFunction(n=>document.querySelector('[aria-label="Saved walk photos"]')?.options.length===n,n);
    await ear();
  };
  await say('I weighed 14 kg of bread waste');
  await capture('Photo','North wrapper',1);
  await say('Correction, 12 kg not 14.');
  await page.waitForTimeout(3100);
  // A new observation with no photo boundary can be corrected safely.
  await say('The sealer stopped for 25 minutes.');
  await page.waitForTimeout(3100);
  await say('Actually, it was 20 minutes, not 25.');
  await page.waitForTimeout(3100);
  await capture('Gallery','South wrapper',2);
  await say('Luna, group photo one as North station');
  await page.getByText('Photo groups · 1',{exact:true}).waitFor({timeout:13000});
  await page.waitForTimeout(1400);
  await say('Luna, group photo two as South station');
  await page.getByText('Photo groups · 2',{exact:true}).waitFor({timeout:13000});
  await page.waitForTimeout(1400);
  await say('Luna, compare the photo groups side by side');
  const gallery=page.locator('.walk-groups');
  await gallery.locator('img').nth(1).waitFor({timeout:15000});
  assert.equal(await gallery.locator('img').count(),2);
  const [a,b]=await gallery.locator('figure').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x));
  assert.ok(a<b);
  assert.equal(requests,0);
  await page.waitForTimeout(1400);
  await say('Luna, show me the walk transcript');
  const transcript=page.getByLabel('Walk transcript');
  await transcript.waitFor({timeout:15000});
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text;}}}));
  await button('Copy transcript').click();
  const copied=await page.evaluate(()=>window.copied);
  assert.match(copied,/14 kg[\s\S]*Photo 1 · North station[\s\S]*12 kg[\s\S]*Photo 2 · South station/);
  assert.doesNotMatch(copied,/blob:|talk-|base64/);
  await page.waitForTimeout(1400);
  await say('Luna, complete the waste walk report');
  await page.waitForFunction(()=>window.__spoken.some(s=>s.includes('is finished')),null,{timeout:22000});
  assert.equal(requests,0);
  await page.reload();
  const saved=await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const walk=(await db.listAllStudies()).find(s=>s.facts?.turns?.some(t=>t.walkGroup==='North station'));
    const report=walk.facts.reports.find(r=>r.id===walk.facts.walkReport.reportId);
    const photos=walk.facts.turns.filter(t=>t.kind==='photo');
    const {reportPdf}=await import('/src/lib/data/reportFiles.ts');
    const blob=await reportPdf({report,printed:'15 December 2026',results:new Map(),charts:new Map()});
    const pdf=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(reader.error);
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
    return {pdf,groups:photos.map(t=>t.walkGroup),lines:report.sections.map(s=>s.text).join('\n'),pictures:report.sections.flatMap(s=>s.photos||[]).length};
  });
  assert.deepEqual(saved.groups,['North station','South station']);
  assert.equal(saved.pictures,2);
  assert.match(saved.lines,/14 kg/);assert.match(saved.lines,/Unresolved correction[^\n]*12 kg/i);
  assert.match(saved.lines,/sealer stopped for 20 minutes/i);assert.doesNotMatch(saved.lines,/25 minutes|group photo|show me the walk transcript/i);
  assert.match(saved.lines,/North station/);assert.match(saved.lines,/South station/);
  const input=Buffer.from(saved.pdf,'base64');
  const text=execFileSync('pdftotext',['-raw','-','-'],{input,encoding:'utf8'});
  assert.match(text,/14\s*kg/i);assert.match(text,/Unresolved correction/i);assert.match(text,/12\s*kg/i);
  assert.match(text,/sealer\s+stopped\s+for\s+20\s+minutes/i);assert.doesNotMatch(text,/25\s+minutes|group photo|show me the walk transcript/i);
  assert.match(text,/North station/);assert.match(text,/South station/);
  const list=execFileSync('pdfimages',['-list','-'],{input,encoding:'utf8'});
  assert.ok((list.match(/\bimage\b/g)||[]).length>=2,list);
  console.log('Rendered PDF',input.length,'bytes');
  console.log('PASS voice to quiet capture, photo boundary review, safe natural correction, two groups, copyable transcript, report and reload');
}catch(error){console.error((await page.locator('body').innerText()).slice(-700),await page.evaluate(()=>window.__spoken));throw error;}
finally{await t.browser.close();}
