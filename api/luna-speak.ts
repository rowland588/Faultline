/* LUNA'S OWN VOICE — xAI text-to-speech, voice id "luna", server side only.
 *
 * The phone asks for a sentence it is about to say. This calls
 * https://api.x.ai/v1/tts with XAI_API_KEY and returns the audio.
 * The key never leaves the server. The voice id is fixed: this door
 * does not speak as any other voice. A missing key is a calm 503 so
 * the phone keeps its own text-to-speech.
 *
 * Self-contained on purpose, same as api/voice.ts: a Vercel function,
 * no imports the bundler would have to rewrite.
 */

export const LUNA_VOICE_ID = 'luna';

/** Body for one unary TTS call. Speed is clamped to what the API accepts. */
export function lunaSpeechBody(text: string, speed = 1): { text: string; voice_id: string; language: string; speed: number; output_format: { codec: string; sample_rate: number; bit_rate: number } } {
  const clipped = text.trim().slice(0, 4000);
  const s = Math.round(Math.min(1.5, Math.max(0.7, Number.isFinite(speed) ? speed : 1)) * 100) / 100;
  return {
    text: clipped,
    voice_id: LUNA_VOICE_ID,
    language: 'en',
    speed: s,
    output_format: { codec: 'mp3', sample_rate: 24000, bit_rate: 64000 },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function signedIn(auth: string | null, signal: AbortSignal): Promise<boolean> {
  const url = process.env.VITE_SUPABASE_URL, anon = process.env.VITE_SUPABASE_ANON_KEY;
  const token = auth?.replace(/^Bearer\s+/i, '');
  if (!url || !anon || !token) return false;
  const r = await fetch(`${url.replace(/\/$/, '')}/auth/v1/user`, { signal, headers: { apikey: anon, authorization: `Bearer ${token}` } });
  return r.ok;
}

// xAI is asked for MPEG layer III. Accept a valid frame header, including after an ID3 tag.
function isMp3(audio: ArrayBuffer): boolean {
  const bytes = new Uint8Array(audio);
  let start = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    if (bytes.length < 10 || bytes.slice(6, 10).some(n => n > 127)) return false;
    start = 10 + bytes.slice(6, 10).reduce((size, n) => size * 128 + n, 0);
    if (bytes[3] === 4 && (bytes[5] & 0x10)) start += 10;
  }
  if (start + 4 >= bytes.length) return false;
  const [sync, format, rate] = bytes.subarray(start, start + 3);
  return sync === 0xff && (format & 0xe6) === 0xe2 && (format & 0x18) !== 0x08
    && (rate & 0xf0) !== 0xf0 && (rate & 0x0c) !== 0x0c;
}

/** GET — is her voice switched on? Says whether the key is there. Never says the key. */
export async function GET(): Promise<Response> {
  const key = process.env.XAI_API_KEY;
  if (!key) return json({ ok: false, key: false, voice: LUNA_VOICE_ID }, 503);
  return json({ ok: true, key: true, voice: LUNA_VOICE_ID });
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.XAI_API_KEY;
  if (!key) return json({ error: 'Luna’s own voice is not switched on — the speech key is missing on the server. She will use this phone’s voice.' }, 503);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(7000)]);
  try {
    if (!(await signedIn(request.headers.get('authorization'), signal))) {
      return json({ error: 'Sign in to hear Luna’s own voice.' }, 401);
    }
  } catch {
    return json({ error: 'Voice sign-in could not be checked in time.' }, 503);
  }
  let body: { text?: unknown; speed?: unknown };
  try {
    body = await request.json();
    if (!body || typeof body !== 'object') throw new Error();
  } catch { return json({ error: 'That line did not arrive whole.' }, 400); }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return json({ error: 'Nothing to say.' }, 400);
  if (text.length > 4000) return json({ error: 'That line is too long to say in one breath.' }, 413);
  const speed = typeof body.speed === 'number' ? body.speed : 1;
  const payload = lunaSpeechBody(text, speed);
  try {
    const res = await fetch('https://api.x.ai/v1/tts', {
      method: 'POST', signal,
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error('luna-speak: tts', res.status);
      return json({ error: 'Luna’s voice did not answer.' }, 502);
    }
    const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (type && !['audio/mpeg', 'audio/mp3', 'application/octet-stream'].includes(type)) {
      return json({ error: 'The voice service returned an unexpected format.' }, 502);
    }
    const audio = await res.arrayBuffer();
    if (!isMp3(audio)) return json({ error: 'The voice service returned unreadable audio.' }, 502);
    return new Response(audio, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
  } catch {
    return json({ error: 'Luna’s voice could not be reached in time.' }, signal.aborted ? 504 : 502);
  }
}
