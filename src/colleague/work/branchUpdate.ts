import {branchRows} from './branches';
import {workSources} from './dependencies';
import type {Stream,Task} from './tracker';

type Field='finding'|'next'|'action';
type Choice={id:string;field:Field;text:string};

// A selected condition is context, never consent to present its supporting work.
// A saved choice expires if either record changes. Only the displayed words
// are copied into the board. References remain in the private draft.
export function branchUpdate(tree:Stream,rows:Stream[],condition:string,steps:string[],picked:Set<string>){
  const choices:Choice[]=[];
  const p=tree.plan;
  const sources=workSources(rows,tree.owner_id,tree.customer);
  const seen=new Set<string>();
  const active=!p.deletedOn&&!p.removedTree&&!p.collection&&p.conditions?.some(c=>c.id===condition);
  const nodes=active?[{id:condition,what:''},...branchRows(p.steps||[],condition)
    .filter(({node})=>steps.includes(node.id)).map(({node})=>node)]:[];
  for(const node of nodes){
    const add=(source:Stream,field:Field,value?:string,task='')=>{
      if(!value?.trim())return;
      const ref=JSON.stringify([source.id,field,task]);
      if(seen.has(ref))return;
      seen.add(ref);
      const id=JSON.stringify(['delivery',tree.id,tree.revision,condition,node.id,source.revision,ref]);
      choices.push({id,field,text:node.what?node.what+' — '+value:value});
    };
    const action=(source:Stream,a:Task)=>add(source,'action',[
      a.what,a.who||'Unassigned',a.due&&'Due '+a.due,
      a.done?'Complete':source.plan.status==='Waiting'?'Waiting':'Open'
    ].filter(Boolean).join(' · '),a.id);
    if(p.kind==='tree')for(const a of p.actions)if(a.condition===node.id)action(tree,a);
    for(const source of sources){
      if(source.id===tree.id)continue;
      const work=source.plan;
      if(work.supports===tree.id+'/'+node.id){
        add(source,'finding',work.finding);
        add(source,'next',work.next);
        for(const a of work.actions)action(source,a);
      }
      // An individual dependency never grants visibility of its sibling tasks
      // or the workstream narrative. A whole-stream link keeps its own scope.
      for(const link of p.dependencies||[]){
        if(link.node!==node.id||link.stream!==source.id)continue;
        for(const a of work.actions)if(!link.task||a.id===link.task)action(source,a);
      }
    }
  }
  const selected=(field:Field)=>choices.filter(c=>c.field===field&&picked.has(c.id)).map(c=>c.text);
  return {choices,update:{finding:selected('finding').join('\n'),next:selected('next').join('\n'),actions:selected('action')}};
}
