import { uid } from '../lib/ids';
import { getProject, getWorkspace, getStudy, listStudies, patchStudy } from '../db';
import { methodByKey, methodOfProject } from '../lib/methods';
import { howTool, openable } from '../project/method/methodTools';
import { customerKey } from '../lib/customers';
import { activeClientNow } from '../lib/activeClient';
import { customerOfFolder, folderIdOf, isLunaFolder, type LunaFolderFacts } from '../colleague/lunaFolder';
import { shiftComparison } from '../colleague/projectShiftWatch';
import { anyone, mayEdit } from './access';
import { checkObject, ID } from './check';
import { accessibleProject, readProjectDashboard, trackProjectDashboard } from '../colleague/projectDashboardWatch';
import { conversation } from './draftStore';
import type { CapCtx, Capability } from './types';

export async function scopedProject(ctx: CapCtx) {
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
  if (!facts.faultlineProjectId) return { ok: false as const, why: 'Add a method in Project overview first.' };
  const [project, records] = await Promise.all([getProject(facts.faultlineProjectId), listStudies(facts.faultlineProjectId)]);
  if (!project || project.archivedAt) return { ok: false as const, why: 'The linked project is unavailable.' };
  const lines = await Promise.all([...new Set(records.flatMap(s => s.workspaceId ? [s.workspaceId] : []))].map(getWorkspace));
  const inScope = new Set(lines.filter(l => {
    if (!l) return false;
    const key = customerKey(l.clientName ?? '');
    return !ac.archived.has(key) && (!customer || key === customerKey(customer)) && (!ac.client || key === customerKey(ac.client));
  }).map(l => l?.id));
  const studies = records.filter(s => s.workspaceId && inScope.has(s.workspaceId));
  return { ok: true as const, folder, facts, project, id: facts.faultlineProjectId, studies };
}

