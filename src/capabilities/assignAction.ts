import { getProject, getStudy, getWorkspace, loadPaceLines, createPaceTodoOnce } from '../db';
import { uid } from '../lib/ids';
import { resultLineId } from '../lib/data/outputs';
import { isAreaPlace } from '../lib/lines';
import { selectedActionLine } from '../lib/projectActionLine';
import type { ActionSource } from '../lib/actionSources';
import { currentThread, factsOfConversation } from '../colleague/conversation';
import { mayEdit } from './access';
import { checkObject, DAY_PATTERN, ID } from './check';
import { conversation } from './draftStore';
import { readOutOfHand } from './hand';
import type { CapCtx, Capability } from './types';

interface Assignment { what: string; owner: string; lineId?: string; resultId?: string; due?: string }

async function placement(ctx: CapCtx, input: Assignment) {
  const chat = await conversation(ctx);
  if (!chat.ok) return chat;
  const facts = factsOfConversation(chat.s);
  const scope = currentThread(facts.threads ?? [])?.scope;
  const {outputsOfConversation} = await import('./data');
  const result = input.resultId ? outputsOfConversation(chat.s).results.find(r => r.id === input.resultId) : undefined;
  if (input.resultId && !result) return {ok:false as const, why:'Choose a finding saved in this conversation.'};
  const storedSource = result?.source.sourceId && await getStudy(result.source.sourceId);
  const sourceLine = result && (resultLineId(result) || (storedSource && storedSource.workspaceId));
  const lineId = input.lineId || sourceLine || scope?.lineId || chat.s.workspaceId;
  if (!lineId || (sourceLine && lineId !== sourceLine)) return {ok:false as const, why:'Confirm the line for this finding before assigning the action.'};
  const projectId = scope?.projectId || chat.s.projectId;
  const denied = await readOutOfHand({lineId, projectId, sourceId:result?.source.sourceId, source:result?.source.id}, ctx);
  if (denied) return {ok:false as const, why:denied};
  const access = await mayEdit(ctx, projectId);
  if (!access.ok) return access;
  const line = await getWorkspace(lineId);
  if (!line || line.archived || isAreaPlace(line)) return {ok:false as const, why:'Choose a current production line.'};
  const project = projectId && await getProject(projectId);
  const jobLine = projectId && selectedActionLine(projectId, lineId, await loadPaceLines(projectId));
  if (projectId && (!project || project.archivedAt || project.deletedAt || !jobLine)) return {ok:false as const, why:'That line must belong to the current project before assigning this action.'};
  return {ok:true as const, line, projectId, jobLine, result, chatId:chat.s.id};
}

async function assignmentId(ctx: CapCtx, chatId: string) {
  const operation = ctx.actionOperation || ctx.callId;
  if (!operation) return uid();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(['assign_action',chatId,operation])));
  const bytes = new Uint8Array(digest, 0, 16);
  bytes[6] = (bytes[6] & 15) | 0x80;
  bytes[8] = (bytes[8] & 63) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export const assignAction: Capability = {
  name:'assign_action', title:'Assign action', kind:'write',
  validate: raw => checkObject(raw, {
    what:{kind:'string',label:'the action to take',required:true,max:600},
    owner:{kind:'string',label:'the person responsible',required:true,max:120},
    lineId:ID('the line'), resultId:ID('the supporting result'),
    due:{kind:'string',label:'the due date',pattern:DAY_PATTERN,max:10},
  }),
  allowed: async (ctx, input:Assignment) => {
    const place = await placement(ctx,input);
    return place.ok ? {ok:true} : place;
  },
  async preview(ctx,input:Assignment) {
    const place = await placement(ctx,input);
    if (!place.ok) return place.why;
    return input.owner + ' · ' + place.line.name + ': ' + input.what +
      (input.due ? ' · due '+input.due : '') + (place.result ? ' · Evidence: '+place.result.title : '');
  },
  async run(ctx,input:Assignment) {
    const place = await placement(ctx,input);
    if (!place.ok) return place;
    const {line,projectId,jobLine,result,chatId} = place;
    const href = '/ai?c='+encodeURIComponent(chatId);
    const sources: ActionSource[] = [{kind:'conversation',id:chatId,href,label:'Luna conversation',how:'ai'}];
    if (result) sources.push({kind:'result',id:result.id,href:href+'&work=result:'+encodeURIComponent(result.id),label:result.title,how:'record'});
    const id = await assignmentId(ctx,chatId);
    const saved = await createPaceTodoOnce({id,what:input.what,who:input.owner,workspaceId:line.id,clientName:line.clientName,
      ...(projectId ? {projectId} : {standalone:true}), ...(jobLine ? {lineId:jobLine.id} : {}),
      when:'',where:'',why:result?.title ?? '',due:input.due,state:'todo',media:[],sources,createdAt:ctx.now,updatedAt:ctx.now},!!jobLine);
    const ref = {kind:'action' as const,id,label:saved.what,href:'/actions?open='+encodeURIComponent(id)};
    return {ok:true,says:'Saved action “'+saved.what+'” for '+saved.who+'.',refs:[ref],data:{actionId:id}};
  },
};
