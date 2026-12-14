// Prompts to verify evidence. These are never assignments, measured losses or causal conclusions.
export function walkChecks(lines:readonly string[]){
  const checks=new Set<string>();
  for(const raw of lines){
    const line=raw.toLowerCase().replace(/’/g,"'").replace(/\s+/g,' ');
    if(/\b(?:doubles|two (?:pieces|portions|dough pieces) in (?:one|a|the same) tin)\b/.test(line)&&/\b(?:tin[s]?|dough|prover|proving|deposit|bread)\b/.test(line)){
      checks.add('Trace where the first double appears. Compare the same run at tin filling and after proving, allowing for transit time. Check the lane and any preceding restart.');
    }
    if(/\bsame (?:full |waste )?(?:skip|bin|load|waste|container)\b/.test(line)){
      checks.add('Match repeat sightings to the original load before counting waste. A photograph of removal can show the same loss twice.');
    }
    if(/\b(?:unweighed|without weighing|not (?:being )?weighed|no weighing|never weighed|didn.t weigh|wasn.t weighed)\b/.test(line)){
      checks.add('Record gross and empty container weights, source, time and reason before disposal. Establish the starting contents and collection period before calculating an hourly rate.');
    }
    if(/\b(?:abnormal(?:ities|s)?|invalid readings|counter reset)\b/.test(line)){
      checks.add('Check the counter window and how abnormal readings overlap the other categories before using the totals.');
    }
    if(/\b(?:overweight|overweights|over weight|over limit)\b/.test(line)&&/\b(?:mass|kg|kilograms?|giveaway)\b|\dkg\b/.test(line)){
      checks.add('Verify whether the overweight figure is total product mass or excess above target. Validate the recipe, count and weights before calculating giveaway.');
    }
    if(/\b(?:different|differ|vary|no (?:visible )?standard|inconsistent)\b/.test(line)&&/\b(?:settings|setups?|set points?|presses|dial readings)\b/.test(line)){
      checks.add('Compare settings against the approved standard for the same product and machine. Test any link to loss separately.');
    }
  }
  return [...checks];
}

export function estimatedFigure(text:string,figure:string){
  const i=text.indexOf(figure);
  if(i<0)return false;
  const before=text.slice(Math.max(0,i-60),i).split(/[;.!?]/).pop()||'';
  return /(?:\b(?:guess|roughly|about|around|approximately|approx|estimate[d]?|looks like|maybe)\b|[~≈])[^\d]*$/i.test(before)
    || /^\s*(?:\(|,|[-–—])?\s*(?:visual )?estimate\b/i.test(text.slice(i+figure.length));
}
