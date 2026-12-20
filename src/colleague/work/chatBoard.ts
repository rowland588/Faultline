import type {ToolStudy} from '../../lib/study';
import {customerKey} from '../../lib/customers';
import {factsOfConversation,isConversation,turnsOfConversation} from '../conversation';
import {customerOfChat,folderIdOf} from '../lunaFolder';
import {activeClientNow} from '../../lib/activeClient';
import {getStudy} from '../../db';
import {boardReviewRequest,boardFollowUp,savedBoardRequest} from './boardRequest';
import {briefDiscussion} from './workspaceDraft';

export function boardChatIdentity(chat:ToolStudy){
  const turns=turnsOfConversation(factsOfConversation(chat));
  return {id:chat.id,turn:turns[turns.length-1]?.id||chat.id};
}

// Only carry the person's last completed instruction. No answers, exports,
// room notes, linked records, older turns or inferred site assignments.
export function chatBoardBrief(chat:ToolStudy,owner:string,client:string,request:string){
  if(!owner||!customerKey(client)||chat.ownerId!==owner||chat.deletedAt||chat.closedAt||
    chat.workspaceId||chat.projectId||!isConversation(chat)||folderIdOf(chat)||
    customerKey(customerOfChat(chat))!==customerKey(client))return;
  const f=factsOfConversation(chat) as ReturnType<typeof factsOfConversation>&{archivedChat?:boolean;workbooks?:unknown[]};
  if(f.archivedChat||f.note||f.noteOrigin||f.room?.length||f.sessionFocus||f.threads?.length||f.workbooks?.length)return;
  // A self-contained revision uses the saved edition alone. Only the
  // identity and stamp of this conversation are needed for revalidation.
  if(savedBoardRequest(request)||boardReviewRequest(request)||boardFollowUp(request))return {turn:boardChatIdentity(chat).turn,reply:String(chat.updatedAt),brief:undefined};
  const turns=turnsOfConversation(f);
  const message=turns[turns.length-2],reply=turns[turns.length-1];
  if(!message||!reply||reply.kind!=='reply'||reply.struck||reply.answering||reply.doc||reply.capture||reply.artifactId||reply.used?.length||
    message.struck||message.hearing||message.sourceBrief||message.documentPlace||message.walkOrigin||message.meetingSpeaker||message.walkGroup||message.media||message.workbookReceipt||
    (message.kind!=='typed'&&message.kind!=='said'))return;
  // Moving a chat out of a project doesn't change where its last turn was written.
  const work=message.workBrief;
  if(work&&(work.conversation!==chat.id||work.operation!==message.id||!work.scope||
    customerKey(work.scope.customer)!==customerKey(client)||work.scope.folder||work.scope.project||work.scope.thread||
    work.focus||work.files?.length||work.books?.length||work.sourceTurn))return;
  const brief=(message.text??message.heard??'').trim();
  if(!brief||brief.length>1200||/\b(?:https?:\/\/|[\w.+-]+@[\w.-]+\.)/i.test(brief))return;
  // Normalise only the privacy check. Preserve line names and units as entered.
  const check=brief.replace(/[\s\p{Dash_Punctuation}]+/gu,' ').replace(/\bdon['’]t\b/gi,'do not');
  if(/\b(?:personal|sensitive|secret|off record|not for (?:the )?(?:client|team)|do not share)\b/i.test(check)||
    !briefDiscussion(request,['You · '+check]).length)return;
  return {brief,turn:message.id,reply:reply.id};
}

type Brief=NonNullable<ReturnType<typeof chatBoardBrief>>;

export function sameBrief(source:Brief,latest:Brief|undefined){
  return latest?.turn===source.turn&&latest.reply===source.reply&&latest.brief===source.brief;
}

// A customer change, reassignment or correction while opening must leave the
// composer alone. Compare the stored text too, as the screen can lag storage.
export async function boardClient(cid:string,owner:string,client:string,words:string,source:Brief){
  const [active,chat]=await Promise.all([activeClientNow(),getStudy(cid)]);
  if(!chat||active.personal||active.archived.has(customerKey(client))||
    customerKey(active.client)!==customerKey(client)||!sameBrief(source,chatBoardBrief(chat,owner,active.client,words)))return;
  return active.client;
}
