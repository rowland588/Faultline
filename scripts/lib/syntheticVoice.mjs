// Install only inside an isolated Playwright page. No real microphone or audio.
export function syntheticVoice() {
  const res = (tx, isFinal) => ({ 0: { transcript: tx }, length: 1, isFinal });
  class FakeRec {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.onresult = null; this.onerror = null; this.onend = null; this.running = false; this.results = []; }
    start() { this.running = true; window.__ear = this; }
    stop() {
      if (!this.running) { setTimeout(() => this.onend?.(), 0); return; }
      this.running = false;
      const last = this.results[this.results.length - 1];
      if (last && !last.isFinal) { this.results[this.results.length - 1] = { 0: { transcript: last[0].transcript }, length: 1, isFinal: true }; this.onresult?.({ results: [...this.results] }); }
      setTimeout(() => this.onend?.(), 30);
    }
    abort() { this.running = false; setTimeout(() => this.onend?.(), 0); }
  }
  window.SpeechRecognition = FakeRec; window.webkitSpeechRecognition = FakeRec;
  window.__say = (tx, final = true) => {
    const r = window.__ear; if (!r?.running) return false;
    if (r.results.length && !r.results[r.results.length - 1].isFinal) r.results.pop();
    r.results.push(res(tx, final)); r.onresult?.({ results: [...r.results] }); return true;
  };
  window.__spoken = [];
  const synth = {
    speaking: false, speak(u) { window.__spoken.push(u.text); this.speaking = true; this.timer = setTimeout(() => { this.speaking = false; u.onend?.({}); }, window.__speakMs ?? 280); },
    cancel() { clearTimeout(this.timer); this.speaking = false; }, getVoices: () => [{ voiceURI: 'gb-1', name: 'UK', lang: 'en-GB', localService: true, default: true }],
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function SpeechSynthesisUtterance(tx) { this.text = tx; };
}
