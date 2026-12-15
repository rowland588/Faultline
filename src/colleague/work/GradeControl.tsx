import {createPortal} from 'react-dom';
import {useRef,useState,useEffect} from 'react';
import {todayISO} from '../../lib/weeks';
import {gradeFor,gradeLabel,stages,type Grade} from './grade';
import type {Plan} from './tracker';

export function GradeControl({plan,node,label,patch}:{plan:Plan;node:string;label:string;patch:(p:Partial<Plan>)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  useEffect(()=>{if(open)dialog.current?.showModal();},[open]);
  const [percent,setPercent]=useState('');
  const [stage,setStage]=useState<Grade['stage']>();
  const subject=plan.conditions?.find(c=>c.id===node)?.text??plan.steps?.find(a=>a.id===node)?.what;
  const current=gradeFor(plan,node);
  const caption=gradeLabel(current);
  if(!subject?.trim())return null;
  const update=()=>{
    const grades={...plan.grades};
    if(stage||percent!=='')grades[node]={subject:subject.trim(),day:todayISO(),stage,percent:percent===''?undefined:Number(percent)};
    else delete grades[node];
    patch({grades});
    dialog.current?.close();
  };
  return <>
    <button type="button" className="mw-grade" aria-label={'Status '+label+(caption?' · '+caption:'')} onClick={()=>{
      setPercent(current?.percent?.toString()??'');setStage(current?.stage);setOpen(true);
    }}>{caption||'Status'}</button>
    {open&&createPortal(<dialog onClose={()=>setOpen(false)} ref={dialog} aria-label="Grade progress" className="mw mp-modal" onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault();}}>
      <h3>{subject}</h3>
      <p>How much of the work is complete? How established is it on the floor?</p>
      <label>Completion (%)<input type="number" min="0" max="100" step="1" value={percent} onChange={e=>setPercent(e.target.value)}/></label>
      <label>Practice<select value={stage||''} onChange={e=>setStage(stages.find(s=>s===e.target.value))}>
        <option value="">Unassessed</option>{stages.map(s=><option key={s}>{s}</option>)}
      </select></label>
      {current&&<p>Last graded {current.day}</p>}
      <div className="mw-tools"><button type="button" onClick={()=>dialog.current?.close()}>Cancel</button>
        <button type="button" onClick={()=>{setStage(undefined);setPercent('');}}>Clear</button>
        <button className="mw-main" type="button" onClick={()=>{if(dialog.current?.querySelector('input')?.reportValidity())update();}}>Apply grade</button></div>
    </dialog>,document.body)}
  </>;
}
