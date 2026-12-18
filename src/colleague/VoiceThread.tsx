import {MarkPhoto} from '../ui/PhotoTool';
import {VoicePicker} from './VoicePicker';
import {getBlob} from '../db/blobs';
import {useEffect,useRef,useState} from 'react';
import type {ColleagueTurn} from './conversation';
import {WalkLens} from './WalkLens';
import {Icon} from '../ui/Icon';
import './voiceThread.css';

export type SavePhotoMarks=(turnId:string,pins:import('../types').MediaPin[])=>Promise<void>;
export function VoiceImage({turn,saveMarks}:{turn:ColleagueTurn;saveMarks?:SavePhotoMarks}){
  const blobKey=turn.media?.blobKey;
  const [src,set]=useState('');
  useEffect(()=>{
    let url='',active=true;
    if(!blobKey)return;
    void getBlob(blobKey).then(blob=>{
      if(active&&blob?.type.startsWith('image/'))set(url=URL.createObjectURL(blob));
    }).catch(()=>{});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[blobKey]);
  return src?<><img src={src} width={142} height={94} alt="Attached photograph"/><MarkPhoto src={src} pins={turn.pins} save={saveMarks?pins=>saveMarks(turn.id,pins):undefined}/></>:null;
}

export function VoiceThread({turns,saveMarks}:{turns:readonly ColleagueTurn[];saveMarks?:SavePhotoMarks}){
  const scroll=useRef<HTMLDivElement>(null);
  const follow=useRef(true);
  const visible=turns.filter(t=>!t.struck&&!t.answering).slice(-24);
  const last=visible[visible.length-1];
  useEffect(()=>{
    const el=scroll.current;
    if(el&&follow.current)el.scrollTop=el.scrollHeight;
  },[last?.id,last?.text]);
  if(!last)return null;
  return <div ref={scroll} className="voice-thread" role="region" aria-label="Recent conversation" tabIndex={0}
    onScroll={e=>{const el=e.currentTarget;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<40;}}>
    {visible.map(t=>{
      const photo=t.kind==='photo';
      const text=t.text||t.heard||t.transcript;
      if(!text&&!photo)return null;
      return <div key={t.id} className={t.kind==='reply'?'vt-luna':'vt-me'}>
        <b>{photo?'Photo saved':t.kind==='reply'?'Luna':'You'}</b>
        {photo&&t.media&&<VoiceImage key={t.media.blobKey} turn={t} saveMarks={saveMarks}/>}
        {text&&<p>{text}</p>}
      </div>;
    })}
  </div>;
}

export function VoicePhoto({save,pause,resume}:{save:(files:Blob[])=>Promise<string|undefined>;pause:()=>Promise<boolean>;resume:()=>void}){
  const [lens,show]=useState(false);
  const [message,set]=useState('');
  const [busy,wait]=useState(false);
  const store=async(file:Blob)=>{
    show(false);wait(true);set('');
    try{if(!await save([file]))throw Error();}
    catch{set('Photo could not be saved. Try again.');}
    finally{wait(false);}
  };
  return <div className="voice-photo">
    <VoicePicker pause={pause} resume={resume} busy={busy} accept={store}/>
    {typeof navigator.mediaDevices?.getUserMedia==='function'&&<button className="btn" type="button" disabled={busy} onClick={()=>{set('');show(true);}}><Icon name="camera" size={18}/> Live camera</button>}
    {lens&&<WalkLens close={()=>show(false)} capture={store}/>}
    <small role="status">{busy?'Saving photo…':message}</small>
  </div>;
}
