/* MOVE INTO A WORKSPACE — local: this chat and its files, this customer's workspace only (27 November). */
import { patchStudy } from '../db';
import { checkObject, ID } from './check';
import { anyone } from './access';
import type { CapResult, Capability } from './types';
import { applyMoveIntoWorkspace } from '../colleague/moveIntoWorkspace';

export const moveIntoWorkspace: Capability = {
  name: 'move_into_workspace', title: 'Move into a workspace', kind: 'local',
  validate: raw => checkObject(raw, {
    name: { kind: 'string', label: 'the workspace’s name', max: 80 },
    folderId: ID('the workspace'),
    sourceId: ID('the file'),
    conversationId: ID('the conversation'),
    out: { kind: 'bool', label: 'move out of the workspace' },
  }),
  allowed: anyone,
  async run(ctx, input: { name?: string; folderId?: string; sourceId?: string; conversationId?: string; out?: boolean }): Promise<CapResult> {
    const r = await applyMoveIntoWorkspace({
      now: ctx.now,
      ...(ctx.userId ? { ownerId: ctx.userId } : {}),
      conversationId: input.conversationId || ctx.conversationId,
      ...(input.sourceId ? { sourceId: input.sourceId } : {}),
      ...(input.folderId ? { folderId: input.folderId } : {}),
      ...(input.name ? { name: input.name } : {}),
      ...(input.out ? { out: true } : {}),
    });
    if (!r.ok) return r;
    return { ok: true, says: r.says, data: { ...(r.folderId ? { folderId: r.folderId } : {}), ...(r.created ? { created: true } : {}) }, refs: [] };
  },
};

export const startLunaProject: Capability = {
  name: 'start_luna_project', title: 'Start a Luna project', kind: 'local',
  validate: raw => checkObject(raw, { name: { kind: 'string', label: 'project title', required: true, max: 80 }, goal: { kind: 'string', label: 'project goal', max: 800 }, customer: { kind: 'string', label: 'optional customer', max: 120 } }),
  allowed: anyone,
  async run(ctx, input: { name: string; goal?: string; customer?: string }): Promise<CapResult> {
    const result = await applyMoveIntoWorkspace({ name: input.name, project: { customer: input.customer }, now: ctx.now, conversationId: ctx.conversationId, ownerId: ctx.userId });
    if (!result.ok) return result;
    if (result.created && result.folderId && input.goal) await patchStudy(result.folderId, cur => ({ facts: { ...cur.facts, goal: input.goal } }));
    const href = result.folderId ? '/ai?folder=' + encodeURIComponent(result.folderId) + '&projectView=overview' : undefined;
    return { ok: true, says: result.says, data: { folderId: result.folderId }, refs: href ? [{ kind: 'page', id: href, href, label: 'Project overview' }] : [] };
  },
};
