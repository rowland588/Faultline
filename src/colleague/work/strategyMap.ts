import {levelText,openBlocks} from './treeProgress';
import {resultLines} from './branchResults';
import {customerKey} from '../../lib/customers';
import {outline} from './branches';
import {gradeFor,gradeLabel} from './grade';
import {describe,linkedWork,workSources} from './dependencies';
import type {Proof} from './reviewFiles';
import {hasLiveTree,type Stream} from './tracker';

// One independent record per customer, containing references only. A tree can
// support several other trees. The path belongs to the viewer, never the record.
export type RouteLink={parent:string;branch:string;child:string;focus:string};
export type MapConfig={master?:string;links:RouteLink[]};
export const routeKey=(e:RouteLink)=>JSON.stringify([e.parent,e.branch,e.child,e.focus]);
export type MapPoint={blocked?:boolean;lines?:string[];id:string;label:string;text:string;condition:string;status:string;work:string[];results?:string[];proof:Proof[]};
export type MapTree={level?:string;id:string;title:string;points:MapPoint[]};
export type Strategy={trees:MapTree[];links:RouteLink[];master?:string};

export function points(row:Stream){
  const steps=new Map(row.plan.steps?.map(s=>[s.id,s.condition]));
  return outline(row.plan).filter(n=>n.text.trim()).map(n=>({
    id:n.id,label:n.id==='purpose'?'Goal':n.key,text:n.text,
    condition:steps.get(n.id)??n.id,
  }));
}

// The reviewed names, branch numbers and wording must still match even
// when a writer changed the plan without incrementing its revision.
export function sameLinkSource(reviewed:Stream[],fresh:Stream[],id:string){
  const before=reviewed.find(row=>row.id===id),now=fresh.find(row=>row.id===id);
  return !!before&&!!now&&before.owner_id===now.owner_id&&before.customer===now.customer&&
    before.revision===now.revision&&before.title===now.title&&hasLiveTree(before.plan)&&hasLiveTree(now.plan)&&
    JSON.stringify(points(before))===JSON.stringify(points(now));
}

export function activeTrees(rows:Stream[],owner:string,client:string){
  return rows.filter(s=>!!owner&&!!client&&s.owner_id===owner&&s.customer===customerKey(client)&&!s.plan.collection&&
    !s.plan.deletedOn&&!s.plan.removedTree&&(s.plan.kind==='tree'||s.plan.outcome?.trim()||s.plan.conditions?.length));
}

export function reaches(links:RouteLink[],from:string,to:string){
  const seen=new Set<string>(),todo=[from];
  while(todo.length){
    const id=todo.pop();if(!id)continue;
    if(id===to)return true;
    if(seen.has(id))continue;
    seen.add(id);
    for(const e of links)if(e.parent===id)todo.push(e.child);
  }
  return false;
}

export function validateLink(trees:MapTree[],links:RouteLink[],e:RouteLink){
  const from=trees.find(t=>t.id===e.parent),to=trees.find(t=>t.id===e.child);
  if(!from?.points.some(p=>p.id===e.branch)||!to?.points.some(p=>p.id===e.focus))
    throw Error('A branch is unavailable. Reopen the map to check it.');
  if(links.some(l=>routeKey(l)===routeKey(e)))throw Error('These branches are already linked.');
  if(reaches(links,e.child,e.parent))throw Error('That would create a loop. Choose a different tree.');
}

export function buildStrategy(rows:Stream[],owner:string,client:string,config:MapConfig,files:Map<string,Proof>):Strategy{
  const personal=workSources(rows,owner,customerKey(client));
  const trees=activeTrees(rows,owner,client).map(row=>{
    const work=linkedWork(row.plan,personal,row.id);
    return {id:row.id,title:row.title,level:levelText(row.plan,false),points:points(row).map(n=>({
      ...n,blocked:openBlocks(row.plan,n.id).length>0,
      lines:[...new Set(openBlocks(row.plan,n.id).flatMap(b=>b.publicLine?[b.publicLine]:[]))],results:resultLines(row.plan.readings||[],n.id,n.text),status:gradeLabel(gradeFor(row.plan,n.id)),
      work:work.filter(w=>w.ref.node===n.id&&w.state!=='Unavailable').map(describe),
      proof:(row.plan.evidenceLinks?.[n.id]||[]).flatMap(k=>files.get(k)??[]),
    }))};
  });
  const links:RouteLink[]=[];
  for(const e of config.links){
    try{validateLink(trees,links,e);links.push(e);}catch{ /* Preserve unavailable refs on disk for restore. */ }
  }
  return {trees,links,master:trees.some(t=>t.id===config.master)?config.master:undefined};
}

