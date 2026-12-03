import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../../../api/luna-speak';

const request = () => new Request('https://fixture.invalid/api/luna-speak', {
  method: 'POST', headers: { authorization: 'Bearer test' }, body: JSON.stringify({ text: 'Test phrase' }),
});

function upstream(reply: Response) {
  vi.stubEnv('XAI_API_KEY', 'test');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://auth.invalid');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test');
  const fetch = vi.fn().mockResolvedValueOnce(new Response('{}')).mockResolvedValueOnce(reply);
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('speech service responses', () => {
  it.each([
    new Response('{}', { headers: { 'content-type': 'application/json' } }),
    new Response('not an MP3', { headers: { 'content-type': 'audio/mpeg' } }),
    new Response(new Uint8Array([0x49, 0x44, 0x33])),
  ])('rejects a successful response without MPEG audio', async (response) => {
    upstream(response);
    expect((await POST(request())).status).toBe(502);
  });

  it('passes MPEG audio and cancels upstream work on disconnect', async () => {
    const frame = new Uint8Array(192);
    frame.set([0xff, 0xf3, 0x84, 0xc0]);
    const fetch = upstream(new Response(frame, { headers: { 'content-type': 'audio/mpeg' } }));
    const controller = new AbortController();
    const response = await POST(new Request(request(), { signal: controller.signal }));
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(frame);
    controller.abort();
    expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
  });
});
