import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { displayStudies } from '../displayStudies';
import { signalData, signalWrite, putStudy, listAllStudies } from '../../db';
import { newConversation } from '../../colleague/conversation';

it('shares one synchronous display read, with a fresh read for each later refresh and every decision', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  try {
    const chat = newConversation({id:'line',name:'Overnight',client:'Bakehouse',at:1});
    await putStudy(chat);
    const scans = vi.spyOn(IDBObjectStore.prototype,'getAll');
    const first = displayStudies();
    expect(displayStudies()).toBe(first);
    await Promise.resolve();
    const second = displayStudies();
    expect(second).not.toBe(first);
    signalData();
    const synced = displayStudies();
    expect(synced).not.toBe(second);
    signalWrite();
    const edited = displayStudies();
    expect(edited).not.toBe(synced);
    const decision = listAllStudies();
    expect(decision).not.toBe(edited);
    await Promise.all([first,second,synced,edited,decision]);
    expect(scans.mock.contexts.filter(s => (s as IDBObjectStore).name === 'studies')).toHaveLength(5);
    await putStudy({...chat,name:'New shift'});
    expect((await displayStudies())[0].name).toBe('New shift');
    scans.mockImplementationOnce(()=>{throw Error('Interrupted');});
    await expect(displayStudies()).rejects.toThrow('Interrupted');
    expect((await displayStudies())[0].name).toBe('New shift');
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
},30_000);

it('shares the line pickers within a refresh only and keeps decision reads separate', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  try {
    const { displayWorkspaces, displayPaceLines } = await import('../displayLines');
    const { listWorkspaces, allPaceLines } = await import('../../db');
    const scans = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    const first = displayWorkspaces(), pace = displayPaceLines();
    expect(displayWorkspaces()).toBe(first);
    expect(displayPaceLines()).toBe(pace);
    const fresh = [listWorkspaces(), allPaceLines()];
    signalWrite();
    const next = [displayWorkspaces(), displayPaceLines()];
    await Promise.resolve();
    await Promise.all([first, pace, ...fresh, ...next, displayWorkspaces(), displayPaceLines()]);
    for (const name of ['workspaces', 'pace_ppm']) {
      expect(scans.mock.contexts.filter(store => (store as IDBObjectStore).name === name)).toHaveLength(4);
    }
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}, 30_000);
