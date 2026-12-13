import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {onActiveClient} from '../../lib/activeClient';
import {customerKey} from '../../lib/customers';
import {nav} from '../../state/useRoute';
import {dashboardsInHand} from '../../capabilities/data';
import {dashboardWorkHref} from '../dashboardNavigation';
import {attention,emptyPlan,loadWork,newTask,record,saveWork,states,type Plan,type Stream,type Task} from './tracker';
import {approved,present} from './review';
import {LeverPlan,TreeView} from './LeverPlan';
import './work.css';

type Link={id:string;title:string;href:string};
const date=(value:string)=>value?new Date(value+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const message=(e:unknown)=>e instanceof Error?e.message:'Could not complete this request.';
export function MyWork({owner,client}:{owner:string;client:string}){
  const dialog=useRef<HTMLDialogElement>(null);
  const review=useRef<Window|undefined>(undefined);
  const [rows,setRows]=useState<Stream[]>([]);
  const [links,setLinks]=useState<Link[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [page,setPage]=useState<'list'|'edit'|'select'|'preview'>('list');
  const [current,setCurrent]=useState<Stream>();
  const [plan,setPlan]=useState(emptyPlan);
  const [title,setTitle]=useState('');
  const [tree,setTree]=useState(false);
  const [entry,setEntry]=useState('');
  const [filter,setFilter]=useState('Open');
  const [picked,setPicked]=useState(new Set<string>());
  const [ready,setReady]=useState(false);
  const generation=useRef(0);
  const reload=()=>{
    const n=++generation.current;
    setError('');setReady(false);
    if(!client || !owner) return;
    void loadWork(owner,client).then(list=>{
      if(n===generation.current){setRows(list);setReady(true);}
    }).catch(e=>{if(n===generation.current)setError(message(e));});
  };
  useEffect(()=>{
    const end=()=>{if(review.current && !review.current.closed)review.current.close();};
    const close=()=>{generation.current++;dialog.current?.close();end();};
    const off=onActiveClient(close);
    window.addEventListener('pagehide',end);
    return ()=>{off();close();window.removeEventListener('pagehide',end);};
  },[]);
  useEffect(()=>{dialog.current?.scrollTo(0,0);},[page]);
  const open=()=>{
    setPage('list');setFilter('Open');setPicked(new Set());setLinks([]);
    dialog.current?.showModal();reload();
    const n=generation.current;
    if(client) void dashboardsInHand().then(shelf=>{
      if(n===generation.current)setLinks(shelf.items.filter(({artifact:a})=>customerKey(a.client||a.recipe?.client)===customerKey(client))
        .map(({artifact:a})=>({id:a.id,title:a.title,href:dashboardWorkHref(a)})));
    }).catch(()=>{ /* A dashboard is optional. */ });
  };
  const edit=(s?:Stream)=>{
    setError('');setTree(false);setCurrent(s);setTitle(s?.title||'');setPlan(s?.plan||emptyPlan());setEntry('');setPage('edit');
  };
  const patch=(changes:Partial<Plan>)=>setPlan(p=>({...p,...changes}));
  const task=(id:string,changes:Partial<Task>)=>patch({actions:plan.actions.map(a=>a.id===id?{...a,...changes}:a)});
  const save=async()=>{
    if(busy) return;
    setError('');setBusy(true);
    const n=generation.current;
    try{
      if(plan.conditions?.some(c=>!c.text.trim())) throw Error('Name each condition in the Lever Tree or remove the empty branch.');
      if(plan.actions.some(a=>!a.what.trim())) throw Error('Describe the action or remove the empty row.');
      if(plan.status==='Complete' && plan.actions.some(a=>!a.done)) throw Error('Finish outstanding actions before completing this workstream.');
      const saved=await saveWork(owner,client,title,record(plan,entry.trim() || (current?'Plan updated':'Workstream created')),current);
      if(n!==generation.current) return;
      setRows([saved,...rows.filter(r=>r.id!==saved.id)]);setPage('list');
      setFilter(saved.plan.status==='Complete'?'Complete':'Open');
    }catch(e){if(n===generation.current)setError(message(e));}
    finally{setBusy(false);}
  };
  const choice=(id:string,text:string)=><label className="mw-check" key={id}><input type="checkbox" checked={picked.has(id)} onChange={()=>{
    const next=new Set(picked);if(next.has(id))next.delete(id);else next.add(id);setPicked(next);
  }}/>{text}</label>;
  const items=approved(rows,picked);
  const link=links.find(l=>l.id===plan.dashboard);
  const active=rows.filter(s=>s.plan.status!=='Complete');
  const visible=rows.filter(s=>filter==='Open'?s.plan.status!=='Complete':filter==='Due'?!!attention(s.plan):s.plan.status===filter);
  return <>
    <button className="mw-open" type="button" onClick={open} aria-haspopup="dialog"><span>My Work</span><span>Workstreams &amp; actions →</span></button>
    {createPortal(<dialog className="mw" aria-label="My Work" ref={dialog} onKeyDown={e=>e.stopPropagation()} onCancel={e=>{if(busy || page==='edit')e.preventDefault();}}>
      <header><div><small>{page==='preview'?'CLIENT PREVIEW':'PRIVATE · MY WORK'}</small><h2>{client||'My Work'}</h2></div>
      <button disabled={busy} onClick={()=>{if(page==='list')dialog.current?.close();else {setError('');setPage(page==='preview'?'select':'list');}}}>{page==='list'?'Close':page==='edit'?'Cancel':'Back'}</button></header>
      {!client || !owner?<p>{!owner?'Sign in to manage your work.':'Choose or add a customer at the top of Luna, then open My Work.'}</p>:page==='list'?<>
        {!ready?(error?<button onClick={reload}>Retry</button>:<p>Loading your workstreams…</p>):<>
          <div className="mw-tools"><button className="mw-main" onClick={()=>edit()}>+ New workstream</button>
          {!!rows.length && <button onClick={()=>{setPicked(new Set());setPage('select');}}>Client review</button>}</div>
          <div className="mw-tabs">{['Open','Due','Waiting','Complete'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f} {f==='Open'?active.length:f==='Due'?active.filter(r=>attention(r.plan)).length:rows.filter(r=>r.plan.status===f).length}</button>)}</div>
          {!rows.length?<p>Start with one piece of work. Use the Lever Tree to build a plan with Luna. Add your next step, who you’re waiting for and when to follow up. No project needed.</p>:!visible.length?<p>No matching workstreams.</p>:
          <div className="mw-list">{visible.map(s=><button className="mw-row" key={s.id} onClick={()=>edit(s)}>
            <span><small>{s.plan.status} <strong>{attention(s.plan)}</strong></small><b>{s.title}</b></span>
            <span>{s.plan.next||'Add next step'}</span>
            <span>{s.plan.review?'Review '+date(s.plan.review):'No review date'}<small>{s.plan.actions.filter(a=>!a.done).length} open actions</small></span>
          </button>)}</div>}
          <details><summary>Update by voice with Luna</summary><p>Close My Work and use Talk or type on Luna’s home screen. Use the exact workstream name.</p>
          <p>“Create a workstream called Dough weights”</p><p>“Update the Dough weights tracker to Engineering visited today”</p>
          <p>“On the Dough weights tracker, ask Sam to check the batch records”</p><p>“Set my next step for Dough weights to review the readings”</p></details>
        </>}
      </>:page==='edit'?<form onSubmit={e=>{e.preventDefault();void save();}}>
        <fieldset disabled={busy}>
        <label>Workstream name<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Dough weights"/></label>
        <div className="mw-tabs">
          <button type="button" aria-pressed={!tree} onClick={()=>setTree(false)}>Action tracker</button>
          <button type="button" aria-pressed={tree} onClick={()=>setTree(true)}>Lever Tree</button>
        </div>
        {tree?<LeverPlan plan={plan} patch={patch} task={task}/>:<>
        <div className="mw-pair"><label>Status<select value={plan.status} onChange={e=>patch({status:e.target.value as Plan['status']})}>{states.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Review date<input type="date" value={plan.review} onChange={e=>patch({review:e.target.value})}/></label></div>
        <label>My next step<input value={plan.next} onChange={e=>patch({next:e.target.value})}/></label>
        <label>Progress update<textarea value={entry} onChange={e=>setEntry(e.target.value)} placeholder="What happened today?"/></label>
        <label>Private notes<textarea value={plan.note} onChange={e=>patch({note:e.target.value})}/></label>
        <label>Linked dashboard<select value={plan.dashboard} onChange={e=>patch({dashboard:e.target.value})}>
        <option value="">No dashboard</option>{plan.dashboard && !link && <option value={plan.dashboard}>Dashboard unavailable</option>}{links.map(l=><option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        {link && <button type="button" onClick={()=>{if(!current || title!==current.title || entry || plan!==current.plan){setError('Save changes before opening the dashboard.');return;}dialog.current?.close();nav(link.href);}}>Open dashboard</button>}
        <h3>Actions</h3>
        {plan.actions.map(a=><section key={a.id}>
          {!!plan.conditions?.length && <label>What needs to be true<select value={a.condition||''} onChange={e=>task(a.id,{condition:e.target.value})}><option value="">Independent action</option>{plan.conditions.map(c=><option value={c.id} key={c.id}>{c.text}</option>)}</select></label>}
          <label>Action<input required value={a.what} onChange={e=>task(a.id,{what:e.target.value})}/></label>
          <div className="mw-pair"><label>Owner<input value={a.who} placeholder="Me or a name" onChange={e=>task(a.id,{who:e.target.value})}/></label>
          <label>Due date<input type="date" value={a.due} onChange={e=>task(a.id,{due:e.target.value})}/></label></div>
          <label className="mw-check"><input type="checkbox" checked={a.done} onChange={e=>task(a.id,{done:e.target.checked})}/>Done</label>
          {!current?.plan.actions.some(t=>t.id===a.id) && <button type="button" onClick={()=>patch({actions:plan.actions.filter(t=>t.id!==a.id)})}>Remove draft</button>}
        </section>)}
        <button type="button" onClick={()=>patch({actions:[...plan.actions,newTask()]})}>+ Add action</button>
        <p>Owners are recorded here. Nobody is notified.</p></>}
        <button type="submit" className="mw-main">{busy?'Saving…':'Save workstream'}</button>
        {!!plan.history.length && <><h3>Activity</h3>{plan.history.map((h,i)=><p key={i}><small>{new Date(h.at).toLocaleString('en-GB')}</small>{h.text}</p>)}</>}
        </fieldset>
      </form>:page==='select'?<>
        <p>Select the workstream names and statuses to show. Next steps and actions are optional. Notes and history stay private.</p>
        {rows.map(s=><section key={s.id}>{choice(s.id,s.title+' · '+s.plan.status)}
          {picked.has(s.id) && <>{!!s.plan.outcome && choice(s.id+'-tree','Lever Tree · '+s.plan.outcome)}
          {s.plan.outcome && picked.has(s.id+'-tree') && <div>
            {s.plan.situation && choice(s.id+'-now','Now · '+s.plan.situation)}
            {s.plan.conditions?.map(c=>choice(s.id+'-branch-'+c.id,c.text))}
          </div>}{s.plan.next && choice(s.id+'-next','Next step · '+s.plan.next)}{s.plan.actions.map(a=>choice(s.id+'-'+a.id,[a.what,a.who,a.due,a.done?'Complete':'Open'].filter(Boolean).join(' · ')))}</>}
        </section>)}
        <button className="mw-main" disabled={!items.length} onClick={()=>setPage('preview')}>Preview selection</button>
      </>:<>
        {items.map(item=><section key={item.title}><small>{item.status}</small><h3>{item.title}</h3>{item.outcome && <TreeView {...item}/>}{item.next && <p>Next step · {item.next}</p>}{item.actions.map((a,i)=><p key={i}>{a}</p>)}</section>)}
        <button className="mw-main" onClick={()=>{
          if(review.current && !review.current.closed)review.current.close();
          const meetingRows=new Map(rows.filter(s=>picked.has(s.id)).map(s=>[s.title,s]));
          const generationAtOpen=generation.current;
          review.current=present(client,items,async(name,text,who,due,branch)=>{
            const source=meetingRows.get(name);
            if(!source || generation.current!==generationAtOpen || source.plan.status==='Complete') throw Error('Reopen first.');
            const condition=source.plan.conditions?.filter(c=>picked.has(source.id+'-branch-'+c.id))[branch]?.id;
            const action=who?{...newTask(),what:text,who,due,condition}:undefined;
            const updated=action?{...source.plan,actions:[...source.plan.actions,action]}:source.plan;
            const saved=await saveWork(owner,client,name,record(updated,who?'Meeting action for '+who+' — '+text:'Meeting update — '+text),source);
            meetingRows.set(name,saved);
            if(generation.current===generationAtOpen){
              setRows(list=>list.map(row=>row.id===saved.id?saved:row));
              if(action)setPicked(before=>new Set([...before,saved.id+'-'+action.id]));
            }
          });
          if(!review.current)setError('Allow pop-ups to open the client review.');
        }}>Approve and present</button>
      </>}
      {error && <p role="alert">{error}</p>}
    </dialog>,document.body)}
  </>;
}
