import {FieldWriter} from '../../ui/FieldWriter';
import {useEffect,useMemo,useState} from 'react';
import {activeClientNow} from '../../lib/activeClient';
import {supabase} from '../../cloud/client';
import {loadCollections,type Stream} from './tracker';
import {keyOf,evidence,findCollection,type FilingSource} from './collection';
import {shareable,type Proof} from './reviewFiles';
import {blankCover,originals,savePack,sourceGroup,sourceId,sourceUpdate,type Cover} from './clientPack';
import {exportBoard,type Update} from './DirectorBoard';

type Draft={cover:Cover;comments:Record<string,string>;selection:Set<string>;row?:Stream};
const initial=():Draft=>({cover:blankCover,comments:{},selection:new Set()});
export function usePack(owner:string,client:string){
  const [draft,setDraft]=useState(initial);
  const [collections,setLibrary]=useState<Stream[]>([]);
  const library=collections.filter(r=>r.plan.collection?.type==='pack');
  const [sources,setSources]=useState<FilingSource[]>([]);
  const [error,fail]=useState('');
  const [notice,inform]=useState('');
  const [busy,wait]=useState(false);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let live=true;
    void Promise.all([loadCollections(owner,client),import('./CustomerFiles').then(m=>m.customerFiles(client,false,true))])
      .then(([rows,list])=>{
        if(!live)return;
        setLibrary(rows);setSources([...new Map(list.map(s=>[sourceId(s),s])).values()]);setReady(true);
      }).catch(()=>{if(live)fail('Could not open the saved packs and evidence. Reopen the workspace to retry.');});
    return ()=>{live=false;};
  },[client,owner]);
  const {files,slides,missing}=useMemo(()=>{
    const keys=new Set(sources.filter(s=>s.href).map(keyOf));
    const entries=findCollection(collections,evidence)?.plan.collection?.entries||[];
    const files=new Map<string,Proof>();
    const slides=new Map<string,Proof>();
    let missing=0;
    for(const item of entries){
      if(item.file||keys.has(item.key))files.set(item.key,shareable(owner,client,item));
      else missing++;
    }
    for(const row of collections){
      const c=row.plan.collection;
      if(c?.type!=='presentation')continue;
      for(const item of c.entries){
        if(item.file?!entries.some(f=>f.key===item.key&&f.file?.id===item.file?.id):!keys.has(item.key)){missing++;continue;}
        slides.set(JSON.stringify([row.id,row.revision,item.key]),{...shareable(owner,client,item),name:c.title+' · '+item.name});
      }
    }
    return {files,slides,missing};
  },[sources,collections,owner,client]);
  function change(edit:Partial<Draft>){setDraft({...draft,...edit});inform('Unsaved changes');}
  function open(id:string){
    const row=library.find(r=>r.id===id),p=row?.plan.collection?.pack;
    setDraft(p?{row,cover:{title:p.title,recipient:p.recipient,message:p.message},comments:p.comments,selection:new Set(p.selection)}:initial());
    inform(p?'Draft reopened. Check the current selection before presenting or downloading.':'');
    fail('');
  }
  async function save(valid:string[]){
    if(busy)return;
    wait(true);fail('');inform('');
    try{
      const row=await savePack(owner,client,{...draft.cover,selection:valid,comments:Object.fromEntries(
        Object.entries(draft.comments).filter(([k])=>valid.includes(k)))},draft.row);
      setLibrary([row,...collections.filter(r=>r.id!==row.id)]);
      setDraft({...draft,row,selection:new Set(valid)});
      inform('Pack saved');
    }catch(e){fail(e instanceof Error?e.message:'Save not confirmed.');}
    finally{wait(false);}
  }
  async function download(updates:Update[],button:HTMLButtonElement){
    if(busy)return;
    wait(true);fail('');
    try{
      await exportBoard(client,draft.cover,updates,async()=>button.isConnected&&
        (await activeClientNow()).client===client && (await supabase?.auth.getSession())?.data.session?.user.id===owner);
    }catch(e){fail(e instanceof Error?e.message:'Download failed. Check the selected files and try again.');}
    finally{wait(false);}
  }
  return {draft,library,files,slides,missing,ready,sources,busy,error,notice,open,change,save,download};
}

