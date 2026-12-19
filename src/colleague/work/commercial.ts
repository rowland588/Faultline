// Only explicit quantities from the person's current brief are operands.
// Quoted speeds, model replies and saved customer records cannot supply capacity.
type Volume = {count:number; period:string; unit:string};
type Time = {hours:number; period?:string};
type Amount = {pence:number; unit:string};
export type Checks = {rate?:string; ceiling?:string; contribution?:string; comparison?:string; question?:string};
const period = '(day|shift|week|month)';
const quantity = '(\\d{1,3}(?:,\\d{3})+|\\d{1,8})';
const every = '\\s*(?:(?:a|an|each|per|every)\\s+|/)';
const volume = new RegExp('(?<![\\d.,£-])\\b'+quantity+'(?:\\s+(?:good |clean |accepted |saleable |finished )?([a-z]+))?'+every+period+'\\b','gi');
const time = new RegExp('(?<![\\d.,£-])\\b(\\d{1,4}(?:\\.\\d{1,2})?)\\s*(?:(?:available|production|washing|running|machine|scheduled|working|operating|net)\\s+)?(?:hours?|hrs?)\\b(?:\\s+available)?(?:'+every+period+'\\b)?','gi');
const amount = /(?<![\d.,-])(?:£\s*(\d{1,6}(?:\.\d{1,2})?)|(\d{1,6})\s*(?:p|pence)\b)(?!\d|\.\d)\s*(?:(?:of |minimum |target )?(contribution|selling price|sale price|price)\s*)?(?:per\s+|each\b|a\s+|\/)\s*(?:(?:good|clean|accepted|saleable|finished)\s+)?([a-z]+)?/gi;
const basis=(s='')=>s.replace(/(x|ch|sh|ss|zz)es$/,'$1').replace(/ies$/,'y').replace(/([^s])s$/,'$1').replace(/^(and|or|in|at|on|for|if|with|to)$/,'');
const plural=(s:string)=>/^(?:kg|g|lb|ml|ft|m)$/.test(s)?s:/(?:x|ch|sh|ss|zz)$/.test(s)?s+'es':/[^aeiou]y$/.test(s)?s.slice(0,-1)+'ies':s+'s';
const money=(p:number)=>'£'+(p/100).toFixed(2);
const one=<T,>(values:T[])=>new Set(values.map(v=>JSON.stringify(v))).size===1?values[0]:undefined;
const uncertain=/\b(?:about|roughly|perhaps|estimated?|maybe|between|up to|might|could be|not|rather than|instead of)\s*$/;
// A conversational change of subject cannot reassign a customer workspace.
export const otherCustomer=/(?:^|[.!?]\s*|\b(?:in|from|for|switch to|move to|switching to|about|now|this is)\s+)(?:a )?(?:another|different|new) (?:customer|client|business)(?:['’]s)?(?=\s*[,.:!?]|$|\s+(?:workspace|now)\b)/i;
const topicBoundary=/\b(?:new topic|different subject|separate question|(?:another|different) product|start (?:again|fresh)|ignore (?:that|the above))\b/i;
export const privateBoundary=(s:string)=>otherCustomer.test(s)||topicBoundary.test(s)||/\b(?:private note|off the record|between us|confidential|keep (?:this|it) private|do not use)\b/i.test(s);

export function discussionHistory(history:readonly string[],question:string){
  if(otherCustomer.test(question)||topicBoundary.test(question))return [];
  let start=history.length;
  while(start>0){
    const line=history[start-1];
    if(line.startsWith('You · ')&&(otherCustomer.test(line.slice(6))||topicBoundary.test(line)))break;
    start--;
  }
  return history.slice(start);
}

const omitFigures=/\b(?:(?:exclude|omit|remove|without|no|hide|leave out|ignore|forget|(?:do not|don't) (?:show|include|use|add)) (?:any |all |the |those |these |all the )?(?:figures|costs|numbers|prices|calculations|financials)|leave (?:the |those )?(?:figures|numbers) out)\b/i;
const withdrawn=/\b(?:unknown|unconfirmed|not confirmed|withdrawn|unavailable|no longer|cancelled|canceled|ignore|forget|disregard|enquiry|inquiry|may have|might|perhaps|not agreed|not available|not guaranteed)\b/;
const basisNames={
  demand:/\b(?:orders?|volume|demand|quantity)\b/,
  window:/\b(?:hours?|hrs?|available time)\b/,
  price:/\b(?:price|selling price)\b/,
  target:/\b(?:contribution|margin target)\b/,
  cost:/\bcosts?\b/
};
type Input=keyof typeof basisNames;
type Basis={demand:Volume;window:Time;price:Amount;target:Amount;cost:Amount};
const inputs=Object.keys(basisNames) as Input[];
const clarify:Record<Input,string>={
  demand:'What volume is confirmed for the period?',
  window:'How many hours are definitely available in that period?',
  price:'What selling price per accepted unit is confirmed?',
  target:'What contribution per accepted unit should I use?',
  cost:'What is the verified variable cost per accepted unit?'
};

export function commercialChecks(question:string,history:readonly string[]=[]):Checks {
  const current=question.toLowerCase().replace(/’/g,"'");
  if(!/\d/.test(current)&&!withdrawn.test(current))return {};
  if(privateBoundary(current)||omitFigures.test(current))return {};
  // Carry a basis only for a related follow-up. A tree handoff already
  // contains the authorised user turns, separated by blank lines.
  const turns=question.split(/\n\n+/);
  if(turns.length===1&&(withdrawn.test(current)||/\b(?:correction|actually|instead|revise|what if|same|that|those|now|contribution|price|hours?|orders?|costs?|per week)\b/i.test(question))){
    for(const line of [...history].reverse()){
      if(!line.startsWith('You · '))continue;
      if(privateBoundary(line.slice(6))||omitFigures.test(line)||turns.length>=4)break;
      turns.unshift(line.slice(6));
    }
  }
  const known:Partial<Basis>={};
  const missing=new Set<Input>();
  for(const raw of turns){
    const found:{[K in Input]:Basis[K][]}={demand:[],window:[],price:[],target:[],cost:[]};
    const text=raw.toLowerCase().replace(/’/g,"'");
    for(const clause of text.split(/(?:[!?;\n]|\.(?!\d)|,\s+(?=not\b|instead\b|rather\b|but\b))/)){
      // Withdrawing an input also withdraws every result derived from it.
      // A later confirmed replacement can restore only that input.
      if(withdrawn.test(clause)){
        const absent=inputs.filter(key=>basisNames[key].test(clause));
        for(const key of absent){
          if(known[key]||found[key].length)missing.add(key);
          delete known[key];
          found[key].length=0;
        }
        if(absent.length)continue;
      }
      if(/\b(?:enquir\w*|inquir\w*|unconfirmed|uncommitted)\b/.test(clause))continue;
      for(const m of clause.matchAll(volume)){
        const unit=basis(m[2]),left=clause.slice(0,m.index);
        if(uncertain.test(left)||/^(?:hour|hr|minute|day|week|month|shift|pence|p|people|worker|operator)$/.test(unit))continue;
        if(/\b(?:supplier|rated|nameplate|capacity|currently make|last week|actual output)\b/.test(left)&&!/\b(?:order|target|need|demand)\b/.test(left))continue;
        found.demand.push({count:Number(m[1].replace(/,/g,'')),period:m[3],unit:unit||known.demand?.unit||''});
      }
      for(const m of clause.matchAll(time)){
        const left=clause.slice(0,m.index);
        if(uncertain.test(left)||/\b(?:lost|losing|downtime|takes?|extra|minus|stop)\s*$/.test(left)||/^\s+(?:lost|of downtime|per unit|per batch)\b/.test(clause.slice(left.length+m[0].length)))continue;
        found.window.push({hours:Number(m[1]),period:m[2]});
      }
      for(const m of clause.matchAll(amount)){
        const left=clause.slice(0,m.index),unit=basis(m[4]);
        if(uncertain.test(left)||/^(?:hr|hour|day|month|week|shift|year)$/.test(unit))continue;
        const pence=m[1]?Math.round(Number(m[1])*100):Number(m[2]);
        if(/\bvariable costs?(?: of| is| are| total| come to)?\s*$/.test(left))
          found.cost.push({pence,unit});
        else if(m[3]==='contribution'||/\bcontribution(?: target)?(?: of| is| at| must be| needs to be)?(?: at least)?\s*$/.test(left))
          found.target.push({pence,unit});
        else if(m[3]||/\b(?:sell(?:ing)?(?: price)?|charge|receive|get|are paid|price|customer pays|revenue)(?: is| of| for| at| us| me| to)*\s*$/.test(left))
          found.price.push({pence,unit});
      }
    }
    if(inputs.some(key=>found[key].length>1&&!one<unknown>(found[key])))
      return {question:'Which order, available hours and price belong to the same product and period?'};
    const accept=<K extends Input,>(key:K)=>{
      if(found[key].length)known[key]=found[key][0];
    };
    inputs.forEach(accept);
  }
  const checks:Checks={};
  const {demand,window,price,target,cost}=known;
  for(const key of missing){
    if(!known[key]){checks.question=clarify[key];break;}
  }
  const units=new Set([demand?.unit,price?.unit,target?.unit,cost?.unit].filter(Boolean));
  if(units.size>1)return {question:'The quantities use different units. Which product and unit should I use throughout?'};
  const unit=demand?.unit||price?.unit||target?.unit||cost?.unit||'unit';
  if(demand&&window){
    if(window.period!==demand.period||!window.hours||!demand.count)
      checks.question='How many hours are available for the confirmed volume in the same '+demand.period+'?';
    else{
      const hundredths=Math.round(window.hours*100);
      const rate=Math.ceil(demand.count*10000/hundredths)/100;
      checks.rate=demand.count+' per '+demand.period+' ÷ '+window.hours+' hours = '+rate+' accepted '+plural(unit)+' per available hour required'+
        (demand.count*10000%hundredths?' (rounded up)':'')+'.';
    }
  }
  if(price&&target){
    if(target.pence>price.pence)checks.question='The required contribution exceeds the price before costs. Check the price and contribution basis.';
    else{
      checks.ceiling=money(price.pence)+' price − '+money(target.pence)+' required contribution = '+money(price.pence-target.pence)+' maximum variable cost per accepted '+unit+'.';
      if(demand?.count)checks.contribution=money(demand.count*target.pence)+' contribution per '+demand.period+' at target volume, before fixed costs.';
    }
  }
  if(price&&cost){
    const margin=price.pence-cost.pence;
    const gap=target?margin-target.pence:undefined;
    checks.comparison='At '+money(cost.pence)+' variable cost, contribution is '+money(margin)+' per accepted '+unit+
      (gap===undefined?'':gap===0?', on target':', '+money(Math.abs(gap))+(gap<0?' below':' above')+' target')+'.';
  }
  return checks;
}

export const figures=(c:Checks)=>[c.rate,c.ceiling,c.contribution,c.comparison,c.question].filter(Boolean).join(' ');
export function commercialPrompt(c:Checks){
  const lines=figures(c);
  return lines?' Calculated from the brief. '+lines+' Use only current figures. Omit thresholds based on withdrawn inputs. Treat these as conditional requirements, never measured performance or cash. Include applicable thresholds in the relevant decision or proposed step. Compare accepted on-time output with the available window. Test actual variable costs including rejects and rework. Check cash timing separately. Never substitute a quoted rate for observed output. ':'';
}


// Never silently rewrite a proposed step. An explicitly superseded threshold
// in a new proposal requires review, even when the model supplied it itself.
export function supersededThreshold(brief:string,proposal:string){
  const turns=brief.split(/\n\n+/);
  if(turns.length<2)return;
  const current=commercialChecks(brief);
  const rate=(line?:string)=>line?.match(/= ([\d.]+) accepted/)?.[1];
  const ceiling=(line?:string)=>line?.match(/£([\d.]+) maximum variable cost/)?.[1];
  const rates=[...proposal.matchAll(/\b(\d+(?:\.\d+)?)\s+accepted\s+\w+\s+per\s+(?:available |productive |washing )?hour\b/gi)].map(m=>Number(m[1]));
  const costs=[...proposal.matchAll(/(?:£(\d+(?:\.\d+)?)\s+(?:maximum variable cost|cost ceiling|cost cap)|(?:maximum variable cost|cost ceiling|cost cap)(?: of| is| at|:)?\s*£(\d+(?:\.\d+)?))/gi)].map(m=>Number(m[1]||m[2]));
  if(!rates.length&&!costs.length)return;
  for(let i=1;i<turns.length;i++){
    const prior=commercialChecks(turns.slice(0,i).join('\n\n'));
    if(rate(prior.rate)!==rate(current.rate)&&rates.includes(Number(rate(prior.rate))))return 'required output rate';
    if(ceiling(prior.ceiling)!==ceiling(current.ceiling)&&costs.includes(Number(ceiling(prior.ceiling))))return 'variable cost ceiling';
  }
}
