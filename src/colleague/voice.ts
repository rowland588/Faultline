/* AI MODE, OUT LOUD — the colleague's replies spoken by the phone's own voice, and a conversation held hands-free.
 *
 * SPEAK REPLIES: Luna's own library voice when the server has it (colleague/lunaSpeak);
 * otherwise the phone's speech synthesis. Markdown is taken out first. Stopped
 * the moment the person starts talking or taps the microphone.
 * CONVERSATION: after a reply is spoken, the microphone opens again (tools/talk/hearing, as Line Talk listens) so the
 * person can answer without touching the phone — while the screen is on. A phone stops listening when it locks or the
 * app goes out of sight, and the screen says so; the words said so far stay in the box. */

import { deliveryOf, isFemaleVoice, isMaleVoice, spokenForm, voicePickScore, voiceRank, type DeliveryKind } from './delivery';
import { speechChunks } from './speech';

/** The words as they are spoken: no **bold**, no list marks, no links' brackets. */
export function speakable(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^\s*(?:[-•*]|\d+[.)])\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#`_]/g, '')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\.\s*\./g, '.')
    .trim();
}

interface Synth { speak(u: SpeechSynthesisUtterance): void; cancel(): void; getVoices(): SpeechSynthesisVoice[]; speaking: boolean; paused?: boolean; resume?: () => void }
const synth = (): Synth | undefined => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis as unknown as Synth : undefined);

/** Whether this device can speak at all. */
export const canSpeak = (): boolean => (!!lunaSpeaker && prefersLunaVoice(chosen().voiceURI)) ||
  (!!synth() && typeof SpeechSynthesisUtterance !== 'undefined');

export const playbackHelp = 'Voice playback failed. Check that this tab is unmuted and your speaker is selected, then try again.';
const playbackListeners = new Set<(message:string)=>void>();
export function onPlaybackIssue(listener:(message:string)=>void) {
  playbackListeners.add(listener);
  return () => { playbackListeners.delete(listener); };
}
function playbackIssue(message:string) {
  for (const listener of playbackListeners) listener(message);
}

/** Saved preference value for Luna's own library voice (api/luna-speak), not a phone voice. */
export const LUNA_VOICE = 'xai:luna';
/** No saved voice, or her own voice explicitly: use the library voice when the server has armed it. */
export const prefersLunaVoice = (voiceURI?: string): boolean => !voiceURI || voiceURI === LUNA_VOICE;

export type LunaSpeaker = (
  words: string,
  speed: number,
  hooks: { onPulse: () => void; localReady?: boolean },
) => { cancel: () => void; result: Promise<'done' | 'fail' | 'cut'> };

let lunaSpeaker: LunaSpeaker | null = null;
/** Arm or disarm her own voice. Null keeps the phone's text-to-speech, which is what tests and offline use. */
export function setLunaSpeaker(s: LunaSpeaker | null): void { lunaSpeaker = s; }
export const lunaSpeakerOn = (): boolean => !!lunaSpeaker;

/** Wake the phone’s TTS so the first words of a reply start at once (Chrome on Android pauses speechSynthesis after a quiet spell).
 *  Voices are also listed here — on Android they often arrive only after getVoices() has been called once. Does not speak. */
export function warmVoice(): void {
  void import('./lunaSpeak').then(m => m.armLunaVoice()).catch(() => undefined);
  const s = synth();
  if (!s) return;
  try { void s.getVoices(); } catch { /* no voices yet */ }
  try { if (s.paused && typeof s.resume === 'function') s.resume(); } catch { /* nothing to resume */ }
}

const wakeSynth = (s: Synth): void => {
  try { if (s.paused && typeof s.resume === 'function') s.resume(); } catch { /* Chrome Android pause bug */ }
};

/* LUNA'S VOICE IS A WOMAN'S (10 November; 23 November — British natural/neural female first, men's voices last): a browser keeps its
   own list of voices, and the first British one is often a man's (Windows' "Microsoft George"), so a female voice is looked for by
   the names the systems give theirs. A voice picked in her voice settings always wins (voicePrefs). Samsung/Android: the phone's
   engine often lists one or two English voices — Google's "UK English Female" or Samsung's own, when set in the phone's TTS settings. */

/** The voice: a British woman's first, then any English woman's, then the device's default if it is English and not a man's, then
 *  British English, then any English. */
