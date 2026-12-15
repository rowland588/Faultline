import {useEffect,useRef,useState} from 'react';
import {Icon} from '../ui/Icon';

// Opening the OS picker needs a synchronous user gesture. Stop recognition in
// parallel and finish preserving the draft before appending a picture.
export function VoicePicker({pause,resume,accept,busy}:{
  pause:()=>Promise<boolean>;resume:()=>void;accept:(file:Blob)=>Promise<void>;busy:boolean;
}){
  const camera=useRef<HTMLInputElement>(null);
  const gallery=useRef<HTMLInputElement>(null);
  const pending=useRef<Promise<boolean>>();
  const mounted=useRef(true);
  const [issue,fail]=useState('');
  const [waiting,setWaiting]=useState(false);
  const finish=async(file?:File)=>{
    const ticket=pending.current;
    if(!ticket)return;
    pending.current=undefined;
    setWaiting(true);
    try{
      const restart=await ticket;
      if(!mounted.current)return;
      if(file)await accept(file);
      if(restart&&mounted.current)resume();
    }catch{fail('Check the last line in Text before continuing.');}
    finally{setWaiting(false);}
  };
  useEffect(()=>{
    mounted.current=true;
    const inputs=[camera.current,gallery.current];
    const cancelled=()=>void finish();
    for(const input of inputs)input?.addEventListener('cancel',cancelled);
    return ()=>{mounted.current=false;for(const input of inputs)input?.removeEventListener('cancel',cancelled);};
  });
  const open=(input:HTMLInputElement|null)=>{
    if(!input||pending.current||busy||waiting)return;
    fail('');
    pending.current=pause();
    void pending.current.catch(()=>fail('Check the last line in Text.'));
    input.click();
  };
  const choose=(el:HTMLInputElement)=>{
    const file=el.files?.[0];
    el.value='';
    void finish(file);
  };
  return <>
    <input type="file" hidden accept="image/*" capture="environment" ref={camera} aria-label="Walk camera" onChange={e=>choose(e.currentTarget)}/>
    <input type="file" hidden accept="image/*" ref={gallery} aria-label="Select from gallery" onChange={e=>choose(e.currentTarget)}/>
    <button type="button" className="btn btn-primary" disabled={busy||waiting} onClick={()=>open(camera.current)}><Icon name="camera" size="1.2em"/> Photo</button>
    <button type="button" className="btn" disabled={busy||waiting} onClick={()=>open(gallery.current)}>Gallery</button>
    {issue&&<small role="alert">{issue}</small>}
  </>;
}
