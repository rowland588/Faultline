import {useState} from 'react';
import {outline} from './branches';
import type {Finding} from './collection';
import type {Stream} from './tracker';

export type TreeTarget={
  plans:Stream[];
  attach:(row:Stream,node:string,item:Finding)=>Promise<void>;
  openTree:(row:Stream,node:string)=>void;
};

function places(tree:Stream){
  return outline(tree.plan).filter(n=>n.text.trim()).map(n=>({
    id:n.id,label:(n.id==='purpose'?'Goal':n.key)+' · '+n.text
  }));
}

export function AttachFinding({item,plans,attach,openTree}:TreeTarget & {item:Finding}){
  const [choosing,start]=useState(false);
  const [id,pick]=useState('');
  const [node,select]=useState('');
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const [message,say]=useState('');
  const targets=plans.filter(t=>!t.plan.deletedOn&&!t.plan.removedTree&&places(t).length);
  const linked=(tree:Stream,key:string)=>tree.plan.evidenceLinks?.[key]?.includes(item.key);
  const row=targets.find(t=>t.id===id);
  const location=row&&places(row).find(n=>n.id===node);
  const choose=(next:string)=>{pick(next);select('');fail('');say('');};
  return <div className="mw-attach" role="group" aria-label={'Lever Tree links for '+item.name}>
    {targets.map(tree=>{
      const links=places(tree).filter(n=>linked(tree,n.id));
      return links.length>0&&<div key={tree.id} className="mw-linked-proof">
        <b>{tree.title}</b>
        {links.map(n=><button type="button" key={n.id} disabled={busy} onClick={()=>openTree(tree,n.id)}>
          Open linked tree · {n.label}
        </button>)}
      </div>;
    })}
    {choosing?<div className="mw-link-picker">
      {targets.length?<><label>Lever Tree<select aria-label="Lever Tree" value={id} disabled={busy} onChange={e=>choose(e.target.value)}>
        <option value="">Choose a tree</option>
        {targets.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}
      </select></label>
      {row&&<label>Goal, condition or step<select aria-label="Goal, condition or step" value={node} disabled={busy} onChange={e=>{fail('');select(e.target.value);}}>
        <option value="">Choose where this belongs</option>
        {places(row).map(n=><option key={n.id} value={n.id} disabled={linked(row,n.id)}>{n.label}{linked(row,n.id)?' (linked)':''}</option>)}
      </select></label>}
      {location&&<p>{location.label}</p>}
      <small>Private until you choose it for a client review.</small>
      <button type="button" className="mw-main" disabled={!row||!location||busy||!!linked(row,node)} onClick={async()=>{
        if(!row||!location||busy)return;
        wait(true);fail('');
        try{
          await attach(row,node,item);
          say('Linked to '+row.title+' · '+location.label);start(false);
        }catch(e){fail(e instanceof Error?e.message:'Could not save the link. Try again.');}
        finally{wait(false);}
      }}>{busy?'Saving…':'Attach evidence'}</button></>:<p>Save a goal in Lever Trees first. This finding stays in Evidence.</p>}
      <button type="button" disabled={busy} onClick={()=>start(false)}>Cancel</button>
      {error&&<p role="alert">{error}</p>}
    </div>:<button type="button" onClick={()=>{choose(targets.length===1?targets[0].id:'');start(true);}}>Attach to Lever Tree</button>}
    {message&&<small role="status">{message}</small>}
  </div>;
}
