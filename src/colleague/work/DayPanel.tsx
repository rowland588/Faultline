import {dayMemory} from './continuity';
import {useEffect,useState} from 'react';
import {activeClientNow} from '../../lib/activeClient';
import {niceDay} from '../../lib/weeks';
import type {BriefItem} from '../../lib/today';
import {customerFiles} from './CustomerFiles';
import {emptyPlan,loadWork,type Stream} from './tracker';
import {dayContext,picture,type Destination,type Evidence} from './briefing';
import {TreeTalk} from './TreeTalk';

export function DayPanel({owner,client,operations,open,go}:{owner:string;client:string;operations:BriefItem[];open:(d:Destination)=>void;go:(href:string)=>void}){
  const [snapshot,set]=useState<{rows:Stream[]|null;files:Evidence[]|null}>();
  const [history,setHistory]=useState<string[]>([]);
  const [chat,toggle]=useState(false);
  const [draft]=useState(emptyPlan);
  const [round,retry]=useState(0);
  useEffect(()=>{
    let live=true;
    set(undefined);setHistory([]);toggle(false);
    void Promise.all([loadWork(owner,client).catch(()=>null),customerFiles(client).catch(()=>null)]).then(async ([rows,files])=>{
      if((await activeClientNow()).client===client&&live)set({rows,files});
    }).catch(()=>{if(live)set({rows:null,files:null});});
    return ()=>{live=false;};
  },[owner,client,round]);
  if(!snapshot)return <p role="status">Checking plans, commitments and recent work…</p>;
  const {rows,files}=snapshot;
  const {trees,work,edges,queue,due,today}=picture(rows||[]);
  const recent=dayMemory(rows||[]);
  const first=due[0]||queue.find(a=>a.due);
  const count=trees.reduce((n,s)=>n+(s.plan.steps?.length||0),0);
  const agreed=queue.filter(a=>a.tree).length;
  return <div className="day-panel">
    {rows&&<div className="day-stats">
      <span><b>{due.length}</b>Due or late</span><span><b>{work.length}</b>My work</span><span><b>{agreed}</b>Agreed · open</span>
    </div>}
    {(!rows||!files)&&<button onClick={()=>retry(r=>r+1)}>{!rows?'Tracker unavailable':'Recent work unavailable'} · Retry</button>}
    {rows&&<p>{first?(first.due<today?'Overdue':first.due===today?'Today':'Next dated item')+' · '+first.what+' — '+first.title+' · '+niceDay(first.due):
      work.find(s=>s.plan.next)?.plan.next||'No dates set for your open actions or reviews.'}</p>}
    {rows&&!first&&!work.length&&trees[0]?.plan.conditions?.[0]&&<p className="day-focus"><b>First condition to verify</b>“{trees[0].plan.conditions[0].text}” <span>How could we check that on the floor today?</span></p>}
    <button className="day-talk" onClick={()=>toggle(!chat)}>{chat?'Hide discussion':'Discuss my day with Luna'}</button>
    {chat&&<div className="mw-discuss"><TreeTalk daily={rows?recent.map(({s,p,detail})=>({kind:p.kind,closed:p.closed,detail:s.title+' · '+detail})):undefined} brief={dayContext(client,rows,files,operations)} plan={draft} title={client} selected="" history={history} setHistory={setHistory}/></div>}
    {!!recent.length&&<><h3>Recent decisions, questions and evidence</h3>{recent.slice(0,6).map(({s,p,detail})=><button key={s.id+p.id} onClick={()=>open({kind:s.plan.kind==='tree'?'tree':'work',id:s.id})}><b>{s.title}</b>{detail}</button>)}</>}
    {!!queue.length&&<><h3>Actions and reviews</h3>{queue.map((a,i)=><button key={i} onClick={()=>open({kind:a.tree?'plans':'work',id:a.id})}>
      <b>{a.what}</b>{[a.tree?'Meeting action':a.review?'Private review':'Private action',a.title,a.who,a.due?niceDay(a.due):'No date'].filter(Boolean).join(' · ')}
    </button>)}</>}
    {rows&&<><h3>My work · private</h3>
      {work.map(({id,title,plan:p})=><button key={id} onClick={()=>open({kind:'work',id})}>
        <b>{title} · {p.status}</b>{p.next||'No next step recorded'}
        {p.history[0]&&<span>Last update · {p.history[0].text}</span>}
        {p.supports&&<span>Supports · {edges.get(p.supports)||'Linked step unavailable'}</span>}
        {!!p.materials?.length&&<span>Latest material · {p.materials[0].title}</span>}
      </button>)}
      <button onClick={()=>open({kind:'new'})}>+ Start a workstream with Luna</button>
      {!!trees.length&&<><h3>Client plans</h3>
        <p>{count} proposed {count===1?'step':'steps'} across {trees.length} {trees.length===1?'plan':'plans'}. Counted separately from commitments.</p>
        {trees.map(({id,title,plan:p})=><div key={id} className="day-plan">
          <button onClick={()=>open({kind:'tree',id})}><b>{title}</b>{p.conditions?.length||0} conditions · {p.steps?.length||0} proposed steps</button>
          {p.outcome&&<button onClick={()=>open({kind:'preview',id})}>Client preview</button>}
        </div>)}</>}
    </>}
    {!!files?.length&&<><h3>Recent customer work</h3>
      {files.filter(f=>f.href).slice(0,5).map((f,i)=><button key={i} onClick={()=>go(f.href)}><b>{f.kind} · {f.name}</b>{new Date(f.at).toLocaleDateString('en-GB')}</button>)}</>}
  </div>;
}
