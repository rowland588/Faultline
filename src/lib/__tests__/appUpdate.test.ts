// @vitest-environment jsdom
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => { vi.resetModules(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const serviceWorker = () => {
  const update = vi.fn().mockResolvedValue(undefined);
  const unregister = vi.fn();
  vi.stubGlobal('navigator', { onLine: true, serviceWorker: { getRegistration: vi.fn().mockResolvedValue({ update, unregister }) } });
  return { update, unregister };
};

describe('Faultline version update', () => {
  it('reports current without reloading or discarding the offline app', async () => {
    const { update, unregister } = serviceWorker();
    const reload = vi.fn(); vi.stubGlobal('location', { reload });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: __BUILD_ID__ }) }));
    const { updateNow } = await import('../appUpdate');
    expect(await updateNow()).toBe('current');
    expect(reload).not.toHaveBeenCalled(); expect(update).not.toHaveBeenCalled(); expect(unregister).not.toHaveBeenCalled();
  });
  it('leaves the app and work intact when offline or the version service fails', async () => {
    const { unregister } = serviceWorker(); const reload = vi.fn(); vi.stubGlobal('location', { reload });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')));
    const { updateNow } = await import('../appUpdate');
    await expect(updateNow()).rejects.toThrow('current version and saved work');
    vi.stubGlobal('navigator', { onLine: false });
    await expect(updateNow()).rejects.toThrow('offline');
    expect(reload).not.toHaveBeenCalled(); expect(unregister).not.toHaveBeenCalled();
  });
  it('does not reload if installing the new worker fails; another attempt can succeed', async () => {
    const { update, unregister } = serviceWorker(); const reload = vi.fn(); vi.stubGlobal('location', { reload });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'next-version' }) }));
    update.mockRejectedValueOnce(new Error('Worker download failed'));
    const { updateNow } = await import('../appUpdate');
    await expect(updateNow()).rejects.toThrow('current version is still available');
    expect(reload).not.toHaveBeenCalled();
    expect(await updateNow()).toBe('reloading'); expect(reload).toHaveBeenCalledOnce(); expect(unregister).not.toHaveBeenCalled();
  });
  it('activates an installed worker that is still waiting when the owner retries', async () => {
    const reload=vi.fn();
    vi.stubGlobal('location',{reload});
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({id:'next-version'})}));
    // Exercise the actual worker receiver, including the message and lifetime promise.
    let receive!:(event:{data:unknown;waitUntil:(work:Promise<void>)=>void})=>void;
    const waitUntil=vi.fn();
    const worker=Object.assign(new EventTarget(),{state:'installed',postMessage:(data:unknown)=>receive({data,waitUntil})});
    const skipWaiting=vi.fn(async()=>{
      await Promise.resolve();
      worker.state='activated';
      worker.dispatchEvent(new Event('statechange'));
    });
    runInNewContext(readFileSync('public/sw-takeover.js','utf8'),{self:{skipWaiting,
      addEventListener:(name:string,fn:typeof receive)=>{if(name==='message')receive=fn;}}});
    worker.postMessage('luna-sw-will-reload');
    expect(skipWaiting).not.toHaveBeenCalled();
    const reg={waiting:worker,update:vi.fn().mockResolvedValue(undefined)};
    vi.stubGlobal('navigator',{onLine:true,serviceWorker:{getRegistration:async()=>reg}});
    const {updateNow}=await import('../appUpdate');
    expect(await updateNow()).toBe('reloading');
    expect(skipWaiting).toHaveBeenCalledOnce();
    expect(waitUntil).toHaveBeenCalledWith(skipWaiting.mock.results[0].value);
    expect(reload).toHaveBeenCalledOnce();
  });
  it('reports a stalled activation separately and keeps the current page open', async () => {
    const reload = vi.fn();
    const waiting = Object.assign(new EventTarget(), { state: 'installed', postMessage: vi.fn() });
    const reg = { waiting, update: vi.fn().mockResolvedValue(undefined) };
    vi.stubGlobal('navigator', { onLine: true, serviceWorker: { getRegistration: async () => reg } });
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'next-version' }) }));
    const { updateNow } = await import('../appUpdate');
    vi.useFakeTimers();
    try {
      const outcome = expect(updateNow()).rejects.toThrow('taking longer');
      await vi.advanceTimersByTimeAsync(60_001);
      await outcome;
      expect(reload).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it('can finish activation while an old window waits for the new worker to navigate', async () => {
    // A document without a takeover listener needs the fallback. Its navigation
    // can only complete once the new worker has finished activating.
    let complete!: () => void;
    const navigation = new Promise<void>(resolve => { complete = resolve; });
    const client = { id: 'open', url: 'https://example.test/notes', postMessage: vi.fn(), navigate: vi.fn(() => navigation) };
    const handlers: Record<string, (event: { waitUntil: (action: Promise<void>) => void }) => void> = {};
    runInNewContext(readFileSync('public/sw-takeover.js', 'utf8'), {
      setTimeout,
      self: {
        registration: { active: {} }, skipWaiting: vi.fn(),
        clients: { claim: async () => {}, matchAll: async () => [client] },
        addEventListener: (name: string, fn: typeof handlers[string]) => { handlers[name] = fn; },
      },
    });
    const waitUntil = vi.fn();
    handlers.install({ waitUntil });
    handlers.activate({ waitUntil });
    try {
      await waitUntil.mock.calls[0][0];
      expect(client.navigate).toHaveBeenCalledWith(client.url);
      expect(client.navigate).toHaveBeenCalledOnce();
    } finally { complete(); }
  });
});
