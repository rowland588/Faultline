import {BranchWork,type BranchSave} from './BranchWork';
import {useState} from 'react';
import {outline} from './branches';
import {branchLinks,supportingWork,dateText,dueLabel,linkId,linkedWork,progress,type WorkLink,type LinkedWork} from './dependencies';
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

type Props={saveBranch?:BranchSave;plan:Plan;sources:Stream[];self?:string;node:string;select:(id:string)=>void;
  patch:(changes:Partial<Plan>)=>void;close:()=>void};

export function Dependencies({saveBranch,plan,sources,self,node,select,patch,close}:Props){
  const [source,choose]=useState('');
  const [task,pick]=useState('');
  const nodes=outline(plan).slice(1);
  const current=nodes.find(n=>n.id===node);
  const agreed=current&&plan.kind==='tree'?plan.actions.filter(a=>a.condition===current.id):[];
  const behind=supportingWork(plan,sources,self).filter(i=>i.node.id===node).map(i=>i.row);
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
    <div className="dep-header"><div><small>My work · Private</small><h3>Branch work</h3></div>
      <button type="button" aria-label="Close dependencies" onClick={close}>Close</button></div>
    <label>Branch<select aria-label="Branch" value={current?.id||''} onChange={e=>{reset();select(e.target.value);}}>
      <option value="">All branches</option>
      {nodes.map(n=><option key={n.id} value={n.id}>{n.key} · {n.text||'Untitled'}</option>)}
    </select></label>
    {!!agreed.length&&<section className="bw-stream"><b>Meeting actions</b>
      {agreed.map(a=><div className="bw-line" key={a.id}><div>{a.what}
        <small>{[a.who||'Unassigned',dateText(a.due),a.done?'Complete':'Open'].filter(Boolean).join(' · ')}</small>
      </div></div>)}
    </section>}
    {current&&<BranchWork key={current.id} rows={behind} node={current.id} save={saveBranch}/>}
    <h4>Dependencies</h4>
    <p role="status">{items.length?progress(items):current?'No dependencies linked':''}</p>
    <Groups plan={plan} items={items} remove={ref=>patch({dependencies:plan.dependencies?.filter(i=>linkId(i)!==linkId(ref))})}/>
    {!current&&<SupportingWork plan={plan} sources={sources} self={self}/>}
    {!current?<p>{nodes.length?'Choose a condition or step to add work or link a dependency.':'Add a condition to your tree first.'}</p>:
      !options.length?<p>Existing work can also be linked here.</p>:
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

export function SupportingWork({plan,sources,self,node,open}:{
  plan:Plan;sources:Stream[];self?:string;node?:string;open?:(id:string)=>void
}){
  const links=supportingWork(plan,sources,self).filter(link=>!node||link.node.id===node);
  if(!links.length)return null;
  return <details className="dep-support">
    <summary>Supporting work · {links.length}</summary>
    {links.map(({node,row})=><section key={row.id} className="dep-group">
      <h4>{node.key} · {node.text}</h4>
      <div className="dep-item"><div><span>{row.plan.status}</span><b>{row.title}</b>
        <small>{row.plan.actions.length?row.plan.actions.filter(a=>a.done).length+' of '+row.plan.actions.length+' actions complete':'No actions'}</small></div>
        {open&&<button type="button" onClick={()=>open(row.id)}>Open work</button>}</div>
    </section>)}
    <small>Edit actions on the branch or in My work. Choose what to show in Client review.</small>
  </details>;
}

type ConnectProps={source:Stream;trees:Stream[];busy:boolean;
  save:(tree:Stream,node:string,task?:string)=>Promise<boolean>;
  open:(tree:Stream,node:string)=>void};
export function ConnectWork({source,trees,busy,save,open}:ConnectProps){
  const [target,pickTree]=useState('');
  const [node,pickNode]=useState('');
  const [task,pickTask]=useState('');
  const [editing,edit]=useState(false);
  const options=trees.filter(t=>t.plan.conditions?.length&&(source.id!==t.id||source.plan.actions.length));
  const tree=options.find(t=>t.id===target);
  const nodes=tree?outline(tree.plan).slice(1):[];
  const links=branchLinks(source,trees);
  const duplicate=links.some(l=>l.tree===tree&&l.node.id===node&&(l.item.ref.task||'')===task);
  const ready=tree&&nodes.some(n=>n.id===node)&&!duplicate&&
    (task?source.plan.actions.some(a=>a.id===task):source.id!==tree.id);
  if(!options.length)return null;
  return <div className="dep-connect">
    {links.map(({tree,node,item})=><button type="button" className="dep-target" key={tree.id+linkId(item.ref)}
      onClick={()=>open(tree,node.id)}>
      <small>{item.ref.task?item.title:'Whole workstream'} · {item.state}</small>
      <b>{tree.title} › {node.key} · {node.text}</b>
    </button>)}
    <button type="button" disabled={busy} onClick={()=>edit(!editing)} aria-expanded={editing}>{editing?'Cancel link':'Link to Lever Tree'}</button>
    {editing&&<div className="dep-picker">
      <label>Lever Tree<select aria-label="Lever Tree" value={tree?.id||''} onChange={e=>{pickTree(e.target.value);pickNode('');pickTask('');}}>
        <option value="">Choose a tree</option>
        {options.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}
      </select></label>
      {tree&&<>
        <label>Condition or step<select aria-label="Condition or step" value={node} onChange={e=>pickNode(e.target.value)}>
          <option value="">Choose a branch</option>
          {nodes.map(n=><option key={n.id} value={n.id}>{n.key} · {n.text}</option>)}
        </select></label>
        <label>Work to link<select aria-label="Work to link" value={task} onChange={e=>pickTask(e.target.value)}>
          <option value="">{source.id===tree.id?'Choose an action':'Whole workstream'}</option>
          {source.plan.actions.map(a=><option key={a.id} value={a.id}>{a.what}{a.who?' · '+a.who:''}{a.due?' · '+a.due:''}</option>)}
        </select></label>
        <button type="button" className="mw-main" disabled={!ready||busy} onClick={async()=>{
          if(ready&&await save(tree,node,task||undefined)){edit(false);pickTree('');pickNode('');pickTask('');}
        }}>{duplicate?'Already linked':'Save dependency'}</button>
      </>}
    </div>}
  </div>;
}
