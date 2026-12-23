import { isConversation } from '../colleague/conversation';
import { getStudy, listAllStudies } from '../db';
import { folderIdOf } from '../colleague/lunaFolder';
import type { ConvReport } from '../lib/data/outputs';
import { strategyPage, type StrategyRef } from '../lib/data/strategy';
import { recallHistory } from './recallScope';

// Resolve again on save. Neither the model nor a shared title can select another project.
export async function strategySource(cid: string, userId: string | undefined, currentOnly: boolean, open?:string) {
  const here = await getStudy(cid);
  if (!here || !isConversation(here) || here.deletedAt || (here.ownerId && here.ownerId !== userId) ||
      (here.facts as { archivedChat?:boolean;note?:boolean }).archivedChat || (here.facts as {note?:boolean}).note) return;
  const folder = folderIdOf(here);
  const chats = [here];
  if (folder) {
    const history = await recallHistory(await listAllStudies(),here,userId);
    if (history.project?.id !== folder) return;
    if (!currentOnly) chats.push(...history.studies.filter(s=>isConversation(s) && folderIdOf(s)===folder && !(s.facts as {note?:boolean}).note));
  }
  const all = chats.flatMap(chat=>((chat.facts as {reports?: ConvReport[]}).reports ?? []).filter(r=>strategyPage(r)).map(report=>({
    report, source:{conversation:chat.id,id:report.id,version:report.version} satisfies StrategyRef,
  })));
  const candidates = open ? all.filter(a=>a.source.conversation===cid && a.report.id===open) :
    all.filter(a=>!all.some(b=>b.report.strategy?.from?.id===a.report.id && b.report.strategy.from.conversation===a.source.conversation));
  if (candidates.length===1) return candidates[0];
}
