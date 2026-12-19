import {hasTotalRow,summary,type Receipt} from './returnedStudy';
import type {Stream} from './tracker';
import type {Finding} from './collection';
import {studyMethod} from './studyDesign';

export type Review={finding:string;limit:string;next:string};
const format=(grams:number)=>grams/1000+' kg';
const location=/^(?:location|area|source|station|asset|machine|loss point|line|where|waste location|point of origin)$/i;
const stream=/^(?:waste type|type|material|waste stream|category|scrap type)$/i;
const weight=/^(?:(?:net )?(?:waste|scrap|rejects?|loss|rework)(?: weight)?|weight|mass)?\s*(?:\(kg\)|kg)$/i;
const missing=/^(?:unknown|n\/a|mixed|unassigned|missed|[-—])$/i;
const groupName=(s:string)=>s.trim().replace(/\s+/g,' ');

// A transfer can appear in both collections. Keep each checked reading
// beside its row and unit instead of deriving a combined loss.
function splitWeights(r:Receipt,headings:string[]):Review|undefined{
  const measures=headings.flatMap((heading,i)=>{
    const label=/^(.+?)(?:\s*\((kg|g)\)| (kg|g))$/i.exec(heading);
    if(!label||/\b(?:total|subtotal|per|target|tare|gross|net|input|output|processed|planned|limit)\b|[/%]/i.test(heading))return [];
    return [{i,name:label[1].replace(/ waste$/i,''),unit:(label[2]||label[3]).toLowerCase()}];
  });
  if(measures.length!==2||headings.filter(h=>/\b(?:kg|g)\b/i.test(h)).length!==2)return;
  const [first,second]=measures;
  if(first.name.toLowerCase()===second.name.toLowerCase()||first.unit!==second.unit)return;
  const readings:string[]=[];
  let gaps=false;
  for(const {run,cells} of r.rows){
    const pair=[cells[first.i],cells[second.i]];
    if(pair.some(v=>v!==''&&!/^\d{1,8}(?:\.\d{1,3})?$/.test(v)))return;
    if(pair.includes(''))gaps=true;
    const amounts=pair.map(v=>v===''?'missing':Number(v)+' '+first.unit);
    readings.push('Row '+run+' · '+first.name+' '+amounts[0]+' · '+second.name+' '+amounts[1]);
  }
  return {finding:readings.join('. ')+'.',
    limit:(gaps?'A blank means a missing reading. Zero records a measurement. ':'')+'The same material could appear at both collection points.',
    next:'Check transfers before comparing the two streams. Repeat for the same product, duration and throughput.'};
}

