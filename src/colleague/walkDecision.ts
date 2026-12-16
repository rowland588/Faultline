// A comparison can establish a change in recorded amounts. A cause requires
// another test. The source of each statement matters, even on the same line.
export function evidenceKind(text:string){
  if(/\b(?:said|says?|told|tells?|reported(?:ly)?|according to|heard|claims?|believes?|thinks?|advised|reckons?)\b/i.test(text))return 'reported';
  if(/\b(?:estimat\w*|guess\w*|perhaps|possibly|probably|roughly|around|about|could|might|would|assume\w*|if|should|expect\w*|target|approx\w*|nearly|almost|suspect\w*|projected|predict\w*|forecast\w*|likely)\b|[~≈]/i.test(text))return 'estimate or hypothesis';
  if(!/\b(?:not|never|no|didn['’]?t)\b|\?/i.test(text)&&/\b(?:i|we)\s+(?:weighed|measured|timed|counted|recorded)\b/i.test(text))return 'direct reading';
  return 'observation';
}

type Change={measure:string;from:number;to:number;unit:string;difference:number;direction:string};
type Evidence={text:string};
type Visit={verifiedChanges:Change[];earlier:Evidence[];current:Evidence[];dateCheck?:string;correctionCheck?:string;locationCheck?:string};
export function trialCheck({earlier,current}:Pick<Visit,'earlier'|'current'>){
  const records=[...earlier,...current].map(o=>o.text).join(' ');
  const mix=/\b(?:loaf|loaves|recipe|product|batch|grade|material|alloy|sku|mix|part number)\b/i.test(records);
  const changedMix=/\b(?:different|changed|another|switched to (?:a |the )?(?:different )?)\s*(?:loaf|loaves|recipe|product|batch|grade|material|alloy|sku|mix|part number)\b|\b(?:loaf|alloy|product|mix|material|recipe|batch|grade|sku) changed\b/i.test(records);
  const factor=mix?'product mix':'workload';
  const control=mix?'same product at similar throughput':'same load and product';
  return {
    competing:factor,
    check:'Compare existing runs on the same machine with the '+control+', equal observation windows and the same counting method.',
    prediction:'If the gap persists, investigate the process change. If it disappears, check '+factor+' first.',
    reported:current.some(o=>evidenceKind(o.text)==='reported'),
    changedMix
  };
}

function clarification(visit:Visit){
  if(visit.dateCheck)return 'The recorded dates conflict. Which two observation periods should I compare?';
  if(visit.correctionCheck)return 'I can’t tie the correction to one reading. Which original measurement does it replace?';
  if([visit.current,visit.earlier].some(group=>group.length&&group.every(o=>evidenceKind(o.text)!=='direct reading')))
    return 'I’m missing a direct reading for one visit. What did you measure on the same machine over the same time window?';
  return 'I can’t verify a like-for-like change. Which readings cover the same machine, measure and time window?';
}

export function comparisonFallback(visit:Visit,spoken=false){
  if(!visit.verifiedChanges.length)return clarification(visit);
  if(visit.verifiedChanges.length>1)return 'I found several comparisons. Which measure should we use for the decision?';
  const [c]=visit.verifiedChanges;
  const test=trialCheck(visit);
  const difference=c.difference?c.difference+' '+c.unit+' '+c.direction:'unchanged';
  const subject=c.measure.split('# ')[1]?.replace(/^\S+\s+(?:of )?/,'').split(/\b(?:in|for|during|over) /)[0]?.trim();
  const label=subject&&/^[a-z -]{1,40}$/i.test(subject)?subject[0].toUpperCase()+subject.slice(1)+' · ':'';
  const result=label+'We recorded '+c.from+' '+c.unit+' before and '+c.to+' '+c.unit+' this time, '+difference+'.';
  if(spoken)return result+' The cause is open. Compare existing runs with the same product, load and time window. If the gap disappears, check '+test.competing+' first.';
  return [result,(test.changedMix?'The product or material also changed. ':'')+(test.reported?'The team’s account is a lead. ':'')+'The readings alone can’t establish a cause.',
    test.check,test.prediction].join(' ');
}

// Do not let a known number in a date, earlier draft or reported claim
// legitimise a reversed result or an invented saving in the saved advice.
export function checkDecision(visit:Visit,response:string,spoken=false,question=''){
  const changes=visit.verifiedChanges;
  const fallback=()=>comparisonFallback(visit,spoken);
  const numeric=response.replace(/(\d),(?=\d{3}\b)/g,'$1').match(/\d+(?:\.\d+)?/g)||[];
  const facts=new Set(changes.flatMap(c=>[c.from,c.to,c.difference]));
  const unverified=numeric.some(n=>!facts.has(Number(n)));
  const claim=/\b(?:proves?|proved|confirms?|confirmed|definitely|clearly|certainly|fixed it|worked|caused by|root cause is|we can credit|roll it out)\b/i;
  const overreach=response.split(/[.!?]/).some(s=>claim.test(s)&&!/\b(?:no|not|cannot|can’t|can't|isn’t|isn't|hasn’t|hasn't|doesn’t|doesn't|before|whether|if)\b/i.test(s));
  const asksForChange=!question||/\b(?:better|worse|improv\w*|chang\w*|compar\w*|work(?:ed)?|differ\w*|since|higher|lower|less|more|rise|fall|drop|reduc\w*|increase\w*)\b/i.test(question);
  if(!asksForChange&&!overreach&&!/\b(?:fell|rose|dropped|increased|lower|higher|reduced)\b/i.test(response))return;
  if(overreach||unverified||/[%£$€]|\b(?:per cent|percent)\b/i.test(response))return fallback();
  if(!changes.length){
    if(/\b(?:fell|rose|lower|higher|increased|decreased|improved|worse|better|unchanged|saved|reduced|dropped)\b/i.test(response))return fallback();
    return response;
  }
  if(changes.length===1){
    const [c]=changes;
    const down=/\b(?:fell|less|lower|down|dropped?|drop|decreas\w*|reduc\w*)\b/i;
    const up=/\b(?:rose|more|higher|up|increas\w*|grew|rise)\b/i;
    const values=numeric.map(Number);
    const before=values.indexOf(c.from),after=values.lastIndexOf(c.to);
    const unexpectedUnit=Array.from(response.matchAll(/\b\d+(?:\.\d+)?\s*(kg|g|racks?|trays?|pieces?|minutes?|seconds?|units?|packs?|cases?|pallets?|bottles?|mm)\b/gi))
      .some(m=>m[1].toLowerCase().replace(/s$/,'')!==c.unit.toLowerCase().replace(/s$/,''));
    if(unexpectedUnit||before===-1||after<before||c.difference&&!values.includes(c.difference)||
      (c.direction!=='lower'&&down.test(response))||(c.direction!=='higher'&&up.test(response))||
      (c.difference&&/\b(?:unchanged|no change)\b/i.test(response)))return fallback();
  }
  return response;
}
