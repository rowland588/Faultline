import {useEffect,useRef,useState} from 'react';
import {shrinkBlob} from '../../tools/talk/talkPictures';
import {TALK_LIMITS} from '../../tools/talk/talkAssist';
import {todayISO} from '../../lib/weeks';
import {invokeColleague} from '../colleagueAsk';
import {loadCollections,type Stream} from './tracker';
import {outline} from './branches';
import {fileType,upload} from './EvidenceFiles';
import {evidence,findCollection,type Finding} from './collection';
import {code,fieldNames,readPhoto,scanPrompt,summary,unclear,type Receipt} from './returnedStudy';

async function picture(file:File){
  if(!file.size||file.size>50*1024*1024||!fileType(file.name)?.startsWith('image/'))throw Error('Choose a readable image under 50 MB.');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
  for(const edge of [2000,1600,1280,1024]){
    const p=await shrinkBlob(file,edge,0.82);
    if(!p)break;
    const data=p.dataUrl.split(',')[1];
    if(data.length*0.75<=TALK_LIMITS.imageBytes)return {data,digest};
  }
  throw Error('Couldn’t prepare this photo. Try a clear JPEG of the full page.');
}

type Props={row:Stream;owner:string;client:string;close:()=>void;check:()=>Promise<boolean>;
  link:(item:Finding,receipt:Receipt)=>Promise<void>};
