/* Play one sentence in Luna's own voice (api/luna-speak → xAI voice id "luna").
 * The key stays on the server. If the door is shut, or this sentence fails,
 * voice.ts falls back to the phone's own text-to-speech.
 *
 * Playback goes through an AudioContext resumed on the first tap, so a reply
 * that arrives after the network round-trip is still allowed to play. */
import { useEffect, useState } from 'react';
import { supabase } from '../cloud/client';
import { setLunaSpeaker, type LunaSpeaker } from './voice';

const READY = 'faultline-luna-voice-ready';
let ready = false;
let ctx: AudioContext | undefined;
let pulse: ReturnType<typeof setInterval> | undefined;

function audioCtx(): AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return undefined;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

/** Call from a tap so later sentences are allowed to play. Safe to call often. */
export function warmLunaAudio(): void {
  const c = audioCtx();
  if (c && c.state === 'suspended') void c.resume();
}

export const playLuna: LunaSpeaker = (words, speed, hooks) => {
  const ac = new AbortController();
  let source: AudioBufferSourceNode | undefined;
  warmLunaAudio();
  const result = (async (): Promise<'done' | 'fail' | 'cut'> => {
    const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
    if (!token) return 'fail';
    const res = await fetch('/api/luna-speak', {
      method: 'POST',
      signal: ac.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: words, speed }),
    });
    if (!res.ok || ac.signal.aborted) return ac.signal.aborted ? 'cut' : 'fail';
    const bytes = await res.arrayBuffer();
    const c = audioCtx();
    if (!c || !bytes.byteLength || ac.signal.aborted) return ac.signal.aborted ? 'cut' : 'fail';
    if (c.state === 'suspended') await c.resume();
    const buffer = await c.decodeAudioData(bytes.slice(0));
    if (ac.signal.aborted) return 'cut';
    const node = c.createBufferSource();
    source = node;
    node.buffer = buffer;
    node.connect(c.destination);
    await new Promise<void>((resolve, reject) => {
      node.onended = () => resolve();
      ac.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
      node.start();
      pulse = setInterval(() => hooks.onPulse(), 180);
    });
    return 'done';
  })().catch(() => (ac.signal.aborted ? 'cut' : 'fail') as 'cut' | 'fail').finally(() => {
    if (pulse) { clearInterval(pulse); pulse = undefined; }
  });
  return {
    cancel: () => {
      ac.abort();
      try { source?.stop(); } catch { /* already stopped */ }
    },
    result,
  };
};

/** Ask the server once whether her voice is switched on, and use it if it is. */
export async function armLunaVoice(): Promise<boolean> {
  try { window.addEventListener('pointerdown', warmLunaAudio, { once: true }); } catch { /* no window */ }
  try {
    const res = await fetch('/api/luna-speak', { headers: { accept: 'application/json' } });
    const body = await res.json().catch(() => ({})) as { ok?: boolean };
    ready = !!body.ok;
  } catch {
    ready = false;
  }
  setLunaSpeaker(ready ? playLuna : null);
  try { window.dispatchEvent(new Event(READY)); } catch { /* no window */ }
  return ready;
}

export function useLunaReady(): boolean {
  const [on, setOn] = useState(ready);
  useEffect(() => {
    const hear = () => setOn(ready);
    window.addEventListener(READY, hear);
    return () => window.removeEventListener(READY, hear);
  }, []);
  return on;
}