// When entering a wider tree from a particular route, replace just that route.
// All other appearances of the supported work remain where they were.
export function connect(cfg:MapConfig,trees:MapTree[],edge:RouteLink,via?:RouteLink,above=false):MapConfig{
  let links=[...cfg.links];
  if(via){
    if(!above||via.child!==edge.child||!links.some(e=>routeKey(e)===routeKey(via)))throw Error('The path changed. Reopen it.');
    links=links.filter(e=>routeKey(e)!==routeKey(via));
    const upper={...via,child:edge.parent,focus:'purpose'};
    validateLink(trees,links,upper);
    links.push(upper);
  }
  validateLink(trees,links,edge);
  links.push(edge);
  return {links,master:above&&!via&&cfg.master===edge.child?edge.parent:cfg.master};
}

export const pickId=(tree:string,node:string,type:string,i=0)=>JSON.stringify([tree,node,type,i]);
// A selection belongs to the exact wording and numbers the user reviewed.
export const resultPick=(tree:string,node:string,line:string,i:number)=>pickId(tree,JSON.stringify([node,line]),'result',i);
// Strip private fields before opening the client window. Even a selected
// finding cannot carry a callback to its private source into the room.
export function forRoom(map:Strategy,picked:Set<string>):Strategy{
  const trees=map.trees.filter(t=>picked.has(pickId(t.id,'','tree'))).map(t=>({
    id:t.id,title:t.title,level:t.level&&picked.has(pickId(t.id,t.level,'level'))?t.level:undefined,points:t.points.map(n=>({
      id:n.id,label:n.label,text:n.text,condition:n.condition,
      lines:n.lines?.filter(line=>picked.has(pickId(t.id,JSON.stringify([n.id,line]),'obstacle'))),
      status:picked.has(pickId(t.id,n.id,'grade'))?n.status:'',
      results:(n.results||[]).filter((line,i)=>picked.has(resultPick(t.id,n.id,line,i))),
      work:n.work.filter((_,i)=>picked.has(pickId(t.id,n.id,'work',i))),
      proof:n.proof.flatMap((f,i)=>picked.has(pickId(t.id,n.id,'file',i))?
        [{name:f.name,excerpt:f.excerpt,original:f.original}]:[]),
    })),
  }));
  const ids=new Set(trees.map(t=>t.id));
  return {trees,links:map.links.filter(e=>ids.has(e.parent)&&ids.has(e.child)),master:map.master&&ids.has(map.master)?map.master:undefined};
}

// Longest ancestry determines the level. A shared tree occupies one card,
// even when two routes meet it at different depths. No per-path expansion.
export function strategyLayout(map:Strategy){
  const levels=new Map<string,number>();
  const children=new Map<string,string[]>();
  const parents=new Map<string,string[]>();
  for(const e of map.links){
    children.set(e.parent,[...(children.get(e.parent)||[]),e.child]);
    parents.set(e.child,[...(parents.get(e.child)||[]),e.parent]);
  }
  const remaining=new Map(map.trees.map(t=>[t.id,parents.get(t.id)?.length||0]));
  const queue=map.trees.filter(t=>!remaining.get(t.id)).map(t=>t.id);
  for(let i=0;i<queue.length;i++){
    const id=queue[i];
    for(const other of children.get(id)||[]){
      levels.set(other,Math.max(levels.get(other)||0,(levels.get(id)||0)+1));
      const n=(remaining.get(other)||1)-1;
      remaining.set(other,n);
      if(!n)queue.push(other);
    }
  }
  const groups:MapTree[][]=[];
  const separate:MapTree[]=[];
  for(const tree of map.trees){
    if(!parents.has(tree.id)&&!children.has(tree.id)&&tree.id!==map.master){separate.push(tree);continue;}
    const level=levels.get(tree.id)||0;
    (groups[level]??=[]).push(tree);
  }
  const W=288,H=124,dx=332,dy=210;
  const columns=Math.max(1,...groups.map(row=>row.length),Math.min(3,separate.length));
  const width=columns*dx;
  const cards=new Map<string,{x:number;y:number;tree:MapTree;section:string}>();
  function add(row:MapTree[],y:number,section:string){
    const weight=(tree:MapTree)=>{
      const upstream=parents.get(tree.id)||[];
      return upstream.reduce((sum,id)=>sum+(cards.get(id)?.x||0),0)/Math.max(upstream.length,1);
    };
    row.sort((a,b)=>weight(a)-weight(b)||Number(b.id===map.master)-Number(a.id===map.master)||a.title.localeCompare(b.title));
    row.forEach((tree,i)=>cards.set(tree.id,{tree,x:(width-row.length*dx)/2+i*dx+(dx-W)/2,y,section}));
  }
  groups.forEach((row,i)=>add(row,20+i*dy,i?'Supporting tree':'Top level'));
  const split=groups.length?groups.length*dy-22:0;
  for(let i=0;i<separate.length;i+=3)add(separate.slice(i,i+3),split+50+Math.floor(i/3)*(H+22),'Independent');
  const height=Math.max(1,...[...cards.values()].map(c=>c.y+H+20));
  return {cards,width,height,W,H,split:separate.length?split:undefined};
}
