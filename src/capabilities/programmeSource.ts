import { isConversation } from '../colleague/conversation';
import { getStudy, listAllStudies } from '../db';
import { folderIdOf } from '../colleague/lunaFolder';
import type { ConvReport } from '../lib/data/outputs';
import { recallHistory } from './recallScope';

// An edition belongs to a private chat. Only an active project can extend its scope.
export async function programmeScope(cid:string, userId?:string) {
  const here = await getStudy(cid);
  const facts=here?.facts as {archivedChat?:boolean;note?:boolean}|undefined;
  if (!userId || !here || !isConversation(here) || here.deletedAt || (here.ownerId && here.ownerId!==userId) ||
    facts?.archivedChat || facts?.note) return;
  const folder = folderIdOf(here);
  const chats = [here];
  const history = await recallHistory(await listAllStudies(), here, userId);
  if (!history.currentAllowed) return;
  if (folder) {
    if (history.project?.id!==folder) return;
    chats.push(...history.studies.filter(s=>isConversation(s) && folderIdOf(s)===folder && !(s.facts as {note?:boolean}).note));
  }
  const editions = chats.flatMap(chat=>((chat.facts as {reports?:ConvReport[]}).reports??[])
    .filter(r=>r.programme).map(report=>({report,conversation:chat.id})));
  return {folder,editions};
}

export async function programmeSource(cid:string, userId:string|undefined, currentOnly:boolean, selected?:string) {
  const scope=await programmeScope(cid,userId);
  if(!scope)return;
  const records=scope.editions.filter(x=>!currentOnly||x.conversation===cid);
  const matches=selected ? records.filter(x=>x.conversation===cid && x.report.id===selected)
    : records.filter(x=>!records.some(y=>y.report.programme?.from?.conversation===x.conversation &&
      y.report.programme.from.id===x.report.id));
  if(matches.length===1)return {...matches[0],selection:{folder:scope.folder,currentOnly,selected}};
}
