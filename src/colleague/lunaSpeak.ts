/* Play one sentence in Luna's own voice (api/luna-speak → OpenAI speech via assist).
 * The key stays on the server. If the door is shut, or this sentence fails,
 * voice.ts falls back to the phone's own text-to-speech.
 *
 * Playback goes through an AudioContext resumed on the first tap, so a reply
 * that arrives after the network round-trip is still allowed to play. */
import { useEffect, useState } from 'react';
import { speechGain } from './speechLevel';
import { supabase } from '../cloud/client';
import { setLunaSpeaker, type LunaSpeaker } from './voice';

const READY = 'faultline-luna-voice-ready';
let ready = false;
let ctx: AudioContext | undefined;
let retryAfter = 0;

function audioCtx(): AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return undefined;
  if (!ctx || ctx.state === 'closed') {
    try { ctx = new Ctor(); } catch { return; }
  }
  return ctx;
}

/** Call from a tap so later sentences are allowed to play. Safe to call often. */
export function warmLunaAudio(): void {
  const c = audioCtx();
  if (c && c.state !== 'running') void c.resume().catch(() => undefined);
}

export const playLuna: LunaSpeaker = (words, speed, hooks) => {
  if (Date.now() < retryAfter) return { cancel() {}, result: Promise.resolve('fail') };
  const ac = new AbortController();
  let source: AudioBufferSourceNode | undefined;
  let pulse: ReturnType<typeof setInterval> | undefined;
  let timedOut = false;
  // Bound the wait for sound when an installed English voice can take
  // over. Never time out audio once it has started, or race two voices.
  const startup = setTimeout(() => { timedOut = true; ac.abort(); }, hooks.localReady ? 2200 : 8000);
  const stopped = new Promise<'fail' | 'cut'>(resolve => {
    ac.signal.addEventListener('abort', () => resolve(timedOut ? 'fail' : 'cut'), { once: true });
  });
  const play = async (): Promise<'done' | 'fail' | 'cut'> => {
    warmLunaAudio();
    const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
    if (!token || ac.signal.aborted) return 'fail';
    const res = await fetch('/api/luna-speak', {
      method: 'POST', signal: ac.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: words, speed }),
    });
    if (!res.ok || !res.headers.get('content-type')?.startsWith('audio/')) return 'fail';
    const bytes = await res.arrayBuffer();
    const c = audioCtx();
    if (!c || !bytes.byteLength || ac.signal.aborted) return 'fail';
    if (c.state !== 'running') await c.resume();
    if (ac.signal.aborted || c.state !== 'running') return 'fail';
    const buffer = await c.decodeAudioData(bytes);
    if (ac.signal.aborted) return 'cut';
    const gain = speechGain(buffer);
    if (!gain || c.state !== 'running') return 'fail';
    if (gain > 1) {
      for (let i=0; i<buffer.numberOfChannels; i++) {
        const samples = buffer.getChannelData(i);
        for (let j=0; j<samples.length; j++) samples[j] *= gain;
      }
    }
    const node = c.createBufferSource();
    source = node;
    node.buffer = buffer;
    node.connect(c.destination);
    await new Promise<void>(resolve => {
      node.onended = () => resolve();
      node.start();
      clearTimeout(startup);
      pulse = setInterval(() => {
        if (c.state !== 'running') {
          // Never replay a partially spoken sentence after the output drops.
          ac.abort();
          try { node.stop(); } catch { /* ended */ }
          return;
        }
        hooks.onPulse();
      }, 180);
    });
    return 'done';
  };
  const result = Promise.race([play().catch(() => 'fail' as const), stopped]).then(status => {
    if (status === 'fail') retryAfter = Date.now() + 30_000;
    return status;
  }).finally(() => {
    clearTimeout(startup);
    clearInterval(pulse);
    source?.disconnect();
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
    const res = await fetch('/api/luna-speak', { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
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
