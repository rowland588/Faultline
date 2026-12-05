import { expect, it, vi } from 'vitest';
import { fetchMicrosoftLink, type LinkDeps } from '../linkCore';

const share = 'https://1drv.ms/x/s!file?e=abc';
const destination = 'https://files.example.test/download/Workbook.xlsx';

it('reads a private share using the read-only content call and strips the token at the redirect', async () => {
  const requests: { url: string; authorization?: string }[] = [];
  const deps: LinkDeps = {
    refuse: () => undefined,
    fetch: async (url, init) => {
      requests.push({ url, authorization: init.headers.Authorization });
      if (requests.length === 1) return new Response(null, { status: 302, headers: { Location: destination } });
      return new Response(new Uint8Array([80, 75, 3, 4, 1, 2, 3, 4]), { headers: { 'content-disposition': 'attachment; filename="Workbook.xlsx"', 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
    },
  };
  const result = await fetchMicrosoftLink(share, 'account-token', deps);
  expect(result).toMatchObject({ ok: true, name: 'Workbook.xlsx', service: 'onedrive', host: '1drv.ms' });
  if (result.ok) expect((await new Response(result.body).arrayBuffer()).byteLength).toBe(8);
  const id = 'u!' + btoa(share).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  expect(requests).toEqual([{ url: 'https://graph.microsoft.com/v1.0/shares/' + id + '/driveItem/content', authorization: 'Bearer account-token' }, { url: destination, authorization: undefined }]);
});

it('preserves a Microsoft access refusal and rejects non-Microsoft links before making an authenticated request', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ error: { message: 'Access denied.' } }, { status: 403 }));
  const deps = { fetch, refuse: () => undefined };
  expect(await fetchMicrosoftLink('https://files.example.test/book', 'token', deps)).toMatchObject({ ok: false, code: 'address' });
  expect(fetch).not.toHaveBeenCalled();
  expect(await fetchMicrosoftLink(share, 'token', deps)).toMatchObject({ ok: false, code: 'sign-in', why: expect.stringContaining('Access denied') });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('revalidates private downloads only after Graph approves the read', async () => {
  let allowed = true;
  const seen: { url: string; token?: string; tag?: string }[] = [];
  const deps: LinkDeps = {
    refuse: () => undefined,
    fetch: async (url, { headers }) => {
      seen.push({ url, token: headers.Authorization, tag: headers['If-None-Match'] });
      if (url.startsWith('https://graph.microsoft.com/')) return allowed
        ? new Response(null, { status: 302, headers: { location: destination } })
        : Response.json({ error: {} }, { status: 403 });
      if (headers['If-None-Match'] === '"one"') return new Response(null, { status: 304 });
      return new Response(new Uint8Array([80, 75, 3, 4]), { headers: { etag: '"one"' } });
    },
  };
  const first = await fetchMicrosoftLink(share, 'delegated', deps);
  if (!first.ok || !first.validator) throw new Error('Expected a file validator');
  await first.body.cancel();
  expect(await fetchMicrosoftLink(share, 'delegated', deps, first.validator)).toEqual({ ok: true, unchanged: true });
  expect(seen[2]).toMatchObject({ token: 'Bearer delegated', tag: undefined });
  expect(seen[3]).toEqual({ url: destination, token: undefined, tag: '"one"' });
  allowed = false;
  expect(await fetchMicrosoftLink(share, 'delegated', deps, first.validator)).toMatchObject({ ok: false, code: 'sign-in' });
  expect(seen).toHaveLength(5);
});
