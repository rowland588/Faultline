import type {Step,Plan} from './tracker';

export function branchRows(steps:Step[],condition:string) {
  const rows:{node:Step;path:string;children:boolean}[]=[];
  const visit=(parent?:string,prefix='')=>{
    steps.filter(a=>a.condition===condition && a.parent===parent).forEach((node,j)=>{
      const path=prefix+(j+1);
      rows.push({node,path,children:steps.some(a=>a.parent===node.id)});
      visit(node.id,path+'.');
    });
  };
  visit();
  return rows;
}

export function branchLabels(steps:Step[],condition:string,index:number){
  const rows=branchRows(steps,condition);
  if(!rows.some(r=>r.children))return rows.map(r=>r.node.what);
  return rows.map(({node,path})=>(index+1)+'.'+path+' '+node.what.replace(/^\d+(?:\.\d+)+\s+/,''));
}

export function outline(p:Plan){
  const nodes=[{key:'root',id:'purpose',text:p.outcome||''}];
  (p.conditions||[]).forEach((c,i)=>{
    nodes.push({key:String(i+1),id:c.id,text:c.text});
    for(const {node,path} of branchRows(p.steps||[],c.id)){
      nodes.push({key:(i+1)+'.'+path,id:node.id,text:node.what});
    }
  });
  return nodes;
}

// Append a whole branch to the destination. The node IDs also identify its
// evidence, dependencies and unconfirmed uploads, regardless of numbering.
export function moveBranch(steps:Step[],id:string,destination:string):Step[]{
  const root=steps.find(s=>s.id===id);
  if(!root||root.condition===destination)return steps;
  const moved=new Set([id]);
  // branchRows visits parents before their children, even after an insertion.
  for(const {node} of branchRows(steps,root.condition)){
    if(node.parent&&moved.has(node.parent))moved.add(node.id);
  }
  const branch=steps.filter(s=>moved.has(s.id)).map(s=>({
    ...s,condition:destination,parent:s.id===id?undefined:s.parent,
  }));
  return [...steps.filter(s=>!moved.has(s.id)),...branch];
}
