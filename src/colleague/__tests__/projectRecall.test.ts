import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { it, expect, vi } from 'vitest';
import { currentChatOnly, projectRecall } from '../projectRecall';
import { newConversation } from '../conversation';
import { newLunaFolder } from '../lunaFolder';

const at = Date.UTC(2026, 11, 10, 11);
const ownerId = 'owner';
const folder = newLunaFolder({ id: 'project', at, name: 'Operations', client: 'Wye', ownerId });
Object.assign(folder.facts, { instructions: 'Use the coach register.' });
const chat = (id: string) => newConversation({ id, at, name: 'Review', folderId: folder.id, client: 'Wye', ownerId });
const history = chat('prior');
Object.assign(history.facts, { turns: [
  { id: 'a', at, kind: 'typed', text: 'We agreed a phased rollout starting with Packing.' },
  { id: 'b', at: at + 1, kind: 'reply', text: 'Excluded guess' },
  { id: 'c', at: at + 86400000, kind: 'said', heard: 'Actually, Dispatch goes first.' },
  { id: 'date', at: at + 86400002, kind: 'typed', text: 'Correction. Make that Tuesday.' },
  { id: 'd', at: at + 86400001, kind: 'typed', text: 'Correction. Excluded struck detail.', struck: true },
] });

it('keeps a later spoken correction with the original decision and excludes notes and replies', () => {
  const note = chat('note');
  Object.assign(note.facts, { note: true, turns: [{ id: 'x', at, kind: 'typed', text: 'We agreed an excluded rollout.' }] });
  const context = projectRecall(folder, [history, note], 'What did we agree for Packing?');
  expect(context).toContain('2026-12-10');
  expect(context).toContain('2026-12-11');
  expect(context).toContain('Packing');
  expect(context).toContain('Dispatch goes first');
  expect(context).toContain('Make that Tuesday');
  expect(context).not.toMatch(/excluded/i);
  expect(projectRecall(folder, [note], 'What did we decide?')).toMatch(/No matching/);
  expect(currentChatOnly('What did we agree in this conversation?')).toBe(true);
  expect(currentChatOnly('Remind me what we agreed for this project')).toBe(false);
});

it('checks the saved chat, selected customer, viewer and live project again on each request', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
  const { setActiveClient, PERSONAL } = await import('../../lib/activeClient');
  try {
    const { putStudy, patchStudy } = await import('../../db');
    const { addCustomer } = await import('../../lib/customers');
    const { earlierProjectMessages } = await import('../turnRules');
    await addCustomer('Wye');
    await addCustomer('Vale');
    setActiveClient('Wye');
    const here = chat('current');
    for (const record of [folder, history, here]) await putStudy(record);
    const ask = (viewer = ownerId, id = folder.id) => earlierProjectMessages(here.id, viewer, 'What did we agree?', id);
    const missing = /Dispatch|Packing|coach register/;
    expect(await ask()).toContain('Dispatch');
    expect(await ask()).toContain('coach register');
    expect(await ask('different')).not.toMatch(missing);
    expect(await ask(ownerId, 'moved')).not.toMatch(missing);
    for (const selection of ['Vale', PERSONAL, '']) {
      setActiveClient(selection);
      expect(await ask()).not.toMatch(missing);
    }
    setActiveClient('Wye');
    await patchStudy(history.id, cur => ({ facts: { ...cur.facts, archivedChat: true } }));
    expect(await ask()).not.toMatch(/Packing|Dispatch/);
    await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, projectArchivedAt: at + 1 } }));
    expect(await ask()).not.toMatch(missing);
  } finally {
    setActiveClient('');
    vi.unstubAllGlobals();
  }
}, 30000);
