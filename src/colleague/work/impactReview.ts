import {compareReadings,measured,validReading,type Reading} from './branchResults';
import {customerKey} from '../../lib/customers';
import {outline} from './branches';
import {privateBoundary} from './commercial';
import type {Stream} from './tracker';

// Source wording is data. Never forward this private, local answer as chat history.
const prefix='Branch check · ';
export const discussionOnly=(lines:string[])=>lines.filter(line=>!line.startsWith('Luna · '+prefix));
const fmt=(n:number)=>Number(n.toPrecision(6)).toString();
function check(base:Reading){
  const metric=base.metric.toLowerCase();
  if(/downtime|stops?|lost time|delay/.test(metric))
    return 'Match product and speed. If the buffer empties before the trip, check upstream starvation. If feed is available, check for an equipment fault.';
  if(/waste|scrap|reject|giveaway|weight/.test(metric))
    return 'Process change or weighing error? Match product and run length. Check tare and reweigh the same sample. If the gap survives the recheck, trace where the loss first appears.';
  return 'Process change or a difference in recording? Check the same run against an independent record. If both agree, repeat under matched conditions to see if the change holds.';
}

export function impactReview(records:Reading[],node:string,subject:string){
  const rows=records.filter(r=>r.node===node&&r.subject===subject&&validReading(r));
  const leads=rows.filter(r=>!measured(r)).map(r=>r.kind+' · '+r.source+' ('+r.date+')');
  const bases=rows.filter(r=>!r.baseline&&measured(r));
  const sections=bases.map(base=>{
    const trials=rows.filter(r=>r.baseline===base.id&&measured(r));
    const compared=trials.flatMap(r=>{
      const score=compareReadings(base,r);
      return score?[{r,score}]:[];
    });
    const label=base.metric+' · '+base.basis+' · '+base.source+' ('+base.date+')';
    const eligible=new Set(compared.map(c=>c.r));
    const excluded=trials.filter(r=>!eligible.has(r)).map(r=>
      r.source+' ('+r.date+') · '+r.basis+(r.basis!==base.basis?' · Different comparison basis.':' · Check date, units and method.'));
    const caution=excluded.length?'Excluded from this comparison\n'+excluded.join('\n')+
      '\nCheck the original run sheet and match the product and measurement method before deciding.':'';
    if(!compared.length)return ['No comparable result yet. '+label+'. Record a matched follow-up.',caution].filter(Boolean).join('\n\n');
    const directions=new Set(compared.map(c=>c.score.direction));
    const decision=directions.size>1?'Mixed results. Review each trial separately.':
      directions.has('Worse')?'Worse against baseline. Investigate before extending the change.':
      directions.has('Improved')?'Improved against baseline. Verify it holds before adopting the change.':'No measured improvement.';
    const details=compared.map(({r,score})=>r.change+' · '+r.source+' ('+r.date+') · '+
      fmt(score.before)+' → '+fmt(score.after)+' '+r.unit+' per '+r.per);
    return [caution,(caution?'Matched trials only. ':'')+decision,[label,...details].join('\n'),
      check(base)+' Keep approved settings unchanged.'].filter(Boolean).join('\n\n');
  });
  if(!bases.length)sections.push('Record a measured baseline with a source and a common time or production basis.');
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
