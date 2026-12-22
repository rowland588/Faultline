import {filedMaterial} from './fileMaterial';
import {VisualKey} from './VisualKey';
import {outline} from './branches';
import {AttachFinding,type TreeTarget} from './AttachFinding';
import {FieldWriter} from '../../ui/FieldWriter';
import {shareable,showProof,type Proof} from './reviewFiles';
import {fileType,Original,Upload} from './EvidenceFiles';
import {useEffect,useRef,useState} from 'react';
import {onActiveClient} from '../../lib/activeClient';
import {onDataChange} from '../../db';
import {loadCollections,type Stream} from './tracker';
import {date} from './continuity';
import {customerFiles} from './CustomerFiles';
import {draft,evidence,fileItem,findCollection,foldersOf,keyOf,writeCollection,type FilingSource,type Finding,type FileTo} from './collection';

// Use the original file identity even after the consultant retitles a finding.
const isVideo=(item:Finding)=>item.kind==='Video'||!!(item.file && fileType(item.file.name)?.startsWith('video/'));
type Slide={heading:string;text:string;file?:Proof};
function showOnly(client:string,title:string,slides:Slide[]){
  const screen=window.open('','_blank');
  if(!screen)throw Error('Allow this window to open to present the selection.');
  screen.opener=null;
  const doc=screen.document;
  doc.title=title;
  const add=(tag:string,text:string,parent:HTMLElement=doc.body)=>{
    const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;
  };
  const meta=doc.createElement('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';doc.head.append(meta);
  add('style',`
    body{margin:0;color:#eef7ff;background:#112f46;font:clamp(17px,2.4vw,36px)/1.45 system-ui;overflow-wrap:anywhere}
    main{min-height:100dvh;box-sizing:border-box;padding:7vw;display:flex;flex-direction:column;justify-content:center;border-top:10px solid #64e2ce}
    header,small{color:#8cebd6;font-size:.75em;font-weight:650}
    h1{margin:.45em 0;font-size:1.8em;line-height:1.1;letter-spacing:-.025em}
    p{white-space:pre-wrap;margin:.5em 0 1.5em}
    button{font:600 17px system-ui;padding:14px;border-radius:12px;background:#e0fbff;border:none;margin:6px;cursor:pointer}
    @media print{main{break-after:page;min-height:0}button{display:none}body,header,small{color:#112f46;background:white}}
  `,doc.head);
  let current=0;
  const display=()=>{
    doc.body.replaceChildren();
    const main=add('main','');
    add('header',client+'   /   '+title,main);
    add('h1',slides[current].heading,main);
    add('p',slides[current].text,main);
    add('small',(current+1)+' of '+slides.length,main);
    const nav=add('nav','',main);
    const file=slides[current].file;
    if(file)add('button','Open evidence',nav).onclick=()=>showProof(doc,[file]);
    if(current>0)add('button','Previous',nav).onclick=()=>{current--;display();};
    if(current<slides.length-1)add('button','Next',nav).onclick=()=>{current++;display();};
    add('button','End presentation',nav).onclick=()=>screen.close();
    screen.scrollTo(0,0);
  };
  display();
  doc.onkeydown=e=>{
    if(doc.querySelector('dialog[open]'))return;
    if(e.key==='Escape')screen.close();
    if(e.key==='ArrowRight'&&current<slides.length-1){current++;display();}
    if(e.key==='ArrowLeft'&&current>0){current--;display();}
  };
  return screen;
}

type Props=TreeTarget & {owner:string;client:string;presentations:boolean;go:(url:string)=>void};
export function Findings({owner,client,presentations,go,...targetTrees}:Props){
  const [sources,setSources]=useState<FilingSource[]>([]);
  const [rows,setRows]=useState<Stream[]>([]);
  const [ready,setReady]=useState(false);
  const [error,fail]=useState('');
  const [name,setName]=useState('');
  const [filter,search]=useState('');
  const [picking,pick]=useState(false);
  const [words,find]=useState('');
  const [folder,group]=useState('');
  const [links,linked]=useState('');
  const [clipsOnly,showClips]=useState(false);
  const [busy,setBusy]=useState(false);
  const [selected,select]=useState<string[]>([]);
  const [preview,setPreview]=useState<Slide[]>([]);
  const [notice,say]=useState('');
  const [retry,refresh]=useState(0);
  const [editing,edit]=useState<Finding>();
  const screen=useRef<Window|undefined>(undefined);
  useEffect(()=>{
    let seq=0;
    const read=()=>{
      const n=++seq;
      void Promise.all([customerFiles(client,false,true),loadCollections(owner,client)]).then(([files,data])=>{
        if(n!==seq)return;
        setSources(files.filter(s=>s.href));setRows(data);setReady(true);fail('');
        select([]);setPreview([]);
      }).catch(()=>{if(n===seq){setReady(false);fail('Could not load these folders. Check your connection.');}});
    };
    read();
    const off=onDataChange(read);
    const end=()=>{if(screen.current&&!screen.current.closed)screen.current.close();};
    const stop=onActiveClient(end);
    window.addEventListener('pagehide',end);
    return ()=>{seq++;off();stop();end();window.removeEventListener('pagehide',end);};
  },[client,owner,retry]);
  const target=presentations?draft(name):evidence;
  const row=findCollection(rows,target);
  const list=row?.plan.collection?.entries||[];
  const saved=findCollection(rows,evidence)?.plan.collection?.entries||[];
  const folders=foldersOf(list);
  const keys=new Set(targetTrees.plans.filter(t=>!t.plan.removedTree&&!t.plan.deletedOn)
    .flatMap(t=>outline(t.plan).filter(n=>n.text.trim()).flatMap(n=>t.plan.evidenceLinks?.[n.id]??[])));
  const shown=list.filter(item=>presentations||(
    (!clipsOnly||isVideo(item))&&(!links||keys.has(item.key)===(links==='linked'))&&
    (!folder||(item.folder?'folder:'+item.folder:'none')===folder)&&
    [item.kind,item.folder,item.file?.name,item.name,item.excerpt].join(' ').toLowerCase().includes(words.toLowerCase().trim())
  ));
  const clear=()=>{find('');group('');linked('');showClips(false);};
  const match=(f:Finding)=>f.file?saved.find(item=>item.key===f.key&&item.file?.id===f.file?.id):sources.find(s=>keyOf(s)===f.key);
  const reset=()=>{select([]);setPreview([]);edit(undefined);pick(false);search('');say('');fail('');};
  const run=async(fn:()=>Promise<Stream>,note:string)=>{
    if(busy)return;
    setBusy(true);fail('');
    try{
      const result=await fn();
      setRows(old=>[result,...old.filter(s=>s.id!==result.id)]);
      reset();clear();say(note);
    }catch(e){fail(e instanceof Error?e.message:'Could not confirm the change.');}
    finally{setBusy(false);}
  };
  const save=(entries:Finding[],note:string)=>void run(()=>writeCollection(owner,client,target,entries,row),note);
  const add=(to:FileTo,s:FilingSource)=>void run(async()=>{
    const result=await fileItem(owner,client,to,s);
    if(result.existing)throw Error('Already in '+to.title+'.');
    return result.saved;
  },'Added to '+to.title+'. The original stays in place.');
  const feedback=error?<p role="alert">{error} <button onClick={()=>{reset();setName('');refresh(x=>x+1);}}>Reload folders</button></p>:notice?<p role="status">{notice}</p>:null;
  if(!ready)return feedback||<p>Opening folders…</p>;
  if(presentations&&!row)return <>
    <h3>Presentations</h3><p>Build a private draft. Only findings you select and preview can be shown.</p>
    {rows.map(r=>r.plan.collection?.type==='presentation'&&<button key={r.id} className="mw-file" onClick={()=>{reset();setName(r.plan.collection?.title||"");}}>
      <small>Draft</small><b>{r.plan.collection.title}</b><span>{r.plan.collection.entries.length} findings</span>
    </button>)}
    <form className="mw-tools" onSubmit={e=>{e.preventDefault();void run(async()=>{
      const result=await writeCollection(owner,client,draft(filter),[]);setName(result.plan.collection?.title||"");return result;
    },'Draft created.');}}>
      <label>Presentation name<input value={filter} required maxLength={92} placeholder="Friday review" onChange={e=>search(e.target.value)}/></label>
      <button disabled={busy||!filter.trim()}>New presentation</button>
    </form>{feedback}
  </>;
  const eligible=sources.filter(s=>!list.some(f=>f.key===keyOf(s)) &&
    [s.kind,s.name].join(' ').toLowerCase().includes(filter.trim().toLowerCase()));
  const approved=list.filter(f=>selected.includes(f.key)&&match(f)&&(f.file||f.excerpt.trim())).map(f=>({heading:f.name,text:f.excerpt,file:f.file?shareable(owner,client,f):undefined}));
  return <div className="mw-findings">
    {presentations && <button onClick={()=>{reset();setName('');}}>All presentations</button>}
    {presentations&&<h3>{target.title}</h3>}
    {feedback}
    {preview.length?<>
      <p>These are the only findings that will appear with the customer and presentation names.</p>
      {preview.map((s,i)=><section key={i}><h3>{s.heading}</h3><p>{s.text}</p>{s.file&&<button onClick={()=>s.file&&showProof(document,[s.file])}>Preview file</button>}</section>)}
      <button onClick={()=>setPreview([])}>Back to draft</button>
      <button className="mw-main" onClick={()=>{
        try{screen.current?.close();screen.current=showOnly(client,target.title,preview);}
        catch(e){fail(e instanceof Error?e.message:'Unable to open the presentation.');}
      }}>Present selection</button>
    </>:<>
      <p>{presentations?'Private draft. Edit each finding and select what the room should see.':'Add customer work or upload a file. Use a folder to keep findings together. Only you see them until you choose to present them.'}</p>
      <Upload owner={owner} client={client} label={presentations?'Upload to presentation':'Upload evidence'} pending={setBusy} done={async f=>{
        const fresh=await loadCollections(owner,client);
        setRows(fresh);
        if(presentations){
          const before=findCollection(fresh,target);
          if(!before?.plan.collection)throw Error('File kept in Evidence. Reopen the presentation.');
          const result=await writeCollection(owner,client,target,[...before.plan.collection.entries,f],before);
          setRows(prev=>[result,...prev.filter(r=>r.id!==result.id)]);
        }
        if(!isVideo(f))showClips(false);
        clear();reset();say(f.name+' saved.');
      }}/>
      <fieldset disabled={busy}>
        <div className="mw-tools">
          <button className="mw-main" onClick={()=>{pick(!picking);search('');say('');}}>{picking?'Close picker':presentations?'Add finding':'Add evidence'}</button>
          {presentations&&<button disabled={!approved.length||!!editing} onClick={()=>setPreview(approved)}>Preview selection ({approved.length})</button>}
        </div>
        {picking&&<section>
          <label>Find customer work<input type="search" value={filter} onChange={e=>search(e.target.value)} placeholder="Walk, report or dashboard"/></label>
          {presentations&&saved.some(f=>match(f))&&<><h4>From Evidence</h4>{saved.map(f=>match(f)&&!list.some(i=>i.key===f.key)&&<button className="mw-file" key={f.key}
            onClick={()=>save([...list,f],'Copied from Evidence.')}><small>{f.kind}</small><b>{f.name}</b><span>Add</span></button>)}</>}
          <h4>From this workspace</h4>
          {eligible.slice(0,60).map(s=><button className="mw-file" key={keyOf(s)} onClick={()=>add(target,s)}>
            <small>{s.kind}</small><b>{s.name}</b><span>{date(s.at)} · Add</span></button>)}
          {!eligible.length&&<p>No further matches.</p>}
          {eligible.length>60&&<p>Showing the latest 60. Search by name for older work.</p>}
        </section>}
        {!presentations&&list.length>0&&<div className="ev-folder-filter">
          <label>Search evidence<input type="search" disabled={!!editing} value={words} onChange={e=>find(e.target.value)} placeholder="Name, finding or file"/></label>
          <label>Folder<select disabled={!!editing} value={folder} onChange={e=>group(e.target.value)}>
            <option value="">All folders</option><option value="none">Unfiled ({list.filter(f=>!f.folder).length})</option>
            {folders.map(f=><option key={f} value={'folder:'+f}>{f} ({list.filter(i=>i.folder===f).length})</option>)}
          </select></label>
          <label>Lever Tree links<select disabled={!!editing} value={links} onChange={e=>linked(e.target.value)}>
            <option value="">Any</option><option value="linked">Linked</option><option value="loose">Not linked yet</option>
          </select></label>
          {(folder||links||words)&&<button type="button" disabled={!!editing} onClick={clear}>Clear filters</button>}
          <datalist id="ev-saved-folders">{folders.map(f=><option key={f} value={f}/>)}</datalist>
        </div>}
        {!presentations&&<div className="mw-tools" role="group" aria-label="Filter findings">
          <button disabled={!!editing} aria-pressed={!clipsOnly} onClick={()=>showClips(false)}>All findings ({list.length})</button>
          <button disabled={!!editing} aria-pressed={clipsOnly} onClick={()=>showClips(true)}>Videos ({list.filter(isVideo).length})</button>
        </div>}
        {clipsOnly&&!list.some(isVideo)&&<p>No video findings yet. Use Upload evidence to add a clip.</p>}
        {!!list.length&&!shown.length&&(!clipsOnly||list.some(isVideo))&&<p>No matching findings.</p>}
        {shown.map((f,i)=>{
          const original=match(f);
          const snapshot=!presentations&&filedMaterial(f);
          return <section key={f.key}>
            {snapshot?<details>
              <summary>{f.name} · Private document snapshot</summary>
              <small>Filed {date(f.at)} · Trainer answers excluded. Later edits stay in Documents.</small>
              {snapshot.pages.map((page,n)=><article key={n}>
                <h4>{n+1}. {page.heading}</h4><p>{page.body}</p><VisualKey page={page}/>
                {page.question&&<b>{page.question}</b>}
              </article>)}
            </details>:original?<><small>{isVideo(f)?'Video':f.kind} · {date(f.at)}{f.at!==original.at?' · Source changed since filing':''}{!presentations&&f.folder?' · '+f.folder:''}</small>
              {editing?.key===f.key?<><label>Heading<input value={editing.name} maxLength={150} onChange={e=>edit({...editing,name:e.target.value})}/></label>
                {!presentations&&<label>Folder (optional)<input list="ev-saved-folders" value={editing.folder||''} maxLength={72} placeholder="Choose or type a folder" onChange={e=>edit({...editing,folder:e.target.value})}/></label>}
                <label>Finding<textarea rows={6} maxLength={1600} value={editing.excerpt} onChange={e=>edit({...editing,excerpt:e.target.value})}/></label>
                <FieldWriter label="Finding" value={editing.excerpt} apply={excerpt=>edit({...editing,excerpt})} limit={1600} key={editing.key}/>
                <button onClick={()=>edit(undefined)}>Cancel</button>
                <button disabled={!editing.name.trim()||(presentations&&!editing.file&&!editing.excerpt.trim())} onClick={()=>save(list.map(x=>x.key===f.key?{...editing,folder:editing.folder?.trim()}:x),'Finding saved.')}>Save finding</button>
              </>:<>
                <h4>{f.name}</h4>
                {f.excerpt&&<p>{f.excerpt}</p>}
                <div className="mw-tools">
                  {'href' in original?<button onClick={()=>go(original.href)}>Open original</button>:<Original owner={owner} client={client} item={f} presentation={presentations}/>}
                  <button onClick={()=>edit(f)}>{f.excerpt?(presentations?'Edit finding':'Edit or move'):'Write finding'}</button>
                  {shown.length===list.length&&i>0&&<button onClick={()=>{const next=[...list];next.splice(i,1);next.splice(i-1,0,f);save(next,'Order saved.');}}>Move up</button>}
                </div>
                {!presentations&&!editing&&<AttachFinding {...targetTrees} item={f}/>}
                {presentations&&(!!f.file||!!f.excerpt.trim())&&<label className="mw-approve"><input type="checkbox" checked={selected.includes(f.key)}
                  onChange={e=>select(e.target.checked?[...selected,f.key]:selected.filter(k=>k!==f.key))}/>Include in preview{f.file?' (whole file)':''}</label>}
              </>}
            </>:<p>Original unavailable in this customer. Excluded from presentation.</p>}
            {snapshot&&<AttachFinding {...targetTrees} item={f}/>}
            {(!f.file||presentations)&&<details><summary>Remove from folder</summary>
              <button onClick={()=>save(list.filter(x=>x.key!==f.key),'Removed from folder. Original unchanged.')}>Confirm removal</button></details>}
          </section>;
        })}
      </fieldset>
    </>}
  </div>;
}
