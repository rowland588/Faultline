import {useEffect,useRef,useState} from 'react';
import {activeClientNow} from '../../lib/activeClient';
import {todayISO} from '../../lib/weeks';
import {invokeColleague} from '../colleagueAsk';
import {objectiveSummary} from './objectives';
import {readDraft,writePrompt,type TreeDraft} from './treeDraft';
import {levelText} from './treeProgress';
import {Materials} from './Materials';
import type {Stream} from './tracker';

type Props={client:string;trees:Stream[];set:(row:Stream,chosen:boolean)=>Promise<void>;draft:(tree:TreeDraft)=>void;
  paused:(id:string)=>boolean;discuss:(row:Stream)=>void;open:(row:Stream,node:string)=>void;busy:boolean};

export function Objectives({client,trees,set,draft,discuss,paused,open,busy}:Props){
  const selected=trees.filter(s=>s.plan.objective);
  const other=trees.filter(s=>!s.plan.objective);
  const [adding,show]=useState(false);
  const [question,write]=useState('');
  const [pending,wait]=useState(false);
  const request=useRef<AbortController>();
  const [issue,report]=useState('');
  useEffect(()=>()=>request.current?.abort(),[]);
  const generate=async()=>{
    if(pending||busy||!question.trim())return;
    const c=new AbortController();request.current=c;
    wait(true);report('');
    try{
      if(c.signal.aborted||(await activeClientNow()).client!==client||c.signal.aborted)return;
      const text=writePrompt(question.trim(),[],undefined,'Show a practical starting point. Separate assumptions from facts. Make each condition verifiable on the floor.');
      const r=await invokeColleague({task:'colleague',workspace:'tree',today:todayISO(),turns:[{role:'person',text,at:new Date().toISOString()}]},undefined,c.signal);
      if(!r.ok||r.calls?.length)throw Error();
      const proposal=readDraft(r.reply,[],question);
      if((await activeClientNow()).client===client&&!c.signal.aborted)draft(proposal);
    }catch{
      if(!c.signal.aborted)report('I couldn’t build a complete tree. Your objective is still here. Try again or start with just the purpose.');
    }finally{if(request.current===c)wait(false);}
  };
  return <div className="obj" role="region" aria-label="My objectives">
    <div className="obj-title"><h4>My objectives</h4>
      {!!selected.length&&<button type="button" onClick={()=>show(!adding)} disabled={pending}>{adding?'Cancel':'+ Add objective'}</button>}
    </div>
    {(!selected.length||adding)&&<div className="obj-new">
      <label>What are you here to achieve?
        <textarea rows={2} maxLength={360} value={question} disabled={pending} onChange={e=>write(e.target.value)}
          placeholder="Reduce waste on the line, or design a tier meeting system…" />
      </label>
      <div className="obj-actions">
        {pending?<button type="button" onClick={()=>{request.current?.abort();wait(false);}}>Stop drafting</button>:
          <button type="button" className="mw-main" disabled={!question.trim()||busy} onClick={()=>void generate()}>Draft Lever Tree</button>}
        {!!other.length&&<label>Use an existing tree
          <select disabled={pending||busy} value="" onChange={e=>{
            const row=other.find(r=>r.id===e.target.value);
            if(row)void set(row,true).then(()=>show(false)).catch(()=>report('Check the saved tree and try again.'));
          }}>
            <option value="" disabled>Choose a tree…</option>
            {other.map(s=><option value={s.id} key={s.id}>{s.title}</option>)}
          </select>
        </label>}
      </div>
      <small>{pending?'Drafting your starting tree…':'Start with one piece of work or use an existing tree. For a quick question or a one-off document, use Luna above without a tree.'}</small>
      {issue&&<p role="alert">{issue} <button type="button" disabled={busy||!question.trim()} onClick={()=>draft({title:question.trim().slice(0,110),purpose:question.trim(),branches:[]})}>Start manually</button></p>}
    </div>}
    <div className="obj-grid">{selected.map(row=>{
      const step=objectiveSummary(row),latest=row.plan.materials?.[0];
      return <article key={row.id}>
        <h4>{row.title}</h4>
        <p>{row.plan.outcome}</p>
        {paused(row.id)&&<small>Unfinished draft · reopen with Luna before leaving this workspace</small>}
        {row.plan.target&&<small>{levelText(row.plan)}</small>}
        <button type="button" className="obj-step" onClick={()=>open(row,step.node)}><small>{step.lead}</small>{step.text} ›</button>
        <div className="obj-actions">
          <button type="button" className="mw-main" disabled={busy} onClick={()=>discuss(row)}>Work with Luna</button>
          <button type="button" onClick={()=>open(row,'purpose')}>View tree</button>
        </div>
        {latest&&<details><summary>Latest document · {latest.title}</summary><Materials items={[latest]}/></details>}
        <details><summary>Objective options</summary>
          <button type="button" disabled={busy} onClick={()=>void set(row,false).catch(()=>report('Check the saved tree and try again.'))}>Remove from My objectives</button>
          <small>The Lever Tree and its documents stay in this workspace.</small>
        </details>
      </article>;
    })}</div>
  </div>;
}
