import { runCall } from '../capabilities/registry';
import { handScope } from '../capabilities/hand';
import type { CapCtx, CapRef } from '../capabilities/types';
import { ensureProjects, getStudy, listWorkspaces } from '../db';
import { productionLines } from '../lib/lines';
import { customerKey } from '../lib/customers';
import { uid } from '../lib/ids';
import { accessibleProject } from './projectDashboardWatch';
import { customerOfFolder, folderIdOf, folderTitle, type LunaFolderFacts } from './lunaFolder';

export const handoverScopeQuestion = 'Which line or project would you like the handover for?';
type Target = {line?:string; project?:string; kind?:'line'|'project'};
export function handoverRequest(words: string, awaitingScope = false): Target | null {
  const s = words.trim().replace(/^luna[, ]+/i, '').replace(/[?.!]+$/, '').trim();
  if (/^what did we find,? what did we agree to do,? and (?:show me|what(?:'s| is)) the evidence$/i.test(s)) return {};
  const named = /^(?:where did we (?:get to|leave off)|where are we|give me (?:a |the )?handover) (?:on|for|with) (line [a-z0-9-]+)$/i.exec(s);
  if (named) return {line:named[1]};
  if (awaitingScope && /^line [a-z0-9-]+$/i.test(s)) return {line:s};
  const project = /^(?:where did we (?:get to|leave off) (?:on|with) |give me a handover for )project ([\w -]{1,80})$/i.exec(s)
    ?? (awaitingScope ? /^project ([\w -]{1,80})$/i.exec(s) : null);
  if (project && !/\b(?:and|then)\b/i.test(project[1])) return {project:project[1]};
  return /^(?:where did we (?:get to|leave off)|where were we|catch me up|give me (?:the |a )?(?:project |line )?handover)(?: (?:on|with|for) (?:this|the current) (?:project|line))?$/i.test(s) ? {kind: /(?:this|current) line$/i.test(s) ? 'line' : /(?:this|current) project$/i.test(s) ? 'project' : undefined} : null;
}

type Handover = {words:string; refs:CapRef[]};
type Progress = {
  project?: {name:string}; latestFinding?: {id:string; title:string; says:string; href:string}; next?:string;
  unfinishedDocuments?: {title:string}[]; handover?: Handover;
};
export async function savedHandover(ctx: CapCtx, scope: {lineId?:string; projectId?:string}, target:Target = {}): Promise<Handover> {
  const reply = (words:string, refs:CapRef[] = []) => ({words, refs});
  const read = (name:string, input:Record<string,string>) => runCall(ctx, {id:uid(), name, input}, {confirmed:false});
  const chat = ctx.conversationId ? await getStudy(ctx.conversationId) : undefined;
  const folderId = chat && folderIdOf(chat);
  const folder = folderId ? await accessibleProject(folderId) : undefined;
  if (folderId && !folder) return reply('This project is unavailable in the current customer.');
  const facts = folder?.facts as LunaFolderFacts | undefined;
  const client = folder && customerKey(customerOfFolder(folder));
  const hand = await handScope();
  let lineId = scope.lineId;
  if (target.line) {
    const name = target.line.toLowerCase();
    const matches = productionLines(await listWorkspaces()).filter(l => hand.line(l.id)
      && (!client || customerKey(l.clientName ?? '') === client) && l.name.trim().toLowerCase() === name);
    if (matches.length !== 1) return reply(matches.length ? 'More than one line has that name. Open the line you mean and ask again.' : 'I could not find that line in the current customer.');
    lineId = matches[0].id;
  }
  let projectId = !target.line && target.kind !== 'line' ? scope.projectId || facts?.faultlineProjectId : undefined;
  if (target.project) {
    const name = target.project.trim().toLowerCase();
    const matches = (await ensureProjects()).filter(p => !p.deletedAt && !p.archivedAt && hand.project(p.id)
      && (!client || hand.projectClients(p.id).some(c => customerKey(c) === client)) && p.name.trim().toLowerCase() === name);
    if (matches.length !== 1) return reply(matches.length ? 'More than one project has that name. Open the project you mean and ask again.' : 'I could not find that project in the current customer.');
    projectId = matches[0].id;
  }
  if (projectId) {
    if (client && (!hand.projectClients(projectId).length || hand.projectClients(projectId).some(c => customerKey(c) !== client))) return reply('The method is outside this project’s customer scope.');
    const result = await read('project_state', {projectId});
    if (!result.ok) return reply(result.why);
    const data = result.data as Progress;
    const finding = data.latestFinding;
    const drafts = [...new Set(data.unfinishedDocuments?.map(d => d.title))];
    return reply([data.project?.name, finding ? 'Latest recorded finding: ' + finding.title + '. ' + finding.says : 'No method finding is recorded yet.',
      data.handover?.words, drafts.length ? 'Unfinished: ' + drafts.join(', ') + '.' : '', data.next && 'Next: ' + data.next].filter(Boolean).join('\n'),
      [...result.refs.slice(0,1), ...(finding ? [{kind:'study' as const,id:finding.id,label:finding.title,href:finding.href}] : []), ...(data.handover?.refs ?? [])]);
  }
  if (lineId && target.kind !== 'project') {
    if (client && customerKey(hand.lineClient(lineId) ?? '') !== client) return reply('The line is outside this project’s customer scope.');
    const [tools, actions] = await Promise.all([read('tool_records',{lineId}), read('overdue_actions',{lineId})]);
    if (!tools.ok) return reply(tools.why);
    if (!actions.ok) return reply(actions.why);
    const [latest] = [...tools.data as {title:string; says:string; id:string; href:string; at:number}[]].sort((a,b) => b.at-a.at);
    const {handover} = actions.data as {handover:Handover};
    return reply([tools.refs[0]?.label, latest ? 'Latest tool record: ' + latest.title + '. ' + latest.says : 'No tool record is saved yet.', handover.words].filter(Boolean).join('\n'),
      [...tools.refs.slice(0,1), ...(latest ? [{kind:'study' as const, id:latest.id, label:latest.title, href:latest.href}] : []), ...handover.refs]);
  }
  if (!folder || target.kind === 'line') return reply(handoverScopeQuestion);
  const lastVisit = [...facts?.visitNotes ?? []].sort((a,b) => b.at-a.at)[0];
  return reply([folderTitle(folder), facts?.goal && 'Goal: ' + facts.goal, lastVisit ? 'Latest visit note: ' + lastVisit.text : 'No visit note is recorded yet.'].filter(Boolean).join('\n'));
}
