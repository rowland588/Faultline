import { afterEach, it, expect, vi } from 'vitest';
import { audioPlan, openaiAudio } from '../openaiAudio';
import { wav } from '../voice';
import { POST as voice } from '../../../api/voice';

const signal = new AbortController().signal;
const audio = btoa(String.fromCharCode(...wav(new Float32Array(32), 16000)));
const note = { task: 'voice-form', form: 'fix', audio, context: { today: '2026-12-12' } };
function planFor(body: Record<string, unknown>) {
  const plan = audioPlan(body);
  if (!plan) throw new Error('Expected valid audio plan');
  return plan;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it('routes the original phone WAV and only the spoken content to the form, without trusting model transcript edits', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ text: 'Replace sensor two.' }))
    .mockResolvedValueOnce(
      Response.json({
        status: 'completed',
        output: [
          {
            type: 'message',
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  transcript: 'different',
                  fields: { title: 'Replace sensor two', unknown: 'discard' },
                }),
              },
            ],
          },
        ],
      }),
    );
  vi.stubGlobal('fetch', fetch);
  const result = await (await openaiAudio(planFor(note), 'fixture', signal)).json();
  expect(result).toMatchObject({
    transcript: 'Replace sensor two.',
    fields: { title: 'Replace sensor two' },
  });
  expect(result.fields).not.toHaveProperty('unknown');
  expect(fetch.mock.calls.map((c) => c[0])).toEqual([
    'https://api.openai.com/v1/audio/transcriptions',
    'https://api.openai.com/v1/responses',
  ]);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
    input: 'Replace sensor two.',
    store: false,
  });
});
it('rejects a damaged recording, forged form, unsupported rate and empty speech before spending', () => {
  for (const item of [
    { ...note, audio: 'bogus' },
    { ...note, form: '__proto__' },
    { ...note, audio: btoa(String.fromCharCode(...wav(new Float32Array(8), 8000))) },
    { task: 'luna-speech', text: '  ' },
  ])
    expect(audioPlan(item)).toBeUndefined();
});
it('does not fall back to any other service when OpenAI refuses speech', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('', { status: 403 }));
  vi.stubGlobal('fetch', fetch);
  await expect(
    openaiAudio(planFor({ task: 'luna-speech', text: 'Unit 2' }), 'fixture', signal),
  ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe('https://api.openai.com/v1/audio/speech');
});
it('does not guess when the microphone caught nothing', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ text: '' }));
  vi.stubGlobal('fetch', fetch);
  await expect(openaiAudio(planFor(note), 'fixture', signal)).rejects.toThrow('No speech');
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('does not let a legacy voice request choose a task or silently turn a denial into a saved form', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://fixture.invalid');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
  const fetch = vi.fn().mockResolvedValue(Response.json({ ok: false, why: 'Blocked' }));
  vi.stubGlobal('fetch', fetch);
  const res = await voice(
    new Request('https://app.invalid/api/voice', {
      method: 'POST',
      headers: { authorization: 'Bearer fixture' },
      body: JSON.stringify({ ...note, task: 'provider-switch' }),
    }),
  );
  expect(res.status).toBe(503);
  expect(JSON.parse(fetch.mock.calls[0][1].body).task).toBe('voice-form');
});