// Use checked rows, never the transcription, excerpt, or other editions.
// Only rank one explicitly identified waste measure. A total next to its
// components or kg/h is not another additive observation.
export function reviewStudy(r:Receipt):Review|undefined{
  if(summary(r).error)return;
  if(hasTotalRow(r))return {finding:'A row appears to be a total.',limit:'Including it may count the same readings twice.',next:'Reconcile the total against the individual entries before comparing them.'};
  const headings=r.columns.map(groupName);
  const split=splitWeights(r,headings);
  if(split)return split;
  const index=(pattern:RegExp)=>headings.findIndex(h=>pattern.test(h));
  const where=index(location),kind=index(stream),kg=index(weight);
  const waste=headings.some(h=>/\b(?:waste|scrap|rejects?|rework)\b/i.test(h));
  const count=r.rows.length;
  const duration=index(/^(?:stop(?: time)?|downtime|lost time|stop duration)\s*(?:\((?:min|mins|minutes)\)|minutes?)$/i);
  const speed=index(/\b(?:speed|rpm)\b/i);
  if(speed>=0&&waste&&kg>=0&&headings.filter(h=>weight.test(h)).length===1){
    const pairs=r.rows.filter(v=>v.cells[kg]&&/^\d+(?:\.\d+)?$/.test(v.cells[speed]));
    const distinct=new Set(pairs.map(v=>Number(v.cells[speed])));
    return {finding:pairs.length+' of '+count+' rows pair speed and weight across '+distinct.size+' distinct speed readings.',
      limit:distinct.size<2?'There is no speed contrast to test.':'Run length, product mix or a delay between the machine and bin could explain an apparent pattern.',
      next:'Match collection times to the runs that generated the waste. Compare like products at observed speeds using kg per tonne. Repeat before attributing a cause.'};
  }
  if(duration>=0&&!waste&&headings.filter(h=>/\b(?:minutes?|mins?)\b/i.test(h)).length===1){
    const timed=r.rows.filter(v=>/^\d{1,8}(?:\.\d{1,3})?$/.test(v.cells[duration]));
    const longest=timed.length?Math.max(...timed.map(v=>Number(v.cells[duration]))):0;
    const events=timed.filter(v=>Number(v.cells[duration])===longest);
    return {finding:timed.length+' of '+count+' rows have a duration in minutes.'+(timed.length?
      ' Longest recorded duration was '+longest+' min (row'+(events.length===1?' ':'s ')+events.map(v=>v.run).join(', ')+').':''),
      limit:'Stops can overlap or be absorbed by a buffer. Machine minutes alone cannot establish line loss.',
      next:'Check the start and restart against the output counter and the upstream queue. Reconcile overlapping intervals, then verify where good output actually stopped.'};
  }
  if(!waste||where<0||kg<0||headings.filter(h=>/\bkg\b/i.test(h)).length!==1){
    const method=studyMethod('Review this study',headings.join(' '));
    return {finding:count+' checked '+(count===1?'row':'rows')+' on this sheet.',
      limit:method?.reason??'One sheet alone cannot establish a trend or a cause.',
      next:method?.collect??'Check the units and observation window, then repeat under comparable conditions.'};
  }
  const sums=new Map<string,{name:string;grams:number}>();
  let total=0,unweighed=0,unplaced=0,uncertainType=0;
  for(const {cells} of r.rows){
    const place=groupName(cells[where]),type=kind>=0?groupName(cells[kind]):'';
    if(!cells[kg]){unweighed++;continue;}
    const grams=Math.round(Number(cells[kg])*1000);
    total+=grams;
    if(!place||missing.test(place)){unplaced++;continue;}
    if(kind>=0&&(!type||missing.test(type)))uncertainType++;
    const key=place.toLowerCase();
    const row=sums.get(key)??{name:place,grams:0};
    row.grams+=grams;sums.set(key,row);
  }
  const coverage=[unweighed?unweighed+' without a weight':'',unplaced?unplaced+' without a clear source':'',
    uncertainType?uncertainType+' with unclear type':''].filter(Boolean);
  if(coverage.length)return {
    finding:(unweighed===count?'No weights recorded':format(total)+' weighed')+' across '+count+' entries. '+coverage.join(', ')+'.',
    limit:'A missing reading is different from a measured zero. The gaps could change the priority.',
    next:'Trace the incomplete rows back to their collections. Keep unknowns blank and repeat the same collection window if necessary.'
  };
  const ranked=[...sums.values()].sort((a,b)=>b.grams-a.grams);
  if(!total)return {finding:'All recorded weights are zero.',limit:'That does not rule out uncollected waste.',next:'Check the scale and bin coverage during a known production run.'};
  if(ranked.length<2||ranked[0].grams===ranked[1].grams)return {
    finding:format(total)+' recorded. '+(ranked.length<2?'Only one location was recorded.':'Two or more locations share the largest recorded weight.'),
    limit:'There is no single leading location to prioritise.',
    next:'Compare the same product, duration and throughput at each point. Check that transfers are counted only once.'
  };
  const first=ranked[0];
  return {finding:first.name+' recorded '+format(first.grams)+' of '+format(total)+' ('+
      (100*first.grams/total).toFixed(1)+'%), the largest amount on this sheet.',
    limit:'This is a share of recorded weight. Higher volume or waste transferred from upstream could explain it.',
    next:'Trace one collection at '+first.name+' back to where it arose. Repeat with the same product and window. Compare kg per tonne processed. If the gap persists at source, investigate that operation.'};
}

// A saved link alone does not authorise sending an excerpt to the model.
export function branchReturns(row:Stream,node:string,available:Finding[]){
  const keys=row.plan.evidenceLinks?.[node]||[];
  return available.filter(f=>{
    const r=f.receipt;
    if(!r||!keys.includes(f.key)||r.node!==node||r.tree!==row.id)return false;
    const m=row.plan.materials?.find(d=>d.id===r.document&&d.origin?.node===node);
    return !!m&&JSON.stringify(m.pages[r.page]?.columns)===JSON.stringify(r.columns);
  }).sort((a,b)=>b.at-a.at);
}

