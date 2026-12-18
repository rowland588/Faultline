import {useCallback,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {activeClientNow,onActiveClient} from '../../lib/activeClient';
import {supabase} from '../../cloud/client';
import {evidence,fileItem,findCollection,foldersOf,keyOf,type FilingSource} from './collection';
import {loadCollections} from './tracker';
import './filing.css';

type Request={title:string;client?:string} & (
  {source:FilingSource}|{studyKey:string}|{conversationId:string;reportId:string;edition:number}|{makeFile:()=>Promise<File>}
);
type Ready={client:string;owner:string;source?:FilingSource;folders:string[];existing?:string};

async function prepare(request:Request):Promise<Ready>{
  const {client}=await activeClientNow();
  if(!client||('client' in request && client!==request.client))throw Error('Open the customer workspace first. Nothing filed.');
  const owner=(await supabase?.auth.getSession())?.data.session?.user.id;
  if(!owner)throw Error('Sign in to save customer evidence.');
  const {customerFiles}=await import('./CustomerFiles');
  const [rows,items]=await Promise.all([loadCollections(owner,client),'makeFile' in request?[]:customerFiles(client,false,true)]);
  const list=findCollection(rows,evidence)?.plan.collection?.entries??[];
  const ready={owner,client,folders:foldersOf(list)};
  if('makeFile' in request)return ready;
  const matched=items.filter(item=>item.href&&('source' in request?keyOf(item)===keyOf(request.source)&&item.at===request.source.at:
    'studyKey' in request?item.studyKey===request.studyKey:
      item.kind==='Report' && item.cid===request.conversationId && item.workId===request.reportId && item.edition===request.edition));
  if(matched.length!==1)throw Error('This version is unavailable in '+client+'. Check the saved location and reopen it. A customer line is enough for a study.');
  const source=matched[0];
  const existing=list.find(f=>f.key===keyOf(source));
  return {...ready,source,existing:existing?(existing.folder||'Unfiled'):undefined};
}

function FilingDialog({request,close}:{request:Request;close:()=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  const [ready,set]=useState<Ready>();
  const [heading,title]=useState(request.title);
  const [folder,group]=useState('');
  const [note,describe]=useState('');
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const [saved,confirm]=useState('');
  const [first]=useState(request);
  useEffect(()=>{
    const node=modal.current;
    let live=true;
    node?.showModal();
    const stop=onActiveClient(close);
    prepare(first).then(data=>{
      if(!live)return;
      set(data);
      if(data.source){title(data.source.name.slice(0,150));describe((data.source.excerpt||data.source.figures||'').slice(0,1600));}
    }).catch(e=>{if(live)fail(e instanceof Error?e.message:'Reopen the customer to check Evidence.');});
    return ()=>{live=false;stop();node?.close();};
  },[first,close]);
  async function save(){
    if(!ready||busy||!heading.trim())return;
    const {client,owner,source}=ready;
    const details={name:heading.trim(),folder:folder.trim(),excerpt:note.trim()};
    wait(true);fail('');
    try{
      if((await activeClientNow()).client!==client||(await supabase?.auth.getSession())?.data.session?.user.id!==owner)
        throw Error('The workspace changed. Reopen the original.');
      if('makeFile' in first){
        const {upload}=await import('./EvidenceFiles');
        await upload({owner,client},await first.makeFile(),details);
      }else{
        if(!source)throw Error('Reopen the source.');
        if((await fileItem(owner,client,evidence,source,details)).existing)throw Error('Already in Evidence. Reopen Evidence to organise it.');
      }
      confirm('Saved in '+client+' · Evidence'+(details.folder?' · '+details.folder:'')+'.');
    }catch(e){fail(e instanceof Error?e.message:'Save not confirmed. Check Evidence before trying again.');}
    finally{wait(false);}
  }
  return createPortal(<dialog ref={modal} className="ev-file-dialog" aria-label="Save to Evidence"
    onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <h2>Save to Evidence</h2>
    {error&&<p role="alert">{error}</p>}
    {!ready?!error&&<p role="status">Checking the customer…</p>:saved||ready.existing?
      <><p role="status">{saved||'Already in '+ready.client+' · Evidence · '+ready.existing+'.'}</p>
      <p>Open Evidence and choose Attach to Lever Tree to link the finding to a goal, condition or step.</p></>:
      <><p><b>{ready.client}</b> · Private until you choose to present it.</p>
      <label>Heading<input value={heading} maxLength={150} onChange={e=>title(e.target.value)}/></label>
      <label>Folder (optional)<input list="ev-file-folders" placeholder="Choose or type a folder" value={folder} maxLength={72} onChange={e=>group(e.target.value)}/></label>
      <datalist id="ev-file-folders">{ready.folders.map(f=><option key={f} value={f}/>)}</datalist>
      <label>What does it show? (optional)<textarea rows={3} value={note} maxLength={1600} onChange={e=>describe(e.target.value)}/></label>
      <p>{ready.source?'The original stays in place. Evidence keeps this finding and a link to the source.':'Evidence keeps a separate copy of this file.'}</p>
      <button className="btn btn-primary" type="button" disabled={!heading.trim()||busy} onClick={()=>void save()}>{busy?'Saving…':'Save finding'}</button></>}
    <button className="btn" type="button" disabled={busy} onClick={close}>{saved||ready?.existing?'Done':'Cancel'}</button>
  </dialog>,document.body);
}

export function SaveEvidence(request:Request){
  const [open,show]=useState(false);
  const close=useCallback(()=>show(false),[]);
  return <>
    <button type="button" className="btn btn-sm ev-file-action" onClick={e=>{e.stopPropagation();show(true);}}>Save to Evidence</button>
    {open&&<FilingDialog request={request} close={close}/>}
  </>;
}
