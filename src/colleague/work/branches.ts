import type {Step} from './tracker';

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
