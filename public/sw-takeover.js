/* A new worker takes the open windows with it.
 * The copy already on screen (an old Faultline sign-in, on a phone) does not
 * listen for the change, so this worker moves it. A first install has no
 * active worker and is left on the page that just registered it.
 * A page that answers luna-sw-will-reload is already reloading itself; a
 * document that appears during the wait is not moved again (clientsToRefresh). */
let replacing = false;
let pageWillReload = false;
self.addEventListener('install', () => {
  replacing = !!self.registration.active;
  self.skipWaiting();
});
self.addEventListener('message', event => {
  if (event.data === 'luna-sw-will-reload') pageWillReload = true;
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    if (!replacing) return;
    const before = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of before) client.postMessage('luna-sw-taking-over');
    await new Promise(resolve => setTimeout(resolve, 150));
    if (pageWillReload) return;
    const after = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const still = new Set(after.map(client => client.id));
    await Promise.all(before.filter(client => still.has(client.id)).map(client => {
      if (typeof client.navigate !== 'function') return undefined;
      return client.navigate(client.url).catch(() => {});
    }));
  })());
});
