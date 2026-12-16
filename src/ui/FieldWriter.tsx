import {useCallback, useEffect, useId, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {readWording,writingPrompt} from './fieldWriting';
import {todayISO} from '../lib/weeks';
import './fieldWriter.css';

type Field = {
  label:string;
  value:string;
  apply:(words:string)=>void;
  limit?:number;
  disabled?:boolean;
  persists?:boolean;
};

export function FieldWriter(props:Field) {
  const [original,open]=useState<string>();
  const close=useCallback(()=>open(undefined),[]);
  const action=props.value.trim()?'Improve with Luna':'Write with Luna';
  return <>
    <button type="button" className="luna-pen" aria-haspopup="dialog"
      disabled={props.disabled}
      onClick={()=>open(props.value)}>{action}<span className="luna-field-name"> · {props.label}</span></button>
    {original!==undefined && createPortal(
      <Editor {...props} original={original} close={close}/>,document.body)}
  </>;
}

function Editor({original,value,label,apply,limit=2000,disabled,persists,close}:Field & {original:string;close:()=>void}) {
  const title=useId();
  const ref=useRef<HTMLDialogElement>(null);
  const active=useRef<AbortController>();
  const [brief,describe]=useState('');
  const [draft,edit]=useState<string>();
  const [busy,wait]=useState(false);
  const [problem,tell]=useState('');
  const stale=original!==value||disabled;
  const writing=!original.trim();
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    dialog.showModal();
    const leave=()=>{active.current?.abort();close();};
    window.addEventListener('hashchange',leave);
    return ()=>{window.removeEventListener('hashchange',leave);active.current?.abort();dialog.close();};
  },[close]);

  function stop(){
    active.current?.abort();
    active.current=undefined;
    wait(false);
  }
  async function suggest(){
    if(active.current||stale||(!brief.trim()&&writing))return;
    const instruction=brief.trim()||'Make this shorter and easier to understand.';
    const text=writingPrompt(label,original,instruction,limit);
    if(text.length>11000){tell('Choose a shorter passage first.');return;}
    const controller=new AbortController();
    active.current=controller;
    wait(true);tell('');
    try{
      const {invokeColleague}=await import('../colleague/colleagueAsk');
      if(controller.signal.aborted)return;
      const result=await invokeColleague({task:'colleague',today:todayISO(),
        turns:[{role:'person',text,at:new Date().toISOString()}]},undefined,controller.signal);
      if(controller.signal.aborted)return;
      if(!result.ok||result.calls?.length){
        tell('Luna could not draft this. Check your connection or try again. Your text is unchanged.');
        return;
      }
      edit(readWording(result.reply,original,limit,instruction));
    }catch(error){
      if(!controller.signal.aborted)tell(error instanceof Error?error.message:'Try again. Your text is unchanged.');
    }finally{
      if(active.current===controller){active.current=undefined;wait(false);}
    }
  }

  return <dialog ref={ref} className="luna-write" aria-labelledby={title}
    onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <h2 id={title}>{writing?'Write':'Improve'} with Luna</h2>
    <p>{label}</p>
    {!writing&&<details open><summary>Original</summary><div>{original}</div></details>}
    <label>{writing?'What should this say?':'How should it read? (optional)'}
      <textarea rows={3} maxLength={1200} value={brief} disabled={busy||stale}
        placeholder={writing?'Describe what you need and include any facts.':'Keep it short and clear.'}
        onChange={e=>describe(e.target.value)}/>
    </label>
    <small>Only this field and your instruction go to Luna for writing. Check the facts before using the draft.</small>
    {draft!==undefined&&<label>Suggested wording
      <textarea rows={5} maxLength={limit} value={draft} disabled={busy||stale} onChange={e=>edit(e.target.value)}/>
    </label>}
    {stale?<p role="alert">The field changed. Reopen it to work with the latest version.</p>:
      problem?<p role="alert">{problem}</p>:busy?<p role="status">Luna is writing…</p>:null}
    <footer>
      <button type="button" onClick={close}>Cancel</button>
      {busy?<button type="button" onClick={stop}>Stop</button>:
        <button type="button" disabled={stale||(writing&&!brief.trim())} onClick={()=>void suggest()}>
          {draft!==undefined?'Try again':writing?'Draft':'Improve'}</button>}
      {draft!==undefined&&<button type="button" disabled={busy||stale||!draft.trim()}
        onClick={()=>{if(!stale&&draft.trim()){apply(draft.trim());close();}}}>{persists?'Use and save':'Use wording'}</button>}
    </footer>
  </dialog>;
}
