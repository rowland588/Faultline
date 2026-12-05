import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
});

describe('the media library', () => {
  it('keeps the file itself and finds it by what it is', async () => {
    const { getBlob } = await import('../../db');
    const { findKept, keepMedia, mediaLibrary } = await import('../mediaLibrary');
    const file = new Blob(['webm'], { type: 'video/webm' });
    const kept = await keepMedia(file, { title: 'Torque check', about: 'A film of the torque checking system on the line.' });
    expect((await getBlob(kept.blobKey))?.size).toBe(file.size);
    const shelf = await mediaLibrary();
    expect(shelf.map(m => m.title)).toEqual(['Torque check']);
    expect(findKept(shelf, 'torque')?.id).toBe(kept.id);
    expect(findKept(shelf, '5S')).toBeUndefined();
  });

  it('refuses a file that is not a picture or a video', async () => {
    const { keepMedia } = await import('../mediaLibrary');
    await expect(keepMedia(new Blob(['%PDF'], { type: 'application/pdf' }), { title: 'A paper', about: 'Not a film.' })).rejects.toThrow(/picture or a video/);
  });
});
