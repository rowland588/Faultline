import {useState} from 'react';
import {gradeFor,gradeLabel} from './grade';
import {useReviewEvidence,type Proof} from './reviewFiles';
import type {Stream} from './tracker';

import {branchRows,outline} from './branches';
import {DirectorBoard,display,fields,type Update} from './DirectorBoard';
import './director.css';

// Follow only explicit links to a matching record. Never look up a customer by display title.
export function directorUpdate(row:Stream,rows:Stream[],files:Map<string,Proof>){
  const p=row.plan;
  const linked=rows.filter(s=>s.customer===row.customer&&s.owner_id===row.owner_id&&!s.plan.collection)
    .flatMap(s=>(s.plan.steps||[]).filter(a=>s.id+'/'+a.id===p.supports).map(a=>({s,a})));
  const source=linked.length===1?linked[0]:undefined;
  const step=source?.a;
  const condition=source?.s.plan.conditions?.find(c=>c.id===step?.condition);
  const grade=source&&gradeFor(source.s.plan,source.a.id);
  const keys=new Set([...(p.evidenceLinks?.work||[]),
    ...outline(p).flatMap(n=>p.evidenceLinks?.[n.id]||[]),
    ...(source?.s.plan.evidenceLinks?.[source.a.id]||[]),
    ...(source&&condition?source.s.plan.evidenceLinks?.[condition.id]||[]:[])]);
  const proof=[...keys].flatMap(key=>{
    const file=files.get(key);
    return file?[{key,file}]:[];
  });
  return {
    summary:{title:row.title,status:p.status,need:[condition?.text,step?.what].filter(Boolean).join(' → '),
      progress:grade?gradeLabel(grade)+' · '+grade.day:'',finding:p.finding||'',next:p.next,review:p.review},
    actions:p.actions.map(a=>({id:a.id,label:[a.what,a.who,a.start&&'From '+a.start,a.due&&'Due '+a.due,a.done?'Complete':'Open'].filter(Boolean).join(' · ')})),
    proof,missing:keys.size-proof.length,unlinked:!!p.supports&&!source
  };
}

