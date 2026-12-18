import {SaveEvidence} from '../colleague/work/SaveEvidence';
import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {MediaPin} from '../types';
import {Marks} from './PhotoMarks';
import {useBlobUrl} from '../lib/useBlobUrl';
import './photoTool.css';

type PhotoProps = {src:string; pins?:MediaPin[]; save?:(pins:MediaPin[])=>Promise<void>};

/** Draw a new copy. Coordinates stay relative to the upright photo. Leave
 * space around its edges for marks and keep all notes outside the image. */
async function markedCopy(src:string,pins:MediaPin[]) {
  const img=new Image();
  img.src=src;
  await img.decode();
  const scale=Math.min(1800/img.naturalWidth,1800/img.naturalHeight);
  const w=Math.round(img.naturalWidth*scale), h=Math.round(img.naturalHeight*scale);
  const canvas=document.createElement('canvas');
  const width=Math.max(960,w+100);
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error();
  const font='30px Arial, sans-serif';
  ctx.font=font;
  const notes:string[]=[];
  for (const [i,mark] of pins.entries()) {
    let line=(i+1)+'. ';
    for (const word of mark.note.split(/(\s+)/)) {
      if (ctx.measureText(line+word).width>width-100) {notes.push(line);line='';}
      for (const ch of word) {
        if (ctx.measureText(line+ch).width>width-100) {notes.push(line);line='';}
        line+=ch;
      }
    }
    notes.push(line);
  }
  canvas.width=width;
  canvas.height=h+130+notes.length*43;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,canvas.height);
  ctx.save();ctx.translate((width-w)/2,50);ctx.drawImage(img,0,0,w,h);
  pins.forEach((p,i)=>{
    const x=w*p.x/100,y=h*p.y/100;
    ctx.beginPath();ctx.arc(x,y,23,0,2*Math.PI);
    ctx.fillStyle='#b42318';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='bold 24px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(String(i+1),x,y+1);
  });
  ctx.restore();
  ctx.font=font;ctx.fillStyle='#152a43';
  notes.forEach((line,i)=>ctx.fillText(line,50,h+108+i*43));
  const file=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(), 'image/jpeg',.94));
  return new File([file],'Marked photo.jpg',{type:'image/jpeg'});
}
async function exportPhoto(src:string,pins:MediaPin[]){
  const file=await markedCopy(src,pins);
  const {deliverBlob}=await import('../lib/savePdf');
  await deliverBlob(file,'Marked photo.jpg');
}

function Editor({src,pins=[],save,close}:PhotoProps & {close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [marks,set]=useState(pins);
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const [exported,remember]=useState('');
  const changed=JSON.stringify(marks)!==JSON.stringify(pins);
  const pending=()=>!!dialog.current?.querySelector('.evm-box') || (changed && (save || exported!==JSON.stringify(marks)));
  useEffect(()=>{
    const node=dialog.current;
    node?.showModal();
    return ()=>node?.close();
  },[]);
  function leave(){
    if (!busy && (!pending() || confirm('Close without keeping these changes?'))) close();
  }
  async function run(commit:boolean){
    wait(true);fail('');
    try {
      if(commit && save) {await save(marks);close();}
      else {await exportPhoto(src,marks);remember(JSON.stringify(marks));}
    } catch { fail('Could not save this photo. Your marks are still here.'); }
    finally {wait(false);}
  }
  return createPortal(<dialog ref={dialog} className="mark-editor" aria-label="Mark photo"
    onCancel={e=>{e.preventDefault();leave();}} onKeyDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
    <div className="mark-controls">
      <button type="button" className="btn btn-sm" disabled={busy} onClick={leave}>Close</button>
      <button type="button" className="btn btn-sm" disabled={busy||!marks.length} onClick={()=>void run(false)}>Download marked copy</button>
      {save&&marks.length>0&&<SaveEvidence title="Marked photo" makeFile={()=>markedCopy(src,marks)}/>}
      {save && <button type="button" className="btn btn-primary btn-sm" disabled={busy||!changed} onClick={()=>void run(true)}>Save changes</button>}
    </div>
    {!save && <p>Download a marked copy to keep your notes. The original stays unchanged.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="ev-stage ev-marked" onErrorCapture={()=>fail('This photo cannot be displayed here. Try a JPEG or PNG.')}><Marks general src={src} pins={marks} onPins={set}/></div>
  </dialog>,document.body);
}

export function MarkPhoto(props:PhotoProps) {
  const [open,show]=useState(false);
  return <>
    <button type="button" className="btn btn-sm mark-open" onClick={e=>{e.stopPropagation();show(true);}}>
      {props.pins?.length?'Edit marks ('+props.pins.length+')':'Mark photo'}
    </button>
    {open&&<Editor {...props} close={()=>show(false)}/>}
  </>;
}

export function MarkStoredPhoto({blobKey,...props}:Omit<PhotoProps,'src'> & {blobKey:string}){
  const src=useBlobUrl(blobKey);
  return src?<MarkPhoto {...props} src={src}/>:null;
}

export function PhotoTool(){
  const [file,set]=useState<File>();
  const [src,url]=useState('');
  const [pins,keep]=useState<MediaPin[]>([]);
  const [error,fail]=useState('');
  const camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(!file)return;
    const link=URL.createObjectURL(file);
    url(link);
    return ()=>URL.revokeObjectURL(link);
  },[file]);
  function pick(input:HTMLInputElement){
    const f=input.files?.[0];input.value='';
    if(!f)return;
    if(pins.length&&!confirm('Replace this photo and its marks? Download a copy first if you need it.'))return;
    fail('');keep([]);set(f);
  }
  return <main className="wrap ml-screen">
    <a className="ml-back" href="#/tools">‹ Tools</a>
    <h1>Mark a photo</h1>
    <p>Tap a spot, write a note and save it. Select a number to move or edit it. Download it or save a copy to Evidence before leaving. Your original stays unchanged.</p>
    <div className="mark-controls">
      <button className="btn btn-primary" type="button" onClick={()=>camera.current?.click()}>Take photo</button>
      <button className="btn" type="button" onClick={()=>gallery.current?.click()}>Choose photo</button>
      <input type="file" hidden accept="image/*" capture="environment" ref={camera} onChange={e=>pick(e.target)} aria-label="Camera photo"/>
      <input type="file" hidden accept="image/*" ref={gallery} onChange={e=>pick(e.target)} aria-label="Photo to mark"/>
    </div>
    {src&&<div className="mark-work" onErrorCapture={()=>fail('This photo cannot be displayed here. Try a JPEG or PNG.')}>
      <div className="ev-stage ev-marked"><Marks key={src} general src={src} pins={pins} onPins={keep}/></div>
      <button className="btn" type="button" disabled={!pins.length}
        onClick={()=>void exportPhoto(src,pins).catch(()=>fail('Could not download this photo. Check the image and try again.'))}>Download marked copy</button>
      {pins.length>0&&<SaveEvidence title={file?.name.replace(/\.[^.]+$/,'')||'Marked photo'} makeFile={()=>markedCopy(src,pins)}/>}
    </div>}
    {error&&<p role="alert">{error}</p>}
  </main>;
}
