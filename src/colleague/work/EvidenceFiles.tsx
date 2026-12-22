import {filedMaterial} from './fileMaterial';
import {VisualKey} from './VisualKey';
import {StudyReview} from './StudyReviewPanel';
import {MarkPhoto} from '../../ui/PhotoTool';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {supabase} from '../../cloud/client';
import {activeClientNow} from '../../lib/activeClient';
import {loadCollections,type Plan} from './tracker';
import {evidence,findCollection,keyOf,writeCollection,type Finding} from './collection';

const bucket='consultant-evidence';
import { types, fileType } from '../../lib/machineFileType';
export { fileType } from '../../lib/machineFileType';
type Account={owner:string;client:string};
async function storage({client,owner}:Account){
  if(!owner || !client || !supabase || (await activeClientNow()).client!==client ||
    (await supabase.auth.getSession()).data.session?.user.id!==owner)throw Error('Reopen this customer to continue.');
  return supabase.storage.from(bucket);
}
// Pending files live only in the open editor, including across branch folds.
// A retry must resolve the same write, even when only its acknowledgement was lost.
class AttachmentCheckError extends Error {}
type Transfer=Readonly<{file:File;id:string;sent:boolean}>;
type FailedUpload={transfer:Transfer;message:string};
export type UploadRetries=Map<string,FailedUpload>;
type RetrySlot={initial?:FailedUpload;remember:(failure?:FailedUpload)=>void};
function start(file:File):Transfer{
  return {file,id:crypto.randomUUID(),sent:false};
}
async function matches(original:File,stored:Blob){
  if(stored.size!==original.size)return false;
  const chunk=1024*1024;
  for(let i=0;i<stored.size;i+=chunk){
    const [a,b]=await Promise.all([original,stored].map(async f=>new Uint8Array(await f.slice(i,i+chunk).arrayBuffer())));
    if(a.length!==b.length||a.some((v,j)=>v!==b[j]))return false;
  }
  return true;
}
type Details=import('./collection').FilingDetails & Pick<Finding,'receipt'>;
export function upload(account:Account,file:File,details?:Details){
  return fileEvidence(account,start(file),details);
}
async function fileEvidence(account:Account,transfer:Transfer,details?:Details,onSend?:()=>void){
  const {file,id}=transfer;
  const mime=fileType(file.name);
  if(!mime||!file.size)throw Error('Choose a photo, video, PDF, Office document or text file with content.');
  if(file.size>50*1024*1024)throw Error('Choose a file under 50 MB or shorten the clip.');
  const path=account.owner+'/'+id;
  let stored=false;
  if(transfer.sent){
    const db=await storage(account);
    const {data,error}=await db.download(path);
    if(!data&&error?.status!==404&&error?.statusCode!=='404'&&error?.statusCode!=='NoSuchKey')
      throw new AttachmentCheckError('Could not check the stored file. Check your connection and access before retrying.');
    if(data){
      if(!await matches(file,data))throw new AttachmentCheckError('The stored copy differs. Check Evidence before continuing.');
      stored=true;
    }
  }
  if(!stored){
    const db=await storage(account);
    onSend?.();
    const {error}=await db.upload(path,new Blob([file],{type:mime}),{contentType:mime,upsert:false});
    if(error)throw Error('Upload not confirmed. Check your connection and retry.');
  }
  const item:Finding={key:'upload|'+id,at:Date.now(),name:file.name,kind:'Upload',excerpt:'',...details,file:{id,name:file.name,size:file.size}};
  for(let attempt=0;attempt<2;attempt++){
    const row=findCollection(await loadCollections(account.owner,account.client),evidence);
    const entries=row?.plan.collection?.entries||[];
    const existing=entries.find(f=>f.key===item.key);
    if(existing){
      if(existing.file?.id!==id||existing.file.name!==file.name||existing.file.size!==file.size)
        throw new AttachmentCheckError('The saved file details changed. Check Evidence before continuing.');
      return existing;
    }
    await storage(account);
    try{await writeCollection(account.owner,account.client,evidence,[...entries,item],row);return item;}
    catch{if(attempt)throw Error('File uploaded but filing was not confirmed. Reopen Evidence to check.');}
  }
  throw Error('Filing unavailable.');
}
export function Upload({owner,client,done,label='Upload file',pending,retryable,slot}:Account & {
  retryable?:boolean;slot?:RetrySlot;
  done:(file:Finding)=>void|Promise<void>;label?:string;pending?:(b:boolean)=>void;
}){
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState(slot?.initial?.message??'');
  const input=useRef<HTMLInputElement>(null);
  const [retry,setRetry]=useState(slot?.initial?.transfer);
  const mounted=useRef(false);
  useLayoutEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;};
  },[]);
  const send=async(transfer:Transfer)=>{
    if(busy)return;
    // A rejected replacement must leave the last unconfirmed write recoverable.
    setBusy(true);pending?.(true);fail('');
    const account={owner,client};
    let sent=transfer.sent;
    try{
      const item=await fileEvidence(account,transfer,undefined,()=>{sent=true;});
      await storage(account);
      if(mounted.current)await done(item);
      setRetry(undefined);slot?.remember();
    }catch(error){
      if(retryable&&sent){
        const message=error instanceof AttachmentCheckError?error.message:'Could not confirm the attachment for “'+transfer.file.name+'”. Retry here to check the saved copy.';
        const pendingTransfer={...transfer,sent};
        setRetry(pendingTransfer);fail(message);
        if(mounted.current)slot?.remember({transfer:pendingTransfer,message});
      }else{
        const reason=error instanceof Error?error.message:'Upload not confirmed.';
        const message=retry?reason+' Retry upload checks the previous file “'+retry.file.name+'”.':reason;
        fail(message);
        if(retry&&mounted.current)slot?.remember({transfer:retry,message});
      }
    }finally{setBusy(false);pending?.(false);}
  };
  return <div className="mw-upload">
    {retry&&!busy&&<button type="button" className="mw-main" onClick={()=>void send(retry)}>Retry upload</button>}
    <button type="button" disabled={busy} onClick={()=>input.current?.click()}>{busy?'Uploading…':retry?'Choose another file':label}</button>
    <input hidden ref={input} type="file" aria-label={label} accept={Object.keys(types).map(k=>'.'+k).join(',')} onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';
      if(file)void send(start(file));
    }}/>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
