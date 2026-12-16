import {useState} from 'react';
import {outline} from './branches';
import {dueLabel,linkId,linkedWork,progress,type WorkLink,type LinkedWork} from './dependencies';
import type {Plan,Stream} from './tracker';
import './dependencies.css';

function WorkItem({item,remove,open}:{item:LinkedWork;remove?:()=>void;open?:()=>void}){
  const unavailable=item.state==='Unavailable';
  return <div className="dep-item" data-state={item.state}>
    <div><span>{item.state}</span><b>{item.title}</b>
      {unavailable?<small>Restore in My work or remove the link.</small>:
        <small>{[item.who,dueLabel(item)].filter(Boolean).join(' · ')}</small>}
    </div>
    {remove&&<button type="button" onClick={remove} aria-label={'Unlink '+item.title}>Unlink</button>}
    {open&&!unavailable&&<button type="button" onClick={open} aria-label={'Open work for '+item.title}>Open work</button>}
  </div>;
}

function Groups({plan,items,remove,open}:{plan:Plan;items:LinkedWork[];remove?:(ref:WorkLink)=>void;open?:(id:string)=>void}){
  return <>{outline(plan).slice(1).map(node=>{
    const linked=items.filter(i=>i.ref.node===node.id);
    return linked.length?<section key={node.id} className="dep-group">
      <h4>{node.key} · {node.text}</h4>
      {linked.map(item=><WorkItem key={linkId(item.ref)} item={item}
        remove={remove&&(()=>remove(item.ref))} open={open&&(()=>open(item.ref.stream))}/>)}
    </section>:null;
  })}</>;
}

export function AttachedWork({row,sources,open}:{row:Stream;sources:Stream[];open:(id:string)=>void}){
  const items=linkedWork(row.plan,sources,row.id);
  if(!items.length)return null;
  return <details className="dep-attached">
    <summary>Dependencies · {progress(items)}{items.some(i=>i.state==='Unavailable')?' · Check links':''}</summary>
    <Groups plan={row.plan} items={items} open={open}/>
  </details>;
}

type Props={plan:Plan;sources:Stream[];self?:string;node:string;select:(id:string)=>void;
  patch:(changes:Partial<Plan>)=>void;close:()=>void};

export function Dependencies({plan,sources,self,node,select,patch,close}:Props){
  const [source,choose]=useState('');
  const [task,pick]=useState('');
  const nodes=outline(plan).slice(1);
  const current=nodes.find(n=>n.id===node);
  const all=linkedWork(plan,sources,self);
  const items=current?all.filter(i=>i.ref.node===node):all;
  const options=sources.filter(s=>s.id!==self||plan.actions.length);
  const stream=options.find(s=>s.id===source);
  const actions=stream?.id===self?plan.actions:stream?.plan.actions||[];
  const ref={node,stream:source,...(task?{task}:{})};
  const duplicate=items.some(i=>linkId(i.ref)===linkId(ref));
  const valid=current&&stream&&(task?actions.some(a=>a.id===task):source!==self)&&!duplicate;
  const reset=()=>{choose('');pick('');};
  return <aside role="region" className="dep-panel" aria-label="Tree dependencies">
    <div className="dep-header"><div><small>My work · Private</small><h3>Dependencies</h3></div>
      <button type="button" aria-label="Close dependencies" onClick={close}>Close</button></div>
    <label>Branch<select aria-label="Branch" value={current?.id||''} onChange={e=>{reset();select(e.target.value);}}>
      <option value="">All branches</option>
      {nodes.map(n=><option key={n.id} value={n.id}>{n.key} · {n.text||'Untitled'}</option>)}
    </select></label>
    <p role="status">{items.length?progress(items):current?'No dependencies linked':''}</p>
    <Groups plan={plan} items={items} remove={ref=>patch({dependencies:plan.dependencies?.filter(i=>linkId(i)!==linkId(ref))})}/>
    {!current?<p>{nodes.length?'Choose a condition or step to link work.':'Add a condition to your tree first.'}</p>:
      !options.length?<p>Create a workstream in My work first. Linking it here will keep its existing status and dates.</p>:
      <div className="dep-picker">
        <label>Workstream<select aria-label="Workstream" value={stream?.id||''} onChange={e=>{choose(e.target.value);pick('');}}>
          <option value="">Choose from My work</option>
          {options.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
        </select></label>
        {stream&&<label>Depends on<select aria-label="Depends on" value={task} onChange={e=>pick(e.target.value)}>
          <option value="">{source===self?'Choose an action':'Whole workstream'}</option>
          {actions.map(a=><option key={a.id} value={a.id}>{a.what}{a.who?' · '+a.who:''}{a.due?' · '+a.due:''}</option>)}
        </select></label>}
        <button type="button" className="mw-main" disabled={!valid} onClick={()=>{
          if(!valid)return;
          patch({dependencies:[...(plan.dependencies||[]),ref]});reset();
        }}>{duplicate?'Already linked':'Link work'}</button>
      </div>}
    <small>Save the tree to keep link changes. Unlinking leaves the original work in place. Choose what to share in client review.</small>
  </aside>;
}
