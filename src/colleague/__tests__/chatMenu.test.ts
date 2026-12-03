import { afterEach, expect, it, vi } from 'vitest';
import { onChats, openChats } from '../environment';

afterEach(() => vi.unstubAllGlobals());

it('honours a tap before the conversation mounts once, then handles each tap immediately', () => {
  const win = Object.assign(new EventTarget(), { location: { hash: '#/ai' } });
  vi.stubGlobal('window', win);
  const open = vi.fn();
  openChats();
  const stop = onChats(open);
  expect(open).toHaveBeenCalledTimes(1);
  openChats();
  expect(open).toHaveBeenCalledTimes(2);
  stop();
  const stopAgain = onChats(open);
  expect(open).toHaveBeenCalledTimes(2);
  stopAgain();
});

it('discards an early tap when the user leaves that page', () => {
  const win = Object.assign(new EventTarget(), { location: { hash: '#/ai' } });
  vi.stubGlobal('window', win);
  openChats();
  win.location.hash = '#/projects';
  const open = vi.fn();
  const stop = onChats(open);
  expect(open).not.toHaveBeenCalled();
  stop();
});
