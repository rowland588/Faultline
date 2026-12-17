/* Complements the spoken-interruption journey in voice.mjs with real AudioContext playback. */
import { syntheticVoice } from '../lib/syntheticVoice.mjs';
import {execFileSync} from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openApp, BASE } from '../lib/tocBrowser.mjs';

const fixture = fileURLToPath(new URL('../fixtures/cloud-voice-silence.mp3', import.meta.url));
const mobile=process.env.SMOKE_MOBILE!=='0';
const t = await openApp({ mobile, width: mobile?390:1360, height: mobile?844:900, args: ['--disable-gpu'] });
const { page, ok } = t;
// Exercise decoded audio, including the level that reaches the output graph.
const tone=level=>execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=1.1','-af','volume='+level,'-f','mp3','pipe:1']);
let speechRequests=0, pendingDownload, audio=tone(.25);
await page.route('**/cloud-voice-fixture', route => route.fulfill({
  contentType: 'text/html', body: '<button>Start voice</button>',
}));
await page.route('**/api/luna-speak', async route => {
  if (route.request().method() === 'GET') return route.fulfill({ json: { ok: true } });
  speechRequests++;
  await pendingDownload;
  await route.fulfill({ ...(audio?{body:audio}:{path:fixture}), contentType: 'audio/mpeg' }).catch(() => undefined);
});
// Only measure decoded speech. The microphone chime is a separate oscillator.
await page.addInitScript(()=>{
  window.playback={peak:0};
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(...args){
    const result=connect.apply(this,args);
    if(this instanceof AudioBufferSourceNode && args[0]===this.context.destination){
      const meter=this.context.createAnalyser();
      connect.call(this,meter);
      const values=new Float32Array(meter.fftSize);
      const id=setInterval(()=>{
        meter.getFloatTimeDomainData(values);
        for(const x of values)window.playback.peak=Math.max(window.playback.peak,Math.abs(x));
      },15);
      setTimeout(()=>clearInterval(id),1600);
    }
    return result;
  };
});
await page.goto(BASE + '/cloud-voice-fixture');
await page.evaluate(async () => {
  const { armLunaVoice, warmLunaAudio } = await import('/src/colleague/lunaSpeak.ts');
  const voice = await import('/src/colleague/voice.ts');
  if (!await armLunaVoice()) throw new Error('Fixture cloud voice is unavailable');
  const playback = window.playback = { pulses: 0, fallback: 0, stop: voice.stopSpeaking, speaking: voice.isSpeaking };
  voice.onPulse(() => playback.pulses++);
  window.speechSynthesis.speak = () => playback.fallback++;
  document.querySelector('button').onclick = () => {
    warmLunaAudio();
    playback.peak=0;playback.finished = undefined;
    voice.speak('A synthetic voice check.', finished => { playback.finished = finished; });
  };
});
for (const stage of ['loading', 'playing']) {
  let release;
  pendingDownload = stage === 'loading' ? new Promise(resolve => { release = resolve; }) : undefined;
  try {
    const requested = page.waitForRequest(req => req.url().endsWith('/api/luna-speak') && req.method() === 'POST');
    await page.getByRole('button', { name: 'Start voice' }).click();
    await requested;
    if (stage === 'playing') await page.waitForFunction(() => window.playback.pulses > 0);
    await page.evaluate(() => window.playback.stop());
  } finally { release?.(); }
  const pulses = await page.evaluate(() => window.playback.pulses);
  await page.waitForTimeout(450);
  ok(await page.evaluate(count => {
    const playback = window.playback;
    return playback.finished === false && !playback.speaking() && playback.pulses === count && playback.fallback === 0;
  }, pulses), 'Cloud speech stops during ' + stage + ' with no late audio or device fallback');
}
async function sample(bytes){
  audio=bytes;
  await page.getByRole('button',{name:'Start voice'}).click();
  await page.waitForFunction(()=>window.playback.finished!==undefined||window.playback.fallback>0,null,{timeout:9500});
  return page.evaluate(()=>{const {peak,finished,fallback}=window.playback;return {peak,finished,fallback};});
}
const soft=await sample(tone(.25)),normal=await sample(tone(5)),silent=await sample(null);
console.log('Measured audio peaks', {soft,normal,silent});
ok(soft.finished && soft.peak>.09 && soft.peak<.15,'Quiet MP3 is lifted without clipping');
ok(normal.finished && normal.peak>.50 && normal.peak<.68,'Normal MP3 is left at its original level');
ok(!silent.finished && silent.fallback===1,'Silent MP3 does not complete as an audible reply');
await page.evaluate(()=>window.playback.stop());
// Exercise the first answer from the normal Talk button, with no paid requests.
await t.seed();
await page.setViewportSize(mobile?{width:390,height:844}:{width:1360,height:900});
await page.addInitScript(syntheticVoice);
let questions=0;
await page.route('**/functions/v1/assist',r=>{questions++;return r.fulfill({
  headers:{'access-control-allow-origin':'*'},
  json:{ok:true,reply:'Check the changeover timestamps.'}
});});
audio=tone(.25);
await page.goto('about:blank');
await t.go('#/ai');
await page.locator('[data-voice-open]').click();
await page.waitForFunction(()=>window.__ear?.running);
const talk=page.locator('.vm-focus');
const globe=talk.locator('[data-voice-orb]');
const openingSize=await globe.boundingBox();
ok(openingSize.width>=200 && await talk.locator('button:visible').count()===5 &&
   await talk.locator('.voice-thread:visible,.voice-photo:visible,.vm-wave:visible').count()===0,
   'Talk opens on the glow with three bottom controls and one options button');
