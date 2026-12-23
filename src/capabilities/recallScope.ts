import type { HandSnapshot } from './hand';
import type { ToolStudy } from '../lib/study';
import type { ColleagueThread } from './types';
import { allProjects, allPaceLines, listWorkspaces } from '../db';
import { factoryLinesOf } from '../lib/lineRecords';
import { clientScope, chosenClient } from '../lib/activeClient';
import { customersOf, archivedKeys, customerKey } from '../lib/customers';
import { customerOfFolder, folderIdOf, isLunaFolder, type LunaFolderFacts } from '../colleague/lunaFolder';

interface Scope {
  client: string;
  archived: ReadonlySet<string>;
  lineClient: (id: string) => string | undefined;
  projectLines: (id: string) => string[] | undefined;
  userId?: string;
}

// A returned link opens the whole chat, including parked threads. Check every
// attribution before ranking, even when a title or a single note is the match.
export function conversationsInScope(studies: ToolStudy[], here: ToolStudy | undefined, scope: Scope): ToolStudy[] {
  return historyInScope(studies, here, scope).studies;
}

function historyInScope(studies: ToolStudy[], here: ToolStudy | undefined, scope: Scope) {
  const folders = new Map(studies.filter(isLunaFolder).map(s => [s.id, s]));
  const sameUser = (s: ToolStudy) => !s.ownerId || s.ownerId === scope.userId;
  const owner = (s: ToolStudy): string | undefined => {
    const f = s.facts as {client?: string; threads?: ColleagueThread[]; archivedChat?: boolean};
    if (s.tool !== 'talk' || !f || s.deletedAt || f.archivedChat || isLunaFolder(s) || !sameUser(s)) return;
    const owners = new Set<string>();
    const add = (value?: string) => { if (typeof value === 'string' && value.trim()) owners.add(customerKey(value)); };
    add(f.client);
    const lines = new Set<string>();
    const projects = new Set<string>();
    if (s.workspaceId) lines.add(s.workspaceId);
    if (s.projectId) projects.add(s.projectId);
    for (const t of f.threads ?? []) {
      if (t.scope?.lineId) lines.add(t.scope.lineId);
      if (t.scope?.projectId) projects.add(t.scope.projectId);
    }
    const fid = folderIdOf(s);
    if (fid) {
      const folder = folders.get(fid);
      if (!folder || folder.deletedAt || !sameUser(folder)) return;
      const facts = folder.facts as LunaFolderFacts & { archivedChat?: boolean };
      if (facts.projectArchivedAt || facts.archivedChat) return;
      add(customerOfFolder(folder));
      if (facts.faultlineProjectId) projects.add(facts.faultlineProjectId);
    }
    for (const id of projects) {
      const ls = scope.projectLines(id);
      if (!ls) return;
      for (const l of ls) lines.add(l);
    }
    for (const l of lines) {
      const client = scope.lineClient(l);
      if (client === undefined) return;
      add(client);
    }
    const key = [...owners][0] ?? '';
    if (owners.size > 1 || scope.archived.has(key)) return;
    return key;
  };
  const active = customerKey(scope.client);
  const current = here ? owner(here) : '';
  if (current === undefined || (active && current && current !== active)) return { studies: [], project: undefined, currentAllowed:false };
  const key = current || active;
  const folder = here && folderIdOf(here);
  const project = folder && folders.get(folder);
  return {
    currentAllowed: !current || current === active,
    studies: studies.filter(s => s.id !== here?.id && owner(s) === key && (!folder || folderIdOf(s) === folder)),
    // Project context needs the selected customer, including when viewing Personal or All.
    project: project && scope.userId && current === active && customerKey(customerOfFolder(project)) === active
      ? project : undefined,
  };
}

// Use the same decision for automatic chat context and the explicit search tool.
export async function recallHistory(studies: ToolStudy[], here?: ToolStudy, userId?: string, snapshot?: HandSnapshot) {
  const [ws, jobLines, projects] = await Promise.all([snapshot?.lines ?? listWorkspaces(), snapshot?.jobLines ?? allPaceLines(), allProjects()]);
  const customers = customersOf(ws, studies);
  const active = clientScope(ws, jobLines, chosenClient(), customers);
  const client = new Map(ws.filter(w => !w.archived).map(w => [w.id, w.clientName ?? '']));
  const live = new Set(projects.filter(p => !p.deletedAt && !p.archivedAt).map(p => p.id));
  const clientOf = (id: string) => client.get(id);
  const projectLines = (id: string) => factoryLinesOf(id, jobLines);
  const scoped = historyInScope(studies, here, {
    client: active.client, archived: archivedKeys(customers), userId,
    lineClient: clientOf, projectLines: id => live.has(id) ? projectLines(id) : undefined,
  });
  return {...scoped, clientOf, projectLines, here};
}
