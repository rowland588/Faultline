import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { Icon } from '../ui/Icon';
import { productionPair } from '../lib/data/operationsReview';
import { uid } from '../lib/ids';
import type { FileOrigin } from '../lib/data/sources';
import type { CapCtx } from '../capabilities/types';
import type { HtmlArtifact } from './htmlArtifacts';
import { buildFromDashboardInputs, defaultFigure, readDashboardInput, releaseDashboardDraft, type DashboardInput } from './dashboardSources';
import { ConnectLink } from './ConnectSheet';
import { MicrosoftPicker } from './MicrosoftPicker';
import './dashboardSources.css';

interface Row {key:string; name:string; state:string; input?:DashboardInput; error?:boolean}
export function DashboardSourceSheet({visible,artifact,context,onDone,onClose}:{
  visible:boolean; artifact?:HtmlArtifact; context:()=>Promise<CapCtx>; onDone:(artifact:HtmlArtifact)=>void; onClose:()=>void;
}) {
  const [rows,setRows] = useState<Row[]>([]);
  const [name,setName] = useState('');
  const [link,setLink] = useState(false);
  const [ms,setMs] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [reportId] = useState(()=>uid());
  const serial = useRef(Promise.resolve());
  const drafts = useRef(new Set<string>());
  const discard = (key:string) => {
    drafts.current.delete(key);
    void serial.current.then(()=>releaseDashboardDraft('wb-dashboard-' + key)).catch(()=>{});
  };
  useEffect(()=>{
    const pending = drafts.current;
    return ()=>{ for (const key of pending) discard(key); };
  },[]);
  const upload = useRef<HTMLInputElement>(null);
  const patch = (key:string,change:Partial<Row>) => setRows(old=>old.map(r=>r.key===key ? {...r,...change} : r));
  const stage = (picks:{file:File;origin?:FileOrigin}[]) => {
    setMs(false); setLink(false); setMessage('');
    const queue = picks.map(p=>({...p,key:uid()}));
    setRows(old=>[...old,...queue.map(p=>({key:p.key,name:p.file.name,state:'Queued'}))]);
    for (const p of queue) {
      drafts.current.add(p.key);
      serial.current = serial.current.then(async ()=>{
        if (!drafts.current.has(p.key)) return;
        patch(p.key,{state:'Reading…'});
        try {
          const input = await readDashboardInput(p.file,'wb-dashboard-' + p.key,p.origin,progress=>{
            if (progress.total > 0) patch(p.key,{state:'Reading · ' + Math.min(99,Math.round(progress.done/progress.total*100)) + '%'});
          });
          patch(p.key,{input,state:'Ready'});
        } catch (e) { patch(p.key,{error:true,state:e instanceof Error ? e.message : 'Could not read this workbook.'}); }
      });
    }
  };
  const change = (row:Row, values:Partial<DashboardInput>) => { if (row.input) patch(row.key,{input:{...row.input,...values}}); };
  const submit = async () => {
    if (busy || !rows.length || rows.some(r=>!r.input)) return;
    setBusy(true); setMessage('');
    try {
      const result = await buildFromDashboardInputs(await context(),rows.flatMap(r=>r.input ? [r.input] : []),artifact?.title || name.trim() || 'Operations dashboard',reportId,artifact);
      onDone(result);
    } catch (e) {setMessage(e instanceof Error ? e.message : 'The dashboard could not be saved. Your files are still here.');}
    finally {setBusy(false);}
  };
  const close = () => { if (!busy) onClose(); };
  return <>
    <Sheet open={!ms} suspended={!visible} onClose={close} title={artifact ? 'Add data to ' + artifact.title : 'Make a dashboard'}>
      <div className="luna-source-flow">
        {artifact?.recipe && <details><summary>Already on this dashboard</summary><ul>{[...new Map(artifact.recipe.queries.map(q=>[q.source.sourceId ?? q.source.id,q.source.name]))].map(([id,source])=><li key={id}>{source}</li>)}</ul></details>}
        <h3>Connect your data</h3>
        <div className="luna-source-options">
          <button type="button" disabled={busy} onClick={()=>upload.current?.click()}><Icon name="document"/>Upload Excel files</button>
          <button type="button" disabled={busy} aria-expanded={link} onClick={()=>setLink(!link)}><Icon name="link"/>Paste a file link</button>
          <button type="button" disabled={busy} onClick={()=>setMs(true)}><Icon name="cloud"/>SharePoint or OneDrive</button>
        </div>
        <input ref={upload} aria-label="Dashboard workbooks" hidden type="file" multiple accept=".xlsx,.xlsm" onChange={event=>{stage(Array.from(event.target.files ?? [],file=>({file}))); event.target.value='';}}/>
        {link && <ConnectLink compact onPick={(file,origin)=>stage([{file,origin}])}/>}
        {!!rows.length && <><h3>Sources to add</h3><ul className="luna-source-rows">{rows.map(row=>{
          const input = row.input;
          const sheet = input?.profile.sheets.find(s=>s.name===input.sheet);
          const pair = sheet && productionPair(sheet.columns.filter(c=>c.type==='number').map(c=>c.name));
          return <li key={row.key}><div className="luna-source-line"><div><b>{row.name}</b><small role="status">{row.state}{input && ' · ' + (input.origin ? (input.origin.kind === 'link' ? 'File link' : 'Microsoft 365') : 'Uploaded on this device')}</small></div>
            <button type="button" className="linkish" aria-label={'Remove ' + row.name} disabled={busy} onClick={()=>{discard(row.key);setRows(old=>old.filter(r=>r.key!==row.key));}}>Remove</button></div>
            {input && sheet && <details><summary>{input.sheet} · {input.operation === 'count' ? 'Record count' : (input.operation === 'sum' ? 'Total ' : 'Average ') + input.column}{input.planColumn && ' and ' + input.planColumn}</summary>
              <label>Sheet<select value={input.sheet} disabled={busy} onChange={e=>{const s=input.profile.sheets.find(s=>s.name===e.target.value); if(s) change(row,{planColumn:undefined,...defaultFigure(s)});}}>{input.profile.sheets.filter(s=>s.read && s.rows>0).map(s=><option key={s.name}>{s.name}</option>)}</select></label>
              <label>Figure<select value={input.column} disabled={busy} onChange={e=>change(row,{column:e.target.value,planColumn:undefined,operation:e.target.value ? 'sum':'count'})}><option value="">Record count</option>{sheet.columns.filter(c=>c.type==='number').map(c=><option key={c.name}>{c.name}</option>)}</select></label>
              {input.column && <label>Calculation<select value={input.operation} disabled={busy} onChange={e=>change(row,{planColumn:undefined,operation:e.target.value==='avg'?'avg':'sum'})}><option value="sum">Total</option><option value="avg">Average</option></select></label>}
              {pair && input.column===pair.actual && input.operation==='sum' && <label><span><input type="checkbox" checked={!!input.planColumn} disabled={busy} onChange={e=>change(row,{planColumn:e.target.checked ? pair.plan : undefined})}/> Compare with the sum of {pair.plan}</span></label>}
            </details>}
          </li>;
        })}</ul></>}
        {!artifact && rows.length>0 && <label>Dashboard name<input className="text-input" maxLength={80} placeholder="Operations dashboard" value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label>}
        {message && <p role="alert">{message}</p>}
        <button type="button" className="btn btn-primary" disabled={busy || !rows.length || rows.some(r=>!r.input)} onClick={()=>void submit()}>{busy ? 'Building dashboard…' : artifact ? 'Add to dashboard' : 'Create dashboard'}</button>
      </div>
    </Sheet>
    <MicrosoftPicker open={visible && ms} onClose={()=>setMs(false)} onPick={(file,origin)=>stage([{file,origin}])} onPickMany={stage}/>
  </>;
}
