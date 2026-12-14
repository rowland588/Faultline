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
