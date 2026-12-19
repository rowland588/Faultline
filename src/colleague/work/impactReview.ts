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
    const missing=trials.length>compared.length?' Check unmatched readings before deciding.':'';
    if(!compared.length)return label+'. Record a comparable measured follow-up.'+missing;
    const directions=new Set(compared.map(c=>c.score.direction));
    const decision=directions.size>1?'Mixed results. Review each trial separately.':
      directions.has('Worse')?'Worse against baseline. Investigate before extending the change.':
      directions.has('Improved')?'Improved against baseline. Verify it holds before adopting the change.':'No measured improvement.';
    const details=compared.map(({r,score})=>r.change+' · '+r.source+' ('+r.date+') · '+
      fmt(score.before)+' → '+fmt(score.after)+' '+r.unit+' per '+r.per);
    return [decision+missing,[label,...details].join('\n'),check(base)+' Keep approved settings unchanged.'].join('\n\n');
  });
  if(!bases.length)sections.push('Record a measured baseline with a source and a common time or production basis.');
  if(leads.length)sections.push(leads.join(' · ')+'. Excluded pending measurement.');
  if(rows.some(r=>r.baseline&&measured(r)&&!bases.some(b=>b.id===r.baseline)))sections.push('A trial lacks a matching measured baseline.');
  if(rows.length<records.filter(r=>r.node===node).length)sections.push('Check earlier wording or incomplete readings separately.');
  return sections.join('\n\n');
}

const impact=/\b(?:what (?:has )?changed|impact|results?|did .{0,50}work|made (?:a |any )?difference|improv(?:e|ed|ement)|better|worse|compare (?:the )?(?:trials|readings)|did .{0,40}help)\b/i;
export function workspaceImpact(rows:Stream[],owner:string,client:string,words:string){
  const key=/\b(?:branch|condition|step)\s+(\d+(?:\.\d+)*)\b/i.exec(words)?.[1];
  if(!key||!impact.test(words)||/^(?:please )?(?:show me the tree|open|reopen|go to)\b/i.test(words))return;
  if(privateBoundary(words))return 'I can check saved readings for this customer only.';
  if(!owner||!client||/\b(?:add|make|create|edit|draft|revise|delete|update|save|correct|attach|write)\b/i.test(words))return;
  const clean=(s:string)=>' '+s.toLowerCase().replace(/\blever\s*tree\b/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
  const query=clean(words);
  const matches=rows.filter(s=>s.owner_id===owner&&s.customer===customerKey(client)&&s.plan.kind==='tree'&&
    !s.plan.deletedOn&&!s.plan.removedTree&&!s.plan.collection&&clean(s.title).trim()&&query.includes(clean(s.title)));
  if(matches.length!==1||words.match(/\b(?:branch|condition|step)\s+\d/gi)?.length!==1)
    return 'Which saved Lever Tree and branch should I check?';
  const row=matches[0],branch=outline(row.plan).find(n=>n.key===key);
  if(!branch)return 'I couldn’t find branch '+key+' on '+row.title+'. Which branch did you mean?';
  return prefix+row.title+' '+key+' · '+branch.text+'\n'+impactReview(row.plan.readings||[],branch.id,branch.text);
}
