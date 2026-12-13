// Speech is generated in the authenticated, metered assist gateway.
// This compatibility route accepts text and speed only.
export const LUNA_VOICE_ID = 'coral';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// OpenAI is asked for MPEG layer III. Accept a valid frame header, including after an ID3 tag.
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

/** This is a configuration check. Only a successful POST proves playback. */
export async function GET(): Promise<Response> {
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const base = process.env.VITE_SUPABASE_URL;
  if (anon && base) {
    try {
      const res = await fetch(base.replace(/\/$/, '') + '/functions/v1/assist', {
        method: 'POST', headers: { apikey: anon, authorization: 'Bearer ' + anon, 'content-type': 'application/json' },
        body: JSON.stringify({ task: 'luna-speech-ready' }), signal: AbortSignal.timeout(3200),
      });
      if (res.ok && (await res.json()).ready === true) return json({ ok:true, voice:LUNA_VOICE_ID });
    } catch { /* Use the phone when the gateway is offline. */ }
  }
  return json({ ok:false }, 503);
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!key || !process.env.VITE_SUPABASE_URL) return json({ error: 'Luna’s own voice is not switched on — the speech key is missing on the server. She will use this phone’s voice.' }, 503);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(7000)]);
  // The gateway validates this JWT before looking up the allowance or calling OpenAI.
  const auth = request.headers.get('authorization');
  if (!auth || !/^Bearer \S+$/i.test(auth)) return json({error:'Sign in to hear Luna.'},401);
  let body: { text?: unknown; speed?: unknown };
  try {
    body = await request.json();
    if (!body || typeof body !== 'object') throw new Error();
  } catch { return json({ error: 'That line did not arrive whole.' }, 400); }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return json({ error: 'Nothing to say.' }, 400);
  if (text.length > 4000) return json({ error: 'That line is too long to say in one breath.' }, 413);
  const speed = typeof body.speed === 'number' ? body.speed : 1;
  const payload = { task: 'luna-speech', text, speed };
  try {
    const res = await fetch(process.env.VITE_SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/assist', {
      method: 'POST', signal,
      headers: { apikey: key, authorization: auth, 'content-type': 'application/json' },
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
