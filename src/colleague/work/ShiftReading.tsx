import type {ShiftBrief} from './shiftBrief';

const when=(at:number|string)=>new Date(at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
export function ShiftReading({entry,go}:{entry:ShiftBrief;go:(href:string)=>void}){
  const {title,lead,period,savedAt,headline,challenge,check,comparison,walk}=entry.facts;
  return <section className="shift-reading" aria-label="Saved production review">
    <small>{title} · {period}</small>
    <h3>{lead}</h3>
    <p>{headline}</p>
    {comparison&&<p className="shift-change">{comparison.change.summary} A posting change alone can’t prove improvement.</p>}
    {walk&&<p><strong>{walk.line} walk · {new Date(walk.walkAt).toLocaleDateString('en-GB')}</strong><br/>
      {walk.recentReportedObservations.slice(-1)[0]}
      {walk.recentLinkedActions.slice(-1).map((a,i)=><span key={i}>{a.what} · {a.state}</span>)}
      {walk.measurement.includes('No linked comparison.')&&<span>Impact still needs a before and after check.</span>}
    </p>}
    <p className="day-focus"><b>What I’d check next</b>{check}</p>
    <details><summary>Check the evidence · Saved {when(savedAt)}</summary>
      <p>{challenge}</p>
      <button onClick={()=>go(entry.href)}>Open dashboard</button>
      {comparison&&entry.approvedHref&&<><p>{comparison.change.detail}</p>
        <button onClick={()=>entry.approvedHref&&go(entry.approvedHref)}>Approved copy · {when(comparison.approvedAt)}</button></>}
      {walk&&entry.walkHref&&<><p>{when(walk.walkAt)} · {walk.linkedCount} linked</p>
        {walk.recentLinkedActions.map((a,i)=><p key={i}>{a.what} · {a.state}</p>)}
        <p>{walk.measurement}</p>
        <button onClick={()=>entry.walkHref&&go(entry.walkHref)}>Open walk · {walk.line}</button></>}
    </details>
  </section>;
}
