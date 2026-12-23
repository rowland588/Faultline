import { useState } from 'react';
import { useSession } from '../cloud/session';
import { deliverBlob } from '../lib/savePdf';
import { programmeScope } from '../capabilities/programmeSource';
import type { ConvReport } from '../lib/data/outputs';
import { schedule } from '../lib/data/programme';
import { workingPages, printableProposal } from '../lib/data/programmePrint';
import './programme.css';

export function ProgrammeCard({report,conversationId}:{report:ConvReport;conversationId?:string}){
  const {session}=useSession();
  const [review,setReview]=useState('');
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [view,setView]=useState('Blueprint');
  const [reviewFolder,setReviewFolder]=useState<string>();
  const plan=report.programme;
  if(!plan)return null;
  const rows=schedule(plan);
  const proposal=workingPages(report,view);
  const label=view==='Blueprint'?'proposal':view.toLowerCase();
  const owner=session?.user.id;
  const snapshot=JSON.stringify([owner,conversationId,report,view]);
  const reviewing=review===snapshot;
  const inspect=async()=>{
    if(reviewing){setReview('');return}
    setBusy(true);
    try{
      const scope=conversationId && await programmeScope(conversationId,owner);
      if(!scope){setStatus('Reopen the project to review this edition.');return}
      setReviewFolder(scope.folder);
      setStatus('');
      setReview(snapshot);
    }catch{setStatus('Could not check this edition. Try again.')}
    finally{setBusy(false)}
  };
  const download=async(client:boolean)=>{
    setBusy(true);
    setStatus('');
    try {
      if(client&&!reviewing)return;
      const file=client?printableProposal(proposal):await (await import('../lib/data/programmeSlides')).programmeSlides(report);
      const scope=conversationId && await programmeScope(conversationId,owner);
      const current=scope && scope.editions.find(x=>x.conversation===conversationId&&x.report.id===report.id);
      if(!current||!scope||(client&&scope.folder!==reviewFolder)||JSON.stringify([owner,conversationId,current.report,view])!==snapshot){
        setStatus('The project or draft changed. Reopen it before downloading.');
        return;
      }
      await deliverBlob(file,(client?label:'Private roadmap')+' '+report.id+' v'+report.version+(client?'.html':'.pptx'),{keep:false});
      setStatus(client?'Copy downloaded. Open in a browser to print.':'Private PowerPoint downloaded.');
    }catch{ setStatus('The download failed. Please reopen this draft and try again.'); }
    finally{setReview('');setBusy(false)}
  };
  return <div className="ai-out ai-report programme" data-report={report.id} data-report-version={report.version} data-programme>
    <p className="ai-out-k">Private proposal · Version {report.version}{plan.from?' · Based on '+plan.from.id+' v'+plan.from.version:''}</p>
    <h3>{report.title}</h3>
    <p><strong>{plan.purpose}</strong></p>
    <p>{plan.diagnosis}</p>
    <details><summary>Conditions for success</summary><ol>{plan.conditions.map(c=><li key={c}>{c}</li>)}</ol></details>
    <p>One consultant · Teams choose their own tests and commitments.</p>
    <ol className="prog-road">{rows.map(m=><li key={m.name}><strong data-span>{m.span}</strong><b>{m.name}</b>{m.objective}</li>)}</ol>
    <label>Working view <select value={view} disabled={busy} onChange={e=>{setReview('');setView(e.target.value)}}>
      {['Blueprint','Participant workbook','Facilitator guide'].map(v=><option key={v}>{v}</option>)}
    </select></label>
    {rows.map(m=><details key={m.name} className="prog-step">
      <summary>{m.name} · {m.condition}</summary>
      <p><strong>Team objective</strong> {m.objective}</p>
      <p><strong>Individual habit to try</strong> {m.habit}</p>
      <p><strong>Handover</strong> {m.interface}</p>
      <p><strong>Week {m.start} workshop</strong> {m.workshop}</p>
      {view==='Facilitator guide'&&<p>Invite the receiving team to challenge the example. Ask who would try a change, and what would make them stop. Leave the choice with them.</p>}
      <p><strong>Between sessions</strong> {m.practice}</p>
      <p><strong>Bring back</strong> {m.evidence}</p>
      <p><strong>Week {m.end} review</strong> {m.review}</p>
      <p><strong>Confirm in practice</strong> {m.sustain}</p>
      {view==='Participant workbook'&&<p>What will I try? Who will help? What do we expect to see? Bring the result, including anything that went wrong. What do we keep, change or stop?</p>}
      {view==='Facilitator guide'&&<p>Compare the prediction and evidence together. Agree who will revisit the process at the daily meeting, and which shared obstacles need a weekly tier decision.</p>}
    </details>)}
    <div className="ai-out-acts">
      <button type="button" className="btn btn-sm" disabled={busy} onClick={()=>void download(false)}>Editable roadmap</button>
      <button type="button" className="btn btn-sm" disabled={busy} aria-expanded={reviewing} onClick={()=>void inspect()}>{reviewing?'Close review':'Review '+label}</button>
    </div>
    {reviewing&&<div data-proposal>
      <p>Check every line below for client use. Approval applies to this download only. Nothing will be sent.</p>
      {proposal.map(p=><section key={p.title}><h4>{p.title}</h4>{p.rows.map(([label,text])=><p key={label}><strong>{label}</strong> {text}</p>)}<small>{p.footer}</small></section>)}
      <button type="button" className="btn btn-sm" data-client-download disabled={busy} onClick={()=>void download(true)}>Approve and download {label}</button>
    </div>}
    {status&&<p role="status">{status}</p>}
  </div>;
}
