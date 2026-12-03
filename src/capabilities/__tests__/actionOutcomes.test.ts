import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import * as db from '../../db';
import { saveOutcomePlan } from '../../db/actionOutcome';
import { newConversation } from '../../colleague/conversation';
import { newLunaFolder } from '../../colleague/lunaFolder';
import { runCall } from '../registry';
import type { ToolStudy } from '../../lib/study';

describe('Luna action outcome permissions and evidence', () => {
  it('requires confirmed project access, isolates same-line work, and keeps metadata out of the ordinary notes feed', async () => {
    const line = await db.createWorkspace('Packing');
    const job = await db.createProject(
      'Customer project',
      '#00f',
      undefined,
      undefined,
      'board',
      'dmaic',
      undefined,
      { lineIds: [line.id] }
    );
    const other = await db.createProject(
      'Second engagement',
      '#00f',
      undefined,
      undefined,
      'board',
      'dmaic',
      undefined,
      { lineIds: [line.id] }
    );
    const room = newLunaFolder({ id: 'room', at: 1, name: 'Customer project' });
    await db.putStudy({
      ...room,
      facts: { ...room.facts, faultlineProjectId: job.id } as ToolStudy['facts'],
    });
    await db.putStudy(newConversation({ id: 'chat', at: 1, name: 'Visit', folderId: room.id }));
    const task = {
      id: 'action',
      projectId: job.id,
      workspaceId: line.id,
      what: 'Set guide',
      why: 'Guide jams',
      where: 'Guide',
      who: 'Alex',
      when: '',
      state: 'todo' as const,
      createdAt: 1,
      updatedAt: 1,
    };
    await db.putPaceTodo(task);
    await db.putPaceTodo({ ...task, id: 'private', projectId: other.id });
    const baseline: ToolStudy = {
      id: 'before',
      projectId: job.id,
      workspaceId: line.id,
      name: 'Measured shift',
      tool: 'doc',
      facts: {
        recoveryLoss: {
          fileName: 'one.csv',
          input: {
            goodPacks: 14000,
            sigmaMinutes: 400,
            economics: { crew: 4, ratePerMin: 40, wagePencePerHour: 1400, burdenThousandths: 1000 },
          },
        },
      },
      uses: [],
      startedAt: 1,
      createdAt: 1,
      updatedAt: 1,
    };
    await db.putStudy(baseline);
    await db.putStudy({ ...baseline, id: 'foreign', projectId: other.id, name: 'Private shift' });
    const ctx = { now: Date.now(), conversationId: 'chat', level: 'owner' as const, levelProjectId: job.id };
    const link = {
      id: 'link',
      name: 'link_action_outcome',
      input: { actionId: 'action', baselineId: 'before', baselineDate: '2025-01-05', metric: 'oee' },
    };
    const read = { id: 'read', name: 'action_outcomes', input: { actionId: 'action' } };
    const client = { ...ctx, level: 'client' as const };
    const unscoped = { ...client, conversationId: undefined };
    expect(await runCall(unscoped, { ...read, input: {} }, { confirmed: false }))
      .toMatchObject({ ok: true, says: 'Open the project to see its measured action outcomes.', refs: [] });
    expect((await runCall(unscoped, read, { confirmed: false })).ok).toBe(false);
    expect((await runCall(client, read, { confirmed: false })).ok).toBe(true);
    expect((await runCall(ctx, link, { confirmed: false })).ok).toBe(false);
    expect((await runCall({ ...ctx, level: 'client' }, link, { confirmed: true })).ok).toBe(false);
    expect((await runCall(ctx, { ...read, input: { actionId: 'private' } }, { confirmed: false })).ok).toBe(
      false
    );
    expect(
      (await runCall(ctx, { ...link, input: { ...link.input, followupId: 'foreign' } }, { confirmed: true }))
        .ok
    ).toBe(false);
    const kept = await runCall(ctx, link, { confirmed: true });
    expect(kept.ok, JSON.stringify(kept)).toBe(true);
    const result = await runCall(ctx, read, { confirmed: false });
    expect(result).toMatchObject({
      ok: true,
      data: {
        actions: [
          {
            id: 'action',
            owner: 'Alex',
            comparison: { status: 'missing', baseline: { source: 'one.csv', value: 87.5 } },
          },
        ],
      },
    });
    expect(JSON.stringify(result)).not.toContain('Private shift');
    expect(await db.listTestItems(job.id)).toEqual([]);
    const savedNotes = await db.listTestItems(job.id, { includeOutcomeLinks: true });
    expect(savedNotes).toHaveLength(1);

    // The source changed on another device while this reviewer was looking at the original shift.
    const loss = baseline.facts.recoveryLoss!;
    await db.putStudy({
      ...baseline,
      facts: { recoveryLoss: { ...loss, input: { ...loss.input, goodPacks: 8000 } } },
    });
    await expect(
      saveOutcomePlan(job.id, task.id, { metric: 'oee', baselineId: baseline.id }, [baseline])
    ).rejects.toThrow('changed during this review');
    expect(await db.listTestItems(job.id, { includeOutcomeLinks: true })).toEqual(savedNotes);
  }, 60000);
});
