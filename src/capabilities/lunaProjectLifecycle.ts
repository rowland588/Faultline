import { allProjects, archiveProject, getStudy, listAllStudies, patchStudy, restoreProject } from '../db';
import { activeClientNow } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import { customerOfFolder, folderIdOf, folderTitle, isLunaFolder, newLunaFolder, type LunaFolderFacts } from '../colleague/lunaFolder';
import { handScope } from './hand';
import { levelOn, mayStartProjects } from './access';
import { checkObject } from './check';
import type { Capability, CapCtx } from './types';

async function target(ctx: CapCtx, name?: string) {
  const chat = ctx.conversationId ? await getStudy(ctx.conversationId) : undefined;
  const id = chat && folderIdOf(chat);
  const scope = await activeClientNow();
  const stored = (await listAllStudies()).filter(isLunaFolder);
  // A method project created before the Luna drawer can be named before its first chat.
  const candidates = [...stored];
  if (name) {
    const [methods, hand] = await Promise.all([allProjects(), handScope()]);
    const represented = new Set(stored.map(s => (s.facts as LunaFolderFacts).faultlineProjectId ?? s.id));
    for (const method of methods) {
      if (represented.has(method.id) || method.name.toLowerCase() !== name.trim().toLowerCase() || !hand.project(method.id)) continue;
      const clients = hand.projectClients(method.id);
      if (scope.client && clients.some(c => customerKey(c) !== customerKey(scope.client))) continue;
      const folder = newLunaFolder({ id: method.id, name: method.name, at: method.createdAt, ownerId: method.ownerId, client: clients.length === 1 ? clients[0] : undefined });
      candidates.push({ ...folder, facts: { ...folder.facts, faultlineProjectId: method.id, projectArchivedAt: method.archivedAt } as LunaFolderFacts });
    }
  }
  const rows = candidates.filter(s => {
    if (!isLunaFolder(s) || s.deletedAt) return false;
    const client = customerKey(customerOfFolder(s));
    if (client && (scope.archived.has(client) || (scope.client && customerKey(scope.client) !== client))) return false;
    return name ? folderTitle(s).toLowerCase() === name.trim().toLowerCase() : s.id === id;
  });
  if (rows.length !== 1) return { ok: false as const, why: 'Open the project you mean or give its exact name.' };
  const folder = rows[0], facts = folder.facts as LunaFolderFacts;
  if (facts.faultlineProjectId ? await levelOn(ctx, facts.faultlineProjectId) !== 'owner' :
    (folder.ownerId && folder.ownerId !== ctx.userId && !ctx.isSuper) || !(await mayStartProjects(ctx)).ok || ctx.level === 'team') {
    return { ok: false as const, why: 'The project owner can archive or restore it.' };
  }
  return { ok: true as const, folder, facts };
}

function lifecycle(archive: boolean): Capability {
  const verb = archive ? 'Archive' : 'Restore';
  return {
    name: archive ? 'archive_luna_project' : 'restore_luna_project', kind: 'write', title: verb + ' project',
    validate: raw => checkObject(raw, { name: { kind: 'string', label: 'the exact project name', max: 120 } }),
    allowed: async (ctx, input: {name?: string}) => {
      const result = await target(ctx, input.name);
      return result.ok ? { ok: true } : result;
    },
    async preview(ctx, input: {name?: string}) {
      const result = await target(ctx, input.name);
      return result.ok ? `${verb} “${folderTitle(result.folder)}” with its chats, files, tools and reports? ${archive ? 'You can restore it later.' : 'It will appear in Projects again.'}` : result.why;
    },
    async run(ctx, input: {name?: string}) {
      const result = await target(ctx, input.name);
      if (!result.ok) return result;
      const { folder, facts } = result;
      if (!!facts.projectArchivedAt !== archive) {
        if (facts.faultlineProjectId) await (archive ? archiveProject(facts.faultlineProjectId) : restoreProject(facts.faultlineProjectId));
        else await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, projectArchivedAt: archive ? ctx.now : undefined } }));
      }
      return { ok: true, says: archive ? `“${folderTitle(folder)}” is archived. You can restore it from Archived projects.` : `“${folderTitle(folder)}” is back in Projects.`, refs: [] };
    },
  };
}

export const archiveLunaProject = lifecycle(true);
export const restoreLunaProject = lifecycle(false);
