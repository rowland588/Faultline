// Compatibility endpoint for existing phones. Authentication, billing, transcription
// and field extraction all run in assist. Only form input crosses this boundary.
export type { VoiceRequest, VoiceContext, VoiceForm, VoiceResult } from '../src/lib/voiceForm';
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request): Promise<Response> {
  const url = process.env.VITE_SUPABASE_URL,
    anon = process.env.VITE_SUPABASE_ANON_KEY;
  const auth = request.headers.get('authorization');
  if (!auth) return json({ error: 'Sign in to use voice.' }, 401);
  if (!url || !anon) return json({ error: 'Voice is unavailable.' }, 503);
  const input = await request.json().catch(() => null);
  if (!input || typeof input.audio !== 'string') return json({ error: 'The recording is missing.' }, 400);
  const { form, audio, context, mime } = input;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/functions/v1/assist', {
      method: 'POST',
      headers: { apikey: anon, authorization: auth, 'content-type': 'application/json' },
      body: JSON.stringify({ task: 'voice-form', form, audio, context, mime }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(50000)]),
    });
    const result = await r.json();
    if (r.ok && typeof result?.transcript === 'string' && result.fields) return json(result);
    return json(
      { error: result?.why || 'Voice could not read this recording. Try again.' },
      r.ok ? 503 : r.status,
    );
  } catch {
    return json({ error: 'Voice could not finish. Your recording is kept.' }, 503);
  }
}
