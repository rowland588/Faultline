import type {ToolStudy} from '../../lib/study';
import {customerKey} from '../../lib/customers';
import {factsOfConversation,isConversation,turnsOfConversation} from '../conversation';
import {customerOfChat,folderIdOf} from '../lunaFolder';
import {activeClientNow} from '../../lib/activeClient';
import {getStudy} from '../../db';
import {briefDiscussion} from './workspaceDraft';

// Only carry the person's last completed instruction. No answers, exports,
// room notes, linked records, older turns or inferred site assignments.
export function chatBoardBrief(chat:ToolStudy,owner:string,client:string,request:string){
  if(!owner||!customerKey(client)||chat.ownerId!==owner||chat.deletedAt||chat.closedAt||
    chat.workspaceId||chat.projectId||!isConversation(chat)||folderIdOf(chat)||
    customerKey(customerOfChat(chat))!==customerKey(client))return;
  const f=factsOfConversation(chat);
  if(f.note||f.noteOrigin||f.room?.length||f.sessionFocus||f.threads?.length||
    (f as {workbooks?:unknown[]}).workbooks?.length)return;
  const turns=turnsOfConversation(f);
  const message=turns[turns.length-2],reply=turns[turns.length-1];
  if(!message||!reply||reply.kind!=='reply'||reply.struck||reply.answering||reply.doc||reply.capture||reply.artifactId||reply.used?.length||
    message.struck||message.hearing||message.sourceBrief||message.documentPlace||message.walkOrigin||message.meetingSpeaker||message.walkGroup||message.media||message.workbookReceipt||
    (message.kind!=='typed'&&message.kind!=='said'))return;
  const brief=(message.text||message.heard||'').trim();
  if(!brief||brief.length>1200||/\b(?:https?:\/\/|[\w.+-]+@[\w.-]+\.)/i.test(brief)||/\b(?:personal|sensitive|secret|off[- ]record|not for (?:the )?(?:client|team)|do not share|don['’]t share)\b/i.test(brief)||
    !briefDiscussion(request,['You · '+brief]).length)return;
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
