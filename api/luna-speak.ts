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

async function signedIn(auth: string | null): Promise<boolean> {
  const url = process.env.VITE_SUPABASE_URL, anon = process.env.VITE_SUPABASE_ANON_KEY;
  const token = auth?.replace(/^Bearer\s+/i, '');
  if (!url || !anon || !token) return false;
  const r = await fetch(`${url.replace(/\/$/, '')}/auth/v1/user`, { headers: { apikey: anon, authorization: `Bearer ${token}` } });
  return r.ok;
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
  if (!(await signedIn(request.headers.get('authorization')))) {
    return json({ error: 'Sign in to hear Luna’s own voice.' }, 401);
  }
  let body: { text?: unknown; speed?: unknown };
  try { body = await request.json() as { text?: unknown; speed?: unknown }; } catch { return json({ error: 'That line did not arrive whole.' }, 400); }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return json({ error: 'Nothing to say.' }, 400);
  if (text.length > 4000) return json({ error: 'That line is too long to say in one breath.' }, 413);
  const speed = typeof body.speed === 'number' ? body.speed : 1;
  const payload = lunaSpeechBody(text, speed);
  let res: Response;
  try {
    res = await fetch('https://api.x.ai/v1/tts', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    return json({ error: 'Luna’s voice could not be reached.' }, 502);
  }
  if (!res.ok) {
    console.error('luna-speak: tts', res.status);
    return json({ error: 'Luna’s voice did not answer. She will use this phone’s voice.' }, 502);
  }
  const audio = await res.arrayBuffer();
  if (!audio.byteLength) return json({ error: 'Luna’s voice came back empty.' }, 502);
  const type = res.headers.get('content-type') || 'audio/mpeg';
  return new Response(audio, { status: 200, headers: { 'content-type': type.startsWith('audio/') ? type : 'audio/mpeg', 'cache-control': 'no-store' } });
}