type Editor=ReturnType<typeof usePack>;
export function PackCover({pack}:{pack:Editor}){
  const {draft:{cover,row},library,change,open,busy}=pack;
  return <fieldset className="dr-cover" disabled={busy}>
    <legend>Client pack</legend>
    {!!library.length&&<label>Saved packs<select value={row?.id||''} onChange={e=>{
      if(pack.notice!=='Unsaved changes'||window.confirm('Discard unsaved changes to this pack?'))open(e.target.value);
    }}>
      <option value="">New pack</option>
      {library.map(r=><option key={r.id} value={r.id}>{[r.plan.collection?.title,r.plan.collection?.pack?.recipient].filter(Boolean).join(' · ')}</option>)}
    </select></label>}
    <label>Pack name<input maxLength={96} value={cover.title} onChange={e=>change({cover:{...cover,title:e.target.value}})}/></label>
    <label>Prepared for<input placeholder="Stakeholder or team" maxLength={120} value={cover.recipient} onChange={e=>change({cover:{...cover,recipient:e.target.value}})}/></label>
    <label className="dr-intro">Opening message<textarea rows={3} maxLength={1200} placeholder="What changed, why it matters and any decision you need" value={cover.message} onChange={e=>change({cover:{...cover,message:e.target.value}})}/></label>
    <FieldWriter label="Opening message" value={cover.message} apply={message=>change({cover:{...cover,message}})} limit={1200}/>
  </fieldset>;
}

export function workspaceChoices(pack:Editor,updates:Update[],choose:(id:string,name:string)=>React.ReactNode){
  const {sources,draft:{selection,comments},change}=pack;
  const groups=new Map<string,FilingSource[]>();
  for(const s of sources){
    const label=sourceGroup(s.kind);
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label)?.push(s);
  }
  if(!groups.size)return null;
  const counts=[...groups].map(([label,items])=>label+' · '+items.length);
  if(selection.has('overview'))updates.push({status:'Workspace',title:'At a glance',need:'',progress:'',finding:'',next:'',review:'',actions:[],proof:[],
    steps:counts.map(label=>({label,progress:''})),stepLabel:'Workspace items'});
  return <section className="dr-sources"><h4>Across the workspace</h4>
    {choose('overview','Include workspace totals ('+counts.join(' / ')+')')}
    <p>Choose individual items for the update. Each adds its title, date and your takeaway. Files and chat messages stay private.</p>
    {[...groups].map(([label,items])=><details key={label}><summary>{label} ({items.length})</summary>
      {items.map(s=>{
        const id=sourceId(s),included=selection.has(id);
        const text=comments[id]??'';
        const item=sourceUpdate(s,text);
        if(included)updates.push(item);
        const update=(value:string)=>change({comments:{...comments,[id]:value}});
        const excerpt=s.kind==='Line capacity'?s.excerpt:s.figures;
        return <div key={id}>
          {choose(id,item.status+' · '+s.name)}
          {included&&<><label>Takeaway for {s.name}<textarea rows={2} maxLength={1600} value={text} onChange={e=>update(e.target.value)}/></label>
          <FieldWriter label="Takeaway" value={text} apply={update} limit={1600}/>
            {excerpt&&<button onClick={()=>update(excerpt)}>Use recorded figures</button>}</>}
        </div>;
      })}
    </details>)}
  </section>;
}

export function PackDownload({pack,updates}:{pack:Editor;updates:Update[]}){
  const files=originals(updates);
  return <>
    <button disabled={pack.busy} className="mw-main" onClick={e=>void pack.download(updates,e.currentTarget)}>
      {pack.busy?'Preparing pack…':'Approve and download'}
    </button>
    <small>{files.length?'ZIP with '+files.length+' original file'+(files.length===1?'':'s')+'. Extract it and open index.html.':'Offline HTML. Opens in a browser.'} Nothing is sent automatically.</small>
    {pack.error&&<p role="alert">{pack.error}</p>}
  </>;
}
