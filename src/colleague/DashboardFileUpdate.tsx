import { useEffect, useState } from 'react';
import type { CapCtx } from '../capabilities/types';
import type { HtmlArtifact } from './htmlArtifacts';
import type { UpdateKind } from './dashboardEditions';
import { updateDashboardFiles } from './dashboardTracking';

export function DashboardFileUpdate({ artifact, context, cid }: { artifact:HtmlArtifact; context:()=>CapCtx; cid:string }) {
  const [files,setFiles] = useState<Record<string,File[]>>({});
  const [modes,setModes] = useState<Record<string,UpdateKind>>({});
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const bindings = new Map(artifact.recipe?.queries.filter(q=>q.source.kind==='workbook').map(q=>[q.source.sourceId ?? q.source.id,q.source.name]));
  const [historical,setHistorical] = useState<Record<string,string>>({});
  useEffect(()=>{
    let current = true;
    void import('../capabilities/data').then(async ({resolveId})=>{
      const pairs = await Promise.all([...new Set(artifact.recipe?.queries.filter(q=>q.source.kind==='workbook').map(q=>q.source.sourceId ?? q.source.id))].map(async id=>{
        const read = await resolveId(id,{...context(),conversationId:cid});
        const origin = !('why' in read) && read.kind==='workbook' && read.source?.facts.origin;
        return [id,origin ? origin.kind==='link'?'link':'microsoft':'upload'] as const;
      }));
      if (current) setHistorical(Object.fromEntries(pairs));
    }).catch(()=>{});
    return ()=>{current=false;};
  },[cid,artifact.id,artifact.recipe,context]);
  const delivery = {...historical,...artifact.recipe?.delivery};
  if (!bindings.size) return null;
  return <details className="luna-update-files"><summary>Data sources ({bindings.size})</summary><form onSubmit={async event=>{
    event.preventDefault();
    const form = event.currentTarget;
    const batch = Object.entries(files).flatMap(([binding,picked])=>picked.map(file=>({binding,file,mode:modes[binding] ?? 'append' as const})));
    if (!batch.length || busy) return;
    setBusy(true); setMessage('Checking the workbooks…');
    try {
      const result = await updateDashboardFiles(context(),cid,artifact.id,batch);
      setMessage(result.changed ? 'Dashboard updated. These files are available on this device.' : 'Already up to date.');
      form.reset(); setFiles({}); setModes({});
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The update could not finish.'); }
    finally {setBusy(false);}
  }}>
    {[...bindings].map(([id,name])=><fieldset key={id} disabled={busy}><legend>{name}</legend>
      <small>{delivery[id] === 'link' ? 'File link' : delivery[id] === 'microsoft' ? 'SharePoint or OneDrive' : delivery[id] === 'upload' ? 'Uploaded copy · update by file' : 'Workbook'}</small>
      {(!delivery[id] || delivery[id] === 'upload') && <label>Update files<input type="file" accept=".xlsx,.xlsm" multiple onChange={event=>setFiles({...files,[id]:Array.from(event.target.files ?? [])})}/></label>}
      {!!files[id]?.length && <label>These files<select value={modes[id] ?? 'append'} onChange={event=>setModes({...modes,[id]:event.target.value as UpdateKind})}>
        <option value="append">Add new periods</option><option value="correct">Correct an existing period</option><option value="replace">Replace the full history</option>
      </select></label>}
      {artifact.recipe?.manual?.[id]?.active.map(e=><small key={e.sourceId}>{e.name}{e.from && e.to ? ' · ' + e.from + ' – ' + e.to : ''}</small>)}
    </fieldset>)}
    {Object.values(files).some(a=>a.length>0) && <button className="btn btn-sm" type="submit" disabled={busy || !Object.values(files).some(a=>a.length)}>Update dashboard</button>}
    <span role="status">{message}</span>
  </form></details>;
}
