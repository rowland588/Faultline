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

// Earlier Lever Trees share a record with an active workstream. Move only the
// tree fields into a reversible snapshot, leaving the schedule and actions live.
export function changeTree(plan:Plan,remove:boolean):Plan{
  const standalone=plan.kind==='tree';
  const archived=standalone?plan.deletedOn:plan.removedTree;
  const hasTree=!!(plan.outcome||plan.conditions?.length||plan.steps?.length);
  if(plan.collection||!!archived===remove||(!standalone&&(plan.deletedOn||hasTree!==remove)))
    throw Error('Reopen Lever Trees to check this plan.');
  const message=remove?'Moved to deleted Lever Trees':'Lever Tree restored';
  if(standalone)return record({...plan,deletedOn:remove?new Date().toISOString():undefined},message);
  if(remove){
    const {outcome,conditions,steps,layout,grades,situation,dependencies,readings,target,obstacles,predecessor,awards,evidenceLinks,...work}=plan;
    const files={...evidenceLinks};
    delete files.work;
    return record({...work,steps:[],evidenceLinks:evidenceLinks?.work?{work:evidenceLinks.work}:undefined,
      removedTree:{at:new Date().toISOString(),outcome,conditions,steps,layout,grades,situation,dependencies,readings,target,obstacles,predecessor,awards,evidenceLinks:files}},message);
  }
  const {removedTree,...work}=plan;
  if(!removedTree)throw Error('No saved tree to restore.');
  const {at, ...fields}=removedTree;
  if(!at)throw Error('Check the saved tree before restoring.');
  const files={...fields.evidenceLinks,...work.evidenceLinks};
  return record({...work,...fields,steps:fields.steps||[],evidenceLinks:Object.keys(files).length?files:undefined},message);
}

export async function moveTree(owner:string,client:string,row:Stream,remove:boolean){
  const saved=await saveWork(owner,client,row.title,changeTree(row.plan,remove),row);
  const moved=saved.plan.kind==='tree'?saved.plan.deletedOn:saved.plan.removedTree;
  if(saved.id!==row.id||saved.revision!==row.revision+1||!!moved!==remove)
    throw Error('Change not confirmed. Reopen Lever Trees to check.');
  return saved;
}
