import {DeleteButton,deleteTask} from './WorkBin';
import {PrintWork,schedulePaper} from './PrintWork';
import {useEffect,useRef,useState} from 'react';
import {todayISO} from '../../lib/weeks';
import {newTask,record,saveWork,type Stream,type Task} from './tracker';
import {bar,monthGrid,overlaps,scheduled,type Item} from './schedule';
import './planner.css';

const label=(day:string,format:Intl.DateTimeFormatOptions={day:'numeric',month:'short'})=>
  new Date(day+'T12:00:00').toLocaleDateString('en-GB',format);
const dates=(item:Item)=>!item.from?'Unscheduled':item.from!==item.to?label(item.from)+' – '+label(item.to):
  (item.action?(item.action.due?'Due ':'Starts '):'Review ')+label(item.from);
const late=(item:Item,day:string)=>!item.done&&!!(item.action?item.action.due:item.to)&&item.to<day;
type Draft={row:Stream;task?:Task;create?:boolean};
type Props={rows:Stream[];view:'Calendar'|'Gantt';client:string;owner:string;saved:(row:Stream)=>void;edit:(row:Stream)=>void};

export function Planner({rows,view,client,owner,saved,edit}:Props){
  const today=todayISO();
  const [day,setDay]=useState(today);
  const [stream,setStream]=useState('');
  const [status,setStatus]=useState('Open');
  const [person,setPerson]=useState('');
  const [draft,setDraft]=useState<Draft>();
  const [notice,setNotice]=useState('');
  const all=scheduled(rows);
  const owners=[...new Set(all.map(i=>i.action?.who.trim()).filter((s):s is string=>!!s))].sort();
  const matching=all.filter(i=>(!stream||stream===i.row.id)&&(!person||i.action?.who.trim()===person)&&
    (status==='All'||(status==='Done'?i.done:!i.done)));
  const {days,offset,first,last}=monthGrid(day);
  const reviews=matching.filter(i=>!i.action&&overlaps(i,first,last));
  const items=view==='Calendar'?matching:matching.filter(i=>i.action);
  const month=items.filter(i=>overlaps(i,first,last));
  const agenda=month.filter(i=>overlaps(i,day));
  const loose=items.filter(i=>!i.from);
  const behind=items.filter(i=>late(i,today));
  const streams=rows.filter(s=>s.plan.status!=='Complete'&&(!stream||s.id===stream));
  const change=(i:Item)=>{setNotice('');setDraft({row:i.row,task:i.action});};
  const tag=(i:Item)=>i.done?'Done':late(i,today)?'Overdue':i.action?'Action':'Review';
  const line=(i:Item)=><button key={i.key} className="mp-entry" data-state={tag(i)} onClick={()=>change(i)}>
    <span><b>{i.title}</b><small>{[i.row.title,i.action?.who].filter(Boolean).join(' · ')}</small></span>
    <span>{dates(i)}<small>{tag(i)}</small></span>
  </button>;
  const move=(n:number)=>setDay(monthGrid(day,n).first);
  return <div className="mp">
    <div className="mp-filters">
      <label>Workstream<select value={stream} onChange={e=>setStream(e.target.value)}><option value="">All workstreams</option>
        {rows.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
      <label>Owner<select value={person} onChange={e=>setPerson(e.target.value)}><option value="">Everyone</option>
        {owners.map(w=><option key={w}>{w}</option>)}</select></label>
      <label>Show<select value={status} onChange={e=>setStatus(e.target.value)}>{['Open','Done','All'].map(s=><option key={s}>{s}</option>)}</select></label>
    </div>
    <div className="mp-period">
      <button aria-label="Previous month" onClick={()=>move(-1)}>‹</button>
      <h3 aria-live="polite">{label(day,{month:'long',year:'numeric'})}</h3>
      <button aria-label="Next month" onClick={()=>move(1)}>›</button>
      <button onClick={()=>setDay(today)}>Today</button>
      <PrintWork label={'Print '+view} paper={()=>schedulePaper(client,view,day,matching,[rows.find(r=>r.id===stream)?.title||'All workstreams',person||'Everyone',status].join(' · '))}/>
      {!!streams.length&&<button className="mw-main" onClick={()=>{setNotice('');setDraft({row:streams[0],task:{...newTask(),due:day,who:person},create:true});}}>+ Action</button>}
    </div>
    <div role="status">{notice}</div>
    {!rows.length?<p>Create a workstream to start scheduling your actions.</p>:<>
    {view==='Calendar'?<div className="mp-layout">
      <div className="mp-month">
        {['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=><b key={d}>{d}</b>)}
        {days.slice(0,offset).map(d=><span key={d+"-pad"} aria-hidden="true"/>)}
        {days.map((date,i)=>{
          const list=month.filter(item=>overlaps(item,date));
          return <button key={date} aria-current={date===today?'date':undefined}
            aria-pressed={date===day} aria-label={label(date)+' · '+list.length+' scheduled'} onClick={()=>setDay(date)}>
            <span>{i+1}</span>
            {!!list.length&&<span className="mp-count" data-state={list.some(x=>late(x,today))?'Overdue':''}>{list.length}</span>}
          </button>;
        })}
      </div>
      <div className="mp-agenda"><h3>{label(day,{weekday:'short',day:'numeric',month:'long'})}</h3>
        {agenda.length?agenda.map(line):<p>Nothing scheduled for this day.</p>}
      </div>
    </div>:<>
      <p>{month.length} {month.length===1?'action':'actions'} this month · {reviews.length} review {reviews.length===1?'date':'dates'}</p>
      <div className="mp-chart" aria-label="Action timeline">
        <div className="mp-scale"><b>Action and workstream</b><div>{days.map((d,i)=><span key={d}>{i%5===0&&i<days.length-1?i+1:null}</span>)}</div></div>
        {month.map(i=><button className="mp-bar" key={i.key} data-state={tag(i)} onClick={()=>change(i)}>
          <span><b>{i.title}</b><small>{[i.row.title,i.action?.who,dates(i),tag(i)].filter(Boolean).join(' · ')}</small></span>
          <span className="mp-track" data-days={days.length}>
            {days.includes(today)&&<svg aria-hidden="true" width="100%" height="100%">
              <line x1={days.indexOf(today)*100/days.length+'%'} x2={days.indexOf(today)*100/days.length+'%'} y2="100%" stroke="currentColor" strokeWidth="2"/>
            </svg>}
            <span style={bar(i,days)} className={i.from===i.to?'mp-pin':''}/>
          </span>
        </button>)}
        {!month.length&&<p>No matching actions this month.</p>}
      </div>
      {!!reviews.length&&<section aria-label="Workstream reviews"><h4>Review dates</h4>
        <p>These reminders appear on your calendar. They don’t create actions.</p>
        {reviews.map(line)}
      </section>}
    </>}
    {!!behind.length&&<details><summary>Overdue · {behind.length}</summary>{behind.map(line)}</details>}
    {!!loose.length&&<details><summary>Unscheduled · {loose.length}</summary>{loose.map(line)}</details>}
    <details><summary>{view==='Calendar'?'All matching dates':'Dated actions'} · {items.length-loose.length}</summary>
      {items.filter(i=>i.from).map(i=><button key={i.key} className="mp-entry" onClick={()=>setDay(i.to)}>
        <span>{i.row.title} · {i.title}</span><span>{label(i.to,{day:'numeric',month:'short',year:'numeric'})} →</span>
      </button>)}
    </details>
    </>}
    {draft&&<ScheduleEditor {...{draft,streams,client,owner}} cancel={()=>setDraft(undefined)} open={edit} commit={(row,date,action,removed)=>{
      saved(row);setDraft(undefined);
      if(date)setDay(date);
      setPerson('');setStatus('All');
      setNotice(removed?'Action removed. Restore it in the workstream.':(action||'Review')+' saved in '+row.title+'.');
    }}/>}
  </div>;
}

function ScheduleEditor({draft,streams,owner,client,cancel,open,commit}:{
  draft:Draft;streams:Stream[];owner:string;client:string;cancel:()=>void;open:(s:Stream)=>void;commit:(row:Stream,date:string,action?:string,removed?:boolean)=>void;
}){
  const modal=useRef<HTMLDialogElement>(null);
  const [row,setRow]=useState(draft.row);
  const [task,setTask]=useState(draft.task);
  const [review,setReview]=useState(row.plan.review);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{const el=modal.current;if(!el)return;el.showModal();return ()=>el.close();},[]);
  async function remove(){
    if(!task||draft.create||busy)return;
    setBusy(true);setError('');
    try{
      const update=deleteTask(row.plan,task.id);
      const saved=await saveWork(owner,client,row.title,update,row);
      if(saved.id!==row.id||saved.revision!==row.revision+1||saved.plan.actions.some(a=>a.id===task.id)||!saved.plan.deletedActions?.some(a=>a.id===task.id))
        throw Error('Deletion not confirmed. Reopen My work to check.');
      if(modal.current?.open)commit(saved,'',task.what,true);
    }catch(e){setError(e instanceof Error?e.message:'Could not delete this action.');}
    finally{setBusy(false);}
  }
  async function save(){
    if(busy)return;
    if(task&&!task.what.trim()){setError('Enter the action.');return;}
    if(task?.start&&task.due&&task.start>task.due){setError('The start must be on or before the due date.');return;}
    if(task&&!task.done&&row.plan.status==='Complete'){setError('Reopen the workstream before reopening this action.');return;}
    const plan=row.plan;
    const update=task?{...plan,actions:draft.create?[...plan.actions,task]:plan.actions.map(a=>a.id===task.id?task:a)}:{...plan,review};
    const note=task?[task.done?'Done':'Open',task.what,task.who,task.start&&'Starts '+task.start,task.due&&'Due '+task.due].filter(Boolean).join(' · '):'Review '+(review||'date cleared');
    setBusy(true);
    try{
      const saved=await saveWork(owner,client,row.title,record(update,note),row);
      if(saved.id!==row.id||saved.revision!==row.revision+1||
        (task?!saved.plan.actions.some(a=>a.id===task.id&&a.start===task.start&&a.due===task.due&&a.done===task.done&&a.what===task.what&&a.who===task.who):saved.plan.review!==review))
        throw Error('Could not verify the change. Reopen My work before editing again.');
      if(modal.current?.open)commit(saved,task?task.due||task.start||'':review,task?.what);
    }catch(e){setError(e instanceof Error?e.message:'Save failed. Check your connection.');}
    finally{setBusy(false);}
  }
  return <dialog ref={modal} className="mw mp-modal" aria-label="Schedule work" onCancel={e=>{e.preventDefault();if(!busy)cancel();}}>
    <form onSubmit={e=>{e.preventDefault();void save();}}>
      <fieldset disabled={busy}>
        <h3>{draft.create?'New action':task?'Edit action':'Review date'}</h3>
        {draft.create?<label>Workstream<select value={row.id} onChange={e=>setRow(streams.find(s=>s.id===e.target.value)||row)}>
          {streams.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>:<p>{row.title}</p>}
        {task?<><label>Action<input required value={task.what} onChange={e=>setTask({...task,what:e.target.value})}/></label>
          <label>Owner<input value={task.who} onChange={e=>setTask({...task,who:e.target.value})}/></label>
          <div className="mw-pair">
            <label>Start date<input type="date" value={task.start||''} onChange={e=>setTask({...task,start:e.target.value})}/></label>
            <label>Due date<input type="date" value={task.due} onChange={e=>setTask({...task,due:e.target.value})}/></label>
          </div>
          <label className="mw-check"><input type="checkbox" checked={task.done} onChange={e=>setTask({...task,done:e.target.checked})}/>Done</label>
        </>:<label>Review date<input type="date" value={review} onChange={e=>setReview(e.target.value)}/></label>}
        {!task&&<p>Calendar reminder only. Clear the date and save to remove it.</p>}
        {task&&!draft.create&&<DeleteButton label="action" detail={'Delete “'+draft.task?.what+'” from the tracker and schedule? Restore it in the workstream.'} remove={()=>void remove()}/>}
        {error&&<p role="alert">{error}</p>}
        <div className="mw-tools"><button type="button" onClick={cancel}>Cancel</button>
          {!draft.create&&<button type="button" onClick={()=>open(row)}>Open workstream</button>}
          <button className="mw-main">{busy?'Saving…':'Save dates'}</button></div>
      </fieldset>
    </form>
  </dialog>;
}
