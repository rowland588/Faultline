import { useEffect, useMemo, useRef, useState } from 'react';
import { approvedReview, challengeFor, readReview, type Review } from './consultantReview';
import { onActiveClient } from '../lib/activeClient';
import './consultantRoom.css';

// The offline copy and the presentation use the same approved text nodes.
// No private DOM, links, scripts or source content are copied.
function renderReview(doc:Document,data:Review,scope:string){
  doc.documentElement.lang='en';
  const charset=doc.createElement('meta');charset.setAttribute('charset','utf-8');doc.head.prepend(charset);
  doc.title='Performance against plan';
  const meta=doc.createElement('meta');
  meta.name='viewport';meta.content='width=device-width,initial-scale=1';doc.head.append(meta);
  const style=doc.createElement('style');
  style.textContent=`
    *{box-sizing:border-box}body{margin:0;font:clamp(16px,1.7vw,26px)/1.45 system-ui;color:#142f3e;background:#f5f8f7;border-top:8px solid #087564}
    main{max-width:1160px;margin:auto;padding:5vw}small{color:#086957;font-weight:700;letter-spacing:.06em}
    h1{font-size:clamp(30px,5vw,72px);line-height:1.05;letter-spacing:-.04em;margin:.5em 0}
    h2{border-left:5px solid #087564;padding:.25em .6em;font-variant-numeric:tabular-nums}
    tr,h2{break-inside:avoid}
    p{overflow-wrap:anywhere}
    table{background:white;width:100%;border-collapse:collapse;font-size:clamp(14px,1.5vw,23px)}
    th,td{padding:.7em .4em;text-align:right;border-bottom:1px solid #d8e4e1;overflow-wrap:anywhere}
    th:first-child,td:first-child{text-align:left}th{color:#36596a}
    button{border:1px solid #087564;padding:12px 16px;border-radius:8px;color:#075f53;background:white;font:inherit;margin:16px 10px 0 0}
    @media print{button,a{display:none}body{background:white;font-size:12pt}main{padding:0}h1{font-size:25pt}table{font-size:11pt}thead{display:table-header-group}} @media(max-width:520px){main{padding:14px}td,th{padding:10px 3px}}
  `;
  doc.head.append(style);
  const main=doc.createElement('main');doc.body.append(main);
  function add(tag:string,value:string,parent:HTMLElement=main){
    const node=doc.createElement(tag);node.textContent=value;parent.append(node);return node;
  }
  add('small','OPERATIONS REVIEW');
  add('h1','Performance against plan');
  add('p',scope);
  add('h2',data.lead);
  add('p','Fixed figures for this review. Later source changes are excluded.');
  if(data.rows.length){
    const table=add('table','');
    const head=add('tr','',add('thead','',table));
    for(const label of ['Line','Actual','Plan','Gap',...(data.stops?['Stop min']:[])]) add('th',label,head);
    const body=add('tbody','',table);
    for(const r of data.rows){
      const tr=add('tr','',body);
      add('th',r.line,tr);
      for(const v of [r.actual,r.plan,r.actual-r.plan,...(data.stops?[r.minutes]:[])])
        add('td',v===null?'Unknown':v.toLocaleString('en-GB',{maximumFractionDigits:6}),tr);
    }
    add('p','Gap = actual minus plan.'+(data.stops?' Missing events are unknown. Stop minutes alone cannot establish cause.':''));
  }
  return {main,add};
}

function reviewFile(data:Review,scope:string) {
  const doc=document.implementation.createHTMLDocument();
  renderReview(doc,data,scope);
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
}