export function DirectorReview({rows,client,owner,show,tree,edit}:{
  rows:Stream[];client:string;owner:string;show:(w:Window)=>void;tree:(s:Stream)=>void;edit:(s:Stream)=>void;
}){
  const [picked,setPicked]=useState(new Set<string>());
  const [preview,setPreview]=useState<Update[]>();
  const [error,setError]=useState('');
  const files=useReviewEvidence(client,owner,true);
  const key=(s:Stream,kind:string,k='')=>JSON.stringify([s.id,s.revision,kind,k]);
  const choose=(id:string,name:string)=><label key={id} className="mw-check">
    <input type="checkbox" checked={picked.has(id)} onChange={e=>{
      const next=new Set(picked);if(e.target.checked)next.add(id);else next.delete(id);setPicked(next);
    }}/>{name}</label>;
  const work=rows.filter(s=>s.plan.kind!=='tree'&&!s.plan.collection);
  const trees=rows.filter(s=>!s.plan.collection&&s.plan.outcome?.trim()&&s.plan.conditions?.some(c=>c.text.trim()));
  const updates:Update[]=[];
  const cards=work.map(s=>{
    const {summary,proof,actions,missing,unlinked}=directorUpdate(s,rows,files);
    const included=picked.has(key(s,'summary'));
    if(included)updates.push({...summary,actions:actions.filter(a=>picked.has(key(s,'action',a.id))).map(a=>a.label),
      proof:proof.filter(f=>picked.has(key(s,'file',f.key))).map(f=>f.file)});
    return <section key={s.id} className="dr-item">
      <small>{summary.status}</small><h3>{s.title}</h3>
      {fields(summary).map(([label,text])=>text?<p key={label}><b>{label}</b> · {text}</p>:null)}
      {unlinked&&<p>Check the business link before presenting.</p>}
      <div className="dr-tools">{choose(key(s,'summary'),'Include this update')}
        <button onClick={()=>edit(s)}>Edit workstream</button></div>
      {!!missing&&<p>{missing} linked items unavailable. Excluded from this review.</p>}
      {included&&<>
        {!!actions.length&&<details><summary>Choose individual actions ({actions.length})</summary>
          {actions.map(a=>choose(key(s,'action',a.id),a.label))}
        </details>}
        <h4>Linked evidence</h4>
        {!proof.length&&!missing&&<p>Use the evidence section below to include a separate finding.</p>}
        {proof.map(f=>choose(key(s,'file',f.key),'Show '+f.file.name+(f.file.original?' (whole file)':'')))}
      </>}
    </section>;
  });
  const branches=trees.map(s=>{
    const p=s.plan;
    return <section key={s.id} className="dr-item">
      <small>Lever Tree</small><h3>{s.title}</h3><p>{p.outcome}</p>
      <button onClick={()=>tree(s)}>Present tree · {s.title}</button>
      {p.conditions?.filter(c=>c.text.trim()).map(c=>{
        const included=picked.has(key(s,'condition',c.id));
        const steps=branchRows(p.steps||[],c.id).filter(r=>r.node.what.trim());
        const selected=steps.filter(({node})=>picked.has(key(s,'step',node.id)));
        const grade=(id:string)=>gradeLabel(gradeFor(p,id));
        const proofKeys=[...new Set(['purpose',c.id,...selected.map(({node})=>node.id)].flatMap(id=>p.evidenceLinks?.[id]||[]))];
        const evidence=proofKeys.flatMap(k=>{
          const file=files.get(k);
          return file?[{file,id:key(s,'condition-file',JSON.stringify([c.id,k]))}]:[];
        });
        if(included)updates.push({title:c.text,status:'Business condition',need:p.outcome||'',progress:grade(c.id),
          finding:'',next:'',review:'',actions:[],steps:selected.map(({node})=>({label:node.what,progress:grade(node.id)})),
          proof:evidence.filter(e=>picked.has(e.id)).map(e=>e.file)});
        return <div className="dr-branch" key={c.id}>
          {choose(key(s,'condition',c.id),[c.text,grade(c.id)].filter(Boolean).join(' · '))}
          {included&&<div>
            {steps.length>0&&<h4>Proposed steps</h4>}
            {steps.map(({node,path})=>choose(key(s,'step',node.id),[path+' '+node.what,grade(node.id)].filter(Boolean).join(' · ')))}
            {!!proofKeys.length&&<h4>Evidence for this selection</h4>}
            {evidence.map(({file,id})=>choose(id,'Show '+file.name+(file.original?' (whole file)':'')))}
            {evidence.length<proofKeys.length&&<p>Some linked evidence is unavailable and will be excluded.</p>}
          </div>}
        </div>;
      })}
    </section>;
  });
  const selectedFiles=[...files].filter(([k])=>picked.has('file:'+k)).map(([,file])=>file);
  if(selectedFiles.length)updates.push({title:'Selected evidence',status:'Findings',need:'',progress:'',finding:'',next:'',review:'',actions:[],proof:selectedFiles});
  const incomplete=updates.some(u=>!fields(u).some(([,text])=>text)&&!u.actions.length&&!u.proof.length);
  const top=()=>document.querySelector('dialog.mw-space[open]')?.scrollTo(0,0);
  if(preview)return <>
    <div className="dr-controls"><h3>Private preview</h3>
      <button onClick={()=>{setPreview(undefined);setError('');top();}}>Change selection</button>
      <button className="mw-main" onClick={()=>{
        const view=display(client,preview);if(view)show(view);else setError('Allow pop-ups to present the review.');
      }}>Approve and present</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    <DirectorBoard client={client} updates={preview}/>
  </>;
  return <div className="dr-prepare">
    <h3>Director review</h3>
    <p>Choose the work, business conditions and evidence to show. Notes and unselected actions stay private.</p>
    {!trees.length&&!work.length&&!files.size&&<p>No updates available yet. Build a Lever Tree, save a finding in Evidence or add a workstream.</p>}
    <div className="dr-columns">
      {!!work.length&&<div><h4>My work</h4>{cards}</div>}
      {!!trees.length&&<div><h4>Business conditions</h4>{branches}</div>}
    </div>
    {!!files.size&&<details><summary>Choose separate evidence ({files.size})</summary>
      {[...files].map(([k,f])=>choose('file:'+k,f.name+(f.original?' (whole file)':'')))}
    </details>}
    <div className="dr-controls">
      {incomplete&&<span>Choose an action or evidence for the empty update, or add a finding.</span>}
      <button className="mw-main" disabled={!updates.length||incomplete} onClick={()=>{setPreview(updates);top();}}>Preview updates ({updates.length})</button>
    </div>
  </div>;
}