const beforeHello=speechRequests;
const started=Date.now();
await page.evaluate(()=>window.__say('Hello.'));
await page.waitForFunction(()=>window.__spoken.length>0,null,{timeout:4500});
const elapsed=Date.now()-started;
ok(elapsed<2500 && questions===0 && beforeHello===speechRequests && await page.evaluate(()=>/first/i.test(window.__spoken[0])),
  'Talk starts the installed greeting in '+elapsed+' ms without either network call');
await page.waitForFunction(()=>window.__ear?.running&&!window.speechSynthesis.speaking);
await page.evaluate(()=>window.__say('Hello Luna, which records should we compare for yesterday’s packing trial?'));
await page.waitForFunction(()=>window.playback.peak>.09,null,{timeout:20000});
await page.waitForFunction(()=>window.__ear?.running);
ok(questions===1 && await page.evaluate(()=>window.playback.peak<.15 && window.__spoken.length===1),
  'Main chat Talk plays the first quiet answer and returns to listening');
await page.waitForFunction(()=>!window.speechSynthesis.speaking&&window.__ear?.running);
const soundCheck=Date.now();
await page.evaluate(()=>window.__say('Hello Luna, can you hear me?'));
await page.waitForFunction(()=>window.__spoken.length===2,null,{timeout:4500});
const heard=Date.now()-soundCheck;
ok(heard<2500 && questions===1 && await page.evaluate(()=>/can hear you/i.test(window.__spoken[1])),
  'Spoken microphone check starts in '+heard+' ms with no second model request');
await page.waitForFunction(()=>window.__ear?.running&&!window.speechSynthesis.speaking);
ok(Math.abs((await globe.boundingBox()).width-openingSize.width)<1 && !await talk.locator('.voice-thread:visible').count(),
   'Reply keeps the glow at full size');
await talk.getByRole('button',{name:'Voice settings'}).click();
await page.getByRole('button',{name:'Photo',exact:true}).waitFor();
await page.getByText('Recent conversation',{exact:true}).click();
await page.locator('.voice-thread').getByText(/Check the changeover timestamps/).waitFor();
await page.keyboard.press('Escape');
await talk.locator('[data-voice-mute]').click();
await page.waitForFunction(()=>!window.__ear?.running);
await globe.click();
await page.waitForFunction(()=>window.__ear?.running);
let release;
pendingDownload=new Promise(resolve=>{release=resolve;});
const beforeStall=speechRequests;
await page.evaluate(()=>window.__say('Which record should I check next?'));
await page.waitForFunction(()=>window.__spoken.length>=3,null,{timeout:12000});
release();
await page.waitForFunction(()=>window.__ear?.running);
ok(questions===2&&speechRequests===beforeStall+1&&await page.evaluate(()=>window.__spoken.length===3&&/changeover timestamps/.test(window.__spoken[2])),
   'Stalled cloud speech yields one device reply to a normal question');
await talk.locator('[data-voice-chat]').click();
await page.locator('.ai-box:visible').first().waitFor();
await t.finish('Verified cloud voice levels, silence and cancellation.');
