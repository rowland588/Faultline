// An actual conversation, two pinned chart versions, then a revision from a different turn.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { BASE, openApp } from '../lib/tocBrowser.mjs';
import { openSeedPage } from '../lib/seedPage.mjs';

const t = await openApp({width:420, height:900, mobile:true, serviceWorkers:'allow', args:['--disable-gpu','--disable-webgl']});
const {page,ctx} = t;
try {
  await openSeedPage(page,BASE);
  await page.evaluate(async () => (await import('/src/dev/seed.ts')).seedForSmokeTest());
  const cid = 'film-revisions';
  await page.evaluate(async id=>{
    const {putStudy}=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const conv=newConversation({id,name:'Shift charts',at:Date.now()});
    const result=(id,values)=>({id,title:id,source:{kind:'dataset',id,name:id},query:{},at:1,result:{
      sheet:'Readings',groupBy:['Shift'],measures:['Mass'],groupsTotal:values.length,rowsScanned:values.length,rowsMatched:values.length,
      groups:values.map((n,i)=>({key:[['Night shift – sealing and inspection','Unmeasured','Day'][i]],values:[n],rows:1,refs:[]})),totals:[],notes:[],skipped:[]}});
    const turn=(id,refs)=>({id,who:'Luna',kind:'reply',at:2,text:'The saved charts.',used:[{
      callId:id,name:'make_chart',title:'Chart',kind:'local',status:'done',at:2,says:'Drawn',refs:refs.map(id=>({kind:'chart',id,label:id,href:''})),
    }]});
    await putStudy({...conv,facts:{...conv.facts,results:[result('Actual',[-8,null,12]),result('Plan',[-2,3,4]),result('Count',[7])],
      charts:[{id:'C1',at:1,versions:[
        {type:'bar',measure:0,resultId:'Actual',title:'Signed variance',unit:'kg',compareResultId:'Plan',target:6},
        {type:'pie',measure:0,resultId:'Count',title:'Revised later'},
      ]},{id:'C2',at:1,versions:[{type:'column',measure:0,resultId:'Count',title:'Single reading'}]}],
      turns:[turn('pinned',['C1@1','C2@1']),turn('edited',['C1@2'])]}});
  },cid);
  await ctx.addInitScript(()=>{
    const spoken=[];
    window.testNarration=spoken;
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak(u){spoken.push(u);u.onstart?.();},pause(){},resume(){},cancel(){},speaking:true}});
    window.SpeechSynthesisUtterance=class { constructor(text){this.text=text;} };
  });
  await page.goto(BASE + '/#/ai?c='+cid, {waitUntil:'domcontentloaded'});
  await page.locator('[data-turn="pinned"]').getByRole('button',{name:'Open visuals together'}).click();
  await page.getByRole('button',{name:'Back to the conversation'}).click();
  console.log('Returned to the conversation from its selected chart reply');
  await page.locator('.ai-box').fill('Animate these charts');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.locator('.luna-file-receipt').last().click();
  const player = page.frameLocator('[data-artifact-preview]');
  await player.getByRole('button',{name:'Play',exact:true}).waitFor();
  console.log('Opened the generated player');
  const iframe=page.locator('[data-artifact-preview]');
  assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts');
  assert.equal(await player.locator('#count').textContent(),'Scene 1 of 2');
  assert.equal(await player.getByRole('heading',{name:'Signed variance'}).count(),1);
  assert.equal(await player.locator('html').evaluate(()=>window.testNarration.length),0);
  const picture = await player.locator('img').first().getAttribute('src');
  assert.match(decodeURIComponent(picture),/class="chart-bar neg-h"/);
  await player.getByText(/Chart values/).first().click();
  assert.match(await player.locator('table').first().innerText(), /Night shift – sealing and inspection\s+-8 kg\s+-2 kg/);
  assert.match(await player.locator('table').first().innerText(), /Unmeasured\s+Not recorded\s+3 kg/);
  await player.getByText(/Chart values/).first().click();
  await player.getByRole('button',{name:'Play',exact:true}).click();
  await player.getByRole('button',{name:'Pause',exact:true}).click();
  await player.getByRole('button',{name:'Play',exact:true}).click();
  assert.equal(await player.locator('html').evaluate(()=>window.testNarration.length),1);
  await player.locator('html').evaluate(()=>window.testNarration[0].onend());
  await player.getByRole('heading',{name:'Single reading'}).waitFor();
  await player.getByRole('button',{name:'Pause',exact:true}).waitFor();
  await player.locator('html').evaluate(()=>window.testNarration[1].onend());
  await player.getByRole('button',{name:'Replay',exact:true}).waitFor();
  await player.getByRole('checkbox',{name:'Narration'}).uncheck();
  await player.getByRole('button',{name:'Replay',exact:true}).click();
  await player.getByRole('button',{name:'Pause',exact:true}).click();
  await player.getByRole('button',{name:'Next',exact:true}).click();
  assert.equal(await player.locator('html').evaluate(()=>window.testNarration.length),2);
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download HTML',exact:true}).click();
  const html=await readFile(await (await download).path(),'utf8');
  assert.match(html,/Signed variance/); assert.match(html,/Single reading/); assert.doesNotMatch(html,/Revised later/);
  // The self-contained download also plays silently when the browser has no voice engine.
  const file=await ctx.newPage();
  await file.route('**/test-film.html', r=>r.fulfill({contentType:'text/html',body:html}));
  await file.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined});});
  await file.clock.install();
  await file.goto('https://fixture.invalid/test-film.html');
  assert.equal(await file.getByRole('checkbox',{name:'Narration'}).isDisabled(),true);
  await file.clock.runFor(30000);
  assert.equal(await file.locator('#count').textContent(),'Scene 1 of 2');
  await file.getByRole('button',{name:'Play',exact:true}).click();
  await file.clock.runFor(1000);
  await file.getByRole('button',{name:'Pause',exact:true}).click();
  await file.clock.runFor(30000);
  assert.equal(await file.locator('#count').textContent(),'Scene 1 of 2');
  await file.getByRole('button',{name:'Play',exact:true}).click();
  await file.clock.runFor(30000);
  await file.getByRole('button',{name:'Replay',exact:true}).waitFor();
  assert.equal(await file.locator('#count').textContent(),'Scene 2 of 2');
  console.log('PASS  Mobile conversation → selected reply → two original graphs in isolated artifact → pause/resume, speech completion, silent download and replay');
} catch (error) { t.ok(false, error instanceof Error ? error.stack : String(error)); console.error((await page.locator('body').innerText()).slice(-1000)); }
await t.finish('Luna film');