export async function downloadEvidence(owner:string,client:string,item:Finding,checkDetails=false){
  const file=item.file;
  const mime=file&&fileType(file.name);
  if(!file||!mime||!/^[0-9a-f-]{36}$/.test(file.id)||item.key!=='upload|'+file.id)throw Error('File unavailable.');
  const db=await storage({owner,client});
  const {data,error}=await db.download(owner+'/'+file.id);
  if(!data||error||data.size!==file.size)throw Error('File unavailable.');
  await checkFiling({owner,client},item,checkDetails);
  return new Blob([data],{type:mime});
}
const fileSize=(bytes:number)=>bytes<1024?bytes+' bytes':bytes<1048576?Math.ceil(bytes/1024)+' KB':(bytes/1048576).toFixed(2)+' MB';

// Presentations can have their own wording. Always match the original identity and edition.
async function checkFiling(account:Account,item:Finding,checkDetails=true){
  const rows=await loadCollections(account.owner,account.client);
  const row=findCollection(rows,evidence);
  const matches=row?.plan.collection?.entries.filter(f=>f.key===item.key);
  if(row?.plan.deletedOn||matches?.length!==1||matches[0].at!==item.at||
    (checkDetails&&(matches[0].name!==item.name||matches[0].folder!==item.folder||matches[0].excerpt!==item.excerpt))||
    !item.file||matches[0].file?.id!==item.file.id||matches[0].file.name!==item.file.name||
    matches[0].file.size!==item.file.size)throw Error();
  await storage(account);
}

