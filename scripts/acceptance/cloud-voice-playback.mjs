/* Complements the spoken-interruption journey in voice.mjs with real AudioContext playback. */
import { fileURLToPath } from 'node:url';
import { openApp, BASE } from '../lib/tocBrowser.mjs';

const fixture = fileURLToPath(new URL('../fixtures/cloud-voice-silence.mp3', import.meta.url));
const t = await openApp({ mobile: true, width: 390, height: 844, args: ['--disable-gpu'] });
const { page, ok } = t;
let pendingDownload;
await page.route('**/cloud-voice-fixture', route => route.fulfill({
  contentType: 'text/html', body: '<button>Start voice</button>',
}));
await page.route('**/api/luna-speak', async route => {
  if (route.request().method() === 'GET') return route.fulfill({ json: { ok: true } });
  await pendingDownload;
  await route.fulfill({ path: fixture, contentType: 'audio/mpeg' }).catch(() => undefined);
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
    playback.finished = undefined;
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
await t.finish('Verified cloud voice cancellation.');
