import { getProject, getWorkspace, getStudy, listStudies, patchStudy } from '../db';
import { customerKey } from '../lib/customers';
import { activeClientNow } from '../lib/activeClient';
import { customerOfFolder, folderIdOf, isLunaFolder, type LunaFolderFacts } from '../colleague/lunaFolder';
import { shiftComparison } from '../colleague/projectShiftWatch';
import { anyone, mayEdit } from './access';
import { checkObject, ID } from './check';
import { conversation } from './draftStore';
import type { CapCtx, Capability } from './types';

async function scopedProject(ctx: CapCtx) {
  const chat = await conversation(ctx);
  if (!chat.ok) return chat;
  const id = folderIdOf(chat.s);
  const folder = id ? await getStudy(id) : undefined;
  if (!folder || folder.deletedAt || !isLunaFolder(folder)) return { ok: false as const, why: 'Open a chat inside the Luna project.' };
  const facts = folder.facts as LunaFolderFacts;
  const customer = customerOfFolder(folder);
  const ac = await activeClientNow();
  if (facts.projectArchivedAt || (customer && (ac.archived.has(customerKey(customer)) || (ac.client && customerKey(ac.client) !== customerKey(customer))))) {
    return { ok: false as const, why: 'This project is outside the current customer scope.' };
  }
  if (!facts.faultlineProjectId) return { ok: false as const, why: 'Link the Faultline project in Project overview first.' };
  const [project, records] = await Promise.all([getProject(facts.faultlineProjectId), listStudies(facts.faultlineProjectId)]);
  if (!project || project.archivedAt) return { ok: false as const, why: 'The linked project is unavailable.' };
  const lines = await Promise.all([...new Set(records.flatMap(s => s.workspaceId ? [s.workspaceId] : []))].map(getWorkspace));
  const inScope = new Set(lines.filter(l => {
    if (!l || l.deletedAt) return false;
    const key = customerKey(l.clientName ?? '');
    return !ac.archived.has(key) && (!customer || key === customerKey(customer)) && (!ac.client || key === customerKey(ac.client));
  }).map(l => l?.id));
  const studies = records.filter(s => s.workspaceId && inScope.has(s.workspaceId));
  return { ok: true as const, folder, facts, id: facts.faultlineProjectId, studies };
}

export const projectKpi: Capability = {
  name: 'project_kpi', title: 'Read project shift performance', kind: 'read',
  validate: raw => checkObject(raw, {}), allowed: anyone,
  async run(ctx) {
    if (!ctx.conversationId) return { ok: true, says: 'Open the Luna project to see its tracked KPIs.', refs: [] };
    const p = await scopedProject(ctx);
    if (!p.ok) return p;
    const comparison = p.facts.shiftWatch && shiftComparison(p.studies, p.facts.shiftWatch);
    if (!comparison) {
      const runs = p.studies.filter(s => !s.deletedAt && s.workspaceId && s.facts.recoveryLoss)
        .map(s => ({ id: s.id, file: s.facts.recoveryLoss?.fileName, lineId: s.workspaceId }));
      return { ok: true, says: runs.length ? 'Choose the shift to use as the OEE baseline.' : 'No saved recovery shift is available.', data: { runs }, refs: [] };
    }
    const { baseline, latest } = comparison;
    return { ok: true, says: `Baseline OEE ${baseline.value.toFixed(2)}% (${baseline.source}). Latest saved shift ${latest.value.toFixed(2)}% (${latest.source}).`,
      data: comparison, refs: [] };
  },
};

export const watchProjectOee: Capability = {
  name: 'track_project_oee', title: 'Track shift OEE', kind: 'write',
  validate: raw => checkObject(raw, { baselineId: ID('the baseline shift', true) }),
  allowed: async ctx => { const p = await scopedProject(ctx); return p.ok ? mayEdit(ctx, p.id) : p; },
  async preview(ctx, input: { baselineId: string }) {
    const p = await scopedProject(ctx);
    return p.ok ? `Track OEE for the same line against ${p.studies.find(s => s.id === input.baselineId)?.facts.recoveryLoss?.fileName ?? 'the selected shift'} in ${p.folder.name}.` : p.why;
  },
  async run(ctx, input: { baselineId: string }) {
    const p = await scopedProject(ctx);
    if (!p.ok) return p;
    const s = p.studies.find(s => s.id === input.baselineId && !s.deletedAt && s.facts.recoveryLoss);
    if (!s?.workspaceId) return { ok: false, why: 'Choose a saved shift on a line in this project.' };
    const shiftWatch = { baselineId: s.id, lineId: s.workspaceId };
    await patchStudy(p.folder.id, cur => ({ facts: { ...cur.facts, shiftWatch } }));
    return { ok: true, says: 'Shift OEE tracking is saved in Project overview.', refs: [] };
  },
};
