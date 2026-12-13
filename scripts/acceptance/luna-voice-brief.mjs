// Synthetic speech and scripted gateway. The real phone UI, routing and storage run locally.
import assert from 'node:assert/strict';
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({
  width: 390,
  height: 844,
  mobile: true,
  serviceWorkers: 'allow',
  args: ['--disable-gpu', '--disable-webgl'],
});
const { page } = t;
await t.seed();
await page.addInitScript(() => {
  const res = (tx, isFinal) => ({ 0: { transcript: tx }, length: 1, isFinal });
  class FakeRec {
    constructor() {
      this.lang = '';
      this.continuous = false;
      this.interimResults = false;
      this.maxAlternatives = 1;
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      this.running = false;
      this.results = [];
    }
    start() {
      this.running = true;
      window.__ear = this;
    }
    stop() {
      if (!this.running) {
        setTimeout(() => this.onend?.(), 0);
        return;
      }
      this.running = false;
      const last = this.results[this.results.length - 1];
      if (last && !last.isFinal) {
        this.results[this.results.length - 1] = {
          0: { transcript: last[0].transcript },
          length: 1,
          isFinal: true,
        };
        this.onresult?.({ results: [...this.results] });
      }
      setTimeout(() => this.onend?.(), 30);
    }
    abort() {
      this.running = false;
      setTimeout(() => this.onend?.(), 0);
    }
  }
  window.SpeechRecognition = FakeRec;
  window.webkitSpeechRecognition = FakeRec;
  window.__say = (tx, final = true) => {
    const r = window.__ear;
    if (!r?.running) return false;
    if (r.results.length && !r.results[r.results.length - 1].isFinal) r.results.pop();
    r.results.push(res(tx, final));
    r.onresult?.({ results: [...r.results] });
    return true;
  };
  window.__spoken = [];
  const synth = {
    speaking: false,
    speak(u) {
      window.__spoken.push(u.text);
      this.speaking = true;
      this.timer = setTimeout(() => {
        this.speaking = false;
        u.onend?.({});
      }, window.__speakMs ?? 280);
    },
    cancel() {
      clearTimeout(this.timer);
      this.speaking = false;
    },
    getVoices: () => [{ voiceURI: 'gb-1', name: 'UK', lang: 'en-GB', localService: true, default: true }],
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function SpeechSynthesisUtterance(tx) {
    this.text = tx;
  };
});
await page.reload();
await page.waitForTimeout(1200);

const CORS = { 'access-control-allow-origin': '*' };
const asks = [];
let plan = [];
await page.route('**/functions/v1/assist', async (r) => {
  const body = r.request().postDataJSON();
  asks.push(body);
  const next = plan.shift();
  const answer = next ? next(body) : { ok: false, why: 'nothing planned' };
  return r.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: CORS,
    body: JSON.stringify(answer),
  });
});

const cid = 'voice-brief-fixture';
const speak = async (words) => {
  await page.waitForFunction(() => window.__ear?.running && !speechSynthesis.speaking, null, {
    timeout: 10000,
  });
  assert.ok(await page.evaluate((text) => window.__say(text), words));
};
const heard = async (phrase) => {
  await page.waitForFunction((s) => window.__spoken.some((w) => w.includes(s)), phrase, { timeout: 12000 });
};
try {
  await page.evaluate(async (id) => {
    const { putStudy } = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    await putStudy(newConversation({ id, at: Date.now(), name: 'Meeting' }));
  }, cid);
  await t.go('#/ai?c=' + cid, 2000);
  await page.locator('[data-voice-open]').first().click();
  const start = Date.now();
  await speak(
    "Hello. I've got some things I want to walk through with you tonight. Let's get, let's get going.",
  );
  await heard('What’s first');
  assert.equal(asks.length, 0);
  console.log('Local greeting to simulated playback, including pause (ms)', Date.now() - start);
  await speak(
    "I wanted to make a document for Unit Two. It's not in the app right now, but don't worry about it.",
  );
  await heard('at Unit Two');
  assert.equal(asks.length, 0);
  const title = 'Unit Two handover';
  const tool = (id, name, input) => () => ({
    ok: true,
    calls: [{ id, name, input }],
    assistant: { v: 1, rounds: [id] },
  });
  plan = [
    () => ({
      ok: true,
      calls: [
        { id: 'wrong', name: 'open_page', input: { href: '/factory/setup' } },
        {
          id: 'unrequested',
          name: 'add_to_factory_draft',
          input: { client: 'Fixture', items: [{ op: 'add', level: 'line', name: 'Unit Two' }] },
        },
      ],
      assistant: { v: 1, rounds: ['wrong'] },
    }),
    () => ({ ok: true, reply: 'Shall I make the document?' }),
    tool('draft', 'build_report', {
      title,
      sections: [
        {
          kind: 'text',
          heading: 'Outgoing lead',
          text: 'Record the last label revision and open exceptions.',
        },
        {
          kind: 'text',
          heading: 'Incoming lead',
          text: 'Check the revision against the approved master before release.',
        },
      ],
    }),
    () => ({ ok: true, reply: 'The handover is ready.' }),
  ];
  await speak('Help the shift leads hand over label revisions and exceptions.');
  await heard('Unit Two handover');
  assert.equal(asks.length, 3);
  assert.ok(await page.evaluate(()=>window.__spoken.every(w=>!w.includes('Shall I make'))));
  for (const i of [0, 2]) {
    const person = asks[i].turns.filter((turn) => turn.role === 'person').map(t=>t.text).join(' ');
    assert.match(person, /Unit Two/i);
    assert.match(person, /label revisions/i);
  }
  assert.ok(page.url().includes('#/ai'));
  const reports = await page.evaluate(async (id) => {
    const { getStudy } = await import('/src/db.ts');
    const { outputsOfConversation } = await import('/src/capabilities/data.ts');
    const record = await getStudy(id);
    if (record.facts.drafts?.length) throw Error('Opened a factory draft');
    return outputsOfConversation(record).reports;
  }, cid);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].title, title);
  assert.match(JSON.stringify(reports[0]), /approved master/);
  await page.waitForFunction(() => window.__ear?.running, null, { timeout: 10000 });
  console.log('PASS brief retained, setup blocked, one handover stored, microphone reopened.');
} catch (error) {
  console.error('Scripted asks', asks.length, page.url(), await page.evaluate(() => window.__spoken));
  throw error;
} finally {
  await t.browser.close();
}
