import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import { putStudy, deleteStudy, getStudy } from '../../db/studies';
import { newConversation } from '../conversation';
import { getStandingArtifact, liftHtmlArtifactsFromChat, metricsFromResults, patchHtmlArtifact, renameHtmlArtifact, saveHtmlArtifact, standingArtifacts } from '../htmlArtifacts';

describe('independent artifact records', () => {
  it('keeps simultaneous edits and rejects tracking changes outside the dashboard workspace', async () => {
    const { putStudy } = await import('../../db');
    const { newConversation } = await import('../conversation');
    const { saveHtmlArtifact, patchHtmlArtifact, getStandingArtifact } = await import('../htmlArtifacts');
    const { freezeDashboard } = await import('../dashboardTracking');
    const at = Date.now();
    await putStudy(newConversation({ id: 'owner-chat', at, name: 'Guardrail fixture' }));
    const report = { id: 'dashboard-test', title: 'Performance', form: 'report' as const, at, updated: at, version: 1, sections: [] };
    const artifact = await saveHtmlArtifact('owner-chat', report, '<html></html>', { report, queries: [], charts: [], client: 'Other workspace' });
    await Promise.all([
      patchHtmlArtifact(artifact.id, a => ({ ...a, tracking: 'live', updatedAt: at })),
      patchHtmlArtifact(artifact.id, a => ({ ...a, title: 'Shift review', updatedAt: at })),
    ]);
    await expect(freezeDashboard('owner-chat', artifact.id)).rejects.toThrow(/workspace/);
    await expect(freezeDashboard('owner-chat', 'missing')).rejects.toThrow(/no connected dashboard/);
    expect(await getStandingArtifact(artifact.id)).toMatchObject({ tracking: 'live', title: 'Shift review' });
  }, 20000);
  it('live in Artifacts after the birth chat is deleted, and carry title, when made and metrics', async () => {
    const at = Date.now();
    await putStudy(newConversation({ id: 'c1', at, name: 'Packing', client: 'Acme Foods', folderId: 'p1' }));
    const report = { id: 'r1', title: 'Packing dashboard', form: 'report' as const, at, updated: at, version: 1, sections: [] };
    const saved = await saveHtmlArtifact('c1', report, '<!doctype html><title>Packing</title>', undefined, [{ label: 'Nights', value: '£1,204' }]);
    expect(saved.metrics?.[0]).toEqual({ label: 'Nights', value: '£1,204' });
    const standing = await getStudy(saved.id);
    expect(standing?.facts).toMatchObject({ lunaArtifact: true, conversationId: 'c1', client: 'Acme Foods', folderId: 'p1' });
    const leftover = await getStudy('c1');
    expect((leftover?.facts.htmlArtifacts ?? []).every(a => a.deletedAt || a.id !== saved.id)).toBe(true);
    await liftHtmlArtifactsFromChat('c1');
    await deleteStudy('c1');
    expect(await getStudy('c1')).toBeUndefined();
    const listed = await standingArtifacts();
    expect(listed.map(a => a.id)).toContain(saved.id);
    expect(listed.find(a => a.id === saved.id)?.title).toBe('Packing dashboard');
    expect(metricsFromResults([{
      id: 'x', title: 't', at, source: { id: 's', name: 'f', kind: 'workbook' }, query: { sheet: 'A', measures: [{ op: 'sum', column: 'Variance £' }] },
      result: { sheet: 'A', rowsScanned: 1, rowsMatched: 1, groups: [], groupsTotal: 0, totals: [1204], measures: ['sum of Variance £'], groupBy: [], skipped: [], notes: [] },
    }])).toEqual([{ key: 'x/0', label: 'Variance £', value: '1,204' }]);
  });
  it('keeps edits from two views when a freshness check and a rename overlap', async () => {
    const at = Date.now();
    const saved = await saveHtmlArtifact('fixture', { id: 'r', title: 'Packing', form: 'report', at, updated: at, version: 1, sections: [] }, '<p>5</p>');
    await Promise.all([
      patchHtmlArtifact(saved.id, current => ({ ...current, checkedAt: at })),
      renameHtmlArtifact('fixture', saved.id, 'Line 2'),
    ]);
    expect(await getStandingArtifact(saved.id)).toMatchObject({ title: 'Line 2', checkedAt: at, html: '<p>5</p>' });
  });

});
