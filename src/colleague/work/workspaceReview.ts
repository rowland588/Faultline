import {todayISO} from '../../lib/weeks';
import {outline} from './branches';
import {branchContext} from './branchContext';
import {memory} from './continuity';
import {workSources} from './dependencies';
import type {Stream} from './tracker';

export const sections={
  due:'Due now', waiting:'Blocked work', gaps:'Evidence gaps', impact:'Outcome checks',
  changes:'Recent changes', next:'Upcoming actions'
};
export type Section=keyof typeof sections;
export const tools={none:'No calculator',variance:'Actual vs plan',yield:'Good output / input',rate:'Units per running hour',loss:'Waste per tonne'};
export type Tool=keyof typeof tools;
export type Layout={first:string;cards:Section[];tool:Tool};
export const standard:Layout={first:'work',cards:['due','waiting','gaps','impact','changes','next'],tool:'none'};
export function layout(value:unknown,areas:readonly string[]):Layout|undefined{
  if(!value||typeof value!=='object')return;
  const {first,cards,tool}=value as Layout;
  if(!areas.includes(first)||!Array.isArray(cards)||cards.length<1||cards.length>Object.keys(sections).length||
    new Set(cards).size!==cards.length||cards.some(c=>typeof c!=='string'||!Object.prototype.hasOwnProperty.call(sections,c))||
    typeof tool!=='string'||!Object.prototype.hasOwnProperty.call(tools,tool))return;
  return {first,cards:[...cards],tool};
}
export const inputs={variance:['Actual units','Planned units'],yield:['Good kg','Input kg'],rate:['Units made','Running minutes'],loss:['Waste kg','Processed kg']};
export function result(tool:Exclude<Tool,'none'>,a:string,b:string){
  if(!a.trim()||!b.trim())return 'Enter both values.';
  const x=Number(a),y=Number(b);
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<=0)return 'Check the quantities. The second value must be positive.';
  if((tool==='yield'||tool==='loss')&&x>y)return 'Check units and period. The part exceeds the total.';
  const n=tool==='variance'?x-y:x/y*(tool==='rate'?60:tool==='loss'?1000:100);
  if(!Number.isFinite(n))return 'Check the range of the inputs.';
  return n.toLocaleString('en-GB',{maximumFractionDigits:2})+({variance:' units vs plan',yield:'% yield',rate:' units/hour',loss:' kg/tonne'})[tool];
}
export type Focus={row:Stream;branch?:boolean;node?:string;label:string;detail:string;date?:string};
export function reviewWorkspace(rows:Stream[],owner:string,customer:string,today=todayISO()){
  const active=rows.filter(s=>s.owner_id===owner&&s.customer===customer&&!s.plan.collection&&!s.plan.deletedOn);
  const personal=workSources(active,owner,customer);
  const buckets:Record<Section,Focus[]>={due:[],waiting:[],gaps:[],impact:[],changes:[],next:[]};
  const trees=active.flatMap(row=>{
    const p=row.plan;
    if(p.removedTree||!p.conditions?.length)return [];
    const branches=branchContext(p,'',personal,row.id).slice(1);
    const ids=new Map(outline(p).map(n=>[n.key,n.id]));
    for(const b of branches){
      const node=ids.get(b.key);
      const item={row,node,branch:true,label:b.label,detail:row.title+' · '+b.key};
      if(!b.label.trim())continue;
      if(!b.fileLinks&&!b.observations&&(!b.key.includes('.')||b.grade))
        buckets.gaps.push({...item,detail:item.detail+' · No direct evidence linked'});
      if(b.dependencies.some(v=>v==='Waiting'||v==='Unavailable'))
        buckets.waiting.push({...item,detail:item.detail+' · Check dependencies'});
      if(b.gradedOn)buckets.changes.push({...item,date:b.gradedOn,detail:item.detail+' · Grade '+b.grade});
    }
    return [{title:row.title,branches}];
  });
  for(const row of active){
    const p=row.plan;
    const tree=p.kind==='tree';
    const kind=tree?'Meeting action':'Private action';
    if(!tree&&p.status==='Waiting')buckets.waiting.push({row,label:row.title,detail:p.next||'Waiting for an update'});
    const schedule=(label:string,date:string,detail:string)=>
      buckets[date&&date<=today?'due':'next'].push({row,label,date,detail});
    if(!tree&&p.review&&p.status!=='Complete')schedule(row.title,p.review,'Private review');
    for(const a of p.actions){
      if(a.done)buckets.impact.push({row,label:a.what,detail:row.title+' · Done. Check the measured result.'});
      else schedule(a.what,a.due,[row.title,kind,a.who].filter(Boolean).join(' · '));
    }
    if(p.history[0])buckets.changes.push({row,label:row.title,date:p.history[0].at.slice(0,10),detail:tree?'Tree updated':'Workstream updated'});
    for(const m of memory(p).filter(m=>!m.detached&&m.p.reading).slice(0,2))
      buckets.changes.push({row,label:row.title,date:todayISO(new Date(m.p.at)),detail:m.detail});
  }
  for(const key of ['next','due'] as const)buckets[key].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
  buckets.changes.sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const summary=(Object.keys(sections) as Section[]).flatMap(k=>{
    const group=buckets[k];
    return group.length?[sections[k]+' ('+group.length+') · '+[group[0].label,group[0].detail,group[0].date].filter(Boolean).join(' · ')]:[];
  }).join('\n')||'I found no dated priorities or review points in the saved work.';
  return {buckets,trees,summary};
}

// The only executable view is composed from registered cards and calculators.
// Suggestions for new software leave this boundary as a reviewed text brief.
export const capabilities={
  work:'Workstreams, actions, calendar, Gantt, review dates',
  plans:'Visual branches, evidence links, grades, dependencies, A3 and proposed edits',
  files:'Workbook analysis and dashboards',walks:'Walks and captured observations',
  chats:'Customer conversations',site:'Projects, lines and tools',documents:'Forms and reports',
  artifacts:'Created HTML, dashboards and tools',evidence:'Findings, video and presentations'
};
export function designPrompt(question:string,current:Layout,area:string){
  return `You are Luna. Review the UX of the requested feature against this capability list. You cannot inspect source code, change production, send messages or see user records. Identify a specific friction as a hypothesis, a proposed change and a measurable acceptance check. If the user asks to customise a workspace, propose a preview using only allowed identifiers. Return JSON {"proposal":"plain text with a test, no personal details","view":{"first":"area key","cards":["card key"],"tool":"tool key"}}. Omit view if unsuitable. Use the current layout as a starting point. Cards have no duplicates and at least one must remain. No HTML or executable code.\n`+
    JSON.stringify({area,capabilities,sections,tools,current,question});
}
export function proposal(raw:string){
  const data=JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')) as {proposal?:unknown;view?:unknown};
  if(!data||typeof data.proposal!=='string'||!data.proposal.trim()||data.proposal.length>3200)throw Error('Invalid proposal');
  const view=layout(data.view,Object.keys(capabilities));
  if(data.view&&!view)throw Error('Unsupported layout');
  return {proposal:data.proposal,view};
}
