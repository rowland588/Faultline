import { useRef, useState } from 'react';
import { attachMachineFiles, getBlob, setMachineFileMarks } from '../db';
import type { Asset, DocRef } from '../lib/testing';
import { papersOf } from '../lib/machinePicture';
import { types } from '../lib/machineFileType';
import { deliverBlob } from '../lib/savePdf';

import {useBlobSource} from '../lib/useBlobUrl';
import {Marks} from './PhotoMarks';
import {MarkPhoto} from './PhotoTool';

function OpenFile({doc,asset,edit}:{doc:DocRef;asset:Asset;edit:boolean}) {
  const {url,state}=useBlobSource(doc.blobKey);
  const [error,setError]=useState('');
  const download = async () => {
    try {
      const blob=await getBlob(doc.blobKey);
      if (!blob) throw Error();
      await deliverBlob(blob,doc.name);
    } catch { setError('Could not open the file on this device.'); }
  };
  return <>
    {state==='missing'&&<p role="status">Waiting for this file to sync to this device.</p>}
    {error && <p role="status">{error}</p>}
    {url && <>
      {doc.mime.startsWith('video/') && <video src={url} controls playsInline preload="metadata" aria-label={doc.name}
        onError={()=>setError('This browser cannot play the video. Download the original to open it.')} />}
      {doc.mime.startsWith('image/') && <>{doc.pins?.length?<div className="mark-work"><div className="ev-stage ev-marked"><Marks src={url} pins={doc.pins}/></div></div>:<img src={url} alt={doc.name}/>}<MarkPhoto src={url} pins={doc.pins} save={edit?pins=>setMachineFileMarks(asset,doc.id,pins):undefined}/></>}
      {doc.mime==='application/pdf' && <iframe title={doc.name} src={url}/>}
      <button type="button" className="btn btn-sm" onClick={()=>void download()}>Download original</button>
    </>}
  </>;
}

export function MachineFiles({asset,edit}:{asset:Asset;edit:boolean}) {
  const input=useRef<HTMLInputElement>(null);
  const [open,setOpen]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const docs = papersOf(asset).reverse();
  async function save(files:File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await attachMachineFiles(asset,files);
      setMessage('Saved on this device. Allow sync to finish before scanning on another device.');
    } catch(e) { setMessage(e instanceof Error ? e.message : 'The files could not be saved.'); }
    finally { setBusy(false); }
  }
  return <section className="ml-section" aria-label="Machine files">
    <h2>Videos and documents</h2>
    {edit && <>
      <p>People with access to this machine can open these files. Up to 50 MB per file.</p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={()=>input.current?.click()}>{busy?'Saving…':'Add video or document'}</button>
      <input hidden ref={input} aria-label="Choose machine files" type="file" multiple accept={Object.keys(types).map(t=>'.'+t).join(',')}
        onChange={e=>{const files=Array.from(e.target.files??[]); e.target.value=''; void save(files);}}/>
    </>}
    {message && <p role="status">{message}</p>}
    {!docs.length && <p>No files attached yet.</p>}
    {docs.map(d=><div className="ml-file" key={d.id}>
      <button type="button" aria-expanded={open===d.id} onClick={()=>setOpen(open===d.id?'':d.id)}>
        <strong>{d.name}</strong><small>{new Date(d.savedAt).toLocaleDateString('en-GB')} · {open===d.id?'Close':'Open'}</small>
      </button>
      {open===d.id && <OpenFile doc={d} asset={asset} edit={edit}/>}
    </div>)}
  </section>;
}
