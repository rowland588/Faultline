import {useEffect,useRef,useState} from 'react';
import type {Material} from './workAdvice';
import {documentFile,slides,film} from './materialFiles';

function Pack({item}:{item:Material}){
  const [index,show]=useState(0);
  const [answer,reveal]=useState(false);
  const [message,report]=useState('');
  const [recording,record]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const recordingRef=useRef<AbortController>();
  const page=item.pages[index];
  const move=(i:number)=>{if(item.pages[i]){show(i);reveal(false);window.speechSynthesis?.cancel();}};
  useEffect(()=>()=>{recordingRef.current?.abort();},[]);
  const video=async()=>{
    if(recordingRef.current){recordingRef.current.abort();return;}
    const c=new AbortController();recordingRef.current=c;record(true);
    try{await film(item,c.signal,report);report(c.signal.aborted?'Cancelled.':'Video ready. Check downloads.');}
    catch(e){report(e instanceof Error?e.message:'Could not record.');}
    finally{if(recordingRef.current===c){record(false);recordingRef.current=undefined;}}
  };
  return <section className="mw-pack"><small>{item.origin?'WORKSPACE':'WORKSTREAM'} MATERIAL · {item.pages.length} {item.pages.length===1?'PAGE':'PAGES'}</small>
    <h3>{item.title}</h3>
    {item.origin&&<small>Private · {item.origin.title} · revision {item.origin.revision} · {item.origin.at.slice(0,10)} · {item.origin.links} links at creation</small>}
    <details><summary>Review content</summary>{item.pages.map((p,i)=><article key={i}><h4>{p.heading}</h4><p>{p.body}</p><b>{p.question}</b><p>{p.answer}</p></article>)}</details>
    <nav>
      <button type="button" className="mw-main" onClick={()=>{move(0);dialog.current?.showModal();}}>Present</button>
      <button type="button" onClick={()=>documentFile(item)}>Document</button>
      <button type="button" onClick={()=>void slides(item).catch(()=>report('PowerPoint export failed.'))}>PowerPoint</button>
      <button type="button" onClick={()=>void video()}>{recording?'Cancel video':'Video · WebM'}</button>
    </nav>
    {message&&<p role="status">{message}</p>}
    <dialog ref={dialog} className="mw-stage" aria-label="Presentation" onClose={()=>window.speechSynthesis?.cancel()} onKeyDown={e=>{
      if(e.key==='ArrowRight')move(index+1);
      if(e.key==='ArrowLeft')move(index-1);
    }}>
      <nav><span>{item.title}</span><button type="button" onClick={()=>dialog.current?.close()}>End presentation</button></nav>
      <article><small>{index+1} / {item.pages.length}</small><h2>{page.heading}</h2><p>{page.body}</p>
        {page.question&&<h3>{page.question}</h3>}
        {page.answer&&(answer?<p>{page.answer}</p>:<button type="button" onClick={()=>reveal(true)}>Reveal answer</button>)}
      </article>
      <nav>
        <button type="button" disabled={!index} onClick={()=>move(index-1)}>Previous</button>
        {window.speechSynthesis&&<button type="button" onClick={()=>{
          window.speechSynthesis.cancel();const speech=new SpeechSynthesisUtterance([page.heading,page.body,page.question,answer?page.answer:''].join('. '));speech.lang='en-GB';window.speechSynthesis.speak(speech);
        }}>Read slide</button>}
        <button type="button" onClick={()=>move((index+1)%item.pages.length)}>{index+1===item.pages.length?'Restart':'Next'}</button>
      </nav>
    </dialog>
  </section>;
}
export function Materials({items}:{items:Material[]}){
  return <>{items.map(item=><Pack key={item.id} item={item}/>)}</>;
}
