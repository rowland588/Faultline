import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { getStudy, patchStudy, putStudy } from '../../db';
import { stageDashboardFiles } from '../../capabilities/workbook';
import { newConversation } from '../conversation';

it('commits the workbook notes and dashboard together, including an older embedded dashboard', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  try {
    const chat = newConversation({ id: 'chat', at: 1, name: 'Review', client: 'Bakery' });
    const board = newConversation({ id: 'dashboard', at: 1, name: 'Before' });
    await putStudy(chat);
    await putStudy(board);
    const file = { id: 'qty', name: 'Line.xlsx', bytes: 1234, at: 1, status: 'ready' as const };
    const batch = stageDashboardFiles(chat.id, 'Bakery', undefined, [file]);
    // The second put fails after writing the first row. Both must roll back.
    const invalid = { ...board.facts, unsupported: () => false };
    await expect(patchStudy(board.id, { facts: invalid }, batch)).rejects.toMatchObject({ name: 'DataCloneError' });
    expect(await getStudy(chat.id)).toMatchObject({ facts: chat.facts });
    expect((await getStudy(chat.id))?.facts).not.toHaveProperty('workbooks');
    expect((await getStudy(board.id))?.name).toBe('Before');
    await patchStudy(board.id, { name: 'After' }, batch);
    expect((await getStudy(chat.id))?.facts).toMatchObject({workbooks:[file]});
    expect((await getStudy(board.id))?.name).toBe('After');
    const embedded = stageDashboardFiles(chat.id, 'Bakery', undefined, [{ ...file, id: 'time' }]);
    await patchStudy(chat.id, s => ({ facts: { ...s.facts, title: 'Revised' } }), embedded);
    const saved = (await getStudy(chat.id))!;
    expect(saved.facts).toMatchObject({ title: 'Revised' });
    expect(saved.facts).toMatchObject({workbooks:[file,{ ...file, id:'time' }]});
    const wrong = stageDashboardFiles(chat.id, 'Mill', undefined, [file]);
    await expect(patchStudy(board.id, { name: 'Wrong' }, wrong)).rejects.toThrow(/original conversation/);
    expect((await getStudy(board.id))?.name).toBe('After');
    expect(await getStudy(chat.id)).toEqual(saved);
  } finally {
    vi.unstubAllGlobals();
  }
});
