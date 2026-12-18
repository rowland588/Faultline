import {outline} from './branches';
import {emptyPlan,type Plan,type Stream} from './tracker';

export type Obstacle={
  id:string; nodes:string[]; reason:string; publicLine?:string;
  events:{at:string;closed:boolean}[];
};
type Award={
  id:string;at:string;level:number;title:string;basis:ReturnType<typeof outline>;
  checks:{id:string;proof:string;links:string[]}[];
  withdrawn?:string;
};
export type Progress={
  obstacles?:Obstacle[];
  target?:number;
  awards?:Award[];
  predecessor?:{tree:string;award:string;level:number};
};

export function openBlocks(plan:Plan,node?:string){
  return (plan.obstacles||[]).filter(b=>!b.events[b.events.length-1]?.closed&&(!node||b.nodes.includes(node)));
}
export function block(plan:Plan,nodes:string[],reason:string,line:string,existing?:string){
  const ids=new Set(outline(plan).filter(n=>n.text.trim()).map(n=>n.id));
  if(!nodes.length||nodes.some(n=>!ids.has(n))||!reason.trim()||reason.length>500||line.length>180)
    throw Error('Choose an existing point and describe the obstacle.');
  const item:Obstacle={id:existing||crypto.randomUUID(),nodes:[...new Set(nodes)],reason:reason.trim(),
    publicLine:line.trim()||undefined,events:[{at:new Date().toISOString(),closed:false}]};
  const list=plan.obstacles||[];
  return existing?list.map(b=>b.id===existing?{...item,events:b.events}:b):[...list,item];
}
export function toggleBlock(plan:Plan,id:string){
  return plan.obstacles?.map(b=>b.id===id?{...b,events:[...b.events,{at:new Date().toISOString(),closed:!b.events[b.events.length-1]?.closed}]}:b);
}
export function awardOf(p:Plan){
  const last=p.awards?.[p.awards.length-1];
  return last&&!last.withdrawn&&last.level===p.target?last:undefined;
}
export function needsReview(p:Plan){
  const a=awardOf(p);
  if(!a)return false;
  const now=outline(p);
  return !!openBlocks(p).length||now.length!==a.basis.length||now.some((n,i)=>{
    const old=a.basis[i];
    return n.id!==old.id||n.text!==old.text||n.key!==old.key;
  });
}
export function levelText(p:Plan,privateView=true){
  const last=awardOf(p);
  if(!p.target)return '';
  if(!last)return 'Working towards Level '+p.target;
  return 'Level '+last.level+' achieved · '+last.at.slice(0,10)+(privateView&&needsReview(p)?' · Review current position':'');
}
export function confirmLevel(row:Stream,notes:Map<string,string>):Award[]{
  const p=row.plan;
  if(!p.target||!Number.isSafeInteger(p.target)||p.target<1||!p.outcome?.trim()||!p.conditions?.length||openBlocks(p).length||awardOf(p))
    throw Error('Check the target, conditions and open blockers first.');
  const checks=p.conditions.map(c=>{
    const proof=notes.get(c.id)?.trim();
    if(!proof||proof.length>360||!c.text.trim())throw Error('Record what demonstrates each condition in practice.');
    return {id:c.id,proof,links:[...p.evidenceLinks?.[c.id]||[]]};
  });
  return [...p.awards||[],{id:crypto.randomUUID(),at:new Date().toISOString(),title:row.title,
    level:p.target,basis:outline(p),checks}];
}
// The next tree starts from the agreed conditions only. Never spread the old
// plan, its private notes, tasks, file links, approval decisions or grades.
export function nextStage(row:Stream):Plan{
  const a=awardOf(row.plan);
  if(!a||needsReview(row.plan))throw Error('Review the current standard first.');
  return {...emptyPlan(),kind:'tree',outcome:row.plan.outcome,
    predecessor:{tree:row.id,award:a.id,level:a.level},
    conditions:row.plan.conditions?.map(c=>({id:crypto.randomUUID(),text:c.text}))};
}
export function checkPredecessor(p:Plan,rows:Stream[]){
  const from=p.predecessor;
  if(!from)return;
  const row=rows.find(r=>r.id===from.tree);
  if(!row||row.plan.deletedOn||row.plan.removedTree||awardOf(row.plan)?.id!==from.award||needsReview(row.plan))
    throw Error('The previous tree changed. Reopen it before continuing.');
}
