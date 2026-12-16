import {outline} from './branches';
import {linkedWork,supportingWork} from './dependencies';
import {gradeFor,gradeLabel} from './grade';
import type {Plan,Stream} from './tracker';

// Only aggregate private links. Never serialize a file key, file name, task
// description, attachment contents or independent workstream into tree chat.
export function branchContext(plan:Plan,selected:string,sources:Stream[],self?:string){
  const nodes=outline(plan);
  const focus=nodes.find(n=>n.id===selected);
  if(selected&&!focus)return [];
  const linked=linkedWork(plan,sources,self);
  const support=supportingWork(plan,sources,self);
  return nodes.filter(n=>!focus||focus.key==='root'||focus.id===n.id||n.key.startsWith(focus.key+'.')).map(n=>{
    const grade=gradeFor(plan,n.id);
    const items=linked.filter(x=>x.ref.node===n.id);
    const files=new Set(plan.evidenceLinks?.[n.id]||[]);
    const pins=(plan.pins||[]).filter(p=>!p.closed&&(p.node===n.id||(!p.node&&n.key==='root'))&&(p.kind==='Observation'||p.kind==='Evidence'));
    return {key:n.key,label:n.text,grade:grade?gradeLabel(grade):undefined,gradedOn:grade?.day,
      fileLinks:files.size,observations:pins.length,
      dependencies:items.map(x=>x.state),personalLinks:support.filter(x=>x.node.id===n.id).length};
  });
}
export type BranchFacts=ReturnType<typeof branchContext>;
export function branchSummary(b:BranchFacts[number]){
  const waiting=b.dependencies.filter(x=>x==='Waiting').length;
  const missing=b.dependencies.filter(x=>x==='Unavailable').length;
  const done=b.dependencies.filter(x=>x==='Complete').length;
  return [b.key+' · '+b.label,b.grade?b.grade+' ('+b.gradedOn+')':'No grade recorded',
    b.fileLinks?b.fileLinks+' evidence link'+(b.fileLinks===1?'':'s')+' (contents unchecked)':'No file linked directly',
    b.observations?b.observations+' evidence or observation notes':'',
    b.dependencies.length?done+' of '+b.dependencies.length+' dependencies complete':'',
    waiting?waiting+' waiting':'',missing?missing+' unavailable':'',
    b.personalLinks?b.personalLinks+' private follow-up links':''].filter(Boolean).join(' · ');
}
export function inspectBranch(command:string,branches:BranchFacts,notes?:string){
  if(!branches.length)return;
  const evidence=/^(what evidence do we have|show me the evidence|what (has )?changed)$/.test(command);
  const status=/^(how far have we got|what is the status|what['’]s the status|what does this branch depend on|show (me )?(the )?dependencies)$/.test(command);
  if(!evidence&&!status)return;
  const main=branches[0];
  const children=branches.slice(1).filter(b=>b.grade||b.fileLinks||b.observations||b.dependencies.length||b.personalLinks);
  const lines=[branchSummary(main),...children.slice(0,5).map(n=>'Below · '+branchSummary(n))];
  if(children.length>5)lines.push('Showing 5 of '+children.length+' branches with records below.');
  if(notes&&!notes.startsWith('No matching'))lines.push(notes);
  if(command.includes('changed'))lines.push('This is the current position. A change needs an earlier comparable record.');
  return lines.join('\n');
}
