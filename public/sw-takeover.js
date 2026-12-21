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
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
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
    // A navigation can wait for activation. Awaiting it here would block the new worker.
    for (const client of before) {
      if (!still.has(client.id)) continue;
      if (typeof client.navigate !== 'function') continue;
      void client.navigate(client.url).catch(() => {});
    }
  })());
});
