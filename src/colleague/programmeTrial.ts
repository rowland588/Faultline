import type { ToolStudy } from '../lib/study';
import type { ConvReport } from '../lib/data/outputs';
import { factsOfConversation, turnsOfConversation } from './conversation';

export interface TrialQuote {
  source:string;
  day:string;
  words:string;
  correction:boolean;
}

// Only an explicit question about events can bring reports into a private
// review. Ordinary questions about a proposal need the schedule alone.
export function trialQuestion(words:string) {
  return /\b(?:actually|happened|observed|observations?|found|decision|decide[ds]?|correction|reported|outcome|results?|disagree\w*|did (?:the|our|we))\b/i.test(words);
}

const tokens=(s:string)=>' '+s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';

export function trialQuotes(chats:ToolStudy[],report:ConvReport,question:string,before:number):TrialQuote[] {
  if(!report.programme || !trialQuestion(question))return [];
  const targets=report.programme.modules.filter(m=>tokens(question).includes(tokens(m.name)));
  if(targets.length!==1)return [];
  return collectReports(chats,report,targets[0].name,before)?.previous ?? [];
}

// Dates establish when someone reported something, not when the trial ran.
// A later correction in the same discussion stays with the report it amends.
function collectReports(chats:ToolStudy[],report:ConvReport,department:string,before:number,revisedAt=Infinity) {
  const names=report.programme?.modules.map(m=>tokens(m.name))??[];
  const rows:{at:number;previous:boolean;quote:TrialQuote}[]=[];
  for(const chat of chats){
    let linked:boolean|undefined;
    for(const turn of turnsOfConversation(factsOfConversation(chat))){
      if(turn.kind!=='typed' && turn.kind!=='said')continue;
      const words=(turn.text||turn.heard||'').trim();
      if(turn.struck || !(turn.at>report.at && turn.at<before) || turn.at===revisedAt || !words || words.length>500 ||
        /\?|\b(?:private|confidential|off the record|hypothetical|suppose|imagine|should we|could we|do not share)\b/i.test(words)){
        linked=undefined;
        continue;
      }
      const mentioned=names.filter(n=>tokens(words).includes(n));
      const correction=/^(?:correction|actually|i meant|to clarify|let me correct)\b/i.test(words);
      const match=mentioned.length===1 && mentioned[0]===tokens(department);
      const direct=match && /\b(?:trial|experiment|test|workshop|retry|retrial|retest)\b/i.test(words) &&
        /\b(?:observed|saw|found|noticed|reported|disputed|agreed|decided|chose|measured|recorded|failed|passed|showed|corrected)\b/i.test(words);
      if(!correction || linked===undefined || (mentioned.length && !match)){
        linked=direct ? turn.at<revisedAt : undefined;
      }
      if(linked===undefined)continue;
      rows.push({at:turn.at,previous:linked,quote:{source:chat.id,day:new Date(turn.at).toISOString().slice(0,10),words,correction}});
    }
  }
  if(rows.length>10 || rows.reduce((n,row)=>n+row.quote.words.length,0)>2600)return;
  rows.sort((a,b)=>a.at-b.at);
  return {previous:rows.filter(r=>r.previous).map(r=>r.quote),current:rows.filter(r=>!r.previous).map(r=>r.quote)};
}

// A comparison is a read of the two saved proposals, never a request to edit.
export function comparesTrials(words:string,open=false) {
  const q=words.trim().replace(/^(?:luna[, ]+)?(?:please )?(?:in this chat,? )?/i,'');
  if(!/^(?:(?:can|could|would) you )?(?:compare|why|how|what|did|is|are|has|have)\b/i.test(q) ||
     !/\b(?:experiments?|trials?|retry|retries)\b/i.test(q) ||
     /\b(?:send|save|write|draft|revise|update|create|assign|export|replace|delete|schedule|book)\b/i.test(q))return false;
  const implicit=/\bthis (?:experiment|trial)\b/i.test(q) && /\b(?:retried|retry|repeat(?:ed)?|tried again)\b/i.test(q);
  return implicit || (open || /\b(?:our|this|the|my|revised|saved) (?:transformation |improvement )?(?:programme|roadmap)\b/i.test(q)) &&
    /\b(?:compare|before and after|retried|retry|original|previous|earlier|holding across|still holding)\b/i.test(q);
}

export type Edition={conversation:string;report:ConvReport};

