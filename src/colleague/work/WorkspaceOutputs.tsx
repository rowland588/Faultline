import {useEffect,useState} from 'react';
import {customerKey} from '../../lib/customers';
import {Materials} from './Materials';
import {indexFor,references} from './workspaceLinks';
import type {Stream,Plan} from './tracker';

type Scope={rows:Stream[];owner:string;client:string};
export function WorkspaceOutputs({rows,owner,client}:Scope){
  const matches=rows.filter(r=>r.owner_id===owner&&r.customer===customerKey(client)&&!r.plan.deletedOn&&
    (!r.plan.collection||r.plan.collection.type==='studio')&&r.plan.materials?.length);
  if(!matches.length)return null;
  return <section aria-label="Workspace creations" className="wa-library">
    <h3>Created with Luna</h3>
    <small>Private editions · review before presenting</small>
    {matches.map(row=><details key={row.id}>
      <summary>{row.plan.materials?.[0]?.title}{row.plan.collection?'':' · '+row.title}</summary>
      <Materials items={row.plan.materials||[]}/>
    </details>)}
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
