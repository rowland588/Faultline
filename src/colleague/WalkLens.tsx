import {useEffect,useRef,useState} from 'react';

// The existing recogniser owns the microphone. Never request a second audio track.
export function WalkLens({close,capture}:{close:()=>void;capture:(file:Blob)=>void}){
  const video=useRef<HTMLVideoElement>(null);
  const [ready,setReady]=useState(false);
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let live=true,stream:MediaStream|undefined;
    function stop(){stream?.getTracks().forEach(t=>t.stop());}
    function away(){if(document.hidden){live=false;stop();fail(true);}}
    document.addEventListener('visibilitychange',away);
    void navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920}},audio:false}).then(async s=>{
      stream=s;
      if(!live||!video.current){stop();return;}
      video.current.srcObject=s;
      await video.current.play();
      if(live)setReady(true);
    }).catch(()=>{stop();if(live)fail(true);});
    return ()=>{live=false;stop();document.removeEventListener('visibilitychange',away);};
  },[]);
  const snap=()=>{
    const v=video.current;
    if(!v?.videoWidth){fail(true);return;}
    const c=document.createElement('canvas');
    c.width=v.videoWidth;c.height=v.videoHeight;
    const ctx=c.getContext('2d');
    if(!ctx){fail(true);return;}
    ctx.drawImage(v,0,0);
    setReady(false);
    c.toBlob(b=>{if(!video.current)return;if(b?.size)capture(b);else fail(true);},'image/jpeg',0.92);
  };
  return <div className="walk-lens">
    {failed?<p>Camera unavailable. Close this view and use Photo.</p>:<video ref={video} autoPlay muted playsInline/>}
    <div>{!failed&&<button type="button" className="btn btn-primary" disabled={!ready} onClick={snap}>Capture</button>}
      <button type="button" className="btn" onClick={close}>Close camera</button></div>
  </div>;
}