type OriginalProps=Account & {item:Finding;link?:()=>void;presentation?:boolean};
export function Original(props:OriginalProps){
  const {owner,client,item}=props;
  // A late read or a previously opened blob belongs only to this displayed filing.
  return <OriginalFile key={JSON.stringify([owner,client,item.key,item.at,item.file,item.name,item.folder,item.excerpt])} {...props}/>;
}
function OriginalFile({owner,client,item,link,presentation}:OriginalProps){
  const [sample,preview]=useState('');
  const [url,set]=useState('');
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  const file=item.file;
  const mime=fileType(file?.name||'');
  const live=useRef(true);
  useLayoutEffect(()=>{live.current=true;return ()=>{live.current=false;};},[]);
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
  if(!file||!mime)return null;
  return <div className="mw-original">
    {item.receipt&&<details><summary>Checked readings · {item.receipt.rows.length} rows</summary>
      <StudyReview receipt={item.receipt}/>
      {item.receipt.rows.map(r=><p key={r.run}><b>Row {r.run}</b> · {r.cells.map((s,i)=>item.receipt?.columns[i]+' '+(s||'—')).join(' · ')}</p>)}
    </details>}
    <small>{file.name} · {fileSize(file.size)}</small>
    {url?<>{mime.startsWith('image/')?<><img alt={file.name} src={url}/><MarkPhoto src={url}/></>:mime.startsWith('video/')?<video controls playsInline src={url}/>:null}
      {link&&sample&&<pre>{sample}</pre>}
      <a download={file.name} href={url}>Download original</a>{' '}
      <button type="button" onClick={()=>set('')}>Close file</button>
      {link&&<button type="button" className="mw-main" onClick={link}>Link this file</button>}
    </>:<button type="button" disabled={busy} onClick={async()=>{
      wait(true);fail('');
      try{
        const data=await downloadEvidence(owner,client,item,!presentation);
        const text=link&&mime.startsWith('text/')?await data.slice(0,2048).text():'';
        if(live.current){
          preview(text&&data.size>2048?text+'…':text);
          set(URL.createObjectURL(data));
        }
      }catch{fail('File unavailable or changed. Reopen Evidence to check the original.');}
      finally{wait(false);}
    }}>{busy?'Opening…':'Open file'}</button>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

type BranchProps=Account & {retries?:UploadRetries;treeId?:string;attaching?:(active:boolean)=>void;openSource?:((href:string,node:string,key:string)=>void)|null;plan:Plan;patch:(p:Partial<Plan>)=>void;node:string};
export function TreeEvidence(props:BranchProps){
  const key=JSON.stringify([props.owner,props.client,props.treeId,props.node]);
  const cache=props.retries;
  const slot:RetrySlot|undefined=cache&&{initial:cache.get(key),remember:failure=>{
    if(failure)cache.set(key,failure);
    else cache.delete(key);
  }};
  return <BranchEvidence key={key} {...props} slot={slot}/>;
}
function BranchEvidence({owner,client,plan,patch,node,openSource,attaching,slot}:BranchProps & {slot?:RetrySlot}){
  const [reopen]=useState(!!slot?.initial);
  const [choice,choose]=useState('');
  const [files,set]=useState<Finding[]>([]);
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  const ids=plan.evidenceLinks?.[node]||[];
  // Editing or closing the tree while the original is being checked must cancel navigation.
  const navigate=useRef(openSource);
  useLayoutEffect(()=>{
    navigate.current=openSource;
    return ()=>{navigate.current=null;};
  },[openSource,owner,client,node]);
  const open=async(item:Finding)=>{
    if(!openSource||busy)return;
    wait(true);fail('');
    try{
      const {customerFiles}=await import('./CustomerFiles');
      const [rows,items]=await Promise.all([loadCollections(owner,client),customerFiles(client,false,true)]);
      const match=items.filter(i=>i.href&&keyOf(i)===item.key);
      const filed=findCollection(rows,evidence)?.plan.collection?.entries.some(f=>f.key===item.key&&f.at===item.at);
      if(!filed||match.length!==1||!match[0].href||match[0].at!==item.at||
        (await activeClientNow()).client!==client||(await supabase?.auth.getSession())?.data.session?.user.id!==owner)
        throw Error();
      navigate.current?.(match[0].href,node,item.key);
    }catch{fail('The source changed or is unavailable. Check the original in Evidence.');}
    finally{wait(false);}
  };
  const loadId=useRef(0);
  const update=(keys:string[])=>patch({evidenceLinks:{...plan.evidenceLinks,[node]:keys}});
  // Keep the number stable when a namesake is already linked.
  const names=new Map<string,Finding[]>();
  for(const f of files){
    const name=f.name.trim().toLowerCase();
    const group=names.get(name)??[];
    group.push(f);
    names.set(name,group);
  }
  const ambiguous=(f:Finding)=>(names.get(f.name.trim().toLowerCase())?.length??0)>1;
  const label=(f:Finding)=>{
    const group=names.get(f.name.trim().toLowerCase());
    if(!group||group.length<2)return f.name;
    const filed=new Date(f.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
    return (group.indexOf(f)+1)+' of '+group.length+' · '+f.name+' · '+filed+' · '+(f.file?fileSize(f.file.size):f.kind);
  };
  const candidate=files.find(f=>f.key===choice&&!ids.includes(f.key));
  const confirm=useRef<((item:Finding)=>void)|null>(null);
  useLayoutEffect(()=>{
    confirm.current=item=>{
      if(!files.includes(item)||ids.includes(item.key))return;
      update([...ids,item.key]);
      choose('');
    };
    return ()=>{confirm.current=null;};
  });
  const link=async(item:Finding)=>{
    if(busy)return;
    const request=loadId.current;
    wait(true);attaching?.(true);fail('');
    try{
      await checkFiling({owner,client},item);
      if(request===loadId.current)confirm.current?.(item);
    }catch{
      if(request===loadId.current){choose('');set([]);fail('Could not confirm this file. Reopen Evidence and check the original.');}
    }finally{wait(false);attaching?.(false);}
  };
  const load=async()=>{
    const request=++loadId.current;
    try{
      const {customerFiles}=await import('./CustomerFiles');
      const [rows,items]=await Promise.all([loadCollections(owner,client),customerFiles(client)]);
      if(request!==loadId.current)return;
      const available=new Set(items.filter(i=>i.href).map(keyOf));
      set((findCollection(rows,evidence)?.plan.collection?.entries||[]).filter(f=>f.file||available.has(f.key)||!!filedMaterial(f)));fail('');
    }catch{if(request===loadId.current){set([]);choose('');fail('Could not load saved evidence. Reopen to retry.');}}
  };
  return <details className="mw-tree-evidence" open={reopen||undefined} onToggle={e=>{
    // Opening a nested filed edition or reading must keep this branch open.
    if(e.target!==e.currentTarget)return;
    choose('');
    set([]);
    if(e.currentTarget.open)void load();
    else loadId.current++;
  }}>
    <summary>Evidence ({ids.length})</summary>
    <small>Private. Save the {node==='work'?'workstream':'tree'} to keep links. Files stay in Evidence.</small>
    <Upload retryable slot={slot} owner={owner} client={client} pending={active=>{if(active)choose('');wait(active);attaching?.(active);}} done={item=>{
      fail('');
      set(old=>[...old.filter(f=>f.key!==item.key),item]);
      if(!ids.includes(item.key))update([...ids,item.key]);
      void load();
    }}/>
    {error&&<p role="alert">{error}</p>}
    {ids.map(id=>{
      const item=files.find(f=>f.key===id);
      const snapshot=item&&filedMaterial(item);
      return <div key={id}><b>{item?label(item):'Linked evidence'}</b>
        {item?.excerpt&&<p>{item.excerpt}</p>}
        {snapshot&&<details><summary>Open filed edition</summary>
          {snapshot.pages.map((page,i)=><article key={i}>
            <h4>{page.heading}</h4><p>{page.body}</p><VisualKey page={page}/>
            {page.question&&<b>{page.question}</b>}
          </article>)}
        </details>}
        {item&&!snapshot&&!item.file&&openSource!==undefined&&(openSource?
          <button type="button" disabled={busy} onClick={()=>void open(item)}>Open source</button>:
          <small>Save the tree and finish any open conversation to open the source.</small>)}
        {item?.file&&<Original item={item} owner={owner} client={client}/>}
        <button type="button" disabled={busy} onClick={()=>update(ids.filter(x=>x!==id))}>Unlink</button></div>;
    })}
    {files.some(f=>!ids.includes(f.key))&&<select aria-label="Link existing evidence" value={choice} disabled={busy} onChange={e=>{
      const item=files.find(f=>f.key===e.target.value);
      if(item?.file&&ambiguous(item)){choose(item.key);return;}
      choose('');
      if(item?.file)void link(item);
      else if(item)update([...ids,item.key]);
    }}><option value="">Link existing evidence</option>{files.filter(f=>!ids.includes(f.key)).map(f=><option key={f.key} value={f.key}>{label(f)}</option>)}</select>}
    {candidate&&<fieldset className="mw-check-file" disabled={busy}>
      <legend>Check before linking</legend>
      <p>{label(candidate)}</p>
      <Original key={candidate.key} owner={owner} client={client} item={candidate} link={()=>void link(candidate)}/>
      <button type="button" onClick={()=>choose('')}>Cancel</button>
    </fieldset>}
  </details>;
}
