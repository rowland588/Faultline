/* ONE YES — a note's rate is written on Line capacity. Takt is the tool's sentence. A second yes does not start a second project. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { CapCtx } from '../types';

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); vi.resetModules(); });

const NOTE = 'On Line A the crisps go through. The bagger runs at about 80 bags a minute. The sealer is on the line. The risk is the film is too thin.';

const fills = [
  { instrument: 'capacity', field: 'Bagger', said: 'The bagger runs at about 80 bags a minute.', source: 'note' },
  { instrument: 'capacity', field: 'Sealer', said: 'The sealer is on the line.', source: 'note' },
  { instrument: 'method', field: 'risks', said: 'The risk is the film is too thin.', source: 'note' },
];

const piece = { name: 'Bags not opening', method: 'dmaic', line: 'Line A', product: 'crisps', fills };

describe('use_the_work', () => {
  it('fills the reported rate, leaves the sealer empty, and does not start a second project', async () => {
    const db = await import('../../db');
    const reg = await import('../registry');
    const lines = await import('../../lib/lines');
    const conv = await import('../../colleague/conversation');
    const cap = await import('../../tools/linebalance/capacity');
    const a = await lines.addLineToFactory('Line A');
    await db.updateWorkspace({ ...a, clientName: 'North Mill', shifts: [{ name: 'Days', start: '06:00', end: '14:00', breakMin: 30 }] });
    await db.putStudy(conv.newConversation({ id: 'note-1', at: 1, name: 'Line note', note: true }));
    await conv.appendTurn(db.patchStudy, 'note-1', { id: 't1', at: 2, kind: 'typed', text: NOTE });
    const ctx = (o: Partial<CapCtx> = {}): CapCtx => ({ now: Date.now(), me: 'Rowland', conversationId: 'note-1', ...o });
    const call = { id: 'c-use', name: 'use_the_work', input: piece };
    const waiting = await reg.runCall(ctx(), call, { confirmed: false });
    expect(waiting.ok).toBe(false);
    const card = await reg.previewCall(ctx(), call);
    expect(card.ok).toBe(true);
    if (card.ok) expect(card.says).toContain('80 a minute, reported');
    const run = await reg.runCall(ctx(), call, { confirmed: true });
    expect(run.ok, run.ok ? '' : run.why).toBe(true);
    if (!run.ok) return;
    const stds = await db.listStandardsForLine(a.id);
    const stations = stds[0]?.capacity?.stations ?? [];
    const bagger = stations.find(s => s.name === 'Bagger');
    const sealer = stations.find(s => s.name === 'Sealer');
    expect(bagger).toMatchObject({ rate: 80, ratePer: 'min', source: 'reported' });
    expect(bagger?.note).toContain('80 bags a minute');
    expect(sealer?.rate).toBeUndefined();
    const sheet = stds[0]?.capacity;
    expect(sheet).toBeTruthy();
    if (!sheet) return;
    expect(run.says).toContain(cap.analyse(sheet).sentence);
    expect(run.says).toContain('Cost a pack stays empty');
    expect(run.says).toMatch(/Left empty: Sealer/);
    const items = await db.listTestItems(String((run.data as { id: string }).id));
    expect(items.some(x => (x.what ?? '').includes('film is too thin'))).toBe(true);
    const again = await reg.runCall(ctx(), { ...call, id: 'c-use-2' }, { confirmed: true });
    expect(again.ok, again.ok ? '' : again.why).toBe(true);
    if (again.ok) expect(again.says).toMatch(/already there/);
    const projects = (await db.allProjects()).filter(p => !p.deletedAt && p.method === 'dmaic');
    expect(projects).toHaveLength(1);
    const { worldNow } = await import('../../colleague/world');
    const later = await worldNow({ customer: 'North Mill', studies: await db.listAllStudies() });
    expect(later).toContain('Her world');
    expect(later).toMatch(/Still empty/);
    expect(later).toContain('80');
    expect(later).toMatch(/Bagger/);
    expect(later).toMatch(/reported/);
  }, 60_000);
});
