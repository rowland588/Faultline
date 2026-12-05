import { afterEach, expect, it, vi } from 'vitest';
import { fetchLink, linkNewerThan } from '../link';

vi.mock('../../../cloud/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'test-session' } } }) } },
}));
vi.mock('../../../cloud/config', () => ({ cloudConfig: { url: 'https://cloud.example.test', key: 'fixture' } }));
afterEach(() => vi.unstubAllGlobals());

const url = 'https://example.test/line.csv';
const resource = 'f'.repeat(64);
const file = (text: string, validator = false) => new Response(text, { headers: {
  'x-link-name': 'line.csv', ...(validator ? { 'x-link-resource': resource, 'x-link-etag': '%22v1%22' } : {}),
} });

it('sends the cached validator only after reading a file and accepts an explicit, body-free result', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(file('line,count\nA,3', true))
    .mockResolvedValueOnce(new Response(null, { status: 204, headers: { 'x-link-unchanged': '1' } }));
  vi.stubGlobal('fetch', fetch);
  const first = await fetchLink(url);
  expect(first.origin.validator).toEqual({ resource, etag: '"v1"' });
  const next = await linkNewerThan(first.origin);
  expect(next).toMatchObject({ newer: false, origin: { hash: first.origin.hash } });
  expect(next).not.toHaveProperty('file');
  const [, options] = fetch.mock.calls[1];
  expect(options.headers.Authorization).toBe('Bearer test-session');
  expect(JSON.parse(options.body)).toEqual({url, validator: first.origin.validator});
});

it('compares the bytes for older edges and old sources without treating device time as Last-Modified', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(file('line,count\nA,3'))
    .mockResolvedValueOnce(file('line,count\nA,3', true)).mockResolvedValueOnce(file('line,count\nA,4'));
  vi.stubGlobal('fetch', fetch);
  const first = await fetchLink(url);
  const same = await linkNewerThan(first.origin);
  expect(same.newer).toBe(false);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ url });
  expect(same.origin.validator?.etag).toBe('"v1"');
  const changed = await linkNewerThan(same.origin);
  if (!changed.newer) throw new Error('Expected changed bytes');
  expect(await changed.file.text()).toBe('line,count\nA,4');
  expect(changed.origin.hash).not.toBe(first.origin.hash);
  expect(changed.origin.validator).toBeUndefined();
});

it('never stamps a source as checked for an empty reply without the unchanged marker', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(file('line,count\nA,3', true))
    .mockResolvedValueOnce(new Response(null, { status: 204 })));
  const { origin } = await fetchLink(url);
  await expect(linkNewerThan(origin)).rejects.toMatchObject({ code: 'service' });
});
