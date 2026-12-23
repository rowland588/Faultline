import { handoverEvidence } from '../colleague/programmeHandover';
import { compareTrialEditions, trialQuotes } from '../colleague/programmeTrial';
import { chosenClient } from '../lib/activeClient';
import { isConversation } from '../colleague/conversation';
import { getStudy, listAllStudies } from '../db';
import { folderIdOf } from '../colleague/lunaFolder';
import type { ConvReport } from '../lib/data/outputs';
import { recallHistory } from './recallScope';

// An edition belongs to a private chat. Only an active project can extend its scope.
async function readScope(cid:string, userId?:string) {
  const client=chosenClient();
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
  if(client!==chosenClient())return;
  return {folder,editions,chats};
}

export async function programmeScope(cid:string, userId?:string) {
  const scope=await readScope(cid,userId);
  return scope && {folder:scope.folder,editions:scope.editions};
}

export async function programmeSource(cid:string, userId:string|undefined, currentOnly:boolean, selected?:string,
  review?:{words:string;before:number;compare?:boolean;handover?:string}) {
  const scope=await readScope(cid,userId);
  if(!scope)return;
  const records=scope.editions.filter(x=>!currentOnly||x.conversation===cid);
  const latest=records.filter(x=>!records.some(y=>y.report.programme?.from?.conversation===x.conversation &&
      y.report.programme.from.id===x.report.id));
  const matches=selected ? records.filter(x=>x.conversation===cid && x.report.id===selected) : latest;
  if(matches.length!==1)return;
  const [source]=matches;
  // Never attach trial material to writes, earlier editions or competing drafts.
  const eligible=review && latest.length===1 && latest[0]===source;
  const chats=eligible ? scope.chats.filter(c=>!currentOnly||c.id===cid) : [];
  const handover=eligible && review.handover
    ? handoverEvidence(chats,source.report,review.handover,review.before,{editions:records,source}) : undefined;
  const comparison=eligible && review.compare
    ? compareTrialEditions(records,source,chats,review.words,review.before) : undefined;
  const quotes=eligible && !review.compare && !review.handover ? trialQuotes(chats,source.report,review.words,review.before) : [];
  return {...source,quotes,comparison,handover,selection:{folder:scope.folder,currentOnly,selected}};
}
