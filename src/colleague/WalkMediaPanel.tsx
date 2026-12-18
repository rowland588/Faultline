import {useEffect,useRef,useState} from 'react';
import type {ColleagueTurn} from './conversation';
import {galleryRequest,transcriptRequest,walkTranscript} from './walkMedia';
import {VoiceImage} from './VoiceThread';

export function WalkMediaPanel({turns,saveMarks}:{turns:ColleagueTurn[];saveMarks:import('./VoiceThread').SavePhotoMarks}){
  const log=useRef<HTMLDetailsElement>(null);
  const gallery=useRef<HTMLDetailsElement>(null);
  const field=useRef<HTMLTextAreaElement>(null);
  const [open,show]=useState(false);
  const [view,expand]=useState(false);
  const [status,set]=useState('');
  const photos=turns.filter(t=>t.kind==='photo'&&!t.struck);
  const groups=[...new Set(photos.map(t=>t.walkGroup).filter((s):s is string=>!!s))];
  const last=[...turns].reverse().find(t=>!t.struck&&(t.kind==='said'||t.kind==='typed'));
  const text=last?.text||last?.heard||'';
  useEffect(()=>{
    set('');
    const panel=transcriptRequest(text)?log.current:galleryRequest(text)?gallery.current:null;
    if(panel){panel.open=true;panel.scrollIntoView({block:'nearest'});}
  },[last?.id,text]);
  const copy=async()=>{
    const el=field.current;
    if(!el)return;
    try{await navigator.clipboard.writeText(el.value);set('Transcript copied.');}
    catch{el.focus();el.select();set('Text selected. Use Copy on your device.');}
  };
  return <>
    {!!groups.length&&<details ref={gallery} onToggle={e=>expand(e.currentTarget.open)}>
      <summary>Photo groups · {groups.length}</summary>
      {view&&<div className="walk-groups">{groups.map(group=><section key={group}><b>{group}</b>
        {photos.map((t,i)=>t.walkGroup===group&&<figure key={t.id}>
          {t.media&&<VoiceImage key={t.media.blobKey} turn={t} saveMarks={saveMarks}/>}
          <figcaption>Photo {i+1}{t.text?' · '+t.text:''}</figcaption>
        </figure>)}
      </section>)}</div>}
    </details>}
    <details ref={log} onToggle={e=>show(e.currentTarget.open)}>
      <summary>Original transcript</summary>
      {open&&<><textarea aria-label="Walk transcript" ref={field} readOnly rows={6} value={walkTranscript(turns)}/>
        <button type="button" className="btn" onClick={()=>void copy()}>Copy transcript</button>
        <small role="status">{status}</small></>}
    </details>
  </>;
}
