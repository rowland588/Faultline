import {useEffect,useMemo,useState} from 'react';
import {customerKey} from '../../lib/customers';
import {deviceThreads,type Delivery} from './returnPoint';
import {returnCloud} from './returnCloud';

type Journal=ReturnType<typeof deviceThreads>;
export function useHandoff(owner:string,client:string,id?:string,anchor?:string){
  const [state,report]=useState<{journal:Journal;delivery:Delivery}>();
  const journal=useMemo(()=>{
    const chat=id&&anchor?{id,anchor}:undefined;
    const next:Journal=deviceThreads(owner,client,{
      relay:returnCloud(owner,customerKey(client),chat?'chat':'work',id),
      status:delivery=>report({journal:next,delivery}),chat
    });
    return next;
  },[owner,client,id,anchor]);
  useEffect(()=>{
    if(!owner||!client)return;
    const send=()=>{void journal.flush();};
    const hide=()=>{if(document.hidden)send();};
    window.addEventListener('online',send);
    window.addEventListener('pagehide',send);
    window.addEventListener('focus',send);
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      window.removeEventListener('online',send);
      window.removeEventListener('pagehide',send);
      window.removeEventListener('focus',send);
      document.removeEventListener('visibilitychange',hide);
      send();
    };
  },[journal,owner,client]);
  return {journal,delivery:state?.journal===journal?state.delivery:undefined};
}

export function DraftStatus({journal,delivery,resolved,retry}:ReturnType<typeof useHandoff>&{
  resolved:(text:string)=>void;retry?:()=>void;
}){
  const [error,tell]=useState(false);
  if(!delivery)return null;
  if(delivery==='conflict')return <details data-draft-sync={delivery}>
    <summary>Two drafts · Review</summary>
    {journal.choices().map(c=><div key={c.id}>
      <p>{c.title} · Other device · {c.otherText}</p>
      {[false,true].map(other=><button type="button" key={String(other)} onClick={()=>{
        void journal.choose(c.id,other).then(resolved,()=>tell(true));
      }}>{other?'Use other draft':'Keep this device’s draft'}</button>)}
    </div>)}
    {error&&<p role="alert">Reopen to check the latest draft.</p>}
  </details>;
  return <small style={{display:'block'}} data-draft-sync={delivery} role="status">
    {delivery==='local'?<>On this device · <button type="button" onClick={retry||(()=>void journal.flush())}>Retry sync</button></>:
      delivery==='synced'?'Draft synced':'Syncing…'}
  </small>;
}

// Scope unsent words to the last saved turn. Never replay speech, files or a
// request to send. An explicit resume keeps an arriving draft out of the mic.
export function useChatHandoff(owner:string,client:string,id:string,anchor:string){
  const sync=useHandoff(owner,client,id,anchor);
  const {journal}=sync;
  const [resume,offer]=useState<{source:Journal;text:string}>();
  const [error,failed]=useState<Journal>();
  const activity=useMemo(()=>({edited:false,source:journal}),[journal]);
  useEffect(()=>{
    if(!owner||!client||!id)return;
    let active=true;
    const check=()=>{
      if(activity.edited||document.hidden)return;
      void journal.read([]).then(saved=>{
        if(active&&!activity.edited)offer({source:journal,text:saved[0]?.session.draft.input||''});
      },()=>{if(active)failed(journal);});
    };
    check();
    window.addEventListener('focus',check);
    window.addEventListener('online',check);
    return ()=>{active=false;window.removeEventListener('focus',check);window.removeEventListener('online',check);};
  },[journal,activity,owner,client,id]);
  const write=(input:string)=>{
    if(!owner||!client||!id)return;
    activity.edited=true;
    offer(undefined);
    void journal.write({draft:{input},history:[]}).catch(()=>failed(journal));
  };
  return {sync,write,saved:resume?.source===journal?resume.text:'',error:error===journal};
}

