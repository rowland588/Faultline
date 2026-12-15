import type {ShiftBrief} from './shiftBrief';

const when=(at:number|string)=>new Date(at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
export function ShiftReading({entry,go}:{entry:ShiftBrief;go:(href:string)=>void}){
  const {title,lead,period,savedAt,challenge,check,comparison,walk}=entry.facts;
  return <section className="shift-reading" aria-label="Saved production review">
    <small>{title} · {period} · Saved {when(savedAt)}</small>
    <h3>{lead}</h3>
    <p>{challenge}</p>
    {comparison&&<p className="shift-change">{comparison.change.summary} This compares saved figures. It doesn’t establish an improvement on the line.</p>}
    {walk&&<p><strong>{walk.line} walk · {when(walk.walkAt)}</strong><br/>
      {walk.recentReportedObservations.slice(-1)[0]}
      {walk.recentLinkedActions.map((a,i)=><span key={i}>{a.what} · {a.state}</span>)}
      {walk.measurement.includes('No linked comparison.')&&<span>Impact still needs a comparable shift before and after the change.</span>}
    </p>}
    <p className="day-focus"><b>What I’d check next</b>{check}</p>
    <details><summary>Check the evidence</summary>
      <button onClick={()=>go(entry.href)}>Open dashboard</button>
      {comparison&&entry.approvedHref&&<><p>{comparison.change.detail}</p>
        <button onClick={()=>entry.approvedHref&&go(entry.approvedHref)}>Approved copy · {when(comparison.approvedAt)}</button></>}
      {walk&&entry.walkHref&&<><p>{walk.measurement}</p>
        <button onClick={()=>entry.walkHref&&go(entry.walkHref)}>Open walk · {walk.line}</button></>}
    </details>
  </section>;
}