export function pickVoice(voices: readonly (Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'default'> & { localService?: boolean })[]): number {
  const gb = (v: { lang: string }) => /^en[-_]GB/i.test(v.lang);
  const en = (v: { lang: string }) => /^en/i.test(v.lang);
  const tries: ((v: Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'default'>) => boolean)[] = [
    v => gb(v) && isFemaleVoice(v.name),
    v => en(v) && isFemaleVoice(v.name),
    v => en(v) && v.default && !isMaleVoice(v.name),
    v => gb(v) && !isMaleVoice(v.name),
    gb,
    en,
  ];
  /* within the first tier that has any: natural/neural female (voicePickScore), on the device before the network, then device order */
  for (const t of tries) {
    const idx = voices.map((v, i) => ({ v, i })).filter(x => t(x.v));
    if (!idx.length) continue;
    idx.sort((a, b) => voicePickScore(b.v) - voicePickScore(a.v) || voiceRank(b.v) - voiceRank(a.v) || Number((b.v as { localService?: boolean }).localService ?? false) - Number((a.v as { localService?: boolean }).localService ?? false) || a.i - b.i);
    return idx[0].i;
  }
  return -1;
}

let speakingNow = false;
/* WHAT SHE SAID LATELY (10 November — Rowland: "When the AI speaks it hears its own voice, this then causes issues"): every piece
   said in the last minute, and when the voice last stopped. A phone hands its recogniser's words over late — a sentence said a
   moment ago still arriving while the next is spoken, or after the voice has stopped — so the words heard are checked against
   all of it, while speaking and for a moment after. */
let said: { at: number; text: string }[] = [];
let stoppedAt = 0;
/** How long after the voice stops its own words can still come back through the recogniser. */
export const ECHO_TAIL_MS = 2500;
/** Everything said in the last minute, as one text (speakable words). */
export const saidLately = (now = Date.now()): string => said.filter(x => now - x.at < 60_000).map(x => x.text).join(' ');
/** Whether the voice is speaking now, or stopped so lately that its own words may still be heard back. */
export const inEchoWindow = (now = Date.now()): boolean => speakingNow || (stoppedAt > 0 && now - stoppedAt < ECHO_TAIL_MS);
/* the utterance being said, held here: a browser that loses its last reference to one (Chrome) never says it ended */
let current: SpeechSynthesisUtterance | null = null;
let cutShort: (() => void) | null = null;
const listeners = new Set<(on: boolean) => void>();
const tell = (on: boolean) => { if (!on) stoppedAt = Date.now(); for (const f of listeners) f(on); };

/** Told when speaking starts and stops — the screen's "Speaking…". */
export function onSpeaking(f: (on: boolean) => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }

/* each word as it is said (the voice's boundary events) — the voice screen's sound moves with the playback */
const pulses = new Set<() => void>();
/** Told at each word Faultline says, where the device's voice reports words. */
export function onPulse(f: () => void): () => void { pulses.add(f); return () => { pulses.delete(f); }; }

