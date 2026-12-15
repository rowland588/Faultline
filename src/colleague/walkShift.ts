import {getProject,getWorkspace,listAllPaceTodos,type PaceTodoRow} from '../db';
import {activeClientNow} from '../lib/activeClient';
import type {ToolStudy} from '../lib/study';
import {todayISO} from '../lib/weeks';
import {currentThread,factsOfConversation,type ColleagueTurn} from './conversation';
import {walkReadings,unresolvedWalkCorrection,correctionReview} from './walkReadings';

export function shiftRequest(text:string){
  const s=text.toLowerCase().trim().replace(/[’]/g,"'").replace(/^(?:hey )?luna[, ]+/,'').replace(/^(?:please |can you |could you )+/,'').replace(/[.!?]+$/,'').replace(/\s+/g,' ');
  if(/^(?:did (?:(?:the |our |those )?(?:completed )?actions?) (?:work|make a difference|improve performance)|what (?:was the impact|changed after the actions)|show me (?:the )?action outcomes)(?: (?:from|on) this walk)?$/.test(s))return 'effect';
  if(/^(?:which (?:completed )?actions (?:still )?(?:need (?:checking|evidence|a comparison|verifying)|have no evidence)|what still needs measuring)$/.test(s))return 'unmeasured';
  if(/^(?:(?:give me|prepare|read out|summarise) (?:a |the |my )?shift handover|what (?:should|do) (?:i|we) (?:tell|hand over to) (?:the )?next shift|shift handover)$/.test(s))return 'shift';
  if(/^(?:who (?:owns what|is doing what)|(?:read back|list|show me|what are) (?:the |our )?(?:walk )?actions)(?: (?:from|for|on) this walk)?$/.test(s))return 'actions';
  if(/^(?:which actions (?:still )?(?:need|are missing|have no) (?:an? )?(?:owners?|deadlines?|due dates?)(?: (?:or|and) (?:an? )?(?:owners?|deadlines?|due dates?))?|what(?:'s| is) missing from (?:the |our )?actions)$/.test(s))return /owner/.test(s)&&!/deadline|date/.test(s)?'owners':!/owner/.test(s)&&/deadline|date/.test(s)?'dates':'gaps';
  if(/^(?:what(?:'s| is) overdue|which actions are (?:late|overdue|due today))(?: (?:from|for|on) this walk)?$/.test(s))return s.includes('today')?'today':'late';
}
type Request=NonNullable<ReturnType<typeof shiftRequest>>;
type Action=Pick<PaceTodoRow,'state'|'who'|'what'|'due'|'sources'|'workspaceId'|'projectId'>;
type Scope={id:string;line?:string;project?:string};
export function linkedActions<T extends Action>(rows:readonly T[],scope:Scope){
  return rows.filter(a=>scope.line&&a.workspaceId===scope.line&&a.projectId===scope.project&&
    a.sources?.some(s=>s.kind==='conversation'&&s.id===scope.id));
}

const missingOwner=(a:Action)=>!a.who.trim()||/^(?:unassigned|tbc|tbd|unknown|-)$/i.test(a.who.trim());
const describe=(a:Action,today:string)=>[a.what,missingOwner(a)?'owner missing':a.who,a.state==='waiting'?'waiting':'',
  !a.due?'due date missing':a.due<today?'overdue since '+a.due:a.due===today?'due today':'due '+a.due].filter(Boolean).join(' · ');
export function shiftAnswer(request:Request,actions:readonly Action[]|undefined,history:readonly ColleagueTurn[],skip:(s:string)=>boolean,today:string){
  const open=(actions||[]).filter(a=>a.state!=='done').sort((a,b)=>(a.due||'z').localeCompare(b.due||'z'));
  const selected=open.filter(a=>request==='owners'?missingOwner(a):request==='dates'?!a.due:request==='gaps'?missingOwner(a)||!a.due:request==='late'?a.due&&a.due<today:request==='today'?a.due===today:true);
  const none=request==='owners'?'All linked open actions have owners.':request==='dates'?'All linked open actions have due dates.':request==='gaps'?'No missing owners or dates on the linked open actions.':request==='late'?'No linked open actions are overdue.':request==='today'?'No linked open actions are due today.':'No open actions linked to this walk on the current line.';
  const lines=selected.map(a=>describe(a,today));
  const result=!actions?'I couldn’t verify the linked actions. Check the current line and project.':!actions.length?'No actions linked to this walk on the current line.':!selected.length?none:
    'Open actions from this walk\n'+lines.slice(0,request==='shift'?3:lines.length).join('\n')+(request==='shift'&&lines.length>3?'\nMore actions are listed under “Who owns what?”':'');
  if(request!=='shift'&&request!=='actions')return result;
  const notes:string[]=[],proposals:string[]=[],reviews:string[]=[];
  for(const t of walkReadings(history)){
    if(t.struck||t.kind==='reply')continue;
    const s=(t.text||t.heard||t.transcript||'').trim();
    if(!s||skip(s)||s.includes('?')||/^(?:luna[, ]+)?(?:assign|what|who|why|which|how|should|could|can|give me)\b/i.test(s))continue;
    if(t.kind!=='photo'&&unresolvedWalkCorrection(s)){reviews.push(correctionReview(s));continue;}
    if(/^(?:action\b|follow up\b|we (?:should|must|need to)\b)|\bwill\b/i.test(s))proposals.push(s);
    else notes.push(s);
  }
  const mentioned=proposals.length?'Mentioned in the notes. Check against the action list.\n'+proposals.slice(request==='shift'?-2:0).join('\n'):'';
  const review=reviews.length?'Readings to clarify before using them\n'+reviews.join('\n'):'';
  if(request==='actions')return [result,mentioned,review].filter(Boolean).join('\n\n');
  return [notes.length?'Latest walk observations\n'+notes.slice(-3).join('\n'):'No observations recorded for this handover.',
    review,result,mentioned].filter(Boolean).join('\n\n');
}

export async function walkShift(request:Request,study:ToolStudy,history:ColleagueTurn[],skip:(s:string)=>boolean){
  const scope=currentThread(factsOfConversation(study).threads??[])?.scope;
  const line=scope?.lineId||study.workspaceId,project=scope?.projectId||study.projectId;
  const answer=(rows?:Action[])=>shiftAnswer(request,rows,history,skip,todayISO());
  if(!line)return answer();
  try{
    const before=await activeClientNow();
    const [ws,p]=await Promise.all([getWorkspace(line),project?getProject(project):undefined]);
    if(!ws||ws.archived||(project&&(!p||p.archivedAt||p.deletedAt))||
      (before.client&&ws.clientName!==before.client)||(!before.client&&before.several))return answer();
    const rows=linkedActions(await listAllPaceTodos(),{id:study.id,line,project});
    const effect=request==='effect'||request==='unmeasured'
      ? await (await import('./walkEffect')).walkEffect(rows,project,line,request==='unmeasured'):undefined;
    if((await activeClientNow()).client!==before.client)return 'The customer changed. Reopen this walk before continuing.';
    return effect??answer(rows);
  }catch{return answer();}
}
