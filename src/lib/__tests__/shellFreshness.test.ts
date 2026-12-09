// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FRESH_KEY, clientsToRefresh, decideControllerChange, decideFreshness, dropShellCaches, ensureFreshBuild, readVersionId,
} from '../shellFreshness';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const memory = () => {
  const box = new Map<string, string>();
  return {
    getItem: (key: string) => box.get(key) ?? null,
    setItem: (key: string, value: string) => { box.set(key, value); },
    removeItem: (key: string) => { box.delete(key); },
    key: () => null,
    length: 0,
    clear: () => box.clear(),
  } as Storage;
};

describe('startup freshness', () => {
  it('stays when the published id is this build', () => {
    expect(decideFreshness({ online: true, buildId: 'a', versionId: 'a', alreadyReloaded: false })).toBe('stay');
  });

  it('reloads when the published id is a newer build', () => {
    expect(decideFreshness({ online: true, buildId: 'a', versionId: 'b', alreadyReloaded: false })).toBe('reload');
  });

  it('does not reload offline, when the version cannot be read, or after the one reload', () => {
    expect(decideFreshness({ online: false, buildId: 'a', versionId: 'b', alreadyReloaded: false })).toBe('stay');
    expect(decideFreshness({ online: true, buildId: 'a', versionId: null, alreadyReloaded: false })).toBe('stay');
    expect(decideFreshness({ online: true, buildId: 'a', versionId: 'b', alreadyReloaded: true })).toBe('stay');
  });

  it('reads version.json with the network cache bypassed', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'live' }) });
    expect(await readVersionId(fetchImpl as unknown as typeof fetch, '/')).toBe('live');
    expect(fetchImpl).toHaveBeenCalledWith('/version.json', { cache: 'no-store', signal: undefined });
    fetchImpl.mockResolvedValueOnce({ ok: false, json: async () => ({ id: 'live' }) });
    expect(await readVersionId(fetchImpl as unknown as typeof fetch, '/app/')).toBe(null);
    fetchImpl.mockRejectedValueOnce(new Error('offline'));
    expect(await readVersionId(fetchImpl as unknown as typeof fetch, '/')).toBe(null);
  });

  it('clears every cache and unregisters workers, and does not open IndexedDB', async () => {
    const unregister = vi.fn().mockResolvedValue(true);
    const deleteCache = vi.fn().mockResolvedValue(true);
    const indexed = vi.fn();
    vi.stubGlobal('indexedDB', { open: indexed, deleteDatabase: indexed });
    const names = await dropShellCaches({
      registrations: async () => [{ unregister }],
      cacheNames: async () => ['workbox-precache-v2', 'navigations', 'faultline-update-proof'],
      deleteCache,
    });
    expect(names).toEqual(['workbox-precache-v2', 'navigations', 'faultline-update-proof']);
    expect(unregister).toHaveBeenCalledOnce();
    expect(deleteCache.mock.calls.map(call => call[0])).toEqual(names);
    expect(indexed).not.toHaveBeenCalled();
  });

  it('wipes the shell and reloads once when the ids differ', async () => {
    const storage = memory();
    const dropCaches = vi.fn().mockResolvedValue(undefined);
    const reload = vi.fn();
    const readVersion = vi.fn().mockResolvedValue('next');
    const outcome = await ensureFreshBuild({
      online: true, buildId: 'now', alreadyReloaded: false, storage, readVersion, dropCaches, reload,
    });
    expect(outcome).toBe('reloading');
    expect(dropCaches).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
    expect(storage.getItem(FRESH_KEY)).toBe('1');
  });

  it('leaves caches and the session alone when current, offline, unread, or already reloaded', async () => {
    const storage = memory();
    const dropCaches = vi.fn();
    const reload = vi.fn();
    const readVersion = vi.fn().mockResolvedValue('now');
    const base = { buildId: 'now', storage, readVersion, dropCaches, reload };
    expect(await ensureFreshBuild({ ...base, online: true, alreadyReloaded: false })).toBe('stay');
    expect(await ensureFreshBuild({ ...base, online: false, alreadyReloaded: false })).toBe('stay');
    readVersion.mockResolvedValueOnce(null);
    expect(await ensureFreshBuild({ ...base, online: true, alreadyReloaded: false })).toBe('stay');
    expect(await ensureFreshBuild({ ...base, online: true, alreadyReloaded: true })).toBe('stay');
    expect(dropCaches).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(readVersion).toHaveBeenCalledTimes(2);
  });
});

describe('controller reload loop guard', () => {
  it('reloads only when a new worker replaces one the page already had', () => {
    expect(decideControllerChange({ hadController: true, nextController: true, suppress: false })).toBe('reload');
    expect(decideControllerChange({ hadController: false, nextController: true, suppress: false })).toBe('ignore');
    expect(decideControllerChange({ hadController: true, nextController: false, suppress: false })).toBe('ignore');
    expect(decideControllerChange({ hadController: true, nextController: true, suppress: true })).toBe('ignore');
  });

  it('refreshes only the windows still open, and none once the page is reloading itself', () => {
    expect(clientsToRefresh(['old'], ['old'], false)).toEqual(['old']);
    expect(clientsToRefresh(['old'], ['new'], false)).toEqual([]);
    expect(clientsToRefresh(['old'], ['old'], true)).toEqual([]);
  });
});