function present(data:Review, scope:string){
  const tab=window.open('about:blank','_blank');
  if(!tab) return;
  tab.opener=null;
  const {main,add}=renderReview(tab.document,data,scope);
  add('button','Download approved HTML').onclick=()=>{
    const link=tab.document.createElement('a');
    const url=URL.createObjectURL(new Blob([reviewFile(data,scope)],{type:'text/html;charset=utf-8'}));
    link.href=url;
    link.download='Luna-operations-review-'+new Date().toISOString().slice(0,19).replace(/:/g,'-')+'.html';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
  const print=add('button','Print review');
  print.onclick=()=>tab.print();
  const end=()=>{
    main.replaceChildren();
    add('h1','Review ended');
    add('p','You can stop sharing this tab.');
  };
  add('button','End review').onclick=end;
  tab.addEventListener('pagehide',end,{once:true});
  return {end(){try{if(!tab.closed) end();}catch{/* The tab navigated away. */}}};
}

type Props={notice?:string;save?:(html:string,detail:boolean)=>Promise<void>;html:string; customer:string; period:string; at:number; blocked:boolean};
export function ConsultantRoom({html,customer,period,at,blocked,notice,save}:Props){
  const review=useMemo(()=>readReview(html),[html]);
  const dialog=useRef<HTMLDialogElement>(null);
  const room=useRef<ReturnType<typeof present>>();
  const [mode,setMode]=useState<'idle'|'prep'|'preview'|'cover'>('idle');
  const [lines,setLines]=useState(false);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [copies,setCopies]=useState<boolean[]>([]);
  const epoch=useRef(0);
  const memo=useRef('');
  const scope=[customer || 'Customer unassigned', period || 'Period unspecified', notice, 'Snapshot '+new Date(at).toLocaleString('en-GB',{timeZone:'UTC',hour12:false})+' UTC'].filter(Boolean).join(' · ');
  useEffect(()=>{
    const d=dialog.current;
    const clear=()=>{epoch.current++;room.current?.end();memo.current='';d?.close();};
    const off=onActiveClient(clear);
    window.addEventListener('pagehide',clear);
    return ()=>{off();window.removeEventListener('pagehide',clear);clear();room.current=undefined;};
  },[html,customer,period,at,blocked,notice]);
  if(!review) return null;
  async function approveCopy(data:Review){
    if(!save || saving || blocked || copies.includes(lines))return;
    const token=epoch.current;
    setSaving(true);setError('');
    try{
      await save(reviewFile(approvedReview(data,lines),scope),lines);
      if(token===epoch.current)setCopies(previous=>[...previous,lines]);
    }catch(e){
      if(token===epoch.current)setError(e instanceof Error?e.message:'Could not confirm the saved copy.');
    }finally{if(token===epoch.current)setSaving(false);}
  }
  function close(){
    epoch.current++;setCopies([]);setSaving(false);
    room.current?.end();room.current=undefined;memo.current='';setMode('idle');setError('');setLines(false);
  }
  const missing=review.stops && review.rows.some(r=>r.minutes===null);
  return <>
    <button type="button" className="btn btn-sm" disabled={blocked} onClick={()=>{
      setMode('prep');dialog.current?.showModal();
    }}>Prepare meeting</button>
    <dialog ref={dialog} className="consult-room" aria-labelledby="consult-title" onClose={close}
      onCancel={e=>{if(mode==='cover' || saving) e.preventDefault();}} onKeyDown={e=>e.stopPropagation()}>
      {mode==='cover' ? <>
        <h2 id="consult-title">Presentation paused here</h2>
        <p>Share only the separate review tab. Stop screen sharing before returning to your work.</p>
        <button type="button" className="btn" onClick={()=>dialog.current?.close()}>End review and return privately</button>
      </> : mode!=='idle' && <>
        <small>{mode==='prep'?'PRIVATE PREPARATION':'CLIENT PREVIEW'}</small>
        <h2 id="consult-title">{mode==='prep'?'Before the meeting':'Performance against plan'}</h2>
        <p>{scope}</p><strong>{review.lead}</strong>
        {mode==='prep' ? <>
          <p className="consult-advice">{challengeFor(review)}</p>
          {missing && <p>Some lines have no recorded events. Check coverage with the shift team.</p>}
          <label>Private reminder · cleared when you close or present
            <textarea autoComplete="off" spellCheck={false} rows={3} defaultValue={memo.current}
              onChange={e=>{memo.current=e.target.value;}} placeholder="What do I want to challenge?"/>
          </label>
          <p>Share only the separate review tab.</p>
          <button className="btn btn-primary" type="button" onClick={()=>setMode('preview')}>Preview client figures</button>
        </> : <>
          <label><input type="checkbox" disabled={saving} checked={lines} onChange={e=>{setError('');setLines(e.target.checked);}}/> Include line names and figures</label>
          {lines && <ul>{review.rows.map((r,i)=><li key={i}>{r.line} · {r.actual} of {r.plan} · gap {r.actual-r.plan}{review.stops && (r.minutes===null?' · stops unknown':' · '+r.minutes+' min stopped')}</li>)}</ul>}
          <p>Check the customer, dates and figures. Only the summary and selected rows are included. Nothing is sent.</p>
          {error && <p role="alert">{error}</p>}
          {save && !copies.includes(lines) && <p className="consult-copy-hint">Save a fixed copy in Artifacts or present it in a separate tab.</p>}
          <button className="btn btn-primary" type="button" disabled={saving || blocked} onClick={()=>{
            const result=present(approvedReview(review,lines),scope);
            if(!result){setError('Allow a new tab to open for this review.');return;}
            room.current=result;memo.current='';setMode('cover');
          }}>Approve and present</button>
          {save && (copies.includes(lines) ? <p role="status">Approved copy saved in Artifacts. Later changes stay on the dashboard.</p> :
            <button className="btn" type="button" disabled={saving || blocked} onClick={()=>void approveCopy(review)}>{saving?'Saving…':'Approve and save copy'}</button>)}
          <button className="btn" type="button" disabled={saving} onClick={()=>setMode('prep')}>Back to preparation</button>
        </>}
        <button className="btn" type="button" disabled={saving} onClick={()=>dialog.current?.close()}>Close</button>
      </>}
    </dialog>
  </>;
}
