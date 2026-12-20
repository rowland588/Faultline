import { describe, expect, it, vi } from 'vitest';
import { scopeReads } from '../scopeReads';

function fixture() {
  let generation = 0;
  let notify: (() => void) | undefined;
  const requests: { resolve: (rows: string) => void; reject: () => void }[] = [];
  const stop = vi.fn(() => { notify = undefined; });
  const watch = vi.fn((fn: () => void) => { notify = fn; return stop; });
  const subscribe = scopeReads(() => generation, watch, () => new Promise<string>((resolve, reject) => {
    requests.push({ resolve, reject });
  }));
  return { subscribe, watch, stop, requests, write: () => { generation++; }, flush: () => notify?.() };
}

describe('scope inputs for mounted screens', () => {
  it('shares one in-flight read without reusing a completed result', async () => {
    const f = fixture();
    const a = vi.fn(), b = vi.fn(), c = vi.fn();
    const first = f.subscribe(a), second = f.subscribe(b);
    expect(f.requests).toHaveLength(1);
    expect(f.watch).toHaveBeenCalledOnce();
    first();
    f.requests[0].resolve('one');
    await Promise.resolve();
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledWith('one');
    const third = f.subscribe(c);
    expect(f.requests).toHaveLength(2);
    expect(c).not.toHaveBeenCalled();
    f.requests[1].resolve('one');
    await Promise.resolve();
    expect(c).toHaveBeenCalledWith('one');
    expect(b).toHaveBeenCalledOnce();
    second();
    expect(f.stop).not.toHaveBeenCalled();
    third();
    expect(f.stop).toHaveBeenCalledOnce();
  });

  it('handles a write before notification and late results from older generations', async () => {
    const f = fixture();
    const a = vi.fn(), b = vi.fn();
    f.subscribe(a);
    f.write();
    f.requests[0].resolve('before archive');
    await Promise.resolve();
    expect(a).not.toHaveBeenCalled();
    f.flush();
    f.write();
    f.subscribe(b);
    f.flush();
    expect(f.requests).toHaveLength(3);
    f.requests[2].resolve('latest');
    f.requests[1].resolve('outdated');
    await Promise.resolve();
    for (const callback of [a, b]) {
      expect(callback).toHaveBeenCalledOnce();
      expect(callback).toHaveBeenCalledWith('latest');
    }
  });

  it('retires reads on final unmount, fails closed and retries on the next write', async () => {
    const f = fixture();
    const old = vi.fn(), current = vi.fn();
    f.subscribe(old)();
    f.subscribe(current);
    f.requests[0].resolve('previous session');
    f.requests[1].reject();
    await Promise.resolve();
    expect(old).not.toHaveBeenCalled();
    expect(current.mock.calls).toEqual([[null]]);
    f.write();
    f.flush();
    f.requests[2].resolve('current session');
    await Promise.resolve();
    expect(current).toHaveBeenLastCalledWith('current session');
  });
});