/** The person's voice settings on this device (colleague/voicePrefs): which voice and how fast. */
const VOICE_PREFS_KEY = 'faultline.voice';
function chosen(): { voiceURI?: string; rate?: number; pitch?: number } {
  try { const v = JSON.parse(localStorage.getItem(VOICE_PREFS_KEY) ?? '{}') as { voiceURI?: string; rate?: number; pitch?: number }; return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
const baseRate = (p: { rate?: number }) => (typeof p.rate === 'number' && p.rate >= 0.6 && p.rate <= 1.6 ? p.rate : 0.98);
const basePitch = (p: { pitch?: number }) => (typeof p.pitch === 'number' && p.pitch >= 0.8 && p.pitch <= 1.2 ? p.pitch : 1.04);

/** Say it; `onDone(finished)` when it has been said to the end (true), or was cut short or could not be said (false).
 *  Cancels anything still being said — and anything waiting to be said. */
export function speak(text: string, onDone?: (finished: boolean) => void): void {
  /* said phrase by phrase, with a breath between (colleague/delivery) — a whole reply as one utterance ran on in one breath, and a
     long one fell silent part way on Chrome's network voices */
  const pieces = speechChunks(text);
  if (pieces.length <= 1) { stopSpeaking(); sayOne(text, onDone); return; }
  queueStart(onDone);
  for (const p of pieces) queuePush(p);
  queueClose();
}

// A short social reply can use a voice that is already installed. Do not
// change the saved selection, send an extra request or split the greeting.
function installedVoice(): SpeechSynthesisVoice | undefined {
  if (typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const choices = synth()?.getVoices().filter(v => v.localService && /^en\b/i.test(v.lang) && !isMaleVoice(v.name)) ?? [];
    return choices[pickVoice(choices)];
  } catch { return; }
}

export function speakGreeting(text: string, onDone?: (finished: boolean) => void) {
  if (prefersLunaVoice(chosen().voiceURI)) {
    const local = installedVoice();
    if (local) {
      stopSpeaking();
      sayOne(text, onDone, undefined, {deviceOnly:true, local});
      return;
    }
  }
  speak(text, onDone);
}

/** One piece said, cutting only the piece being said (never the queue) — the queue's own step. */
function sayOne(text: string, onDone?: (finished: boolean) => void, how?: { kind: DeliveryKind; last: boolean; more?: boolean }, opts?: { deviceOnly?: boolean; local?: SpeechSynthesisVoice; fallback?: SpeechSynthesisVoice }): void {
  playbackIssue('');
  const s = synth();
  /* the words as a person says them (colleague/delivery spokenForm): units, ranges, dates, the trade's abbreviations, LUNA */
  const words = spokenForm(speakable(text));
  const pref = chosen();
  if (!opts?.deviceOnly && lunaSpeaker && words && prefersLunaVoice(pref.voiceURI)) {
    sayWithLuna(text, words, pref, onDone, how);
    return;
  }
  if (!s || !words || typeof SpeechSynthesisUtterance === 'undefined') {
    if (words) playbackIssue(playbackHelp);
    if (speakingNow && !current) { speakingNow = false; tell(false); }
    onDone?.(false);
    return;
  }
  wakeSynth(s);
  if (current) cancelCurrent();
  const u = new SpeechSynthesisUtterance(words.slice(0, 4000));
  let voices: SpeechSynthesisVoice[] = [];
  try { voices = s.getVoices(); } catch { /* use browser default */ }
  const mine = pref.voiceURI ? voices.findIndex(v => v.voiceURI === pref.voiceURI) : -1;
  const i = mine >= 0 ? mine : pickVoice(voices);
  const selected = opts?.local ?? opts?.fallback ?? voices[i];
  if (selected) { u.voice = selected; u.lang = selected.lang; } else u.lang = 'en-GB';
  /* its pace and pitch, around the person's own: a phrase of figures slower, a short acknowledgement quicker, a question a touch
     higher (colleague/delivery deliveryOf) — a whole utterance at a time, all the Web Speech API allows */
  const d = deliveryOf(words, { rate: baseRate(pref), pitch: basePitch(pref), kind: how?.kind ?? 'conversation', last: how?.last ?? true });
  u.volume = 1;
  u.rate = d.rate;
  u.pitch = d.pitch;
  u.onboundary = () => { for (const f of pulses) f(); };
  let done = false;
  const end = (finished: boolean) => {
    if (done) return;
    done = true;
    /* a piece of a reply with more to come keeps "speaking" through the breath before the next — the screen, the echo guard and the
       microphone never take the pause for the end */
    if (current === u) { current = null; cutShort = null; if (!(finished && how?.more && more())) { speakingNow = false; tell(false); } }
    onDone?.(finished);
  };
  said = [...said.filter(x => Date.now() - x.at < 60_000), { at: Date.now(), text: words }];
  current = u;
  cutShort = () => end(false);
  if (!speakingNow) { speakingNow = true; tell(true); }
  let started = false;
  u.onstart = () => { started = true; };
  u.onend = () => end(current === u);
  const failed = () => {
    // Some desktops still list a removed voice. Retry only before audio
    // starts and never once an interrupt has released this utterance.
    if (opts?.local && !started && !done && current === u && lunaSpeaker) {
      done = true;
      current = null;
      cutShort = null;
      sayWithLuna(text, words, pref, onDone, how);
      return;
    }
    if (!done && current === u) playbackIssue(playbackHelp);
    end(false);
  };
  u.onerror = failed;
  try { s.speak(u); } catch { failed(); }
}

/** Her own voice for this sentence. A failure (not a stop) falls back to the phone, once. */
function sayWithLuna(text: string, words: string, pref: { rate?: number; pitch?: number }, onDone?: (finished: boolean) => void, how?: { kind: DeliveryKind; last: boolean; more?: boolean }): void {
  const speaker = lunaSpeaker;
  if (!speaker) { sayOne(text, onDone, how, { deviceOnly: true }); return; }
  if (current) cancelCurrent();
  const mark = {} as SpeechSynthesisUtterance;
  let done = false;
  let dropped = false;
  const end = (finished: boolean) => {
    if (done) return;
    done = true;
    if (current === mark) { current = null; cutShort = null; if (!(finished && how?.more && more())) { speakingNow = false; tell(false); } }
    onDone?.(finished);
  };
  said = [...said.filter(x => Date.now() - x.at < 60_000), { at: Date.now(), text: words }];
  current = mark;
  if (!speakingNow) { speakingNow = true; tell(true); }
  const d = deliveryOf(words, { rate: baseRate(pref), pitch: basePitch(pref), kind: how?.kind ?? 'conversation', last: how?.last ?? true });
  const fallback = installedVoice();
  const turn = speaker(words, d.rate, { localReady: !!fallback, onPulse: () => { for (const f of pulses) f(); } });
  cutShort = () => { dropped = true; turn.cancel(); end(false); };
  void turn.result.then(status => {
    if (dropped || done) return;
    if (status === 'fail') {
      if (current === mark) { current = null; cutShort = null; }
      sayOne(text, onDone, how, { deviceOnly: true, fallback });
      return;
    }
    if (status === 'cut') playbackIssue(playbackHelp);
    end(status === 'done');
  });
}

/* ── A QUEUE OF PIECES (9 November, docs/VOICE.md): a reply said sentence by sentence as it is written, so the first is heard
   while the rest is still coming; stopped as one. */
let queue: string[] = [];
let queueOpen = false;
let queueEnd: ((finished: boolean) => void) | null = null;
/* the breath between two pieces (colleague/delivery deliveryOf pauseAfterMs): a timer, cleared by any stop */
let breath: ReturnType<typeof setTimeout> | null = null;
let piecesSaid = 0;
const clearBreath = () => { if (breath !== null) { globalThis.clearTimeout(breath); breath = null; } };
/** Whether another piece is waiting to be said. */
const more = (): boolean => queue.length > 0;
const finishQueue = (finished: boolean) => {
  clearBreath();
  const f = queueEnd; queueEnd = null; queueOpen = false; queue = [];
  if (speakingNow && !current) { speakingNow = false; tell(false); }
  f?.(finished);
};
function nextPiece(): void {
  const c = queue.shift();
  if (c === undefined) {
    if (speakingNow && !current) { speakingNow = false; tell(false); }
    if (!queueOpen) finishQueue(true);
    return;
  }
  /* a long reply is explaining — a touch slower, a longer breath (colleague/delivery kindOf) */
  const kind: DeliveryKind = piecesSaid >= 3 ? 'explaining' : 'conversation';
  piecesSaid++;
  const last = !queue.length && !queueOpen;
  sayOne(c, finished => {
    if (!finished) { finishQueue(false); return; }
    const d = deliveryOf(spokenForm(speakable(c)), { rate: 1, kind, last: false, endsParagraph: /\n\s*\n/.test(c) });
    if (more()) { clearBreath(); breath = globalThis.setTimeout(() => { breath = null; nextPiece(); }, d.pauseAfterMs); return; }
    nextPiece();
  }, { kind, last, more: true });
}
/** Begin a reply to be said piece by piece; `onAllDone(finished)` when every piece has been said (true) or it was stopped (false). */
export function queueStart(onAllDone?: (finished: boolean) => void): void {
  stopSpeaking();
  queue = []; queueOpen = true; queueEnd = onAllDone ?? null; piecesSaid = 0;
}
/** Whether a reply is being said piece by piece (begun and not yet finished or stopped). */
export const queueActive = (): boolean => !!queueEnd;
/** A finished piece of the reply — said now, or after the one being said. */
export function queuePush(piece: string): void {
  if (!queueOpen && !queueEnd) return;
  if (!piece.trim()) return;
  queue.push(piece);
  if (!current && breath === null) nextPiece();
}
/** Nothing more is coming: when the last piece has been said, the queue is done. */
export function queueClose(): void {
  queueOpen = false;
  if (!current && breath === null && !queue.length && queueEnd) finishQueue(true);
}

/** Cut the piece being said, telling it it was cut short — not the queue. */
function cancelCurrent(): void {
  const cut = cutShort;
  cutShort = null;
  cut?.();
  current = null;
  if (speakingNow) { speakingNow = false; tell(false); }
  try { synth()?.cancel(); } catch { /* nothing to stop */ }
}

/** Stop speaking at once — the person has started talking, typed, tapped or pressed. What was being said counts as cut
 *  short (told at once — some browsers never fire its end after a cancel), so nothing opens after it; nothing waiting is said. */
export function stopSpeaking(): void {
  clearBreath();
  const q = queueEnd;
  queueEnd = null; queueOpen = false; queue = [];
  q?.(false);
  const cut = cutShort;
  cutShort = null;
  cut?.();
  current = null;
  if (speakingNow) { speakingNow = false; tell(false); }
  try { synth()?.cancel(); } catch { /* nothing to stop */ }
}

export const isSpeaking = (): boolean => speakingNow;

/** The device settings' keys. */
export const SPEAK_KEY = 'faultline.aiSpeak';
export const CONVERSATION_KEY = 'faultline.aiConversation';

/** What the Conversation switch promises — said on the screen, honestly. */
export const CONVERSATION_SAID = 'Conversation: after each reply is spoken, the microphone opens again so you can answer without a tap; the screen is kept on, and a headset’s button starts and stops listening where the phone passes it on. It works while the screen is on — it stops when the phone locks or the app goes out of sight.';
