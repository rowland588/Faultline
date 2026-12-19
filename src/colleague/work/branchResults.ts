// A correction keeps the trial identity and comparison links. Each record owns its basis.
export type ReadingKind='Measured'|'Reported estimate'|'Observation';
type Values={amount:number;exposure:number;source:string;kind?:ReadingKind;at:string};
type Amendment=Values & {why:string;basis?:string};
export type Reading=Values & {
  id:string; node:string; subject:string; baseline?:string; date:string;
  metric:string; unit:string; per:string; basis:string; higher:boolean;
  change:string; revisions?:Amendment[];
};
export type Score={before:number;after:number;difference:number;percent?:number;direction:string};
export function validReading(r:Reading){
  if(!r.date.match(/^\d{4}-\d\d-\d\d$/)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date)return false;
  return [r.node,r.subject,r.metric,r.unit,r.per,r.basis,r.source].every(s=>!!s.trim())&&r.amount>=0&&
    r.exposure>0&&[r.exposure,r.amount,r.amount/r.exposure].every(Number.isFinite);
}
export const measured=(r:Reading)=>!r.kind||r.kind==='Measured';
function matched(a:Reading,b:Reading){
  if(!validReading(a)||!validReading(b)||a.baseline||b.baseline!==a.id||a.date>b.date||!b.change.trim()||
    a.node!==b.node||a.subject!==b.subject||a.metric!==b.metric||a.unit!==b.unit||
    a.per!==b.per||a.basis!==b.basis||a.higher!==b.higher)return;
  return true;
}
// A lead can justify checking a verdict, never a measured score. Compare
// directions on the same exposure basis, even when the raw counts disagree.
const intervention=(r:Reading)=>r.change.trim().replace(/\s+/g,' ');
export function opposingLead(base:Reading,trial:Reading,lead:Reading){
  if(!measured(base)||!measured(trial)||measured(lead)||!matched(base,trial)||!matched(base,lead)||
    intervention(trial)!==intervention(lead))return false;
  const rate=base.amount/base.exposure;
  return Math.sign(trial.amount/trial.exposure-rate)*Math.sign(lead.amount/lead.exposure-rate)===-1;
}
export function compareReadings(a:Reading,b:Reading):Score|undefined{
  if(!measured(a)||!measured(b)||!matched(a,b))return;
  const before=a.amount/a.exposure,after=b.amount/b.exposure;
  const difference=after-before,percent=before?difference/before*100:undefined;
  return {before,after,difference,percent:percent!=null&&Number.isFinite(percent)?percent:undefined,
    direction:before===after?'Unchanged':(after>before)===a.higher?'Improved':'Worse'};
}
const fmt=(n:number)=>Number(n.toPrecision(6)).toString();
export function resultLines(records:Reading[],node:string,subject:string){
  const lines=records.filter(r=>r.node===node);
  return lines.map(r=>{
    const base=lines.find(a=>a.id===r.baseline);
    const score=base&&compareReadings(base,r);
    const text=r.date+' · '+r.metric+' · '+fmt(r.amount)+' '+r.unit+' / '+fmt(r.exposure)+' '+r.per+
      ' · '+r.basis+' · Source: '+r.source;
    if(!validReading(r)||r.subject!==subject)return 'Check previous wording · '+r.subject+' · '+text;
    const mark=r.revisions?.length?' · Corrected':'';
    if(!measured(r))return r.kind+' · '+text+mark+' · Confirm the measurement before comparing.';
    if(!r.baseline)return 'Baseline · '+text+' · '+(r.higher?'Higher':'Lower')+' is better'+mark;
    if(!score||!base)return 'Not comparable · '+text+mark+
      (base&&base.basis!==r.basis?' · Different comparison basis. Match the product and measurement method first.':'');
    return score.direction+' · '+r.change+' · '+text+' · vs '+base.date+' ('+base.source+') · '+
      fmt(score.before)+' → '+fmt(score.after)+' '+r.unit+' per '+r.per+
      (score.percent==null?' · zero baseline or change outside range':' · '+(score.percent>0?'+':'')+fmt(score.percent)+'%')+
      mark+(base.revisions?.length?' · Corrected baseline':'')+' · Observed change only. Cause and sustained performance remain to be checked.';
  });
}
export function appendReading(records:Reading[],reading:Reading,today:string){
  const base=records.find(r=>r.id===reading.baseline);
  if(!validReading(reading)||reading.date>today||records.some(r=>r.id===reading.id)||
    (reading.baseline&&(!base||!matched(base,reading))))throw Error('Check dates, units, source and comparison basis. Use a positive exposure.');
  return [...records,reading];
}

export function correctReading(records:Reading[],id:string,edit:Amendment){
  const original=records.find(r=>r.id===id);
  if(!original||records.filter(r=>r.id===id).length!==1)throw Error('Reopen the branch and select one reading.');
  const {amount,exposure,source,kind,at}=original;
  const basis=edit.basis===undefined?original.basis:edit.basis.trim();
  if(!basis||basis.length>220)throw Error('Describe the actual product, process and measurement basis in up to 220 characters.');
  const next:Reading={...original,basis,amount:edit.amount,exposure:edit.exposure,source:edit.source.trim(),kind:edit.kind,at:edit.at,
    revisions:[...original.revisions||[],{amount,exposure,source,kind,at,basis:original.basis,why:edit.why.trim()}]};
  if(!edit.why.trim()||!validReading(next)||!Number.isFinite(Date.parse(edit.at)))throw Error('Check the reading, positive exposure, source and correction reason.');
  if(basis===original.basis&&edit.amount===amount&&edit.exposure===exposure&&next.source===source&&(kind||'Measured')===(edit.kind||'Measured'))
    throw Error('Change the value, source, basis or evidence type before saving.');
  return records.map(r=>r===original?next:r);
}
