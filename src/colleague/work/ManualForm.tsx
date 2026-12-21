import {useEffect,useRef,useState} from 'react';
import {supabase} from '../../cloud/client';
import {activeClientNow} from '../../lib/activeClient';
import {customerKey} from '../../lib/customers';
import {emptyPlan,loadCollections,saveWork,type Stream} from './tracker';
import {edition} from './publication';
import {fileMaterial} from './fileMaterial';
import {pageVisual} from './pageVisual';
import type {Material} from './workAdvice';
import './ManualForm.css';

type Scope={owner:string;client:string};
type Source={row:Stream;item:Material};
type Draft={title:string;instructions:string;fields:string};

export function FileEdition({owner,client,row,item}:Scope & Source){
  const [message,say]=useState('');
  const [busy,wait]=useState(false);
  const request=useRef<AbortController>();
  useEffect(()=>()=>request.current?.abort(),[]);
  const file=async()=>{
    if(busy)return;
    wait(true);say('');
    const controller=request.current=new AbortController();
    try{
      const result=await fileMaterial(owner,client,row,item,controller.signal);
      say((result.existing?'Already in Evidence. ':'Saved privately in Evidence. ')+'Choose Attach to Lever Tree there.');
    }catch{say('Filing not confirmed. Check Evidence and reopen this edition to retry.');}
    finally{wait(false);}
  };
  return <><button type="button" disabled={busy} onClick={()=>void file()}>{busy?'Saving…':'Save to Evidence'}</button>
    {message&&<p role="status">{message}</p>}</>;
}

function blank(source?:Source):Draft{
  const page=source?.item.pages[0];
  return {title:source?.item.title||'',instructions:page?.body||'',fields:page?.columns?.join('\n')||''};
}

export function ManualForm({source,client,owner,saved}:Scope & {source?:Source;saved:(s:Stream)=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  const [draft,update]=useState(()=>blank(source));
  const [newer,review]=useState<Stream>();
  const latest=newer?.plan.materials?.[0];
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const key='luna.privateForm.'+JSON.stringify([owner,customerKey(client),source?.item.id]);
  const start=()=>{
    let initial=blank(source);
    try{
      const copy=JSON.parse(sessionStorage.getItem(key)||'null');
      if(copy&&typeof copy.title==='string'&&typeof copy.instructions==='string'&&typeof copy.fields==='string')initial=copy;
    }catch{/* The form can still be edited without session storage. */}
    review(undefined);update(initial);fail('');modal.current?.showModal();
  };
  const change=(patch:Partial<Draft>)=>{
    const next={...draft,...patch};
    update(next);fail('');
    try{sessionStorage.setItem(key,JSON.stringify(next));}catch{fail('This browser cannot keep an unsaved draft. Keep this window open.');}
  };
  const title=draft.title.trim().replace(/\s+/g,' ');
  const columns=draft.fields.split('\n').map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
  const valid=pageVisual({heading:title,body:'',columns}).columns;
  const save=async()=>{
    if(busy||!title||!valid)return;
    const previous=newer??source?.row;
    const id=crypto.randomUUID();
    const item:Material={id,title,manualForm:true,
      origin:{at:new Date().toISOString(),title,revision:(previous?.revision??0)+1,links:0},
      pages:[{heading:title,body:draft.instructions.trim(),columns:valid,question:'',answer:''}]};
    const plan=previous?.plan??{...emptyPlan(),collection:{type:'studio' as const,title,entries:[]}};
    const check=async()=>{
      if(!modal.current?.open||(await activeClientNow()).client!==client||
        (await supabase?.auth.getSession())?.data.session?.user.id!==owner)throw Error();
    };
    wait(true);fail('');
    try{
      await check();
      // The tracker has unique titles per owner and customer. The public title
      // of the form can still match another form or tree.
      let row:Stream;
      try{
        row=await saveWork(owner,client,previous?.title??title+' · '+id.slice(0,8),
          {...plan,materials:[item,...(plan.materials||[])]},previous);
      }catch(error){
        if(!previous||!source)throw error;
        // A lost response and a concurrent edit both look like failed saves.
        // Read back the same private form before suggesting another write.
        const fresh=(await loadCollections(owner,client)).find(s=>s.id===previous.id);
        await check();
        if(!fresh||fresh.plan.deletedOn||fresh.plan.collection?.type!=='studio'||
          fresh.revision<=previous.revision||!fresh.plan.materials?.some(m=>m.id===source.item.id))throw error;
        if(!fresh.plan.materials.some(m=>m.id===id)){
          if(!fresh.plan.materials[0]?.manualForm)throw error;
          review(fresh);
          return;
        }
        row=fresh;
      }
      await check();
      if(!row.plan.materials?.some(m=>m.id===id))throw Error();
      try{sessionStorage.removeItem(key);}catch{/* Storage unavailable. */}
      modal.current?.close();saved(row);
    }catch{fail('Save not confirmed. Your draft is still here. Check Documents before retrying.');}
    finally{wait(false);}
  };
  return <>
    <button type="button" className={source?'':'mw-main'} onClick={start}>{source?'Revise form':'New blank form'}</button>
    <dialog className="mw-manual-form" ref={modal} aria-label="Form editor" onCancel={e=>{if(busy)e.preventDefault();}}>
      <h3>{source?'New edition':'New blank form'}</h3>
      <p>{client} · Private{source?' · Based on '+edition(source.item):''}</p>
      <fieldset disabled={busy}><label>Form name<input autoFocus value={draft.title} maxLength={95} onChange={e=>change({title:e.target.value})}/></label>
      <label>Instructions (optional)<textarea value={draft.instructions} rows={2} maxLength={600} onChange={e=>change({instructions:e.target.value})}/></label>
      <label>Column headings<textarea value={draft.fields} rows={5} maxLength={300} placeholder={'Time\nIssue\nDecision\nOwner'} onChange={e=>change({fields:e.target.value})}/></label>
      </fieldset>
      <small>One per line. Use 2 to 8 different headings, up to 32 characters each.</small>
      {valid&&<div className="mw-form-preview" role="region" aria-label="Form preview" tabIndex={0}>
        <table><thead><tr>{valid.map(c=><th key={c}>{c}</th>)}</tr></thead>
          <tbody><tr>{valid.map(c=><td key={c}/>)}</tr></tbody></table>
      </div>}
      {columns.length>0&&!valid&&<p role="status">Check the number, length and spelling of the headings. Each must be different.</p>}
      {latest&&<div role="alert">
        <strong>A newer edition is already saved.</strong>
        <p>{latest.title} · {edition(latest)}</p>
        <p>{latest.pages[0]?.columns?.join(' · ')}</p>
        {latest.pages[0]?.body&&<p>{latest.pages[0].body}</p>}
        <p>Your draft is still above. Saving keeps both editions.</p>
      </div>}
      {error&&<p role="alert">{error}</p>}
      <div className="mw-tools">
        <button type="button" className="mw-main" disabled={!valid||!title||busy} onClick={()=>void save()}>{busy?'Saving…':latest?'Save as separate edition':source?'Save new edition':'Save form'}</button>
        <button type="button" disabled={busy} onClick={()=>modal.current?.close()}>Close</button>
      </div>
      <small>Close keeps your draft in this tab. Save to keep it in Documents.</small>
    </dialog>
  </>;
}
