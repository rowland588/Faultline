/* The board reading and the document are writes. Without a yes, nothing is kept. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { CapCtx } from '../types';
import { proposeReading } from '../../colleague/photoDocs/flow';
import { emptySet } from '../../colleague/photoDocs/shape';

vi.setConfig({ testTimeout: 15_000 });
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
});

const call = (name: string, input: unknown = {}) => ({ id: `c-${name}`, name, input });
const ctx = (o: Partial<CapCtx> = {}): CapCtx => ({ now: Date.parse('2026-12-09T12:00:00Z'), conversationId: 'conv', me: 'Rowland', ...o });

describe('photo documents wait for a yes', () => {
  it('does not keep the reading or save the document until he confirms', async () => {
    const db = await import('../../db');
    const reg = await import('../registry');
    const store = await import('../../colleague/photoDocs/store');
    const t = Date.now();
    await db.putStudy({ id: 'conv', tool: 'talk', name: 'Talk', facts: { colleague: true, turns: [] } as never, uses: [], startedAt: t, createdAt: t, updatedAt: t });
    const proposed = proposeReading(emptySet(1), 'Tier 1 — team leaders — daily — 10 min', ['p1'], 1);
    await store.savePhotoSet('conv', proposed.set);
    const refused = await reg.runCall(ctx(), call('confirm_board_reading'), { confirmed: false });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.why).toMatch(/yes/i);
    expect((await store.loadPhotoSet('conv')).confirmed).toBeUndefined();
    const kept = await reg.runCall(ctx(), call('confirm_board_reading'), { confirmed: true });
    expect(kept.ok).toBe(true);
    expect((await store.loadPhotoSet('conv')).confirmed?.lines[0].text).toMatch(/Tier 1/);
    const flow = await import('../../colleague/photoDocs/flow');
    const preview = flow.flowPhotoDoc(await store.loadPhotoSet('conv'), { kind: 'make', templateId: 'tier-meeting' }, 2);
    await store.savePhotoSet('conv', preview.set);
    const unsaved = await reg.runCall(ctx(), call('save_board_document'), { confirmed: false });
    expect(unsaved.ok).toBe(false);
    expect((await store.loadPhotoSet('conv')).documents[0].status).toBe('preview');
    expect((await store.loadPhotoSet('conv')).documents[0].artifactId).toBeUndefined();
    const saved = await reg.runCall(ctx(), call('save_board_document'), { confirmed: true });
    expect(saved.ok).toBe(true);
    const set = await store.loadPhotoSet('conv');
    expect(set.documents[0].status).toBe('saved');
    expect(set.documents[0].artifactId).toBeTruthy();
    const artifact = await db.getStudy(set.documents[0].artifactId!);
    expect(artifact?.facts.htmlArtifacts?.[0].html).toContain("script-src 'none'");
    expect(artifact?.facts.htmlArtifacts?.[0].html.toLowerCase()).not.toContain('<script');
    expect(artifact?.facts.htmlArtifacts?.[0].html).toContain('10 min');
  });
});
