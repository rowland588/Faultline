import {branchUpdate} from './branchUpdate';
import {useState} from 'react';
import {PackCover,PackDownload,usePack,workspaceChoices} from './PackEditor';
import {gradeFor,gradeLabel} from './grade';
import {showProof,type Proof} from './reviewFiles';
import type {Stream} from './tracker';

import {branchRows,outline} from './branches';
import {DirectorBoard,display,fields,type Update} from './DirectorBoard';
import './director.css';

// Follow only explicit links to a matching record. Never look up a customer by display title.
export function directorUpdate(row:Stream,rows:Stream[],files:Map<string,Proof>){
  const p=row.plan;
  const linked=rows.filter(s=>s.customer===row.customer&&s.owner_id===row.owner_id&&!s.plan.collection&&!s.plan.deletedOn&&!s.plan.removedTree)
    .flatMap(s=>[...s.plan.steps||[],...(s.plan.conditions||[]).map(c=>({id:c.id,condition:c.id,what:''}))].filter(a=>s.id+'/'+a.id===p.supports).map(a=>({s,a})));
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
  const pack=usePack(owner,client);
  const {selection:picked,cover}=pack.draft;
  const valid:string[]=[];
  const [preview,setPreview]=useState<Update[]>();
  const [error,setError]=useState('');
  const files=pack.files;
  const key=(s:Stream,kind:string,k='')=>JSON.stringify([s.id,s.revision,kind,k]);
  const choose=(id:string,name:string)=>{
    if(picked.has(id))valid.push(id);
    return <label key={id} className="mw-check">
    <input type="checkbox" checked={picked.has(id)} onChange={e=>{
      const next=new Set(picked);if(e.target.checked)next.add(id);else next.delete(id);pack.change({selection:next});
    }}/>{name}</label>;};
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
      {!!proof.length&&<p>Linked evidence · {proof.map(f=>f.file.name).join(' · ')}</p>}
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
        const delivery=included?branchUpdate(s,rows,c.id,selected.map(({node})=>node.id),picked):undefined;
        const proofKeys=[...new Set(['purpose',c.id,...selected.map(({node})=>node.id)].flatMap(id=>p.evidenceLinks?.[id]||[]))];
        const evidence=proofKeys.flatMap(k=>{
          const file=files.get(k);
          return file?[{file,id:key(s,'condition-file',JSON.stringify([c.id,k]))}]:[];
        });
        if(delivery)updates.push({title:c.text,status:'Business condition',need:p.outcome||'',progress:grade(c.id),
          ...delivery.update,review:'',steps:selected.map(({node})=>({label:node.what,progress:grade(node.id)})),
          proof:evidence.filter(e=>picked.has(e.id)).map(e=>e.file)});
        return <div className="dr-branch" key={c.id}>
          {choose(key(s,'condition',c.id),[c.text,grade(c.id)].filter(Boolean).join(' · '))}
          {included&&<div>
            {steps.length>0&&<h4>Proposed steps</h4>}
            {steps.map(({node,path})=>choose(key(s,'step',node.id),[path+' '+node.what,grade(node.id)].filter(Boolean).join(' · ')))}
            {delivery&&delivery.choices.length>0&&<div className="dr-delivery">
              <h4>Work behind this condition</h4>
              {delivery.choices.map(item=>choose(item.id,({finding:'Finding',next:'Next check',action:'Action'})[item.field]+' · '+item.text))}
            </div>}
            {!!proofKeys.length&&<h4>Evidence for this selection</h4>}
            {evidence.map(({file,id})=>choose(id,'Show '+file.name+(file.original?' (whole file)':'')))}
            {evidence.length<proofKeys.length&&<p>Some linked evidence is unavailable and will be excluded.</p>}
          </div>}
        </div>;
      })}
    </section>;
  });
  const workspace=workspaceChoices(pack,updates,choose);
  const library=[...files,...pack.slides];
  const standalone=library.map(([k,f])=><div className="dr-file" key={k}>
    {choose('file:'+k,f.name+(f.original?' (whole file)':''))}
    {(f.original||f.excerpt)?<button type="button" aria-label={'Inspect '+f.name} onClick={()=>showProof(document,[f])}>Inspect</button>:<small>Title only</small>}
  </div>);
  const selectedFiles=library.filter(([k])=>picked.has('file:'+k)).map(([,file])=>file);
  if(selectedFiles.length)updates.push({title:'Selected evidence',status:'Findings',need:'',progress:'',finding:'',next:'',review:'',actions:[],proof:selectedFiles});
  const incomplete=!cover.title.trim()||updates.some(u=>!u.steps?.length&&!u.source&&!fields(u).some(([,text])=>text)&&!u.actions.length&&!u.proof.length);
  const top=()=>document.querySelector('dialog.mw-space[open]')?.scrollTo(0,0);
  if(preview)return <>
    <div className="dr-controls"><h3>Private preview</h3>
      <button onClick={()=>{setPreview(undefined);setError('');top();}}>Change selection</button>
      <button className="mw-main" onClick={()=>{
        const view=display(client,preview,cover);if(view)show(view);else setError('Allow pop-ups to present the review.');
      }}>Approve and present</button>
      <PackDownload pack={pack} updates={preview}/>
    </div>
    {error&&<p role="alert">{error}</p>}
    <DirectorBoard client={client} cover={cover} updates={preview}/>
  </>;
  if(!pack.ready)return pack.error?<p role="alert">{pack.error}</p>:<p role="status">Opening your work and evidence…</p>;
  return <div className="dr-prepare">
    <fieldset disabled={pack.busy} className="dr-editor">
    <PackCover pack={pack}/>
    <nav className="dr-jump" aria-label="Pack contents">
      {([['Workstreams',work.length],['Lever Trees',trees.length],['Evidence & presentations',library.length],['Workspace items',pack.sources.length]] as const).map(([area,count])=>
        <button key={area} type="button" disabled={!count} onClick={e=>e.currentTarget.closest('fieldset')?.querySelector('[data-pack="'+area+'"]')?.scrollIntoView({block:'start'})}>{area} · {count}</button>)}
    </nav>
    <p>Choose the work, business conditions and evidence to show. Notes and unselected actions stay private.</p>
    {!trees.length&&!work.length&&!library.length&&!pack.sources.length&&<p>No updates available yet. Build a Lever Tree, save a finding in Evidence or add a workstream.</p>}
    <div className="dr-columns">
      {!!trees.length&&<div data-pack="Lever Trees"><h4>Business conditions</h4>{branches}</div>}
      {!!work.length&&<div data-pack="Workstreams"><h4>My work</h4>{cards}</div>}
    </div>
    {!!library.length&&<section data-pack="Evidence & presentations"><h4>Evidence & presentations</h4>
      {standalone}
    </section>}
    {!!pack.missing&&<p>{pack.missing} items unavailable in this workspace. Excluded from this pack.</p>}
    <div data-pack="Workspace items">{workspace}</div>
    </fieldset>
    {picked.size>valid.length&&<p role="status">Some previous choices changed or are unavailable. Only the current selections will be included.</p>}
    <div className="dr-controls dr-save">
      {pack.error&&<p role="alert">{pack.error}</p>}
      {incomplete&&<small>{!cover.title.trim()?'Name this pack.':'Choose an action or evidence for the empty update, or add a finding.'}</small>}
      {pack.notice&&<strong role="status">{pack.notice}</strong>}
      <button disabled={!pack.ready||pack.busy||!cover.title.trim()} onClick={()=>void pack.save(valid)}>{pack.busy?'Saving…':'Save pack'}</button>
      <button className="mw-main" disabled={!updates.length||incomplete||pack.busy} onClick={()=>{setPreview(updates);top();}}>Preview updates ({updates.length})</button>
    </div>
  </div>;
}
