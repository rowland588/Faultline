import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';

it('shares concurrent file scans and discards a late list after switching or archiving a customer', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  const { setActiveClient, PERSONAL } = await import('../../lib/activeClient');
  try {
    const { addCustomer, archiveCustomer } = await import('../../lib/customers');
    const { registerFile } = await import('../../capabilities/data');
    const { filesInHand } = await import('../filesInHand');
    const studies = await import('../../db/studies');
    for (const client of ['Mill', 'Bakery']) {
      await addCustomer(client);
      await registerFile({ now: Date.now() }, {
        fileId: client, fileName: client + '.xlsx', kind: 'workbook', bytes: 20, status: 'ready', client,
      });
    }

    const names = async () => (await filesInHand()).map(file => file.facts.fileName);
    setActiveClient('Mill');
    const scans = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    expect(await Promise.all([names(), names()])).toEqual([['Mill.xlsx'], ['Mill.xlsx']]);
    for (const table of ['studies', 'workspaces']) {
      expect(scans.mock.contexts.filter(store => (store as IDBObjectStore).name === table), table).toHaveLength(1);
    }
    scans.mockRestore();

    // Hold the rows after the real read, leaving IndexedDB free for an archive.
    const read = studies.listAllStudies;
    const pending = vi.spyOn(studies, 'listAllStudies');
    const duringRead = async (change: () => void | Promise<void>) => {
      let release!: () => void;
      const resume = new Promise<void>(resolve => { release = resolve; });
      const captured = new Promise<void>(resolve => {
        pending.mockImplementationOnce(async () => {
          const rows = await read();
          resolve();
          await resume;
          return rows;
        });
      });
      const result = names();
      await Promise.race([captured, result.then(() => { throw Error('Expected a fresh study scan'); })]);
      try { await change(); } finally { release(); }
      return result;
    };

    expect(await duringRead(() => setActiveClient('Bakery'))).toEqual([]);
    expect(await names()).toEqual(['Bakery.xlsx']);
    setActiveClient(PERSONAL);
    expect(await names()).toEqual([]);

    // The selection remains All customers, so the write alone must invalidate the old list.
    setActiveClient('');
    expect((await names()).sort()).toEqual(['Bakery.xlsx', 'Mill.xlsx']);
    const late = await duringRead(async () => { expect((await archiveCustomer('Mill')).ok).toBe(true); });
    expect(late).not.toContain('Mill.xlsx');
    expect(await names()).toEqual(['Bakery.xlsx']);
  } finally {
    setActiveClient('');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}, 30_000);