function parentOf(records:Edition[],source:Edition) {
  const child=source.report;
  const ref=child.programme?.from;
  if(!ref)return;
  const matches=records.filter(r=>r.conversation===ref.conversation && r.report.id===ref.id);
  if(matches.length!==1)return;
  const parent=matches[0].report;
  if(!parent.programme || parent.version!==ref.version || parent.version+1!==child.version ||
     !(parent.at<child.at))return;
  return matches[0];
}

// Cadence edits copy the ordered modules intact. A reorder, a new exercise
// or a changed review must never move the boundary between reported trials.
function cadenceOnly(parent:ConvReport,child:ConvReport) {
  const a=parent.programme,b=child.programme;
  return !!a && !!b && !b.sequenceTurn &&
    ((a.weeks===2 && b.weeks===3) || (a.weeks===3 && b.weeks===2)) &&
    a.purpose===b.purpose && a.diagnosis===b.diagnosis &&
    JSON.stringify(a.conditions)===JSON.stringify(b.conditions) &&
    a.modules.length===b.modules.length && a.modules.every((m,i)=>{
      const other=b.modules[i];
      return (Object.keys(m) as (keyof typeof m)[]).every(k=>m[k]===other[k]) &&
        Object.keys(m).length===Object.keys(other).length;
    });
}

// A change of dates is not a new trial. Follow only exact links in
// the caller's visible editions. Never guess a missing parent by title.
function startOfActivity(records:Edition[],source:Edition) {
  let current=source;
  let parent=parentOf(records,current);
  while(parent && cadenceOnly(parent.report,current.report)){
    current=parent;
    parent=parentOf(records,current);
  }
  return {current:current.report,parent};
}

export function handoverWindow(records:Edition[],source:Edition) {
  const {current,parent}=startOfActivity(records,source);
  const a=parent?.report.programme,b=current.programme;
  if(!parent || !a || !b || b.sequenceTurn || a.weeks!==b.weeks ||
    a.purpose!==b.purpose || a.diagnosis!==b.diagnosis ||
    JSON.stringify(a.conditions)!==JSON.stringify(b.conditions) ||
    a.modules.length!==b.modules.length)return {current};

  // Only the practice plus its supporting instructions may have changed,
  // and only for one department. Reordering invalidates the handover.
  let changed:string|undefined;
  for(const [i,old] of a.modules.entries()){
    const next=b.modules[i];
    const trial=old.practice!==next.practice;
    if(trial && changed)return {current};
    for(const key of Object.keys(old) as (keyof typeof old)[]){
      if(old[key]!==next[key] && !(trial && ['practice','evidence','review','sustain'].includes(key)))return {current};
    }
    if(trial)changed=old.name;
  }
  return changed ? {current,changed,prior:startOfActivity(records,parent).current} : {current};
}

export function compareTrialEditions(records:Edition[],source:Edition,chats:ToolStudy[],words:string,before:number) {
  const latest=source.report;
  if(!latest.programme || !(latest.at<before))return;
  const {current,parent}=startOfActivity(records,source);
  if(!parent || !current.programme)return;
  const {current:prior,parent:earlier}=startOfActivity(records,parent);
  if(!prior.programme || (prior.programme.from && !earlier))return;
  const mentions=current.programme.modules.filter(m=>tokens(words).includes(tokens(m.name)));
  const changed=current.programme.modules.filter(m=>prior.programme?.modules.some(p=>p.name===m.name && p.practice!==m.practice));
  const inferred=/\bthis (?:trial|experiment)\b/i.test(words);
  const candidates=mentions.length ? mentions.filter(m=>changed.includes(m)) : inferred ? changed : [];
  if(mentions.length>1 || candidates.length!==1)return;
  const next=candidates[0];
  const old=prior.programme.modules.find(m=>m.name===next.name);
  if(!old)return;
  const groups=collectReports(chats,prior, next.name,before,current.at);
  if(!groups)return;
  const edition=(r:ConvReport,m:typeof next,reports:TrialQuote[])=>({
    version:r.version, proposedOn:new Date(r.at).toISOString().slice(0,10),
    practice:m.practice,evidence:m.evidence,review:m.review,sustain:m.sustain,reports,
  });
  return {department:next.name,
    schedule:{version:latest.version,weeks:latest.programme.weeks},
    previous:edition(prior,old,groups.previous),current:edition(current,next,groups.current)};
}
export type TrialComparison=ReturnType<typeof compareTrialEditions>;
