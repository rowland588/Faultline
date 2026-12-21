import {useEffect,useState} from 'react';
import {customerKey} from '../../lib/customers';
import {edition} from './publication';
import {ManualForm,FileEdition} from './ManualForm';
import {Materials} from './Materials';
import {indexFor,references} from './workspaceLinks';
import type {Material} from './workAdvice';
import type {Stream,Plan} from './tracker';

type Scope={rows:Stream[];owner:string;client:string};
export function WorkspaceOutputs({rows,owner,client,saved}:Scope & {saved?:(s:Stream)=>void}){
  const [receipt,show]=useState<Material>();

  const matches=rows.filter(r=>r.owner_id===owner&&r.customer===customerKey(client)&&!r.plan.deletedOn&&
    (!r.plan.collection||r.plan.collection.type==='studio')&&r.plan.materials?.length);
  if(!matches.length&&!saved)return null;
  const commit=saved?(row:Stream)=>{saved(row);show(row.plan.materials?.[0]);}:undefined;
  return <section aria-label="Workspace creations" className="wa-library">
    {commit&&<ManualForm owner={owner} client={client} saved={commit}/>}
    {receipt&&<p role="status">Saved in Documents · {receipt.title} · {edition(receipt)}</p>}
    {!!matches.length&&<><h3>Saved editions</h3>
    <small>Private · review before presenting</small></>}
    {matches.flatMap(row=>(row.plan.materials||[]).map(item=><details key={row.id+'/'+item.id}>
      <summary>{item.title}{row.plan.collection?'':' · '+row.title} <small>{edition(item)}</small>
        {item.manualForm&&<small>{item.pages[0]?.columns?.join(' · ')}</small>}</summary>
      {commit&&<div className="mw-tools">
        {row.plan.collection?.type==='studio'&&item.manualForm&&item.pages.length===1&&item.pages[0].columns&&
          <ManualForm client={client} owner={owner} source={{row,item}} saved={commit}/>}
        <FileEdition client={client} owner={owner} row={row} item={item}/>
      </div>}
      <Materials items={[item]}/>
    </details>))}
  </section>;
}
export function Connections({rows,owner,client,plan}:Scope&{plan:Plan}){
  const [state,set]=useState<{plan:Plan;items:ReturnType<typeof references>}>();
  const linked=!!(plan.supports||plan.dependencies?.length||plan.sourceRefs?.length||Object.values(plan.evidenceLinks||{}).some(k=>k.length));
  useEffect(()=>{
    if(!linked)return;
    let active=true;
    void indexFor(owner,client,rows).then(index=>{
      if(active)set({plan,items:references(plan,index)});
    }).catch(()=>{if(active)set({plan,items:[]});});
    return ()=>{active=false;};
  },[plan,linked,owner,client,rows]);
  if(!linked)return null;
  if(state?.plan!==plan)return <small>Checking links…</small>;
  return <details><summary>Linked work and evidence · {state.items.length}</summary>
    {!state.items.length&&<small>Links unavailable. Check the source.</small>}
    {state.items.map((r,i)=><div key={i}><b>{r.key}</b> {r.label}</div>)}
  </details>;
}
