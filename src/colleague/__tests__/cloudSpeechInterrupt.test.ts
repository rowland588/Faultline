import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('../../cloud/client', () => ({ supabase: { auth: { getSession } } }));
import { playLuna } from '../lunaSpeak';

beforeEach(() => {
  vi.useFakeTimers();
  getSession.mockReset();
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('interrupts immediately during session lookup and never starts a late request', async () => {
  let resolve!: (value: unknown) => void;
  getSession.mockReturnValue(new Promise(r => { resolve = r; }));
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const turn = playLuna('A spoken reply', 1, { onPulse() {} });
  turn.cancel();
  await expect(turn.result).resolves.toBe('cut');
  resolve({ data: { session: { access_token: 'fixture' } } });
  await Promise.resolve();
  expect(fetch).not.toHaveBeenCalled();
});

it('falls back on a stalled fetch and gives the device voice the following sentence', async () => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'fixture' } } });
  const fetch = vi.fn(() => new Promise<Response>(() => {}));
  vi.stubGlobal('fetch', fetch);
  const turn = playLuna('A slow reply', 1, { onPulse() {} });
  await vi.advanceTimersByTimeAsync(8001);
  await expect(turn.result).resolves.toBe('fail');
  await expect(playLuna('Next sentence', 1, { onPulse() {} }).result).resolves.toBe('fail');
  expect(fetch).toHaveBeenCalledTimes(1);
});
