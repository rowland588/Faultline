import type {WorkspaceSession} from './WorkspaceLuna';
import type {Focus} from './workspaceReview';
import {useEffect,useRef,useState} from 'react';
import {invokeColleague} from '../colleagueAsk';
import {todayISO} from '../../lib/weeks';
import {activeClientNow} from '../../lib/activeClient';
import {capabilities,designPrompt,inputs,layout,proposal,result,sections,standard,tools,type Layout,type Section,type Tool} from './workspaceReview';

export function Calculator({tool}:{tool:Exclude<Tool,'none'>}){
  const [a,first]=useState(''),[b,second]=useState('');
  return <div className="wa-calc"><b>{tools[tool]}</b>
    <small>Use the same period and product. Trial inputs stay here.</small>
    <div>{inputs[tool].map((name,i)=><label key={name}>{name}<input type="number" min="0" step="any" value={i?b:a} onChange={e=>(i?second:first)(e.target.value)}/></label>)}</div>
    <output>{result(tool,a,b)}</output>
  </div>;
}

export function setting(owner:string,customer:string){return 'luna.layout.v1.'+JSON.stringify([owner,customer]);}
export function readLayout(key:string){
  try{return layout(JSON.parse(localStorage.getItem(key)||'null'),Object.keys(capabilities))||standard;}
  catch{return standard;}
}

export function WorkspaceStudio({session,buckets,current,apply,areas,area,client,create,initial}:{
  session:WorkspaceSession;buckets:Record<Section,Focus[]>;current:Layout;apply:(l:Layout)=>void;areas:readonly (readonly string[])[];area:string;client:string;
  create:(prompt:string)=>void;initial:string;
}){
  const [view,preview]=useState(session.view||current);
  const [question,ask]=useState(session.request??initial);
  const [brief,edit]=useState(session.proposal||'');
  useEffect(()=>{session.request=question;session.proposal=brief;session.view=view;},[session,question,brief,view]);
  const [busy,setBusy]=useState(false);
  const [message,tell]=useState('');
  const request=useRef<AbortController>();
  useEffect(()=>()=>request.current?.abort(),[]);
  const valid=layout(view,areas.map(a=>a[0]));
  const propose=async()=>{
    if(!question.trim()||busy)return;
    const controller=new AbortController();request.current=controller;
    setBusy(true);tell('');edit('');
    try{
      if((await activeClientNow()).client!==client||controller.signal.aborted)return;
      const response=await invokeColleague({task:'colleague',today:todayISO(),turns:[{role:'person',text:designPrompt(question,view,area),at:new Date().toISOString()}]},undefined,controller.signal);
      if(controller.signal.aborted||(await activeClientNow()).client!==client)return;
      if(!response.ok||response.calls?.length)throw Error();
      const next=proposal(response.reply);
      edit(next.proposal);
      if(next.view)preview(next.view);
      tell(next.view?'Preview ready. Check the layout below.':'Review the suggested change below.');
    }catch{if(!controller.signal.aborted)tell('No usable proposal returned. Edit your layout or write a brief here.');}
    finally{setBusy(false);}
  };
  const download=()=>{
    const body=['Luna product proposal · awaiting review',todayISO(),brief,
      'Proposed local layout',JSON.stringify(view),
      'Acceptance checks','Exercise the affected workflow at 390 px and desktop width. Check keyboard, draft recovery and client isolation. Compare screen and print. Test the change on an isolated branch. Review and approve before deployment.'].join('\n\n');
    const url=URL.createObjectURL(new Blob([body],{type:'text/plain'}));
    const a=document.createElement('a');a.download='luna-proposal.txt';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  };
  return <section className="wa-studio">
    <h3>Design with Luna</h3>
    <p>Describe your ideal workspace or ask for a review of a feature. Only the request, feature list and layout go to Luna.</p>
    <textarea aria-label="Design request" placeholder="Review the Lever Tree controls. Put evidence gaps first and add a yield calculator." rows={3} maxLength={2400} value={question} readOnly={busy} onChange={e=>ask(e.target.value)}/>
    {busy?<button onClick={()=>request.current?.abort()}>Stop</button>:<button disabled={!question.trim()} onClick={()=>void propose()}>Propose a design</button>}
    <p role="status">{message}</p>
    <fieldset disabled={busy}><legend>Preview workspace</legend>
    <div className="wa-layout-preview" aria-label="Layout preview">
      <small>Preview · {areas.find(a=>a[0]===view.first)?.[1]} first</small>
      {view.cards.map(k=><div key={k}><b>{buckets[k].length}</b>{sections[k]}</div>)}
    </div>
    <label>First in navigation<select value={view.first} onChange={e=>preview({...view,first:e.target.value})}>{areas.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <p>Briefing order</p>
    {[...view.cards,...(Object.keys(sections) as Section[]).filter(k=>!view.cards.includes(k))].map((k,i)=><div key={k} className="wa-option">
      <label><input type="checkbox" checked={view.cards.includes(k)} onChange={e=>preview({...view,cards:e.target.checked?[...view.cards,k]:view.cards.filter(x=>x!==k)})}/>{sections[k]}</label>
      {i>0&&view.cards.includes(k)&&<button aria-label={'Move '+sections[k]+' up'} onClick={()=>{const cards=[...view.cards];cards.splice(i,1);cards.splice(i-1,0,k);preview({...view,cards});}}>↑</button>}
    </div>)}
    <label>Quick tool<select value={view.tool} onChange={e=>preview({...view,tool:e.target.value as Tool})}>{Object.entries(tools).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    {view.tool!=='none'&&<Calculator key={view.tool} tool={view.tool}/>}
    <small>Only on this device for this client. All areas remain accessible.</small>
    <button className="mw-main" disabled={!valid} onClick={()=>valid&&apply(valid)}>Apply layout</button>
    <button onClick={()=>preview(standard)}>Preview default</button>
    </fieldset>
    <details open={!!brief}><summary>Propose a product change</summary>
      <textarea aria-label="Product change for review" rows={6} maxLength={3200} value={brief} onChange={e=>edit(e.target.value)}/>
      <p>Remove confidential details before sharing. This downloads an editable request for development and testing. Nothing is sent or deployed.</p>
      <button disabled={!brief.trim()} onClick={download}>Download proposal</button>
    </details>
    <details><summary>Build a custom tool or dashboard</summary>
      <p>Use the design request above as a draft in client chat. Check the text before sending.</p>
      <button onClick={()=>create('Create an interactive HTML tool for '+question)}>Draft HTML tool</button>
      <button onClick={()=>create('Build a dashboard from my available data for '+question)}>Draft dashboard</button>
    </details>
  </section>;
}
