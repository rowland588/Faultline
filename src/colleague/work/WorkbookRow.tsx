import {useEffect,useState} from 'react';
import {getStudy,patchStudy} from '../../db';
import {registeredSource} from '../../lib/data/sources';
import type {GridResult} from '../../lib/workbook/client';
import {can} from '../../lib/access';
import {levelOn} from '../../capabilities/access';
import {activeClientNow} from '../../lib/activeClient';

export type BookEntry={
  id:string; fileId:string; fileName:string; at:number; status:string;
  linked:{name:string;href:string}[];
};

type Props={
  book:BookEntry;name:string;client:string;owner:string;href:string;removed:boolean;
  go:(href:string)=>void;say:(message:string)=>void;check:()=>Promise<boolean>;
};

async function changeRegistration({book,owner,client,removed,check}:Props){
  const stale='This workbook has changed. Reopen the workspace.';
  if(!owner || !await check())throw Error(stale);
  const row=await getStudy(book.id);
  if(!row || row.deletedAt)throw Error(stale);
  if((row.ownerId && row.ownerId!==owner) ||
    !can(await levelOn({now:Date.now(),userId:owner},row.projectId)).remove)
    throw Error('Only the owner can change this workbook.');
  if((await activeClientNow()).client!==client)throw Error(stale);
  await patchStudy(book.id,cur=>{
    const src=registeredSource(cur);
    if(!src || src.facts.kind!=='workbook' || src.facts.fileId!==book.fileId ||
       cur.updatedAt!==row.updatedAt || cur.ownerId!==row.ownerId || cur.projectId!==row.projectId ||
       !!src.facts.inBinAt!==removed || src.facts.status==='reading')throw Error(stale);
    const facts={...src.facts};
    if(removed)delete facts.inBinAt;
    else facts.inBinAt=Date.now();
    return {facts:{...cur.facts,source:facts} as typeof cur.facts};
  });
  const saved=await getStudy(book.id);
  const source=saved&&registeredSource(saved);
  if(!source || !!source.facts.inBinAt===removed)throw Error('Could not confirm the change. Reopen the workspace.');
}

function WorkbookSample({book}:{book:BookEntry}){
  const [sheets,setSheets]=useState<string[]>([]);
  const [sheet,choose]=useState('');
  const [grid,show]=useState<GridResult>();
  const [error,fail]=useState('');
  useEffect(()=>{
    let live=true;
    void import('../../lib/workbook/carry').then(m=>m.profileHere(book.fileId,book.fileName)).then(p=>{
      if(!live)return;
      const names=p.sheets.filter(s=>s.state==='visible').map(s=>s.name);
      if(!names.length){fail('No visible sheets in this workbook.');return;}
      setSheets(names);choose(names[0]);
    }).catch(()=>{if(live)fail('Preview unavailable. Add the original workbook on this device to read it.');});
    return ()=>{live=false;};
  },[book.fileId,book.fileName]);
  useEffect(()=>{
    if(!sheet)return;
    let live=true;
    void import('../../lib/workbook/client').then(m=>m.workbooks().grid(book.fileId,{sheet,limit:6})).then(result=>{
      if(live)show(result);
    }).catch(()=>{if(live)fail('Could not read these rows. Try another sheet.');});
    return ()=>{live=false;};
  },[book.fileId,sheet]);
  return <>
    {sheet && <label>Sheet <select value={sheet} onChange={e=>{show(undefined);fail('');choose(e.target.value);}}>
      {sheets.map(s=><option key={s}>{s}</option>)}
    </select></label>}
    {error?<p role="alert">{error}</p>:!grid?<p role="status">Opening workbook…</p>:
      !grid.rows.length?<p>No rows on this sheet.</p>:<div className="mw-sample" role="region" aria-label="Workbook preview" tabIndex={0}>
        <table><caption>First {grid.rows.length} rows</caption>
          <thead><tr>{grid.columns.map((c,i)=><th key={i} scope="col">{c}</th>)}</tr></thead>
          <tbody>{grid.rows.map((r,i)=><tr key={i}>{r.map((cell,j)=><td key={j}>{cell==null?'':String(cell)}</td>)}</tr>)}</tbody>
        </table>
      </div>}
  </>;
}

export function WorkbookRow(props:Props){
  const {book,name,removed,go,href,say}=props;
  const [open,setOpen]=useState(false),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  const change=async()=>{
    if(busy)return;
    setBusy(true);fail('');
    try{
      await changeRegistration(props);
      say(removed?name+' restored.':name+' moved to the workbook bin.');
    }catch(e){fail(e instanceof Error?e.message:'Could not change this workbook.');}
    finally{setBusy(false);}
  };
  return <div className="mw-book">
    <div className="mw-book-head">
      <button type="button" className="mw-file" aria-expanded={open} onClick={()=>setOpen(!open)}>
        <small>Excel</small><span><b>{name}</b><small>{book.fileName} · {new Date(book.at).toLocaleString('en-GB')}</small></span>
        <span>{open?'Close':removed?'Details':'Preview'}</span>
      </button>
      <button type="button" aria-label={(removed?'Restore ':'Delete ')+name} disabled={busy||book.status==='reading'}
        onClick={()=>{say('');if(removed)void change();else setConfirm(true);}}>{removed?'Restore':'Delete'}</button>
    </div>
    {confirm && <div className="mw-confirm" role="group" aria-label="Confirm workbook deletion">
      <b>Move {book.fileName} to the workbook bin?</b>
      <p>This removes this copy from active data. You can restore it here. Your original Excel file, chats and saved reports stay intact.</p>
      {book.linked.length>0 && <p>Refresh may stop for {book.linked.map(d=>d.name).join(', ')} until you restore the workbook.</p>}
      <button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>{' '}
      <button disabled={busy} onClick={()=>void change()}>Move to bin</button>
    </div>}
    {error && <p role="alert">{error}</p>}
    {open && <div className="mw-book-details">
      {!removed && <WorkbookSample book={book}/>}
      {href&&<button onClick={()=>go(href)}>Open conversation</button>}
      {book.linked.map(d=><button key={d.href} onClick={()=>go(d.href)}>Open dashboard · {d.name}</button>)}
    </div>}
  </div>;
}
