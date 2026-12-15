import {useState} from 'react';
import {gradeFor,gradeLabel} from './grade';
import {showProof,useReviewEvidence,type Proof} from './reviewFiles';
import type {Stream} from './tracker';

type Update={title:string;status:string;need:string;progress:string;finding:string;next:string;review:string;actions:string[];proof:Proof[]};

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

// Render only a snapshot of fields the consultant has previewed.
function display(client:string,updates:Update[]){
  const view=window.open('','_blank');
  if(!view)return;
  view.opener=null;
  const d=view.document;
  d.title=client+' · Progress review';
  const meta=d.createElement('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';d.head.append(meta);
  const add=(tag:string,text:string,container:HTMLElement=d.body)=>{
    const el=d.createElement(tag);el.textContent=text;container.append(el);return el;
  };
  add('style',`
    body{margin:auto;padding:4vw;max-width:1180px;background:#eef4f6;color:#163149;font:18px/1.45 system-ui;overflow-wrap:anywhere}
    main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,410px),1fr));gap:20px}
    article{padding:26px;background:white;border-top:5px solid #087471;border-radius:12px}
    h1,h2,p{margin:.2em 0 .6em}small{display:block;margin-top:16px;color:#086560;font-weight:700}
    button{background:#124357;color:white;border:0;border-radius:10px;min-height:44px;padding:10px 15px;margin:4px;font:inherit;cursor:pointer}
    body>button{float:right}article button{background:#096967} @media print{button{display:none}article{break-inside:avoid}}
  `,d.head);
  add('button','End review').onclick=()=>{d.querySelectorAll('dialog').forEach(el=>el.close());d.body.replaceChildren();view.close();};
  add('small','PROGRESS REVIEW · '+new Date().toLocaleDateString('en-GB'));
  add('h1',client);
  const main=add('main','');
  for(const update of updates){
    const card=add('article','',main);
    add('small',update.status,card);add('h2',update.title,card);
    for(const [label,text] of fields(update))if(text){add('small',label,card);add('p',text,card);}
    for(const line of update.actions)add('p',line,card);
    if(update.proof.length)add('small','Evidence',card);
    for(const file of update.proof)add('button',file.name,card).onclick=()=>showProof(d,[file]);
  }
  return view;
}
const fields=(item:Omit<Update,'actions'|'proof'>)=>[
  ['Business need',item.need],['Step status',item.progress],['Finding',item.finding],['Next step',item.next],['Review date',item.review]
];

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
  const work=rows.filter(s=>s.plan.kind!=='tree');
  const trees=rows.filter(s=>s.plan.kind==='tree'&&s.plan.outcome&&s.plan.conditions?.length);
  const updates:Update[]=[];
  const cards=work.map(s=>{
    const {summary,proof,actions,missing,unlinked}=directorUpdate(s,rows,files);
    const included=picked.has(key(s,'summary'));
    if(included)updates.push({...summary,actions:actions.filter(a=>picked.has(key(s,'action',a.id))).map(a=>a.label),
      proof:proof.filter(f=>picked.has(key(s,'file',f.key))).map(f=>f.file)});
    return <section key={s.id}>
      <h3>{s.title}</h3><small>{summary.status}</small>
      {fields(summary).map(([label,text])=>text?<p key={label}><b>{label}</b> · {text}</p>:null)}
      {unlinked&&<p>Check the business link before presenting.</p>}
      <button onClick={()=>edit(s)}>Edit workstream</button>
      {s.plan.conditions?.length&&s.plan.outcome?<button onClick={()=>tree(s)}>Present this tree</button>:null}
      {choose(key(s,'summary'),'Include this update')}
      {!proof.length&&!missing&&<p>No evidence linked. Add it in the workstream or on the supported step.</p>}
      {!!missing&&<p>{missing} linked items still unavailable. Excluded from this review.</p>}
      {included&&<>
        {actions.map(a=>choose(key(s,'action',a.id),a.label))}
        {proof.map(f=>choose(key(s,'file',f.key),'Show '+f.file.name+(f.file.original?' (whole file)':'')))}
      </>}
    </section>;
  });
  if(preview)return <>
    <h3>Private preview</h3>
    {preview.map((item,i)=><section key={i}><h3>{item.title} · {item.status}</h3>
      {fields(item).map(([label,text])=>text?<p key={label}>{label} · {text}</p>:null)}
      {item.actions.map((text,j)=><p key={j}>{text}</p>)}
      {item.proof.map((f,j)=><button key={j} onClick={()=>showProof(document,[f])}>{f.name}</button>)}
    </section>)}
    <button onClick={()=>setPreview(undefined)}>Change selection</button>
    <button className="mw-main" onClick={()=>{
      const view=display(client,preview);if(view)show(view);else setError('Allow pop-ups to present the review.');
    }}>Approve and present</button>
    {error&&<p role="alert">{error}</p>}
  </>;
  return <>
    <h3>Director review</h3><p>Choose updates to present. Select actions and evidence separately. Private notes stay here.</p>
    {trees.map(s=><button key={s.id} onClick={()=>tree(s)}>Present tree · {s.title}</button>)}
    {!work.length&&<p>Add a workstream in My work to brief the director.</p>}
    {cards}
    {!!work.length&&<button className="mw-main" disabled={!updates.length||updates.some(u=>!fields(u).some(([,text])=>text)&&!u.actions.length&&!u.proof.length)} onClick={()=>setPreview(updates)}>Preview updates ({updates.length})</button>}
  </>;
}