export function ReturnedSheet({row,owner,client,check,link,close}:Props){
  const modal=useRef<HTMLDialogElement>(null);
  const request=useRef<AbortController>();
  const [file,select]=useState<File>();
  const [url,preview]=useState('');
  const [page,edit]=useState<Receipt>();
  const [stored,keep]=useState<Finding>();
  const [busy,wait]=useState('');
  const [error,report]=useState('');
  const [agreed,confirm]=useState(false);
  useEffect(()=>{
    modal.current?.showModal();
    return ()=>request.current?.abort();
  },[]);
  useEffect(()=>{
    if(!file)return;
    const src=URL.createObjectURL(file);preview(src);
    return ()=>URL.revokeObjectURL(src);
  },[file]);
  const matched=row.plan.materials?.find(m=>m.id===page?.document);
  const branch=outline(row.plan).find(n=>n.id===page?.node);
  const hand=row.plan.handoffs?.find(h=>h.document===matched?.id&&h.node===branch?.id);
  const result=page&&summary(page);
  const find=async(digest:string)=>{
    const collection=findCollection(await loadCollections(owner,client),evidence);
    const duplicate=collection?.plan.collection?.entries.find(f=>f.receipt?.digest===digest);
    if(duplicate?.receipt){
      const r=duplicate.receipt;
      if(r.tree!==row.id||!row.plan.materials?.some(m=>m.id===r.document&&r.node===m.origin?.node))
        throw Error('This photo is already in Evidence for another study.');
      if(row.plan.evidenceLinks?.[r.node]?.includes(duplicate.key))throw Error('This photo is already in Evidence and linked to the branch.');
    }
    return duplicate;
  };
  const guard=async()=>{
    if(!await check()||request.current?.signal.aborted)throw Error('Workspace changed. Reopen this objective before continuing.');
  };
  const read=async()=>{
    if(!file||busy)return;
    report('');wait('Reading the sheet…');
    const c=new AbortController();request.current=c;
    try{
      const {data,digest}=await picture(file);
      await guard();
      const item=await find(digest);
      await guard();
      if(item){keep(item);edit(item.receipt);return;}
      const at=new Date().toISOString();
      const reply=await invokeColleague({task:'colleague',today:todayISO(),images:[{photo:'P1',data}],
        turns:[{role:'person',text:'Completed study page',at,photo:'P1'},{role:'person',text:scanPrompt,at}]},undefined,c.signal);
      await guard();
      if(!reply.ok||reply.calls?.length)throw Error('The photo could not be read. Nothing filed. Check your connection or try another photo.');
      edit(readPhoto(reply.reply,row,digest));
    }catch(e){if(!c.signal.aborted)report(e instanceof Error?e.message:'Reading failed. Nothing filed.');}
    finally{wait('');}
  };
  const save=async()=>{
    if(!file||busy||!agreed||!matched||!branch||!page||!result?.excerpt)return;
    wait('Filing the original…');report('');
    let item=stored;
    try{
      await guard();
      if(!item&&await find(page.digest))throw Error('This photograph has already been filed. Reopen it before linking.');
      if(!item)item=await upload({owner,client},file,{name:matched.title+' · '+code(matched.id)+' · Returned sheet',
        folder:'Returned studies',excerpt:result.excerpt,receipt:page});
      keep(item);
      await guard();
      await link(item,page);
    }catch(e){
      report(item?'Photo filed in Evidence. The branch link was not confirmed. Reopen this objective and choose this photo to retry the link.':e instanceof Error?e.message:'Save was not confirmed. Check Evidence.');
    }finally{wait('');}
  };
  const update=(next:Receipt)=>{edit(next);confirm(false);};
  return <dialog className="rs" ref={modal} aria-label="Return a study sheet" onCancel={e=>{e.preventDefault();if(busy!=='Filing the original…')close();}}>
    <div className="wa-row"><h3>Return a study sheet</h3><button type="button" disabled={busy==='Filing the original…'} onClick={close}>Close</button></div>
    <p>Photograph one full page, including the reference at the bottom. Check the entries before filing the original.</p>
    <label>Photo of completed sheet<input type="file" accept="image/*" disabled={!!busy} onChange={e=>{
      select(e.target.files?.[0]);e.target.value='';preview('');edit(undefined);keep(undefined);report('');confirm(false);
    }}/></label>
    {url&&<img alt="Original completed sheet" src={url}/>}
    {!page&&file&&<button className="mw-main" type="button" disabled={!!busy} onClick={()=>void read()}>Read photo with Luna</button>}
    {page&&matched&&branch&&<>
      <h4>{matched.title} · {code(matched.id)}</h4>
      <p>{row.title} / {branch.id==='purpose'?'Goal':branch.key} · {branch.text}</p>
      {matched.origin?.subject!==branch.text&&<p>Earlier wording · {matched.origin?.subject}</p>}
      {stored&&<p>Original already filed. Check and reconnect the saved reading.</p>}
      <fieldset disabled={!!busy||!!stored}><legend>Compare with the photo. Leave unknown cells blank.</legend>
        <div className="rs-grid">{fieldNames.map((label,i)=><label key={label}>{label}
          <input aria-invalid={unclear(page.fields[i])} maxLength={80} value={page.fields[i]}
            onChange={e=>update({...page,fields:page.fields.map((v,j)=>j===i?e.target.value:v)})}/></label>)}</div>
        {page.rows.map(r=><div key={r.run}><b>Row {r.run}</b><div className="rs-grid">
          {page.columns.map((title,i)=><label key={i}>{title}
            <input aria-label={'Row '+r.run+' '+title} aria-invalid={unclear(r.cells[i],title)} maxLength={80} value={r.cells[i]}
              onChange={e=>update({...page,rows:page.rows.map(v=>r===v?{...r,cells:r.cells.map((s,j)=>i===j?e.target.value:s)}:v)})}/></label>)}
        </div></div>)}
        {!stored&&page.rows.length<10&&<label>Add a missed row
          <select value="" onChange={e=>{
            const run=Number(e.target.value);
            if(!run)return;
            update({...page,rows:[...page.rows,{run,cells:page.columns.map(()=>'')}].sort((a,b)=>a.run-b.run)});
          }}><option value="">Choose the printed number</option>
            {Array.from({length:10},(_,i)=>i+1).filter(n=>!page.rows.some(r=>r.run===n)).map(n=><option key={n}>{n}</option>)}
          </select>
        </label>}
      </fieldset>
      {result?.error?<p role="alert">{result.error}</p>:result?.totals?.map(t=><p key={t}>{t}</p>)}
      <label><input type="checkbox" checked={agreed} disabled={!!busy||!!result?.error} onChange={e=>confirm(e.target.checked)}/>
        I checked the photo, readings and branch.{hand?' Record the return from '+hand.who+'.':''}</label>
      <button type="button" className="mw-main" disabled={!!busy||!agreed||!!result?.error} onClick={()=>void save()}>
        {stored?'Link saved photo':'File in Evidence and link to branch'}</button>
    </>}
    {busy&&<p role="status">{busy}</p>}
    {error&&<p role="alert">{error}</p>}
  </dialog>;
}
