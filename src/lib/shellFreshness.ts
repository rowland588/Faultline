/** A cached shell can keep showing an old sign-in page after a deploy.
 *  The network version is compared with the id baked into this build.
 *  One reload, then stop. Offline, and a failed read, leave the app as it is.
 *  Cache Storage may be cleared. IndexedDB, localStorage and the sign-in are not. */

export const FRESH_KEY = 'luna.fresh.reload';
export const SW_KEY = 'luna.sw.reload';

export type FreshDecision = 'stay' | 'reload';

export function decideFreshness(input: {
  online: boolean;
  buildId: string;
  /** null when version.json could not be read. */
  versionId: string | null;
  /** This document is already the reload from a freshness wipe. */
  alreadyReloaded: boolean;
}): FreshDecision {
  if (input.alreadyReloaded) return 'stay';
  if (!input.online) return 'stay';
  if (!input.versionId) return 'stay';
  if (input.versionId === input.buildId) return 'stay';
  return 'reload';
}

export type ControllerDecision = 'reload' | 'ignore';

/** Reload once when a new worker takes a page that already had one.
 *  The first install has no previous controller. A null controller is an
 *  unregister during a wipe, not a new build. A page that just reloaded
 *  ignores the next claim so the two cannot chain. */
export function decideControllerChange(input: {
  hadController: boolean;
  nextController: boolean;
  suppress: boolean;
}): ControllerDecision {
  if (input.suppress) return 'ignore';
  if (!input.hadController || !input.nextController) return 'ignore';
  return 'reload';
}

/** Windows still open from before this worker activated. A page that has
 *  already said it will reload, and a document that appeared during the
 *  wait, are left alone so a takeover cannot reload twice. */
export function clientsToRefresh(beforeIds: string[], afterIds: string[], pageWillReload: boolean): string[] {
  if (pageWillReload) return [];
  const still = new Set(afterIds);
  return beforeIds.filter(id => still.has(id));
}

export async function readVersionId(fetchImpl: typeof fetch, base: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const response = await fetchImpl(`${base}version.json`, { cache: 'no-store', signal });
    if (!response.ok) return null;
    const body = await response.json() as { id?: unknown };
    return typeof body.id === 'string' && body.id ? body.id : null;
  } catch {
    return null;
  }
}

/** Every Cache Storage box. Nothing else: no IndexedDB, no localStorage. */
export async function dropShellCaches(deps: {
  registrations: () => Promise<ReadonlyArray<{ unregister: () => Promise<boolean | undefined> }>>;
  cacheNames: () => Promise<string[]>;
  deleteCache: (name: string) => Promise<boolean>;
}): Promise<string[]> {
  const regs = await deps.registrations();
  await Promise.all(regs.map(reg => reg.unregister()));
  const names = await deps.cacheNames();
  await Promise.all(names.map(name => deps.deleteCache(name)));
  return names;
}

export async function ensureFreshBuild(deps: {
  online: boolean;
  buildId: string;
  alreadyReloaded: boolean;
  storage: Storage;
  readVersion: () => Promise<string | null>;
  dropCaches: () => Promise<void>;
  reload: () => void;
}): Promise<'stay' | 'reloading'> {
  if (deps.alreadyReloaded || !deps.online) return 'stay';
  const decision = decideFreshness({
    online: true,
    buildId: deps.buildId,
    versionId: await deps.readVersion(),
    alreadyReloaded: false,
  });
  if (decision === 'stay') return 'stay';
  await deps.dropCaches();
  deps.storage.setItem(FRESH_KEY, '1');
  deps.reload();
  return 'reloading';
}
