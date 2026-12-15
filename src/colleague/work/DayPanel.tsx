import {ShiftReading} from './ShiftReading';
import {shiftBriefs,type ShiftBrief} from './shiftBrief';
import {dayMemory} from './continuity';
import {useEffect,useState} from 'react';
import {activeClientNow} from '../../lib/activeClient';
import {niceDay} from '../../lib/weeks';
import type {BriefItem} from '../../lib/today';
import {customerFiles} from './CustomerFiles';
import {emptyPlan,loadWork,type Stream} from './tracker';
import {dayContext,reviewAnswer,picture,type Destination,type Evidence} from './briefing';
import {TreeTalk} from './TreeTalk';

export function DayPanel({owner,client,operations,open,go}:{owner:string;client:string;operations:BriefItem[];open:(d:Destination)=>void;go:(href:string)=>void}){
  const [rows,setRows]=useState<Stream[]|null>();
  const [files,setFiles]=useState<Evidence[]|null>();
  const [readings,setReadings]=useState<ShiftBrief[]>();
  const [index,select]=useState(0);
  const selected=readings?.[index];
  const [history,setHistory]=useState<string[]>([]);
  const [chat,toggle]=useState(false);
  const [draft]=useState(emptyPlan);
  const [round,retry]=useState(0);
  useEffect(()=>{
    let live=true;
    setRows(undefined);setFiles(undefined);setReadings(undefined);select(0);setHistory([]);toggle(false);
    void loadWork(owner,client).then(async result=>{
      if((await activeClientNow()).client===client&&live)setRows(result);
    }).catch(()=>{if(live)setRows(null);});
    void customerFiles(client).then(async result=>{
      const boards=await shiftBriefs(owner,client,result);
      if((await activeClientNow()).client===client&&live){setFiles(result);setReadings(boards);}
    }).catch(()=>{if(live){setFiles(null);setReadings([]);}});
    return ()=>{live=false;};
  },[owner,client,round]);
  const checkSnapshot=async()=>{
    if((await activeClientNow()).client!==client)return false;
    if(!selected)return true;
    const current=await shiftBriefs(owner,client,await customerFiles(client));
    return current.some(r=>JSON.stringify(r)===JSON.stringify(selected));
  };
  const {trees,work,edges,queue,due,today}=picture(rows||[]);
  const recent=dayMemory(rows||[]);
  const reading=recent.find(item=>item.p.reading);
  const first=due[0]||queue.find(a=>a.due);
  const count=trees.reduce((n,s)=>n+(s.plan.steps?.length||0),0);
  const agreed=queue.filter(a=>a.tree).length;
  return <div className="day-panel">
    {readings&&readings.length>1&&<label>Recent production reviews
      <select value={index} onChange={e=>{select(Number(e.target.value));toggle(false);setHistory([]);}}>
        {readings.map(({facts:f,href},i)=><option key={href} value={i}>{f.title} · {f.period}</option>)}
      </select></label>}
    {selected&&<ShiftReading entry={selected} go={go}/>}
    {!selected&&readings&&reading&&<div className="day-focus"><b>Latest recorded measure · {reading.s.title}</b>
      {reading.detail}<span>Check the product, shift length and measurement method before judging the result.</span>
    </div>}
    {rows===undefined&&<p role="status">Checking commitments…</p>}
    {files===undefined&&<p role="status">Checking recent work…</p>}
    {rows&&<div className="day-stats">
      <span><b>{due.length}</b>Due or late</span><span><b>{work.length}</b>My work</span><span><b>{agreed}</b>Agreed · open</span>
    </div>}
    {(rows===null||files===null)&&<button onClick={()=>retry(r=>r+1)}>{rows===null?'Tracker unavailable':'Recent work unavailable'} · Retry</button>}
    {rows&&<p>{first?(first.due<today?'Overdue':first.due===today?'Today':'Next dated item')+' · '+first.what+' — '+first.title+' · '+niceDay(first.due):
      work.find(s=>s.plan.next)?.plan.next||'No dates set for your open actions or reviews.'}</p>}
    {rows&&!selected&&!reading&&!first&&!work.length&&trees[0]?.plan.conditions?.[0]&&<p className="day-focus"><b>First condition to verify</b>“{trees[0].plan.conditions[0].text}” <span>How could we check that on the floor today?</span></p>}
    <button className="day-talk" disabled={rows===undefined||files===undefined} onClick={()=>toggle(!chat)}>{chat?'Hide discussion':'Discuss my day with Luna'}</button>
    {chat&&<div className="mw-discuss"><TreeTalk quickReview={command=>reviewAnswer(command,selected)} checkSnapshot={checkSnapshot} daily={rows?recent.map(({s,p,detail})=>({kind:p.kind,closed:p.closed,detail:s.title+' · '+detail})):undefined} brief={dayContext(client,rows??null,files??null,operations,selected)} plan={draft} title={client} selected="" history={history} setHistory={setHistory}/></div>}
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
