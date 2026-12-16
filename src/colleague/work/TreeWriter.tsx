import {useEffect,useRef,useState} from 'react';
import {listWorkspaces} from '../../db';
import {listDepartments} from '../../db/departments';
import {productionLines} from '../../lib/lines';
import {customerKey} from '../../lib/customers';
import {activeClientNow} from '../../lib/activeClient';
import {todayISO} from '../../lib/weeks';
import {invokeColleague} from '../colleagueAsk';
import {Ear,joinWords,recognitionOf,troubleSaid} from '../../tools/talk/hearing';
import {distinct,meetingRequest,meetingTree,readDraft,sampleAreas,writePrompt,type TreeDraft} from './treeDraft';

const example='Design a complete daily meeting system for all departments.';
export function TreeWriter({client,request,apply}:{client:string;request:string;apply:(draft:TreeDraft)=>void}){
  const [question,ask]=useState(request);
  const [names,edit]=useState('');
  const [known,roster]=useState<string[]>();
  const [result,preview]=useState<TreeDraft>();
  const [origin,source]=useState('');
  const [message,tell]=useState('');
  const [revision,revise]=useState('');
  const [busy,wait]=useState(false);
  const [listening,listen]=useState(false);
  const controller=useRef<AbortController>();
  const ear=useRef<Ear>();
  const meeting=meetingRequest(question);
  const areas=distinct(names.split(/[,;\n]+/));
  useEffect(()=>{
    let live=true;
    void Promise.all([listDepartments(),listWorkspaces()]).then(async([departments,lines])=>{
      const same=(name?:string)=>!!client&&!!name&&customerKey(name)===customerKey(client);
      const label=(area?:string,site?:string)=>area?.trim()?[site?.trim(),area.trim()].filter(Boolean).join(' / '):'';
      const items=distinct([...departments.filter(d=>same(d.facts.client)).map(d=>label(d.facts.area,d.facts.site)),
        ...productionLines(lines).filter(w=>same(w.clientName)&&!w.archived&&!('deletedAt' in w&&w.deletedAt)).map(w=>label(w.areaName,w.siteName))]);
      if((await activeClientNow()).client!==client||!live)return;
      roster(items);edit(items.join('\n'));
      if(meetingRequest(request)){
        const use=items.length?items:sampleAreas;
        edit(use.join('\n'));preview(meetingTree(use));
        source(items.length?'Suggested meeting rhythm · using saved areas':'Example departments · replace with the site roster');
      }
    }).catch(()=>{if(live){roster([]);tell('I couldn’t check the saved areas. Enter the departments or start with examples.');}});
    return ()=>{live=false;controller.current?.abort();ear.current?.abort();ear.current=undefined;};
  },[client,request]);
  const clear=()=>{preview(undefined);tell('');revise('');};
  const start=(use:string[])=>{
    if(!use.length){tell('Which departments should take part? Add names or start with the example list.');return;}
    const goal=meeting?question:example;
    ask(goal);edit(use.join('\n'));preview(meetingTree(use));revise('');tell('');
    source('Suggested meeting rhythm · check the departments and timings');
  };
  const write=async()=>{
    if(!question.trim()||busy||listening)return;
    if(meeting&&!areas.length){tell('Which departments should take part? Add names or choose the suggested list.');return;}
    const c=new AbortController();controller.current=c;wait(true);tell('');
    try{
      if((await activeClientNow()).client!==client||c.signal.aborted)return;
      const required=meeting?areas:[];
      const text=writePrompt(question,required,result,revision);
      if(text.length>11000){tell('This request is too long. Shorten the brief or work on a branch in the editor.');return;}
      const reply=await invokeColleague({task:'colleague',today:todayISO(),turns:[{role:'person',text,at:new Date().toISOString()}]},undefined,c.signal);
      if(c.signal.aborted||(await activeClientNow()).client!==client)return;
      if(!reply.ok||reply.calls?.length)throw Error();
      const draft=readDraft(reply.reply,required);
      preview(draft);source('AI proposal · review before using');revise('');
    }catch{
      if(!c.signal.aborted)tell('No complete AI draft returned. '+(result?'Your previous proposal is intact.':meeting?'Try the meeting design below.':'Adjust your request and try again.'));
    }finally{wait(false);}
  };
  const talk=async()=>{
    if(ear.current){
      const e=ear.current;const heard=await e.stop();
      if(ear.current!==e)return;
      ear.current=undefined;listen(false);
      if(!heard.words.trim()||heard.trouble){tell(heard.trouble?troubleSaid(heard.trouble):'Nothing heard.');return;}
      if(result)revise(heard.words);else ask(heard.words);
      return;
    }
    const rec=recognitionOf(window);
    if(!rec){tell('Use the keyboard microphone or type the request.');return;}
    window.speechSynthesis?.cancel();tell('');
    const e:Ear=new Ear(rec,{onWords:h=>{if(ear.current===e)(result?revise:ask)(joinWords(h.final,h.interim));},
      onTrouble:t=>{if(ear.current===e){ear.current=undefined;listen(false);tell(troubleSaid(t));}}});
    ear.current=e;listen(true);e.start();
  };
  return <section className="wa-writer">
    <div><small>PRIVATE DRAFT</small><h3>Write a Lever Tree with Luna</h3>
    <label>What does the business need?<textarea rows={3} value={question} placeholder="Design a daily meeting system for all departments" readOnly={busy||listening} onChange={e=>{ask(e.target.value);clear();}} maxLength={1800}/></label>
    <button disabled={busy} onClick={()=>void talk()}>{listening?'Stop dictation':result?'Dictate a revision':'Speak request'}</button>
    <button disabled={!known||busy||listening} onClick={()=>start(areas.length?areas:sampleAreas)}>Use meeting design</button>
    {meeting&&<>
      <label>Departments · one per line<textarea rows={5} value={names} readOnly={busy||listening||!known} onChange={e=>{edit(e.target.value);clear();}}/></label>
      <small>{!known?'Checking this client…':known.length?known.length+' saved areas found. Confirm coverage.':'No saved areas found. Check the example names or enter your own.'}</small>
      {known&&known.length>0&&known.some(n=>!areas.includes(n))&&<button disabled={busy||listening} onClick={()=>{edit(distinct([...areas,...known]).join('\n'));clear();}}>Include all saved areas</button>}
      {known&&!known.length&&!areas.length&&<button disabled={busy||listening} onClick={()=>start(sampleAreas)}>Start with example departments</button>}
    </>}
    {result&&<label>What should change?<textarea value={revision} rows={2} maxLength={1200} readOnly={busy||listening} onChange={e=>revise(e.target.value)} placeholder="Make the handover work across three shifts"/></label>}
    <p>AI uses the request, listed departments for meetings and the proposed tree. Nothing is filed until you save.</p>
    {busy?<button onClick={()=>controller.current?.abort()}>Stop writing</button>:<button className="mw-main" disabled={listening||!question.trim()||!known} onClick={()=>void write()}>{result?'Revise with AI':'Write with AI'}</button>}
    {message&&<p role="status">{message}</p>}</div>
    {result?<article><small>{origin}</small><h3>{result.title}</h3><p>{result.purpose}</p>
      {meeting&&<p>{areas.length} departments listed · check against the site roster</p>}
      <button className="mw-main" disabled={busy||listening} onClick={()=>apply(result)}>Open editable tree</button>
      {result.branches.map((b,i)=><section key={i}><b>{i+1} · {b.condition}</b><ul>{b.steps.map((step,j)=><li key={j}>{step}</li>)}</ul></section>)}
    </article>:<article><h3>One request, a complete draft</h3><p>Describe the outcome in your own words. Luna will propose the purpose, conditions and practical steps together. Or use the meeting design to start with a shift-to-site review rhythm.</p></article>}
  </section>;
}
