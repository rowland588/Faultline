/** Navigations go to the network first. A cached document is used only when
 *  the network does not answer, so an old index is not preferred while online.
 *  Both functions are copied verbatim into the generated service worker, so
 *  neither may close over another function or an import. */

export function isAppNavigation({ request, url }: { request: Request; url: URL }): boolean {
  if (request.mode !== 'navigate') return false;
  const path = url.pathname;
  if (path === '/ms-auth.html' || path.endsWith('/ms-auth.html')) return false;
  if (path === '/version.json' || path.endsWith('/version.json')) return false;
  return true;
}

export async function navigationHandler({ request }: { request: Request }): Promise<Response> {
  const shell = async () => {
    const names = await caches.keys();
    const name = names.find(key => key.includes('precache'));
    if (!name) return Response.error();
    const cache = await caches.open(name);
    const hit = await cache.match('/index.html', { ignoreSearch: true });
    return hit || Response.error();
  };
  if (!self.navigator.onLine) return shell();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(request.url, {
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (response) return response;
  } catch { /* offline, or the short wait ran out */ }
  finally { clearTimeout(timer); }
  return shell();
}
