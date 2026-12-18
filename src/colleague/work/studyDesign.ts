import {manufacturingDesign} from '../manufacturingDesign';

// A recommendation for the selected decision, not an instruction to operate equipment.
// Keep the field method independent of the requested output (sheet, briefing, plan).
type Method={name:string;reason:string;collect:string};
const waste=/\b(?:scrap|rework|waste|rejects?|spoilage|trim loss)\b/i;
const rate=/\b(?:speed|rpm|line rate|set ?point)\b/i;

function choose(text:string):Method|undefined {
  const {checks,plot}=manufacturingDesign(text,'study sheet');
  if(checks)return {
    name:checks==='meeting'?'Meeting confirmation':'Process confirmation',
    reason:checks==='meeting'?'Check whether decisions are acted on at the next meeting.':'Compare the agreed standard with what actually happens at the point of work.',
    collect:'Record the agreed check, observed evidence, gap, decision, owner, due date and follow-up verification. Mark examples as proposals. Leave unknown standards open.'
  };
  if(plot==='Fraction nonconforming'||plot==='Defects per unit')return {
    name:plot,
    reason:plot==='Fraction nonconforming'?'Count each rejected unit once against the number inspected.':'One unit can have several defects. Record how many units were inspected in each sample.',
    collect:'Capture time, sample ID, count and denominator together. Keep the inspection method consistent and limits separate from specifications. Do not set control limits without an adequate stable baseline.'
  };
  if(waste.test(text)&&rate.test(text))return {
    name:'Paired observations',
    reason:'Match actual speed to the waste it generated, allowing for the time between the two points.',
    collect:'One row per matched window with run, times, measured speed and unit, processed quantity, waste by type and kg. Mark stops and unmatched windows. Compare waste per unit at like products and settings. Use aligned time plots then a scatter plot. Association alone cannot establish cause.'
  };
  if(plot==='Matched observations')return {
    name:plot,reason:'Measure both variables for the same item or interval so the readings can be paired.',
    collect:'Record the item, time, both readings and units, operating conditions and exceptions. Check the pairs on a scatter plot. A relationship does not establish cause.'
  };
  if(/\b(?:changeovers?|smed|set[- ]?up time)\b/i.test(text))return {
    name:'Changeover timeline',
    reason:'Time the gap from the last good unit to the first approved good unit. Parallel jobs can overlap.',
    collect:'Record from/to products, task, start, finish, waiting and whether the line must stop. Identify the critical path without adding simultaneous durations. Repeat for the same transition and verify first-off quality.'
  };
  if(/\b(?:downtime|stoppages?|micro[- ]?stops?|breakdowns?|lost time|line stops?)\b/i.test(text))return {
    name:'Stop event log',
    reason:'Separate the line’s lost time from the time each machine was stopped.',
    collect:'Record event ID, asset, start and restart, observed symptom, running state upstream and downstream, and confirmed effect on good output. Consolidate overlapping intervals before ranking minutes. Verify a suspected cause against a second source.'
  };
  if(/\b(?:bottleneck|capacity|constraint|starv(?:ed|ation)|throughput|line balance)\b/i.test(text))return {
    name:'Matched capacity study',
    reason:'Watch the assets over the same interval to distinguish a slow operation from one waiting for work.',
    collect:'Log the same product and window across assets. Record asset, elapsed time, good units, starvation, blocking and downtime. Compare good units per common elapsed time. Check the queue and repeat before naming a constraint.'
  };
  if(/\b(?:spc|control chart|process capability|cpk|giveaway|checkweigh\w*|fill weight)\b/i.test(text))return {
    name:'Time-ordered sampling',
    reason:'Check the gauge and preserve reading order so a shift in the process is visible.',
    collect:'Capture product, time, instrument, subgroup and individual readings with units. Plot in time order. Distinguish specifications from calculated control limits. Do not claim stability or capability without adequate baseline data.'
  };
  if(waste.test(text)&&/\b(?:yield|per tonne|waste rate|percentage|compare|normalis\w*)\b/i.test(text))return {
    name:'Matched mass balance',
    reason:'Match the waste and processed weight to the same product, run and collection window before comparing rates.',
    collect:'Record run ID, product, input kg, saleable output kg, waste by type and any stock movement. Reconcile rework once. Compare kg per tonne only for a common basis. Check mass balance before attributing the difference.'
  };
  if(waste.test(text))return {
    name:'Waste at source',
    reason:'Weigh each collection once where the loss arose. A shared bin can hide its origin.',
    collect:'For a simple check use one page with Location, Waste type and Waste (kg). Tare the container and leave unweighed amounts blank. For rates, also capture matched product, time and processed quantity. Trace transferred material before assigning a cause.'
  };
}

export function studyMethod(request:string,subject:string,previous=''):Method|undefined {
  if(manufacturingDesign(request,'study sheet').checks)return choose(request);
  if(!/\b(?:spc|correlat\w*|measure\w*|trial|study|studies|observ\w*|investigat\w*|analys\w*|diagnos\w*|compare|record\w*|track\w*|where|test\w*|check\w*|sheet|form|sample\w*|collect\w*|revis\w*|log|capture)\b/i.test(request))return;
  if(/\b(?:meeting|agenda|briefing|slides?|presentation|training|work instruction|sop|tier|t1)\b/i.test(request))return;
  const context=previous||subject;
  if(rate.test(request)&&waste.test(context)&&/\b(?:add|include|against|with|compare|also|correlat\w*)\b/i.test(request))
    return choose(request+' '+context);
  return choose(request)??choose(context)??choose(subject);
}

export function studyAdvice(method?:Method){
  return method ? ' Suggested method if relevant: '+method.name+'. '+method.reason+' '+method.collect+
    ' Honour the latest correction and requested level of detail. Observe within site safety rules. Never recommend changing a setting without authorisation. ' : '';
}

