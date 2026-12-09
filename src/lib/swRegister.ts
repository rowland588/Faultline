import {
  FRESH_KEY, SW_KEY, clientsToRefresh, decideControllerChange, dropShellCaches, ensureFreshBuild, readVersionId,
} from './shellFreshness';

export const UPDATE_EVERY_MS = 60 * 60 * 1000;
export { clientsToRefresh };

export function consumeReloadGuard(storage: Storage): boolean {
  const fresh = storage.getItem(FRESH_KEY) === '1';
  const sw = storage.getItem(SW_KEY) === '1';
  if (fresh) storage.removeItem(FRESH_KEY);
  if (sw) storage.removeItem(SW_KEY);
  return fresh || sw;
}

/** The page reloads itself once when a new worker takes over a page that
 *  already had one. The first install claims twice (this worker, then Workbox)
 *  and must not reload. `suppress` stays true for this document so a second
 *  claim cannot loop. */
export function attachControllerReload(deps: {
  hadController: boolean;
  suppress: boolean;
  storage: Storage;
  reload: () => void;
  reply: (message: string) => void;
  onController: (listener: (next: boolean) => void) => void;
  onMessage: (listener: (data: unknown) => void) => void;
}): { suppressed: () => boolean } {
  let suppress = deps.suppress;
  const loadedControlled = deps.hadController;
  const reloadOnce = () => {
    if (suppress) return;
    suppress = true;
    deps.storage.setItem(SW_KEY, '1');
    deps.reply('luna-sw-will-reload');
    deps.reload();
  };
  deps.onMessage(data => {
    if (data === 'luna-sw-taking-over') reloadOnce();
  });
  deps.onController(next => {
    const decision = decideControllerChange({ hadController: loadedControlled, nextController: next, suppress });
    if (decision === 'reload') reloadOnce();
  });
  return { suppressed: () => suppress };
}

export function watchWorkerUpdates(
  registration: { update: () => Promise<unknown> },
  doc: { visibilityState: string; addEventListener: (type: string, fn: () => void) => void },
  every: (fn: () => void, ms: number) => void,
): void {
  const check = () => { void registration.update().catch(() => {}); };
  check();
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible') check();
  });
  every(check, UPDATE_EVERY_MS);
}

async function browserDropCaches(): Promise<void> {
  await dropShellCaches({
    registrations: () => navigator.serviceWorker.getRegistrations(),
    cacheNames: () => caches.keys(),
    deleteCache: name => caches.delete(name),
  });
}

/** Check the published build, then keep the worker current.
 *  A mismatch clears the shell caches and reloads once. The app's own data stays. */
export async function startShellUpdates(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const suppress = consumeReloadGuard(sessionStorage);
  attachControllerReload({
    hadController: !!navigator.serviceWorker.controller,
    suppress,
    storage: sessionStorage,
    reload: () => location.reload(),
    reply: message => { navigator.serviceWorker.controller?.postMessage(message); },
    onController: listener => {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        listener(!!navigator.serviceWorker.controller);
      });
    },
    onMessage: listener => {
      navigator.serviceWorker.addEventListener('message', event => listener(event.data));
    },
  });
  if (!suppress) {
    const outcome = await ensureFreshBuild({
      online: navigator.onLine,
      buildId: __BUILD_ID__,
      alreadyReloaded: false,
      storage: sessionStorage,
      readVersion: () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        return readVersionId(fetch, import.meta.env.BASE_URL, controller.signal).finally(() => clearTimeout(timer));
      },
      dropCaches: browserDropCaches,
      reload: () => location.reload(),
    });
    if (outcome === 'reloading') return;
  }
  if (!import.meta.env.PROD) return;
  try {
    const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
      scope: import.meta.env.BASE_URL,
      updateViaCache: 'none',
    });
    watchWorkerUpdates(registration, document, (fn, ms) => { window.setInterval(fn, ms); });
  } catch { /* a blocked worker still leaves the page usable */ }
}
