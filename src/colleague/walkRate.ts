import {evidenceKind} from './walkDecision';
import {unresolvedWalkCorrection} from './walkReadings';
import type {Observation} from './walkVisits';

// Match only explicit unit counts. Never divide defects (several can occur on
// one piece) by output, or add two samples that might cover the same units.
const count=String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)`;
const units=String.raw`(?:pieces?|units?|packs?|bottles?|cases?|trays?|loaves|loaf|parts?)`;
const window=String.raw`(?:in|over|during|for) (?:an? |one |\d+ )(?:hours?|minutes?|mins?|seconds?|secs?)`;
const reading=new RegExp(String.raw`^(?:(?:at|on|in) (.+?) )?(?:i|we) (counted|recorded|inspected|checked|rejected) ((?:${count}) .+?) (${window})[.!]?$`,'i');
const labelled=new RegExp(String.raw`^(${count}) (?:(rejected|inspected|checked) )?(${units})(?: (rejected|inspected|checked))?$`,'i');
const fraction=new RegExp(String.raw`^(${count}) (?:rejected (${units})|(${units}) rejected) (?:out of|of) (${count})(?: (?:(inspected|checked) )?(${units})(?: (inspected|checked))?)?$`,'i');
const value=(s:string)=>Number(s.replace(/,/g,''));
const unit=(s:string)=>s.toLowerCase().replace(/^loaves$/,'loaf').replace(/s$/,'');
const basis=(s:string)=>s.toLowerCase().replace(/^(in|over|during|for) /,'').replace(/^(an?|one) /,'1 ')
  .replace(/s$/,'').replace(/min$/,'minute').replace(/sec$/,'second');

function sample(lines:Observation[]){
  const counts:{rejected?:number;inspected?:number}={};
  let key='';
  for(const line of lines){
    const text=line.text.trim().toLowerCase().replace(/\s+/g,' ');
    const parsed=reading.exec(text);
    if(!parsed){
      if(evidenceKind(text)==='direct reading'&&/\b(?:rejected|inspected)\b/.test(text)&&/\d/.test(text))return;
      continue;
    }
    const [,place,verb,body,period]=parsed;
    if(evidenceKind(text)!=='direct reading')continue;
    const pair=fraction.exec(body);
    const single=labelled.exec(body);
    if(!pair&&!single){
      if(/\b(?:rejected|inspected|checked)\b/.test(text))return;
      continue;
    }
    if(line.locationConflict||(!line.stationKnown&&(!place||place.replace(/^the /,'').split(' ').length<2)))return;
    const window=basis(period);
    if(!Number.isSafeInteger(parseInt(window,10))||parseInt(window,10)<=0)return;
    const name=unit(pair?(pair[2]||pair[3]):single?.[3]||'');
    const scope=JSON.stringify([line.location,place,name,window]);
    if(key&&scope!==key)return;
    key=scope;
    const kind=verb==='counted'||verb==='recorded'?'':verb;
    if(pair){
      if(kind||!pair[6]||unit(pair[6])!==name||!(pair[5]||pair[7])||pair[5]&&pair[7]||
        counts.inspected!=null||counts.rejected!=null)return;
      counts.rejected=value(pair[1]);counts.inspected=value(pair[4]);
    }else if(single){
      const labels=[single[2],single[4],kind].filter(Boolean);
      if(labels.length!==1)return;
      const field=labels[0]==='rejected'?'rejected':'inspected';
      if(counts[field]!=null)return;
      counts[field]=value(single[1]);
    }
  }
  if(!key)return;
  return {key,...counts};
}

export const rateQuestion=(q:string)=>/\breject(?:ion|ed)?s?\b/i.test(q)&&/\b(?:rate|rates|percent(?:age)?|proportion|share|per (?:hundred|100))\b|%/i.test(q);
export function inspectionReview(earlier:Observation[],current:Observation[],spoken=false){
  const all=[...earlier,...current];
  if(all.some(o=>unresolvedWalkCorrection(o.text)))return 'Which original reading does the correction replace?';
  const before=sample(earlier),after=sample(current);
  if(!before||!after||before.key!==after.key)
    return 'Which rejected and inspected counts cover the same machine, unit and time window on both walks?';
  for(const [index,row] of [before,after].entries()){
    const when=index?'this walk':'the previous walk';
    if(!row.inspected)return 'How many units were actually inspected during that window on '+when+'?';
    if(row.rejected==null)return 'How many of the inspected units were rejected on '+when+'?';
    if(!Number.isSafeInteger(row.inspected)||!Number.isSafeInteger(row.rejected)||row.rejected>row.inspected)
      return 'The counts on '+when+' need checking. How many units were rejected out of the total inspected?';
  }
  const {inspected:a,rejected:x}=before,{inspected:b,rejected:y}=after;
  if(!a||!b||x==null||y==null)return 'Which counts belong to each sample?';
  const rate1=x/a*100,rate2=y/b*100;
  // Avoid losing the sign when near-equal proportions round to the same double.
  const delta=Number(BigInt(y)*BigInt(a)-BigInt(x)*BigInt(b))*100/(a*b);
  const rounded=(v:number)=>Number(v.toFixed(4));
  const points=rounded(Math.abs(delta));
  if((!points&&delta!==0)||(x&&rounded(rate1)===0)||(y&&rounded(rate2)===0))
    return 'The difference needs more precision. Check the raw inspection counts before deciding.';
  const direction=delta>0?'higher':'lower';
  const change=points?points+' percentage point'+(points===1?'':'s')+' '+direction:'unchanged';
  const lead='Reject rate · '+x+' of '+a+' ('+rounded(rate1)+'%) before and '+y+' of '+b+' ('+rounded(rate2)+'%) now, '+change+'.';
  const contrast=(x-y)*delta>0?' The count and rate moved in opposite directions.':'';
  const claim=current.some(o=>evidenceKind(o.text)==='reported'&&!/\b(?:not|never|no|didn['’]?t|isn['’]?t|hasn['’]?t)\b/i.test(o.text)&&/\b(?:fixed|improved|solved|better|lower reject)\b/i.test(o.text));
  const reported=all.some(o=>evidenceKind(o.text)==='reported');
  const cause=claim&&delta>0?' A reported improvement conflicts with the measured rate. Check the inspection criteria first.':reported?' The team’s account is a lead. The measurements don’t establish a cause.':' These samples alone can’t establish a cause.';
  if(spoken)return lead+contrast+cause+' Check the same product against the same inspection standard on both shifts.';
  const check=' Recheck retained samples of the same product from both runs against one inspection standard, without revealing the shift. ';
  const decision=points?'If the gap disappears, check classification differences. If it persists, compare process records at matched throughput before changing settings.':
    'The rate held steady. Check whether inspection coverage changed before crediting an improvement.';
  return lead+contrast+cause+check+decision;
}
