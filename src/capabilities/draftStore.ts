/* THE CONVERSATION'S DRAFTS, KEPT — facts.drafts on the AI Mode conversation (a `talk` study with facts.colleague), read and written
 * back from the stored row so nothing written meanwhile is lost. Shared by the tool drafts (./build) and the factory drafts
 * (./factoryBuild). */
import { allPaceLines, getProject, getStudy, patchStudy } from '../db';
import { mayEdit } from './access';
import { handSnapshot, readOutOfHand } from './hand';
import { canReviewCustomers } from './ownerReview';
import { archivedKeys, customerKey } from '../lib/customers';
import { currentThread, factsOfConversation, isConversation } from '../colleague/conversation';
import { customerOfChat, customerOfFolder, folderIdOf, type LunaFolderFacts, standingOfNamed } from '../colleague/lunaFolder';
import type { ToolStudy } from '../lib/study';
import type { CapCtx, ColleagueDraft } from './types';

export const draftsOf = (s: Pick<ToolStudy, 'facts'>): ColleagueDraft[] => {
  const d = (s.facts as { drafts?: unknown }).drafts;
  return Array.isArray(d) ? d as ColleagueDraft[] : [];
};

export async function conversation(ctx: CapCtx): Promise<{ ok: true; s: ToolStudy } | { ok: false; why: string }> {
  if (!ctx.conversationId) return { ok: false, why: 'This needs a conversation to keep it in, and there is none open.' };
  const s = await getStudy(ctx.conversationId);
  if (!s || s.tool !== 'talk' || !(s.facts as { colleague?: boolean }).colleague) return { ok: false, why: 'The conversation is not on this device any more.' };
  return { ok: true, s };
}

/** The drafts written back, worked out from the stored row so nothing written meanwhile is lost. */
export const writeDrafts = (id: string, change: (cur: ColleagueDraft[]) => ColleagueDraft[]) =>
  patchStudy(id, cur => ({ facts: { ...cur.facts, drafts: change(draftsOf(cur)) } as ToolStudy['facts'] }));

async function folderMethodId(ctx: CapCtx, chat: ToolStudy) {
  const folderId = folderIdOf(chat);
  if (!folderId || (chat.ownerId && chat.ownerId !== ctx.userId)) return undefined;
  const { accessibleProject } = await import('../colleague/projectDashboardWatch');
  const folder = await accessibleProject(folderId);
  if (!folder || (folder.ownerId && folder.ownerId !== ctx.userId)) return undefined;
  return (folder.facts as LunaFolderFacts).faultlineProjectId;
}

/** In a project chat the folder identifies the method even before the first subject is opened. */
export async function documentProject(ctx: CapCtx, chat: ToolStudy, lineId?: string): Promise<string | undefined> {
  const thread = currentThread(factsOfConversation(chat).threads ?? []);
  if (thread?.mode === 'standalone' || thread?.mode === 'talk') return undefined;
  const threadId = thread?.scope.projectId;
  if (threadId && (!lineId || lineId === thread?.scope.lineId)) return threadId;
  const id = threadId ?? await folderMethodId(ctx, chat);
  if (!id) return undefined;
  const project = await getProject(id);
  if (!project || project.archivedAt || project.deletedAt || await readOutOfHand({projectId: id}, ctx)) return undefined;
  const line = lineId ?? thread?.scope.lineId;
  if (line && !project.workspaceIds?.includes(line) &&
      !(await allPaceLines()).some(link => !link.deletedAt && link.projectId === id && link.workspaceId === line)) return undefined;
  return id;
}

/** Only the signed-in person's document drafts in the same operational project can be resumed.
 * Each reference points back to the original chat; a new conversation never copies its values. */
export async function projectDocumentDrafts(ctx: CapCtx, here: ToolStudy, projectId?: string) {
  const project = projectId ?? await documentProject(ctx, here);
  if (!project || (here.ownerId && here.ownerId !== ctx.userId)) return [];
  const record = await getProject(project);
  if (!record || record.deletedAt || record.archivedAt || await readOutOfHand({projectId: project}, ctx)) return [];
  const {studies, scope} = await handSnapshot();
  const active = {client: scope.client, clients: scope.clients, archived: archivedKeys(scope.archived)};
  const hereFolder = folderIdOf(here);
  const byId = new Map(studies.map(s => [s.id, s]));
  const customer = (s: ToolStudy) => {
    const folder = byId.get(folderIdOf(s) ?? '');
    return (customerOfChat(s, scope.lineClient) || (folder && customerOfFolder(folder)) || '').trim().toLowerCase();
  };
  const from = customer(here);
  const found: { s: ToolStudy; d: ColleagueDraft }[] = [];
  for (const s of studies) {
    if (s.id === here.id || !isConversation(s) || s.ownerId !== ctx.userId) continue;
    const folderId = folderIdOf(s);
    const folder = folderId ? byId.get(folderId) : undefined;
    if (folderId && (!folder || (folder.facts as {projectArchivedAt?: number}).projectArchivedAt)) continue;
    if (hereFolder && folderId !== hereFolder) continue;
    const sourceCustomer = customer(s);
    if (from && sourceCustomer && sourceCustomer !== from) continue;
    const inCustomer = standingOfNamed(sourceCustomer, active, customerKey).in;
    for (const d of draftsOf(s)) {
      if (d.kind !== 'doc' || d.scope.projectId !== project) continue;
      // Only an otherwise eligible draft outside the current scope needs
      // server verification. The owner check is shared within this request.
      const inScope = inCustomer && (!d.scope.lineId || scope.line(d.scope.lineId));
      if (!inScope && !await canReviewCustomers(ctx)) continue;
      found.push({s, d});
    }
  }
  return found;
}

export async function draftIn(ctx: CapCtx, draftId: string, projectId?: string): Promise<{ ok: true; s: ToolStudy; d: ColleagueDraft } | { ok: false; why: string }> {
  const c = await conversation(ctx);
  if (!c.ok) return c;
  const d = draftsOf(c.s).find(x => x.id === draftId);
  if (d) return {ok: true, s: c.s, d};
  const match = (await projectDocumentDrafts(ctx, c.s, projectId)).find(row => row.d.id === draftId);
  if (match && (await mayEdit(ctx, match.d.scope.projectId)).ok) return {ok: true, ...match};
  return {ok: false, why: 'That draft is unavailable here. Check draft_state for the intended project.'};
}
export const putDraft = (s: ToolStudy, d: ColleagueDraft) => writeDrafts(s.id, cur => cur.map(x => (x.id === d.id ? d : x)));
