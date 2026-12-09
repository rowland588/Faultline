// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { FRESH_KEY, SW_KEY } from '../shellFreshness';
import { UPDATE_EVERY_MS, attachControllerReload, consumeReloadGuard, watchWorkerUpdates } from '../swRegister';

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

describe('service worker registration guard', () => {
  it('treats a landed reload as already done, and clears the mark', () => {
    const storage = memory();
    storage.setItem(FRESH_KEY, '1');
    expect(consumeReloadGuard(storage)).toBe(true);
    expect(storage.getItem(FRESH_KEY)).toBe(null);
    storage.setItem(SW_KEY, '1');
    expect(consumeReloadGuard(storage)).toBe(true);
    expect(consumeReloadGuard(storage)).toBe(false);
  });

  it('reloads once on takeover, and a second claim does not reload again', () => {
    const storage = memory();
    const reload = vi.fn();
    const reply = vi.fn();
    let onController: (next: boolean) => void = () => {};
    const attached = attachControllerReload({
      hadController: true,
      suppress: false,
      storage,
      reload,
      reply,
      onController: listener => { onController = listener; },
      onMessage: () => {},
    });
    onController(true);
    onController(true);
    expect(reload).toHaveBeenCalledOnce();
    expect(reply).toHaveBeenCalledWith('luna-sw-will-reload');
    expect(storage.getItem(SW_KEY)).toBe('1');
    expect(attached.suppressed()).toBe(true);
  });

  it('does not reload a first install, even when the worker claims twice', () => {
    const reload = vi.fn();
    let onController: (next: boolean) => void = () => {};
    attachControllerReload({
      hadController: false,
      suppress: false,
      storage: memory(),
      reload,
      reply: vi.fn(),
      onController: listener => { onController = listener; },
      onMessage: () => {},
    });
    onController(true);
    onController(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload again on the document that just reloaded', () => {
    const reload = vi.fn();
    let onController: (next: boolean) => void = () => {};
    let onMessage: (data: unknown) => void = () => {};
    attachControllerReload({
      hadController: true,
      suppress: true,
      storage: memory(),
      reload,
      reply: vi.fn(),
      onController: listener => { onController = listener; },
      onMessage: listener => { onMessage = listener; },
    });
    onMessage('luna-sw-taking-over');
    onController(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads when the worker asks, once', () => {
    const reload = vi.fn();
    let onMessage: (data: unknown) => void = () => {};
    attachControllerReload({
      hadController: true,
      suppress: false,
      storage: memory(),
      reload,
      reply: vi.fn(),
      onController: () => {},
      onMessage: listener => { onMessage = listener; },
    });
    onMessage('luna-sw-taking-over');
    onMessage('luna-sw-taking-over');
    onMessage('something-else');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('checks for a worker update on load, when the page is shown, and on a timer', () => {
    const update = vi.fn().mockResolvedValue(undefined);
    let onVisibility: () => void = () => {};
    const doc = {
      visibilityState: 'hidden',
      addEventListener: (type: string, fn: () => void) => { if (type === 'visibilitychange') onVisibility = fn; },
    };
    const every = vi.fn();
    watchWorkerUpdates({ update }, doc, every);
    expect(update).toHaveBeenCalledOnce();
    doc.visibilityState = 'visible';
    onVisibility();
    expect(update).toHaveBeenCalledTimes(2);
    doc.visibilityState = 'hidden';
    onVisibility();
    expect(update).toHaveBeenCalledTimes(2);
    expect(every).toHaveBeenCalledWith(expect.any(Function), UPDATE_EVERY_MS);
    const scheduled = every.mock.calls[0][0] as () => void;
    scheduled();
    expect(update).toHaveBeenCalledTimes(3);
  });
});
