import type { CapCtx } from '../capabilities/types';
import { activeClientNow } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import { getStudy, patchStudy } from '../db';
import { refreshDashboard } from './dashboardTracking';
import { getStandingArtifact } from './htmlArtifacts';
import { customerOfFolder, folderIdOf, isLunaFolder, type LunaFolderFacts } from './lunaFolder';

export interface DashboardWatch {
  artifactId: string;
  title: string;
  at: number;
  sourceIds: string[];
  metrics: { key?:string; label: string; value: string }[];
}

export async function accessibleProject(projectId?: string) {
  if (!projectId) return undefined;
  const [project, scope] = await Promise.all([getStudy(projectId), activeClientNow()]);
  if (!project || project.deletedAt || !isLunaFolder(project) || (project.facts as LunaFolderFacts).projectArchivedAt) return undefined;
  const key = customerKey(customerOfFolder(project));
  return key && (scope.archived.has(key) || (scope.client && key !== customerKey(scope.client))) ? undefined : project;
}

export async function trackProjectDashboard(ctx: CapCtx, artifactId: string) {
  const chat = ctx.conversationId ? await getStudy(ctx.conversationId) : undefined;
  const projectId = chat && !chat.deletedAt ? folderIdOf(chat) : undefined;
  const project = await accessibleProject(projectId);
  const artifact = await getStandingArtifact(artifactId);
  if (!project || !artifact || artifact.folderId !== project.id)
    throw new Error('Choose a dashboard made in this Luna project.');
  if (!artifact.recipe || artifact.tracking !== 'live') throw new Error('Enable live tracking on the dashboard first.');
  const updated = await refreshDashboard(ctx, artifact.conversationId, artifact.id);
  if (!updated.metrics?.length) throw new Error('This dashboard has no measured figures to track.');
  const watch: DashboardWatch = { artifactId, title: updated.title, at: ctx.now,
    sourceIds: artifact.recipe.queries.map(q => q.source.sourceId ?? q.source.id), metrics: updated.metrics };
  await patchStudy(project.id, current => {
    const before = (current.facts as LunaFolderFacts).dashboardWatches ?? [];
    return { facts: { ...current.facts, dashboardWatches: before.some(w => w.artifactId === artifactId) ? before : [...before, watch] } };
  });
}

export async function readProjectDashboard(ctx: CapCtx, projectId: string, watch: DashboardWatch) {
  if (!await accessibleProject(projectId)) throw new Error('Project unavailable.');
  const artifact = await getStandingArtifact(watch.artifactId);
  if (!artifact || artifact.folderId !== projectId || artifact.tracking !== 'live') throw new Error('The tracked dashboard is unavailable.');
  const live = await refreshDashboard(ctx, artifact.conversationId, artifact.id);
  return { title: live.title, checkedAt: live.checkedAt, recalculatedAt: live.recalculatedAt, metrics: watch.metrics.map(m => ({
    label: m.label, baseline: m.value, latest: live.metrics?.find(n => m.key ? n.key === m.key : n.label === m.label)?.value ?? 'Unavailable',
  })), sourceIds: watch.sourceIds };
}
