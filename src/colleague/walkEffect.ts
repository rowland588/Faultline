import {earlierOutcomes,outcomePattern,measureActionOutcome,outcomeReadingText,outcomeScope,planFromNote,type ActionOutcome} from '../lib/actionOutcome';
import type {PaceTodoRow} from '../db';
import {readOutcomeInputs} from '../db/actionOutcome';

export function effectText(result?:ActionOutcome){
  if(!result)return 'No linked comparison. Record when the change was made and link comparable shifts before and after it.';
  const detail=result.status==='compared'&&result.baseline&&result.followup
    ? 'Before — '+outcomeReadingText(result.baseline,result.unit)+'. After — '+outcomeReadingText(result.followup,result.unit)+'.'
    : '';
  return [result.summary,detail,...result.limits].filter(Boolean).join(' ');
}

export async function walkEffect(rows:readonly PaceTodoRow[],project:string|undefined,line:string,missingOnly:boolean){
  const done=rows.filter(a=>a.state==='done');
  if(!done.length)return 'No completed actions are linked to this walk on the current line.';
  const inputs=project?await readOutcomeInputs(project):undefined;
  const lines:string[]=[];
  for(const a of done){
    const plan=inputs&&planFromNote(inputs.notes.find(n=>n.id===outcomeScope(a.id)));
    const result=inputs&&plan?measureActionOutcome(a,plan,inputs.studies,line):undefined;
    const pattern=result&&plan&&inputs&&outcomePattern(plan.metric,result,earlierOutcomes(a,inputs.notes,inputs.studies,line));
    if(missingOnly&&result?.status==='compared'&&pattern?.verdict!=='review')continue;
    lines.push([a.what,a.who,a.doneOn&&'Completed '+a.doneOn].filter(Boolean).join(' · ')+'. '+effectText(result)+(pattern?' '+pattern.summary:''));
  }
  if(!lines.length)return 'All completed actions linked to this walk have a shift comparison. Sustained improvement still needs checking.';
  return ['Completed actions on this walk',...lines].join('\n');
}
