// Observations are append-only. The comparison basis travels with each reading.
export type Reading={
  id:string; node:string; subject:string; baseline?:string; date:string;
  metric:string; unit:string; per:string; basis:string; higher:boolean;
  amount:number; exposure:number; source:string; change:string; at:string;
};
export type Score={before:number;after:number;difference:number;percent?:number;direction:string};
function valid(r:Reading){
  if(!r.date.match(/^\d{4}-\d\d-\d\d$/)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date)return false;
  return [r.node,r.subject,r.metric,r.unit,r.per,r.basis,r.source].every(s=>!!s.trim())&&r.amount>=0&&
    r.exposure>0&&[r.exposure,r.amount,r.amount/r.exposure].every(Number.isFinite);
}
export function compareReadings(a:Reading,b:Reading):Score|undefined{
  if(!valid(a)||!valid(b)||a.baseline||b.baseline!==a.id||a.date>b.date||!b.change.trim()||
    a.node!==b.node||a.subject!==b.subject||a.metric!==b.metric||a.unit!==b.unit||
    a.per!==b.per||a.basis!==b.basis||a.higher!==b.higher)return;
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
    if(!valid(r)||r.subject!==subject)return 'Check previous wording · '+r.subject+' · '+text;
    if(!r.baseline)return 'Baseline · '+text+' · '+(r.higher?'Higher':'Lower')+' is better';
    if(!score||!base)return 'Not comparable · '+text;
    return score.direction+' · '+r.change+' · '+text+' · vs '+base.date+' ('+base.source+') · '+
      fmt(score.before)+' → '+fmt(score.after)+' '+r.unit+' per '+r.per+
      (score.percent==null?' · zero baseline or change outside range':' · '+(score.percent>0?'+':'')+fmt(score.percent)+'%')+
      ' · Observed change only. Cause and sustained performance remain to be checked.';
  });
}
export function appendReading(records:Reading[],reading:Reading,today:string){
  const base=records.find(r=>r.id===reading.baseline);
  if(!valid(reading)||reading.date>today||records.some(r=>r.id===reading.id)||
    (reading.baseline&&(!base||!compareReadings(base,reading))))throw Error('Check dates, units, source and comparison basis. Use a positive exposure.');
  return [...records,reading];
}
