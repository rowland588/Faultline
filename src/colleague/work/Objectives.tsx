import {useEffect,useRef,useState} from 'react';
import {activeClientNow} from '../../lib/activeClient';
import {todayISO} from '../../lib/weeks';
import {invokeColleague} from '../colleagueAsk';
import {readDraft,writePrompt,type TreeDraft} from './treeDraft';
import {levelText} from './treeProgress';
import {outline} from './branches';
import {Materials} from './Materials';
import type {Stream} from './tracker';

type Props={client:string;trees:Stream[];set:(row:Stream,chosen:boolean)=>Promise<void>;draft:(tree:TreeDraft)=>void;
  edit:(row:Stream,evidence?:string)=>void;paused:(id:string)=>boolean;discuss:(row:Stream,send?:boolean)=>void;focus:(row:Stream)=>string;input:(id:string)=>string;write:(row:Stream,value:string)=>void;conflict:boolean;open:(row:Stream,node:string)=>void;busy:boolean};

export function Objectives({client,trees,set,draft,discuss,focus,input,write:writeMessage,conflict,paused,open,edit,busy}:Props){
  const selected=trees.filter(s=>s.plan.objective);
  const multiple=selected.length>1;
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
        {!!other.length&&<label>Use an existing tree
          <select disabled={pending||busy} value="" onChange={e=>{
            const row=other.find(r=>r.id===e.target.value);
            report('');
            if(row)void set(row,true).then(()=>show(false)).catch(()=>report('Check the saved tree and try again.'));
          }}>
            <option value="" disabled>Choose a Lever Tree…</option>
            {other.map(s=><option value={s.id} key={s.id}>{s.title}</option>)}
          </select>
        </label>}
      <label>What are you here to achieve?
        <textarea rows={2} maxLength={360} value={question} disabled={pending} onChange={e=>write(e.target.value)}
          placeholder="Reduce waste on the line, or design a tier meeting system…" />
      </label>
      <div className="obj-actions">
        {pending?<button type="button" onClick={()=>{request.current?.abort();wait(false);}}>Stop drafting</button>:
          <>
            <button type="button" className="mw-main" disabled={!question.trim()||busy}
              onClick={()=>draft({title:question.trim().slice(0,110),purpose:question.trim(),branches:[]})}>Start manually</button>
            <button type="button" disabled={!question.trim()||busy} onClick={()=>void generate()}>Draft Lever Tree</button>
          </>}

      </div>
      <small>{pending?'Drafting your starting tree…':'Start with one piece of work. You can change the draft before saving.'}</small>
    </div>}
    {issue&&<p role="alert">{issue}</p>}
    <div className="obj-grid">{selected.map(row=>{
      const latest=row.plan.materials?.find(m=>row.plan.kind==='tree'||m.origin?.node);
      const message=input(row.id);
      const evidence=outline(row.plan).filter(n=>row.plan.evidenceLinks?.[n.id]?.length);
      return <article key={row.id} aria-label={row.title}>
        <h4>{row.title}</h4>
        {row.plan.outcome&&row.plan.outcome!==row.title&&<p>{row.plan.outcome}</p>}
        <small>{[row.plan.status,focus(row)].filter(Boolean).join(' · ')}</small>
        {paused(row.id)&&<small>Unfinished draft · continue with Luna</small>}
        {row.plan.target&&<small>{levelText(row.plan)}</small>}
        {!adding&&<form className="obj-compose" onSubmit={e=>{e.preventDefault();if(message.trim()&&!busy&&!conflict)discuss(row,true);}}>
          <textarea aria-label={'Message Luna about '+row.title} rows={multiple&&!message?1:2} value={message} disabled={busy||conflict}
            placeholder={multiple?'Message Luna…':'What shall we build together?'} onChange={e=>writeMessage(row,e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit();}}}/>
          {!!message.trim()&&<button className="mw-main" type="submit" disabled={busy||conflict}>Send to Luna</button>}
        </form>}
        <div className="obj-actions">
          <button type="button" className="mw-main" disabled={busy} onClick={()=>edit(row)}>Edit tree</button>
          <button type="button" disabled={busy} onClick={()=>open(row,'purpose')}>View tree</button>
          <button type="button" disabled={busy} onClick={()=>discuss(row)}>Work with Luna</button>
          <button type="button" className="obj-unpin" disabled={busy} title={'Hide “'+row.title+'” here. Keep the tree and documents.'} onClick={()=>{report('');void set(row,false).catch(()=>report('Couldn’t unpin “'+row.title+'”. Check the saved tree and try again.'));}}>Unpin</button>
        </div>
        {!!evidence.length&&<details className="obj-evidence">
          <summary>Evidence by branch ({evidence.length})</summary>
          {evidence.map(n=><button key={n.id} type="button" disabled={busy} onClick={()=>edit(row,n.id)}>
            {n.id==='purpose'?'Purpose':n.key} · {n.text}
          </button>)}
        </details>}
        {latest&&<details><summary>Latest document · {latest.title}</summary><Materials items={[latest]}/></details>}
      </article>;
    })}</div>

  </div>;
}
