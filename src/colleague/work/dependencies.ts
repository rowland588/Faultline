import {outline} from './branches';
import type {Plan,Stream} from './tracker';

// Only references are stored. The action tracker remains the source of truth.
export type WorkLink={node:string;stream:string;task?:string};
export type LinkedWork={
  ref:WorkLink;
  title:string;
  state:'Open'|'Waiting'|'Complete'|'Unavailable';
  who?:string;
  due?:string;
};
export const linkId=({node,stream,task}:WorkLink)=>JSON.stringify([node,stream,task]);
export const progress=(items:LinkedWork[])=>items.filter(i=>i.state==='Complete').length+' of '+items.length+' complete';
export function describe(item:LinkedWork){
  return [item.title,item.state,item.who,dueLabel(item)].filter(Boolean).join(' · ');
}

export function workSources(rows:Stream[],owner:string,customer:string){
  return rows.filter(s=>s.owner_id===owner&&s.customer===customer&&s.plan.kind!=='tree'&&!s.plan.collection&&!s.plan.deletedOn);
}

export function validLinks(plan:Plan){
  const nodes=new Set(outline(plan).slice(1).map(n=>n.id));
  const seen=new Set<string>();
  return (plan.dependencies||[]).filter(ref=>{
    if(!nodes.has(ref.node)||!ref.stream||seen.has(linkId(ref)))return false;
    seen.add(linkId(ref));
    return true;
  });
}

export function linkedWork(plan:Plan,sources:Stream[],self?:string){
  const work=new Map(sources.map(s=>[s.id,s]));
  return validLinks(plan).map((ref):LinkedWork=>{
    const row=work.get(ref.stream);
    const target=row?.id===self?plan:row?.plan;
    const task=ref.task?target?.actions.find(a=>a.id===ref.task):undefined;
    if(!row||!target||(ref.task?!task:ref.stream===self)){
      return {ref,title:'Linked work unavailable',state:'Unavailable'};
    }
    const done=task?task.done:target.status==='Complete';
    return {ref,title:task?task.what:row.title,
      state:done?'Complete':target.status==='Waiting'?'Waiting':'Open',
      who:task?.who,due:task?task.due:target.review};
  });
}

// The same explicit selection drives preview, print and the separate client window.
// Bind consent to the displayed words as well as both source IDs.
export function reviewDependencies(tree:Stream,rows:Stream[],picked:Set<string>){
  if(!picked.has(tree.id)||!picked.has(tree.id+'-tree')||!tree.plan.outcome)return [];
  const links=linkedWork(tree.plan,workSources(rows,tree.owner_id,tree.customer),tree.id);
  const conditions=tree.plan.conditions?.filter(c=>picked.has(tree.id+'-branch-'+c.id));
  return outline({...tree.plan,conditions}).slice(1).flatMap(node=>links
    .filter(item=>item.ref.node===node.id&&item.state!=='Unavailable')
    .map(item=>{
      const label=node.key+' '+node.text+' — '+describe(item);
      return {key:JSON.stringify(['dependency',tree.id,linkId(item.ref),label]),label};
    }));
}

export function dueLabel(item:LinkedWork){
  if(!item.due)return '';
  const day=new Date(item.due+'T12:00:00');
  return (item.ref.task?'Due ':'Review ')+(Number.isNaN(day.valueOf())?item.due:
    day.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}));
}

// A support link belongs to My work. Show it on the tree without silently
// converting private follow-ups into formal dependencies or counting them twice.
export function supportingWork(plan:Plan,sources:Stream[],self?:string){
  if(!self)return [];
  const nodes=outline(plan).slice(1);
  return sources.flatMap(row=>{
    const node=nodes.find(n=>row.plan.supports===self+'/'+n.id);
    if(!node||row.id===self||row.plan.deletedOn||row.plan.collection||row.plan.kind==='tree')return [];
    return [{node,row}];
  });
}

export function branchLinks(source:Stream,trees:Stream[]){
  if(!workSources([source],source.owner_id,source.customer).length)return [];
  return trees.flatMap(tree=>{
    const p=tree.plan;
    if(tree.owner_id!==source.owner_id||tree.customer!==source.customer||p.deletedOn||p.collection||p.removedTree)return [];
    const nodes=outline(p).slice(1);
    return linkedWork(p,[source],tree.id).flatMap(item=>{
      const node=nodes.find(n=>n.id===item.ref.node);
      return node&&item.ref.stream===source.id&&item.state!=='Unavailable'?[{tree,node,item}]:[];
    });
  });
}

export function addDependency(tree:Stream,source:Stream,node:string,task?:string){
  const ref={node,stream:source.id,...(task?{task}:{})};
  const p=tree.plan;
  if(p.collection||p.deletedOn||p.removedTree||!workSources([source],tree.owner_id,tree.customer).length||
    !outline(p).slice(1).some(n=>n.id===node)||(task?!source.plan.actions.some(a=>a.id===task):tree.id===source.id))
    throw Error('Select a current branch and work item in this workspace.');
  if(p.dependencies?.some(r=>linkId(r)===linkId(ref)))throw Error('Already linked.');
  return {...p,dependencies:[...(p.dependencies||[]),ref]};
}

export type BranchChange={node:string;stream?:string;revision?:number;task?:string;title:string;
  what:string;who:string;start:string;due:string;done:boolean};

export function dateText(day:string){
  return day?'Due '+new Date(day+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
}

// Bind consent to the exact label, branch, source and task. Never transfer the
// private workstream title or notes. Recalculate the path after branch selection.
export function reviewBranchWork(tree:Stream,rows:Stream[],picked:Set<string>){
  if(!picked.has(tree.id)||!picked.has(tree.id+'-tree')||!tree.plan.outcome||tree.plan.deletedOn||tree.plan.removedTree)return [];
  const conditions=tree.plan.conditions?.filter(c=>picked.has(tree.id+'-branch-'+c.id));
  const sources=workSources(rows,tree.owner_id,tree.customer);
  return supportingWork({...tree.plan,conditions},sources,tree.id).flatMap(({row,node})=>
    row.plan.actions.flatMap(task=>{
      if(tree.plan.dependencies?.some(d=>d.node===node.id&&d.stream===row.id&&d.task===task.id))return [];
      const label=node.key+' '+node.text+' — '+[task.what,task.who,dateText(task.due),
        task.done?'Complete':row.plan.status==='Waiting'?'Waiting':'Open'].filter(Boolean).join(' · ');
      return [{key:JSON.stringify(['branch-work',tree.id,node.id,row.id,task.id,label]),label}];
    }));
}
