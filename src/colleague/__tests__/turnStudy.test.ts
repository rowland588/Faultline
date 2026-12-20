import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { turnStudy } from '../turnStudy';
import { newConversation } from '../conversation';
import { speakMakerRate } from '../makerRateFlow';
import { takePhotoDocumentTurn } from '../photoDocs/turn';
import { putStudy, signalWrite } from '../../db';

it('shares the chat for ordinary routing but rechecks a photo request and a changed record', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  try {
    const id = 'night', ctx = { conversationId: id, now: Date.now() };
    const chat = newConversation({ id, name: 'Night shift', at: ctx.now });
    await putStudy(chat);
    const reads = vi.spyOn(IDBObjectStore.prototype, 'get');
    const count = () => reads.mock.calls.filter(([key]) => key === id).length;
    const read = turnStudy(id);
    const words = 'What would you investigate if the oven loses heat at night?';
    expect((await read())?.name).toBe(chat.name);
    expect(await takePhotoDocumentTurn(id, words, ctx, undefined, read)).toBeUndefined();
    expect(await speakMakerRate(ctx, words, read)).toBe(false);
    await read();
    expect(count()).toBe(1);
    expect(await takePhotoDocumentTurn(id, 'Read this board', ctx, undefined, read)).toBeDefined();
    expect(count()).toBe(2);
    await putStudy({ ...chat, name: 'Correction' });
    reads.mockClear(); // The writer reads the current row before storing the correction.
    const [a,b] = await Promise.all([read(),read()]);
    expect(a?.name).toBe('Correction');
    expect(b).toBe(a);
    expect(count()).toBe(1);
    await turnStudy(id)();
    expect(count()).toBe(2);
    signalWrite();
    reads.mockImplementationOnce(() => { throw new Error('Read interrupted'); });
    await expect(read()).rejects.toThrow('Read interrupted');
    expect((await read())?.name).toBe('Correction');
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}, 30_000);
