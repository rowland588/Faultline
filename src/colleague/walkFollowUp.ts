import {walkChecks} from '../lib/data/investigation/walkChecks';
import type {ColleagueTurn} from './conversation';
import {walkReadings,unresolvedWalkCorrection,correctionReview} from './walkReadings';

const normal=(s:string)=>s.toLowerCase().trim().replace(/^(?:hey )?luna[, ]+/,'').replace(/^please /,'').replace(/[.!?]+$/,'').replace(/\s+/g,' ');
const words=(t:ColleagueTurn)=>(t.text||t.heard||t.transcript||'').trim();
export function checkIntent(text:string){
  const s=normal(text);
  if(/^(?:what (?:should|do|can|would) (?:we|i|you) (?:need to )?(?:check|verify|investigate) next|what (?:still needs (?:checking|verifying|to be checked)|is left to check|do we still need to (?:check|verify))|where should (?:we|i) pick up)(?: (?:on|from) (?:this|the) walk)?$/.test(s))return 'first';
  if(/^(?:what else (?:should|can) (?:we|i) check|(?:give me )?the next check|next check|what(?:'s|’s| is) the next check)$/.test(s))return 'next';
  if(/^(?:why that (?:one|check|first)|what evidence supports that|which observation was that|what makes you suggest that)$/.test(s))return 'why';
}

// Rebuild from this walk every time. Reply text is used only to locate a previous
// suggestion in the current list, never as evidence or as a completion record.
export function followUpCheck(text:string,history:readonly ColleagueTurn[],skip:(s:string)=>boolean){
  const intent=checkIntent(text);
  if(!intent)return;
  const rows=walkReadings(history).filter(t=>!t.struck);
  const items=new Map<string,string>();
  let photo=0,hasObservation=false;
  for(const t of rows){
    if(t.kind==='reply')continue;
    const image=t.kind==='photo';
    if(image)photo++;
    const line=words(t);
    if(!image&&(skip(line)||checkIntent(line)||/\?|^(?:can|could|would|should|what|how|why|is|are|did|does)\b/i.test(line)))continue;
    if(!image&&unresolvedWalkCorrection(line)){
      const check='Which original reading does this correction belong to? Repeat the observation with its confirmed value and unit.';
      items.set(check,'Walk note — “'+correctionReview(line)+'”');
      hasObservation=true;continue;
    }
    const evidence=[line,image&&t.walkApproved?t.walkReview:''].filter(Boolean).join(' ').replace(/\s+/g,' ');
    if(!evidence||/\b(?:no|zero|without|didn't see|did not see|haven't seen|not seeing) (?:any )?(?:doubles|abnormalities|invalid readings|overweights?)\b/i.test(evidence))continue;
    hasObservation=true;
    for(const check of walkChecks([evidence])){
      const source=(image?'Photo '+photo:'Walk note')+' — “'+evidence+'”';
      if(!items.has(check))items.set(check,source);
    }
  }
  const checks=[...items.keys()].sort((a,b)=>Number(b.startsWith('Which original reading'))-Number(a.startsWith('Which original reading')));
  const suggestion=(check:string)=>'Suggested check. '+check;
  const reason=(check:string)=>items.get(check)+' That is why I suggested this check. '+check;
  const last=rows[rows.length-1];
  if(last&&last.kind!=='reply'&&normal(words(last))===normal(text))rows.pop();
  const prior=rows[rows.length-1];
  const index=prior?.kind==='reply'&&prior.byCode?checks.findIndex(c=>words(prior)===suggestion(c)||words(prior)===reason(c)):-1;
  if(intent!=='first'&&index<0){
    if(prior?.byCode&&prior.walkAdvice&&/^(Suggested check\.|Walk note —|Photo \d+ —)/.test(words(prior)))return 'The evidence has changed. Ask me what to check next to review the current notes.';
    return;
  }
  if(intent==='why')return reason(checks[index]);
  if(!checks.length&&hasObservation)return;
  if(!checks.length)return 'I need a specific observation from this walk. Where did the process first differ from the standard?';
  if(index+1>=checks.length)return 'That covers the checks I can suggest from these notes. What did you find when you checked?';
  return suggestion(checks[index+1]);
}
