import {inspectionReview,rateQuestion} from './walkRate';
import {evidenceKind,trialCheck} from './walkDecision';
import {recallHistory} from '../capabilities/recallScope';
import {listAllStudies} from '../db';
import {activeClientNow} from '../lib/activeClient';
import {todayISO} from '../lib/weeks';
import {factsOfConversation,turnsOfConversation,type ColleagueTurn} from './conversation';
import {walkReference} from './conversationWindow';
import {walkPassages} from './recallTerms';
import {walkOf} from './walks';
import {walkReadings,unresolvedWalkCorrection} from './walkReadings';
import type {ToolStudy} from '../lib/study';
import {placeSaid,type WalkFacts,type WalkTurn} from '../lib/walk';

export function referencesEarlierWalk(text:string){
  return walkReference.test(text)||/\b(?:last visit|previous visit|last round|prior walk|last time (?:we were here|around)|when we were here last|yesterday(?:['’]s)? (?:visit|round))\b/i.test(text);
}

export type Observation={day:string;text:string;location?:string;stationKnown?:boolean;locationConflict?:boolean;place?:string};
const amount=/\b(\d+(?:\.\d+)?)\s*(kg|kilograms?|g|grams?|packs?|units?|pieces?|cases?|bottles?|racks?|trays?|pallets?|minutes?|mins?|seconds?|secs?|mm)\b/gi;
const windowOf=/\b(?:over|during|in|for) (?:a |an )?(?:one|\d+) (?:hours?|minutes?|mins?|seconds?|secs?)\b|\b(?:over|during|in|for) an? (?:hour|minute|second)\b/i;

// Legacy unlocated walks can only be compared when the wording itself
// names a station (e.g. North wrapper, press H), not just 'the machine'.
const namedStation=(text:string)=>{
  const place=/^(?:at|on|in) (.+?) (?:i|we) (?:weighed|measured|timed|counted|recorded)\b/i.exec(text)?.[1];
  return !!place && place.replace(/^the /i,'').trim().split(/\s+/).length>=2;
};
const low=(s?:string)=>s?.trim().toLowerCase().replace(/\s+/g,' ')||'';

// Use the observation's own saved position or the stop preceding its time,
// never the last location of a multi-station walk or its conversation title.
export function visitLocation(study:ToolStudy,turn:ColleagueTurn):Pick<Observation,'location'|'stationKnown'|'locationConflict'|'place'>{
  const f=factsOfConversation(study);
  const wf=f as WalkFacts;
  const stamp=(turn as WalkTurn).where;
  const stops=[...(wf.walk??[]),...(wf.position?[wf.position]:[])].filter(p=>p.at<=turn.at).sort((a,b)=>b.at-a.at);
  const stop=stamp??stops[0];
  const attached=[...new Set([study.workspaceId,...(f.threads??[]).map(t=>t.scope?.lineId)].filter((id):id is string=>!!id))];
  if((attached.length>1&&!stamp?.lineId) || (stop?.lineId && attached.length===1 && attached[0]!==stop.lineId))return {locationConflict:true};
  const lineId=stop?.lineId??(attached.length===1?attached[0]:undefined);
  const parts=[lineId??'',stop?.departmentId??'',low(stop?.site),low(stop?.area),low(stop?.line),low(stop?.machine)];
  if(!parts.some(Boolean))return {};
  return {location:JSON.stringify(parts),stationKnown:!!(lineId||stop?.machine||stop?.line),place:placeSaid(stop)||undefined};
}

// Compare readings only where the station, measure, unit and observation
// window are repeated explicitly. Do not turn estimates into measurements.
function measurements(lines:Observation[]){
  return lines.flatMap(({text,day,location,stationKnown,locationConflict})=>{
    if(locationConflict||(!stationKnown&&!namedStation(text))||evidenceKind(text)!=='direct reading'||!windowOf.test(text))return [];
    const values=[...text.replace(windowOf,'').matchAll(amount)];
    if(values.length!==1)return [];
    const [literal,n,unit]=values[0];
    if(!Number.isFinite(Number(n))||Number(n)>Number.MAX_SAFE_INTEGER||/[,\d+–-]$/.test(text.split(literal)[0]))return [];
    const key=text.replace(literal,'# '+unit).toLowerCase()
      .replace(/\b(?:we|i) (?:weighed|measured|counted|recorded|timed)\b/,'measured')
      .replace(/\b(?:over|during|in|for) (?:one|an?|1) (hour|minute|second)\b/g,'over 1 $1').replace(/[.!]$/,'').replace(/\s+/g,' ').trim();
    return [{key,day,n:Number(n),unit,location}];
  });
}

export function visitChanges(earlier:Observation[],current:Observation[]){
  if([...earlier,...current].some(o=>unresolvedWalkCorrection(o.text)))return [];
  const before=measurements(earlier),after=measurements(current);
  return after.flatMap(row=>{
    const same=(m:typeof row)=>m.key===row.key&&m.location===row.location;
    // Never emit two indistinguishable labels for separate assets. A later
    // read can name the station to disambiguate them.
    const prior=before.filter(same);
    if(prior.length!==1||after.filter(m=>m.key===row.key).length!==1||before.filter(m=>m.key===row.key).length!==1)return [];
    const change=Number((row.n-prior[0].n).toPrecision(12));
    return [{measure:row.key,from:prior[0].n,to:row.n,unit:row.unit,difference:Math.abs(change),
      direction:change<0?'lower':change>0?'higher':'unchanged'}];
  });
}

function observations(study:ToolStudy,rows:ColleagueTurn[],control:(text:string)=>boolean,question:string){
  const all=walkReadings(rows).flatMap(t=>{
    if(t.struck||!['said','typed'].includes(t.kind))return [];
    const text=(t.text||t.heard||t.transcript||'').trim();
    if(!text||control(text)||text===question||text.endsWith('?'))return [];
    return [{text,day:todayISO(new Date(t.at)),...visitLocation(study,t)}];
  });
  const entries=all.map(o=>JSON.stringify(o));
  const chosen=new Set(walkPassages(entries,question));
  return {all,sample:all.filter((_,i)=>chosen.has(entries[i])).slice(0,22).map(o=>({day:o.day,kind:evidenceKind(o.text),text:o.text.slice(0,320),...(o.place?{place:o.place}:{})}))};
}

const unavailable='No single eligible earlier walk. Ask for the missing observation. Do not infer earlier figures or use another customer.';
export async function visitContext(cid:string,userId:string|undefined,question:string,control:(s:string)=>boolean,now:number){
  if(!referencesEarlierWalk(question))return '';
  if(!userId||!(await activeClientNow()).client)return unavailable;
  const studies=await listAllStudies();
  const here=studies.find(s=>s.id===cid);
  if(!here||!walkOf(here))return unavailable;
  const history=await recallHistory(studies,here,userId);
  const present=turnsOfConversation(factsOfConversation(here));
  const start=Math.min(...present.map(t=>t.at),now);
  const yesterday=new Date(now);
  yesterday.setDate(yesterday.getDate()-1);
  const wanted=/\byesterday\b/i.test(question)?todayISO(yesterday):undefined;
  const eligible=history.studies.filter(s=>walkOf(s)).map(s=>{
    const turns=turnsOfConversation(factsOfConversation(s)).filter(t=>!t.struck&&t.kind!=='reply');
    const at=turns.reduce((last,t)=>Math.max(last,t.at),0);
    return {s,turns,at};
  }).filter(w=>w.at>0&&w.at<start&&(!wanted||todayISO(new Date(w.at))===wanted)).sort((a,b)=>b.at-a.at);
  if(!eligible.length||eligible[0].at===eligible[1]?.at)return unavailable;
  // Rank visits by human observation time. Resolve corrections on the
  // original sequence so an answered comparison or struck turn still
  // supplies the same boundary it had when the walk was current.
  const prior=eligible[0].s;
  const earlier=observations(prior,turnsOfConversation(factsOfConversation(prior)),control,question);
  const current=observations(here,present,control,question);
  if(!earlier.sample.length)return unavailable;
  const dates=new Set(earlier.all.map(x=>x.day));
  const conflict=(o:Observation)=>[...o.text.matchAll(/\b(?:walk date|today is|this visit is dated|visit date)[: ]+(\d{4}-\d{2}-\d{2})\b/gi)].some(m=>m[1]!==o.day);
  const mixed=dates.size!==1||new Set(current.all.map(x=>x.day)).size>1||[...earlier.all,...current.all].some(conflict);
  const changes=mixed?[]:visitChanges(earlier.all,current.all).slice(0,8);
  const conflictMessage='The recorded dates conflict. Which two inspection periods should I compare?';
  const rate=!rateQuestion(question)?undefined:mixed?{full:conflictMessage,short:conflictMessage}:{
    full:inspectionReview(earlier.all,current.all),short:inspectionReview(earlier.all,current.all,true)
  };
  return {earlier:earlier.sample,current:current.sample,rate,
    trial:changes.length?trialCheck({earlier:earlier.sample,current:current.sample}):undefined,
    dateCheck:mixed?'Conflicting dates in a walk. Clarify which window before comparing.':undefined,
    correctionCheck:[...earlier.all,...current.all].some(o=>unresolvedWalkCorrection(o.text))?
      "Unresolved correction in a walk. Clarify the original reading before comparing.":undefined,
    locationCheck:changes.length?undefined:'No like-for-like numeric change verified: confirm the same recorded line or machine, measure, units and observation window before comparing.',
    verifiedChanges:changes};
}
