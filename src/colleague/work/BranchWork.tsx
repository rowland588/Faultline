import {useState} from 'react';
import {dateText, type BranchChange} from './dependencies';
import type {Stream,Task} from './tracker';

export type BranchSave=(change:BranchChange)=>Promise<void>;

// The form never copies a business proposal into a task. Only Save action
// creates a private record. An existing task keeps its ID and schedule.
export function BranchWork({rows,node,save}:{rows:Stream[];node:string;save?:BranchSave}){
  const [edit,setEdit]=useState<{row?:Stream;task?:Task}>();
  const [problem,setProblem]=useState('');
  const [status,setStatus]=useState('');
  const [saving,setSaving]=useState(false);
  const start=(row?:Stream,task?:Task)=>{setProblem('');setStatus('');setEdit({row,task});};
  return <div className="bw">
    {rows.map(row=><div key={row.id} className="bw-stream">
      <b>{row.title}</b>
      {row.plan.actions.map(task=><div className="bw-line" key={task.id}>
        <div>{task.what}<small>{[task.who||'Unassigned',dateText(task.due),task.done?'Complete':row.plan.status==='Waiting'?'Waiting':'Open'].filter(Boolean).join(' · ')}</small></div>
        {save&&!edit&&<button type="button" aria-label={'Edit '+task.what} onClick={()=>start(row,task)}>Edit</button>}
      </div>)}
      {save&&!edit&&<button type="button" onClick={()=>start(row)}>+ Action in {row.title}</button>}
    </div>)}
    {!save?<p>Save the tree before adding work to this branch.</p>:
      !edit?<button type="button" className="mw-main" onClick={()=>start()}>+ New workstream here</button>:
      <form key={edit.task?.id||edit.row?.id||'new'} onSubmit={async e=>{
        e.preventDefault();
        if(saving)return;
        const fields=new FormData(e.currentTarget);
        const value=(k:string)=>String(fields.get(k)||'').trim();
        setSaving(true);setProblem('');
        try{
          await save({node,stream:edit.row?.id,revision:edit.row?.revision,task:edit.task?.id,
            title:edit.row?.title||value('title'),what:value('what'),who:value('who'),start:value('start'),due:value('due'),done:fields.has('done')});
          setEdit(undefined);setStatus('Saved on this branch and in My work.');
        }catch(error){setProblem(error instanceof Error?error.message:'Check the action and try again.');}
        finally{setSaving(false);}
      }}>
        {edit.row?<strong>{edit.row.title}</strong>:<label>Workstream name<input name="title" required maxLength={120} placeholder="Handover design"/></label>}
        <label>Action<input name="what" required maxLength={600} defaultValue={edit.task?.what} placeholder="Test the handover with both shifts"/></label>
        <label>Owner<input name="who" defaultValue={edit.task?.who} placeholder="Me or a name"/></label>
        <label>Start date<input type="date" name="start" defaultValue={edit.task?.start}/></label>
        <label>Due date<input type="date" name="due" defaultValue={edit.task?.due}/></label>
        {edit.task&&<label className="mw-check"><input type="checkbox" name="done" defaultChecked={edit.task.done}/>Complete</label>}
        <small>Private until selected for review. Nobody is notified.</small>
        {problem&&<p role="alert">{problem}</p>}
        <button type="submit" className="mw-main" disabled={saving}>Save action</button>
        <button type="button" disabled={saving} onClick={()=>setEdit(undefined)}>Cancel</button>
      </form>}
    {status&&<small role="status">{status}</small>}
  </div>;
}
