// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAppNavigation, navigationHandler } from '../navigationShell';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const nav = (path: string) => ({
  request: { mode: 'navigate' } as Request,
  url: new URL(path, 'https://faultline.opexelevate.co.uk'),
});

describe('navigation shell', () => {
  it('takes app navigations and leaves the version file and Microsoft return alone', () => {
    expect(isAppNavigation(nav('/'))).toBe(true);
    expect(isAppNavigation(nav('/how-it-works.html'))).toBe(true);
    expect(isAppNavigation(nav('/version.json'))).toBe(false);
    expect(isAppNavigation(nav('/ms-auth.html'))).toBe(false);
    expect(isAppNavigation({ request: { mode: 'cors' } as Request, url: new URL('https://faultline.opexelevate.co.uk/version.json') })).toBe(false);
  });

  it('uses the network response while online, not the cached shell', async () => {
    const match = vi.fn().mockResolvedValue(new Response('OLD SHELL'));
    vi.stubGlobal('caches', { keys: async () => ['workbox-precache-v2'], open: async () => ({ match }) });
    vi.stubGlobal('self', { navigator: { onLine: true } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('LUNA')));
    const response = await navigationHandler({ request: { url: 'https://faultline.opexelevate.co.uk/', mode: 'navigate' } as Request });
    expect(await response.text()).toBe('LUNA');
    expect(match).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith('https://faultline.opexelevate.co.uk/', expect.objectContaining({ cache: 'no-store' }));
  });

  it('falls back to the precached shell when offline or the network fails', async () => {
    const match = vi.fn().mockImplementation(async () => new Response('CACHED SHELL'));
    vi.stubGlobal('caches', { keys: async () => ['workbox-precache-v2'], open: async () => ({ match }) });
    vi.stubGlobal('self', { navigator: { onLine: false } });
    vi.stubGlobal('fetch', vi.fn());
    expect(await (await navigationHandler({ request: { url: 'https://faultline.opexelevate.co.uk/' } as Request })).text()).toBe('CACHED SHELL');
    expect(fetch).not.toHaveBeenCalled();
    vi.stubGlobal('self', { navigator: { onLine: true } });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await (await navigationHandler({ request: { url: 'https://faultline.opexelevate.co.uk/' } as Request })).text()).toBe('CACHED SHELL');
    expect(match).toHaveBeenCalledWith('/index.html', { ignoreSearch: true });
  });
});
