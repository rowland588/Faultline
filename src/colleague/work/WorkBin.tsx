import {useState} from 'react';
import {record,saveWork,type Stream,type Plan} from './tracker';

export function DeleteButton({label,detail,remove}:{label:string;detail:string;remove:()=>void}){
  const [confirm,setConfirm]=useState(false);
  if(!confirm)return <button type="button" onClick={()=>setConfirm(true)}>Delete {label}</button>;
  return <div role="group" aria-label={'Delete '+label+'?'} className="mw-tools">
    <p>{detail}</p>
    <button type="button" onClick={()=>setConfirm(false)}>Keep {label}</button>
    <button type="button" onClick={()=>{setConfirm(false);remove();}}>Confirm deletion</button>
  </div>;
}

// Preserve the saved task, including its ID, dates and business link. Draft edits can be cancelled.
export function deleteTask(plan:Plan,id:string){
  const task=plan.actions.find(a=>a.id===id);
  if(!task||plan.kind==='tree'||plan.collection||plan.deletedActions?.some(a=>a.id===id))
    throw Error('Reopen the tracker to check this action.');
  return record({...plan,actions:plan.actions.filter(a=>a!==task),deletedActions:[task,...plan.deletedActions||[]]},'Action moved to deleted actions');
}
export function DeletedActions({plan,restore}:{plan:Plan;restore:(p:Plan)=>void}){
  const items=plan.deletedActions;
  if(!items?.length)return null;
  return <details><summary>Deleted actions ({items.length})</summary>
    <p>Save the workstream to keep changes. Reopen a completed workstream before restoring an open action.</p>
    {items.map(a=><p key={a.id}>{a.what} · {a.who} {a.due}{' '}
      <button type="button" disabled={!a.done&&plan.status==='Complete'} onClick={()=>restore(record({...plan,
        deletedActions:items.filter(t=>t!==a),actions:[...plan.actions,a]},'Action restored'))}>Restore action</button></p>)}
  </details>;
}

export async function moveStream(owner:string,client:string,row:Stream,remove:boolean){
  if(row.plan.kind==='tree'||row.plan.collection||!!row.plan.deletedOn===remove)
    throw Error('Reopen My work to check this workstream.');
  const updated=record({...row.plan,deletedOn:remove?new Date().toISOString():undefined},remove?'Moved to deleted workstreams':'Workstream restored');
  const saved=await saveWork(owner,client,row.title,updated,row);
  if(saved.id!==row.id||saved.revision!==row.revision+1||!!saved.plan.deletedOn!==remove)
    throw Error('Change not confirmed. Reopen My work to check.');
  return saved;
}