export const projectKpi: Capability = {
  name: 'project_kpi', title: 'Read project shift performance', kind: 'read',
  validate: raw => checkObject(raw, {}), allowed: anyone,
  async run(ctx) {
    if (!ctx.conversationId) return { ok: true, says: 'Open the Luna project to see its tracked KPIs.', refs: [] };
    const chat = await conversation(ctx);
    if (!chat.ok) return chat;
    const folder = await accessibleProject(folderIdOf(chat.s));
    if (!folder) return { ok: false, why: 'Open a project in the current customer scope.' };
    const facts = folder.facts as LunaFolderFacts;
    const readings = await Promise.all((facts.dashboardWatches ?? []).map(async w => {
      try { return await readProjectDashboard(ctx, folder.id, w); }
      catch { return { title: w.title, error: 'Current source unavailable.' }; }
    }));
    if (!facts.faultlineProjectId && readings.length) {
      return { ok: true, says: 'The linked dashboard readings are compared to their saved baselines.', data: { readings }, refs: [] };
    }
    const p = await scopedProject(ctx);
    if (!p.ok) return p;
    const comparison = p.facts.shiftWatch && shiftComparison(p.studies, p.facts.shiftWatch);
    if (!comparison) {
      const runs = p.studies.filter(s => !s.deletedAt && s.workspaceId && s.facts.recoveryLoss)
        .map(s => ({ id: s.id, file: s.facts.recoveryLoss?.fileName, lineId: s.workspaceId }));
      return { ok: true, says: runs.length ? 'Choose the shift to use as the OEE baseline.' : 'No saved recovery shift is available.', data: { runs, readings }, refs: [] };
    }
    const { baseline, latest } = comparison;
    return { ok: true, says: `Baseline OEE ${baseline.value.toFixed(2)}% (${baseline.source}). Latest saved shift ${latest.value.toFixed(2)}% (${latest.source}).`,
      data: { ...comparison, readings }, refs: [] };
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

export const composeProjectTools: Capability = {
  name: 'compose_project_tools', title: 'Save the project tool set', kind: 'write',
  validate: raw => checkObject(raw, { toolIds: { kind: 'strings', label: 'catalogue tool IDs', required: true, min: 1, max: 20 } }),
  allowed: async ctx => { const p = await scopedProject(ctx); return p.ok ? mayEdit(ctx, p.id) : p; },
  async preview(_ctx, input: { toolIds: string[] }) {
    const names = input.toolIds.map(id => { const h = howTool(id); return h.how === 'unknown' ? id : h.entry.name; });
    return 'Set the project tools to ' + names.join(', ') + '?';
  },
  async run(ctx, input: { toolIds: string[] }) {
    const p = await scopedProject(ctx);
    if (!p.ok) return p;
    const method = methodByKey(methodOfProject(p.project));
    const available = new Set(method?.sections.flatMap(s => s.tools));
    const toolIds = [...new Set(input.toolIds)];
    if (toolIds.some(id => !available.has(id) || !openable(howTool(id)))) return { ok: false, why: 'Choose available catalogue tools from the linked method.' };
    await patchStudy(p.folder.id, cur => ({ facts: { ...cur.facts, toolIds } }));
    return { ok: true, says: 'The tool set is saved in Project overview.', refs: [] };
  },
};

async function editableChatProject(ctx: CapCtx) {
  const chat = await conversation(ctx);
  if (!chat.ok) return chat;
  const folder = await accessibleProject(folderIdOf(chat.s));
  if (!folder) return { ok: false as const, why: 'Open a chat in an active project.' };
  const methodId = (folder.facts as LunaFolderFacts).faultlineProjectId;
  if (!methodId && folder.ownerId && folder.ownerId !== ctx.userId && !ctx.isSuper) {
    return { ok: false as const, why: 'This project belongs to another person.' };
  }
  const permission = await mayEdit(ctx, methodId);
  return permission.ok ? { ok: true as const, folder } : permission;
}

export const saveProjectObservation: Capability = {
  name: 'save_project_observation', title: 'Save a visit observation', kind: 'write',
  validate: raw => checkObject(raw, { text: { kind: 'string', label: 'what was observed or reported', required: true, max: 3000 } }),
  allowed: async ctx => { const p = await editableChatProject(ctx); return p.ok ? { ok: true } : p; },
  async preview(ctx, input: { text: string }) {
    const p = await editableChatProject(ctx);
    return p.ok ? `Save this visit observation in “${p.folder.name}”? ${input.text}` : p.why;
  },
  async run(ctx, input: { text: string }) {
    const p = await editableChatProject(ctx);
    if (!p.ok) return p;
    const note = { id: ctx.callId && ctx.conversationId ? ctx.conversationId + ':' + ctx.callId : uid(), at: ctx.now, text: input.text };
    await patchStudy(p.folder.id, cur => {
      const facts = cur.facts as LunaFolderFacts;
      if (facts.projectArchivedAt) throw new Error('This project was archived.');
      if (facts.visitNotes?.some(n => n.id === note.id)) return {};
      return { facts: { ...facts, visitNotes: [...(facts.visitNotes ?? []), note] } };
    });
    return { ok: true, says: `Visit observation saved in “${p.folder.name}”.`, refs: [] };
  },
};

export const watchDashboard: Capability = {
  name: 'track_project_dashboard', title: 'Track dashboard KPIs in the project', kind: 'write',
  validate: raw => checkObject(raw, { artifactId: ID('the live project dashboard', true) }),
  allowed: async ctx => { const p = await editableChatProject(ctx); return p.ok ? { ok: true } : p; },
  async preview() { return 'Keep the current figures as baselines and compare future readings from the linked sources?'; },
  async run(ctx, input: { artifactId: string }) {
    try { await trackProjectDashboard(ctx, input.artifactId); }
    catch (error) { return { ok: false, why: error instanceof Error ? error.message : 'Could not start tracking.' }; }
    return { ok: true, says: 'The dashboard baselines are saved in this project.', refs: [] };
  },
};
