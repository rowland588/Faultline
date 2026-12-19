import {branchReturns,reviewStudy} from './studyReview';
import {code} from './returnedStudy';
import type {Finding} from './collection';
import {compareReadings,measured,opposingLead,validReading,type Reading} from './branchResults';
import {customerKey} from '../../lib/customers';
import {outline} from './branches';
import {privateBoundary} from './commercial';
import type {Stream} from './tracker';

// Source wording is data. Never forward this private, local answer as chat history.
const prefix='Branch check · ';
export const isBranchAnswer=(line:string)=>line.startsWith('Luna · '+prefix);
export const discussionOnly=(lines:string[])=>lines.filter(line=>!isBranchAnswer(line));
const fmt=(n:number)=>Number(n.toPrecision(6)).toString();
// Select a safe check from the measured quantity. A reject station may
// report minutes, mass or failed pieces. Its name alone cannot tell us which.
export function trialCheck(base:Pick<Reading,'metric'|'unit'>){
  const metric=base.metric.trim().toLowerCase();
  const unit=base.unit.trim().toLowerCase();
  const time=/^(?:s|secs?|seconds?|mins?|minutes?|h|hrs?|hours?)$/.test(unit);
  const mass=/^(?:mg|g|kg|kgs|t|grams?|kilograms?|tonnes?|lb|lbs|pounds?|oz)$/.test(unit);
  const count=/^(?:parts?|packs?|pcs?|pieces?|items?|units?|rejects?|defects?|counts?|each|ea|no\.?|#)$/.test(unit);
  const stop=/\b(?:downtime|stops?|stoppages?|lost time|delay|breakdowns?)\b/.test(metric);
  if(stop&&(time||count||/^stops?$/.test(unit)))
    return 'Match product and speed. Compare event times with the first alarm. An empty infeed first suggests starvation, a full outfeed suggests downstream blockage. If both were clear, check the machine fault log.';
  if(mass&&/\b(?:waste|scrap|rejects?|giveaway|weight|loss|trim)\b/.test(metric))
    return 'Process loss or weighing error? Check tare and reweigh the same sample. If the weights agree, trace where the loss first appears on a matched run.';
  if(count&&/\b(?:rejects?|rejections?|defects?|scrap|failures?|faults?|waste|rework)\b/.test(metric))
    return 'Process fault or inspection difference? Arrange an independent inspection of the same identified pieces against the same standard. If counts disagree, reconcile classifications. If they agree, trace the first defect by station and batch.';
  return 'Process change or a difference in recording? Check the same run against an independent record. If both agree, repeat under matched conditions to see if the change holds.';
}

export function impactReview(records:Reading[],node:string,subject:string){
  const rows=records.filter(r=>r.node===node&&r.subject===subject&&validReading(r));
  const pending=rows.filter(r=>!measured(r));
  const flagged=new Set<Reading>();
  const leadLabel=(r:Reading)=>r.kind+' · '+r.source+' ('+r.date+')';
  const bases=rows.filter(r=>!r.baseline&&measured(r));
  const sections=bases.map(base=>{
    const trials=rows.filter(r=>r.baseline===base.id&&measured(r));
    const compared=trials.flatMap(r=>{
      const score=compareReadings(base,r);
      return score?[{r,score}]:[];
    });
    const label=(base.revisions?.length?'Corrected baseline · ':'')+base.metric+' · '+base.basis+' · '+base.source+' ('+base.date+')';
    const eligible=new Set(compared.map(c=>c.r));
    const excluded=trials.filter(r=>!eligible.has(r)).map(r=>
      r.source+' ('+r.date+') · '+r.basis+(r.basis!==base.basis?' · Different comparison basis.':' · Check date, units and method.'));
    const caution=excluded.length?'Excluded from this comparison\n'+excluded.join('\n')+
      '\nCheck the original run sheet and match the product and measurement method before deciding.':'';
    if(!compared.length)return ['No comparable result yet. '+label+'. Record a matched follow-up.',caution].filter(Boolean).join('\n\n');
    const conflicts=pending.filter(lead=>compared.some(({r})=>opposingLead(base,r,lead)));
    for(const lead of conflicts)flagged.add(lead);
    const warning=conflicts.length?'Hold the rollout. Unverified evidence points in the opposite direction for the same change. '+
      'Check both totals on the original run sheet ('+base.unit+' per '+base.per+'). '+
      'Confirm or correct the reading before deciding.\n'+
      conflicts.map(lead=>lead.change+' · '+leadLabel(lead)).join('\n')+' · Excluded pending measurement.':'';
    const directions=new Set(compared.map(c=>c.score.direction));
    const differentChanges=new Set(compared.map(({r})=>r.change.trim().replace(/\s+/g,' '))).size>1;
    const decision=directions.size>1?'Mixed results. Hold the rollout.':
      directions.has('Worse')?'Worse against baseline. Investigate before extending the change.':
      directions.has('Improved')?(warning?'Improved against baseline on measured runs only.':'Improved against baseline. Verify it holds before adopting the change.'):'No measured improvement.';
    const distinction=differentChanges?'Different changes. Assess each separately against the baseline.':
      directions.size>1?'Same change, conflicting runs. Check what differed between the runs before repeating it.':'';
    const details=compared.map(({r,score})=>r.change+' · '+r.source+' ('+r.date+') · '+
      fmt(score.before)+' → '+fmt(score.after)+' '+r.unit+' per '+r.per+' · '+score.direction+
      (r.revisions?.length?' · Corrected trial':''));
    return [warning,caution,(caution?'Matched trials only. ':'')+decision+(distinction?' '+distinction:''),
      [label,...details].join('\n'),
      trialCheck(base)+' Keep approved settings unchanged.'].filter(Boolean).join('\n\n');
  });
  if(!bases.length)sections.push('Record a measured baseline with a source and a common time or production basis.');
  const leads=pending.filter(r=>!flagged.has(r)).map(leadLabel);
  if(leads.length)sections.push(leads.join(' · ')+'. Excluded pending measurement.');
  if(rows.some(r=>r.baseline&&measured(r)&&!bases.some(b=>b.id===r.baseline)))sections.push('A trial lacks a matching measured baseline.');
  if(rows.length<records.filter(r=>r.node===node).length)sections.push('Check earlier wording or incomplete readings separately.');
  return sections.join('\n\n');
}

const impact=/\b(?:what (?:has )?changed|impact|results?|(?:did|has|have|is|are|was|were) .{0,65}?(?:work(?:ed|ing)?|help(?:ed|ing)?|effective|worth it)|(?:make|made|making) (?:a |any )?difference|improv(?:e|ed|ement|ing)|better|worse|compare (?:the )?(?:trials|readings)|like[ -]for[ -]like|comparable)\b/i;
const write=/\b(?:add|create|edit|draft|revise|delete|update|save|correct|attach|write|amend|change the|make (?!a difference|any difference))\b/i;
const numbered=/\b(?:branch|condition|step)\s+(\d+(?:\.\d+)*)\b/i;
const clean=(s:string)=>s.toLowerCase().replace(/\blever\s*tree\b/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const clarify=(key:string)=>'Which saved Lever Tree contains branch '+key+'?';
export const localImpactQuestion=(words:string)=>/^(?:what (?:has )?changed|show (?:me )?(?:the )?results|(?:did|has|is|was) (?:it|that|this|the (?:trial|change|fix)) (?:actually )?(?:work|worked|help|helped|effective|better|worth it|(?:make|made) (?:a|any) difference)|are (?:the|these|those) (?:trials|readings|results) comparable)$/i.test(words);

export function workspaceImpact(rows:Stream[],owner:string,client:string,words:string,history:readonly string[]=[]){
  if(!owner||!client)return;
  const trees=rows.filter(s=>s.owner_id===owner&&s.customer===customerKey(client)&&s.plan.kind==='tree'&&
    !s.plan.deletedOn&&!s.plan.removedTree&&!s.plan.collection&&clean(s.title));
  const question=history[history.length-1];
  const pending=question?.match(/^Luna · Which saved Lever Tree contains branch (\d+(?:\.\d+)*)\?$/)?.[1];
  const title=clean(words);
  const exact=pending?trees.filter(t=>clean(t.title)===title):[];
  const follow=pending&&!privateBoundary(words)&&exact.length>0;
  const query=' '+title+' ';
  let key=numbered.exec(words)?.[1];
  if(follow)key=pending;
  else{
    if(!impact.test(words)||write.test(words)||/^(?:please )?(?:show me the tree|open|reopen|go to)\b/i.test(words))return;
    // A decimal alone may be a dimension or a target. Require it to be
    // the subject of the question or directly after a known tree title.
    if(!key){
      const short=/\b(\d+(?:\.\d+)+)(?=\s+(?:made|make|actually|work|help|improv|on |of |better|worse|effective)|[?.!]*$)/i.exec(words);
      if(!short)return;
      const before=' '+clean(words.slice(0,short.index));
      if(!/^ (?:has|did|is|was|have|are|what about|how did)?$/.test(before)&&
        !trees.some(t=>before.endsWith(' '+clean(t.title))))return;
      key=short[1];
    }
    if(!key)return;
    if(privateBoundary(words))return 'I can check saved readings for this customer only.';
    if(/\b(?:and|or|versus|vs|to)\s+(?:(?:branch|step|condition)\s+)?\d/i.test(words)||
      (words.match(/\b(?:branch|condition|step)\s+\d/gi)?.length||0)>1)return 'Which single branch should I check first?';
  }
  const matches=follow?exact:trees.filter(s=>query.includes(' '+clean(s.title)+' '));
  if(matches.length!==1)return matches.length>1&&new Set(matches.map(t=>clean(t.title))).size===1?
    'Several trees have that name. Open the intended branch and ask there.':clarify(key);
  const row=matches[0],branch=outline(row.plan).find(n=>n.key===key);
  if(!branch)return 'I couldn’t find branch '+key+' on '+row.title+'. Which branch did you mean?';
  return prefix+row.title+' '+key+' · '+branch.text+'\n'+impactReview(row.plan.readings||[],branch.id,branch.text);
}

// Only resolve a short, self-contained question in the objective that is
// actually open. A title, instruction or second target takes the normal path.
export function objectiveQuestion(words:string){
  const text=words.trim().toLowerCase().replace(/[?!.]+$/,'').replace(/\s+/g,' ');
  const target=/\b(?:branch|condition|step)\s+(\d+(?:\.\d+)*)\b|\b(\d+\.\d+(?:\.\d+)*)\b/.exec(text);
  const key=target?.[1]||target?.[2];
  const subject=target?text.replace(target[0],'@').replace(/^@[, :–-]+/,'').replace(/ (?:on|for|at|under) @$/,'').replace(/ @$/,'').trim():text;
  if(privateBoundary(words))return;
  if(/^(?:who has (?:it|the sheet|this sheet)|who is doing (?:it|this)|when is (?:it|the sheet) due(?: back)?|(?:has|is) (?:it|the sheet) (?:back|returned)|handover status)$/.test(subject))
    return {key,kind:'handover'} as const;
  if(/^(?:what (?:did|does) (?:the |this )?(?:returned |completed )?(?:sheet|study) (?:show|say|tell us)|what came back|show (?:me )?(?:the )?(?:returned sheet|checked readings))$/.test(subject))
    return {key,kind:'return'} as const;
  if(localImpactQuestion(subject)||/^(?:did|has|is|was) @ (?:work|worked|help|helped|better|effective|(?:make|made) (?:a|any) difference)$/.test(subject))
    return {key,kind:'impact'} as const;
}

export function objectiveReview(row:Stream,node:string,query:NonNullable<ReturnType<typeof objectiveQuestion>>,findings:Finding[]){
  const branch=outline(row.plan).find(n=>query.key?n.key===query.key:n.id===node);
  if(!branch||branch.id==='purpose')return;
  const id=branch.id;
  const sheets=(row.plan.materials||[]).filter(m=>m.origin?.node===id);
  const handover=(document:string)=>row.plan.handoffs?.find(h=>h.node===id&&h.document===document);
  const label=(document:string)=>{
    const h=handover(document);
    return code(document)+(h?' · '+h.status+' · '+h.who+(h.status!=='Returned'&&h.due?' · due '+h.due:''):'');
  };
  const header=prefix+row.title+' '+branch.key+' · '+branch.text;
  const parts=[header];
  if(query.kind==='handover'){
    const issued=sheets.filter(m=>handover(m.id));
    for(const m of issued)parts.push(m.title+' · '+label(m.id));
    if(!issued.length)parts.push('No handover recorded for this branch.');
  }else{
    const returns=branchReturns(row,id,findings);
    const latest=returns[0]?.receipt;
    if(latest){
      const material=sheets.find(m=>m.id===latest.document);
      const review=reviewStudy(latest);
      parts.push((returns.length>1?'Most recently filed · ':'')+material?.title+' · '+label(latest.document));
      if(material?.origin?.subject!==branch.text)parts.push('Check the original wording before using this sheet for the current branch.');
      else if(!review)parts.push('Check the returned entries in Evidence before using these figures.');
      else parts.push(review.finding+' '+review.limit,review.next);
    }else if(query.kind==='return'){
      parts.push('No matching checked sheet is linked to this branch. Check Evidence or choose Return a sheet.');
    }
    if(query.kind==='impact'){
      const readings=row.plan.readings||[];
      if(latest&&!readings.some(r=>r.node===id))parts.push('The return alone cannot establish improvement. Compare matched before and after readings.');
      else parts.push(impactReview(readings,id,branch.text));
    }
  }
  return {id,message:parts.join('\n\n')};
}
