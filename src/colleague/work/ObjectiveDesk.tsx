import {useState} from 'react';
import {linkedPages,onBranch} from './materialBranches';
import {VisualKey} from './VisualKey';
import {outline} from './branches';
import {Materials} from './Materials';
import type {Plan} from './tracker';
import type {Material} from './workAdvice';

type Handoff=NonNullable<Plan['handoffs']>[number];

function Study({item,plan,node,busy,save}:{item:Material;plan:Plan;node:string;busy:boolean;save:(h:Handoff)=>Promise<void>}){
  const history=plan.handoffs?.filter(h=>h.node===node&&h.document===item.id)||[];
  const last=history[0];
  const [who,name]=useState(last?.who||'');
  const [due,date]=useState(last?.due||'');
  const [status,mark]=useState(last?.status||'Proposed');
  const [error,fail]=useState(false);
  const links=linkedPages(item,node);
  if(item.origin?.node!==node)return <details className="od-study">
    <summary>{item.title} · {links.map(l=>'Page '+(l.page+1)).join(', ')}</summary>
    {links.map(link=>{
      const page=item.pages[link.page];
      return <article key={link.page}>
        {outline(plan).find(n=>n.id===node)?.text!==link.subject&&<small>Created for an earlier wording · {link.subject}</small>}
        <b>{page.heading}</b><p>{page.body}</p><VisualKey page={page}/>{page.question}</article>;
    })}
    <details><summary>Full document</summary><Materials items={[item]}/></details>
  </details>;
  return <details className="od-study">
    <summary>{item.title}{last&&<small>{last.status} · {last.who} · Return {last.due}</small>}</summary>
    {item.origin?.subject&&<small>Created for · {item.origin.subject}</small>}
    <Materials items={[item]}/>
    <details><summary>{last?'Update handover':'Record handover'}</summary>
      <form onSubmit={async e=>{
        e.preventDefault();
        if(!who.trim()||!due||busy)return;
        fail(false);
        try{await save({document:item.id,node,who:who.trim(),due,status,at:new Date().toISOString()});}
        catch{fail(true);}
      }}>
        <label>Who is doing this?<input required maxLength={90} value={who} onChange={e=>name(e.target.value)}/></label>
        <label>Return date<input type="date" required value={due} onChange={e=>date(e.target.value)}/></label>
        <label>Handover status<select value={status} onChange={e=>mark(e.target.value)}>
          {['Proposed','Agreed','In progress','Returned'].map(s=><option key={s}>{s}</option>)}
        </select></label>
        <small>Private record only. Nothing is sent or assigned.</small>
        <button type="submit" disabled={busy||!who.trim()||!due}>Save handover</button>
        {error&&<p role="alert">Couldn’t confirm the handover. Check the latest tree before retrying.</p>}
      </form>
      {history.map(h=><p key={h.at}>{h.at.slice(0,10)} · {h.status} · {h.who} · Return {h.due}</p>)}
    </details>
  </details>;
}

export function ObjectiveDesk({plan,title,node,select,edit,busy,save}:{
  plan:Plan;title:string;node:string;select:(id:string)=>void;edit:()=>void;busy:boolean;save:(h:Handoff)=>Promise<void>;
}){
  const nodes=outline(plan);
  const point=nodes.find(n=>n.id===node);
  const [expanded,toggle]=useState(false);
  const docs=point?plan.materials?.filter(m=>onBranch(m,point.id))||[]:[];
  return <section className="od-tree" aria-label="Objective Lever Tree">
    <button type="button" className="od-toggle" onClick={()=>toggle(!expanded)} aria-expanded={expanded}>
      <b>{!point||point.id==='purpose'?title:point.key+' · '+point.text}</b>
      <span>{expanded?'Back to chat':'Tree & documents'+(docs.length?' · '+docs.length:'')}</span>
    </button>
    <div className={'od-content'+(expanded?' od-expanded':'')}>
      <div className="wa-row"><strong>{title}</strong><button type="button" disabled={busy} onClick={edit}>Edit tree</button></div>
      {point?<p>Choose the branch you want to work on with Luna.</p>:
        <p role="status">The previous branch is unavailable. Choose a branch to continue.</p>}
      <nav aria-label="Objective branches">{nodes.map(n=>{
        const count=plan.materials?.filter(m=>onBranch(m,n.id)).length||0;
        const evidence=plan.evidenceLinks?.[n.id]?.length||0;
        return <button type="button" className={n.id==='purpose'?'od-root':n.key.includes('.')?'od-child':'od-condition'}
          aria-pressed={point?.id===n.id} key={n.id} disabled={busy}
          onClick={()=>{select(n.id);toggle(false);}}>
          <b>{n.id==='purpose'?'Goal':n.key}</b> {n.text}
          {!!(count||evidence)&&<small>{[count?count+' document'+(count===1?'':'s'):'',evidence?evidence+' finding'+(evidence===1?'':'s'):''].filter(Boolean).join(' · ')}</small>}
        </button>;
      })}</nav>
      {point&&<><h4>{point.id==='purpose'?'Goal':point.key} · Documents</h4>
      {!docs.length&&<small>Ask Luna to make a document for this branch.</small>}
      {docs.map(item=><Study key={point.id+':'+item.id} item={item} plan={plan} node={point.id} busy={busy} save={save}/>)}</>}
    </div>
  </section>;
}
