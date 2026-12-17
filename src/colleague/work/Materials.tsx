import {VisualKey} from './VisualKey';
import {visualText} from './pageVisual';
import {useDeviceReader} from '../deviceReader';
import {useEffect,useRef,useState} from 'react';
import type {Material} from './workAdvice';
import {documentFile,slides,film,publicationPaper} from './materialFiles';
import {PrintWork} from './PrintWork';
import {clientCopy, trainerCopy, edition, type Publication} from './publication';

function ClientEdition({item,close}:{item:Material;close:()=>void}){
  const [title,rename]=useState(item.title);
  const [selected,select]=useState<number[]>([]);
  const [approved,approve]=useState<Publication>();
  const [error,report]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[approved]);
  const copy=clientCopy(item,title,selected);
  if(approved)return <section className="mw-issue" aria-label="Approved client copy">
    <small>CLIENT COPY · {approved.reference}</small>
    <h3 tabIndex={-1} ref={heading}>{approved.title}</h3>
    <p>{approved.pages.length} of {item.pages.length} selected. Open the client view before sharing your screen.</p>
    <nav>
      <PrintWork label="Open client view" previewOnly paper={()=>publicationPaper(approved)}/>
      <PrintWork label="Print A3" paper={()=>publicationPaper(approved)}/>
      <button type="button" onClick={()=>documentFile(approved)}>Client document</button>
      <button type="button" onClick={()=>void slides(approved).catch(()=>report(true))}>Client PowerPoint</button>
    </nav>
    {error&&<p role="alert">PowerPoint export failed. Try again.</p>}
    <nav>
      <button type="button" onClick={()=>{report(false);approve(undefined);}}>Change selection</button>
      <button type="button" onClick={close}>Back to private edition</button>
    </nav>
  </section>;
  return <section className="mw-issue" aria-label="Prepare client copy">
    <h3 tabIndex={-1} ref={heading}>Choose what the client sees</h3>
    <p>Check the title and each selected page. Trainer answers stay private. Nothing is sent.</p>
    <label>Client title<input value={title} maxLength={95} onChange={e=>rename(e.target.value)}/></label>
    {item.pages.map((p,i)=><label className="mw-choice" key={i}>
      <input type="checkbox" checked={selected.includes(i)} aria-label={'Include '+(i+1)+' · '+p.heading}
        onChange={e=>select(e.target.checked?[...selected,i]:selected.filter(n=>n!==i))}/>
      <span><b>{i+1} · {p.heading}</b><span>{p.body}</span><VisualKey page={p}/>{p.question&&<em>{p.question}</em>}</span>
    </label>)}
    <nav className="mw-approve">
      <button className="mw-main" type="button" disabled={!copy} onClick={()=>approve(copy)}>Approve client copy ({selected.length})</button>
      <button type="button" onClick={close}>Cancel</button>
    </nav>
  </section>;
}

function Pack({item}:{item:Material}){
  const [index,show]=useState(0);
  const [answer,reveal]=useState(false);
  const [message,report]=useState('');
  const [recording,record]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const recordingRef=useRef<AbortController>();
  const picker=useRef<HTMLDialogElement>(null);
  const [choosing,choose]=useState(false);
  const page=item.pages[index];
  const reader=useDeviceReader(item.id);
  const move=(i:number)=>{if(item.pages[i]){show(i);reveal(false);reader.stop();}};
  useEffect(()=>()=>{recordingRef.current?.abort();},[]);
  const video=async()=>{
    if(recordingRef.current){recordingRef.current.abort();return;}
    const c=new AbortController();recordingRef.current=c;record(true);
    try{await film(item,c.signal,report);report(c.signal.aborted?'Cancelled.':'Video ready. Check downloads.');}
    catch(e){report(e instanceof Error?e.message:'Could not record.');}
    finally{if(recordingRef.current===c){record(false);recordingRef.current=undefined;}}
  };
  const full=trainerCopy(item);
  return <section className="mw-pack"><small>{item.origin?'WORKSPACE':'WORKSTREAM'} MATERIAL · {item.pages.length} {item.pages.length===1?'PAGE':'PAGES'}</small>
    <h3>{item.title}</h3>
    <small>Private · {edition(item)}</small>
    {item.origin&&<p>{item.origin.title} · {item.origin.links} links at creation</p>}
    <button type="button" className="mw-main" disabled={recording} onClick={()=>{choose(true);picker.current?.showModal();}}>Prepare client copy</button>
    <dialog className="mw-picker" ref={picker} aria-label="Client copy" onClose={()=>choose(false)}>
      {choosing&&<ClientEdition item={item} close={()=>picker.current?.close()}/>}
    </dialog>
    <details><summary>Review content</summary>{item.pages.map((p,i)=><article key={i}><h4>{p.heading}</h4><p>{p.body}</p><VisualKey page={p}/><b>{p.question}</b><p>{p.answer}</p></article>)}</details>
    <small>Full private edition · all pages{item.pages.some(p=>p.answer)?' including trainer answers in PowerPoint notes and the document':''}</small>
    <nav>
      <button type="button" onClick={()=>{move(0);dialog.current?.showModal();}}>Private preview</button>
      <button type="button" onClick={()=>documentFile(full)}>Document</button>
      <button type="button" onClick={()=>void slides(full).catch(()=>report('PowerPoint export failed.'))}>PowerPoint</button>
      <PrintWork label="Print full A3" paper={()=>publicationPaper(full)}/>
      <button type="button" onClick={()=>void video()}>{recording?'Cancel video':'Video · WebM'}</button>
    </nav>
    {message&&<p role="status">{message}</p>}
    <dialog ref={dialog} className="mw-stage" aria-label="Presentation" onClose={()=>reader.stop()} onKeyDown={e=>{
      if(e.key==='ArrowRight')move(index+1);
      if(e.key==='ArrowLeft')move(index-1);
    }}>
      <nav><span>{item.title}</span><button type="button" onClick={()=>dialog.current?.close()}>End presentation</button></nav>
      <article><small>{index+1} / {item.pages.length}</small><h2>{page.heading}</h2><p>{page.body}</p><VisualKey page={page}/>
        {page.question&&<h3>{page.question}</h3>}
        {page.answer&&(answer?<p>{page.answer}</p>:<button type="button" onClick={()=>reveal(true)}>Reveal answer</button>)}
      </article>
      <nav>
        <button type="button" disabled={!index} onClick={()=>move(index-1)}>Previous</button>
        <button type="button" onClick={()=>reader.say([page.heading,page.body,visualText(page),page.question,answer?page.answer:''].join('. '))}>Read slide</button>
        {reader.issue&&<span role="alert">{reader.issue}</span>}
        <button type="button" onClick={()=>move((index+1)%item.pages.length)}>{index+1===item.pages.length?'Restart':'Next'}</button>
      </nav>
    </dialog>
  </section>;
}
export function Materials({items}:{items:Material[]}){
  return <>{items.map(item=><Pack key={item.id} item={item}/>)}</>;
}
