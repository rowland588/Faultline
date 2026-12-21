import {isBranchAnswer} from './impactReview';
import {commercialChecks,figures} from './commercial';
import {useDeviceReader} from '../deviceReader';
import {inspectBranch,type BranchFacts} from './branchContext';
import {MemoryPanel,type Notebook} from './MemoryPanel';
import {quickAnswer,recall} from './continuity';
import {dayPrompt} from './briefing';
import {workPrompt,workProposal} from './workAdvice';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Ear,recognitionOf,joinWords,troubleSaid} from '../../tools/talk/hearing';
import {todayISO} from '../../lib/weeks';
import {invokeColleague} from '../colleagueAsk';
import {outline,prompt,proposalFor} from './treeAdvice';
import type {Plan} from './tracker';

type Suggestion=Omit<ReturnType<typeof proposalFor>,'next'>&{next:Plan;base:Plan;title:string;entry?:string;workTitle?:string;progress?:string};
export type TalkDraft={input:string;connection?:import('./treeJoin').PendingConnection;treePair?:import('./treePair').TreePair;pendingBoard?:import('./workspaceDraft').BoardQuestion;top?:number;follow?:boolean};
const workspaceChanged='Saved work changed or is unavailable. Refresh before continuing.';
export function TreeTalk({refreshWorkspace,opening,remember,design,modelHistory,compose,card,saving,draft,branches,scope,quickReview,checkSnapshot,daily,book,brief,work,plan,title,selected,apply,privateWork,undo,history,setHistory}:{
  refreshWorkspace?:()=>void;
  opening?:import('./homeDesign').DesignRequest;
  design?:(question:string)=>string|undefined;modelHistory?:string[];compose?:(words:string,signal:AbortSignal,preview:(message:string)=>void)=>Promise<string|undefined>;
  card?:(send:(text:string)=>void,disabled:boolean)=>React.ReactNode;
  saving?:boolean;
  remember?:()=>void;draft?:TalkDraft;branches?:BranchFacts;scope?:string;
  quickReview?:(command:string,raw?:string)=>string|undefined;checkSnapshot?:(signal?:AbortSignal,question?:string)=>Promise<boolean>;daily?:ReturnType<typeof recall>;book?:Notebook;brief?:string;work?:{entry:string;apply:(next:Plan,name:string,progress:string)=>void};
  plan:Plan;title:string;selected:string;apply?:(next:Plan,id:string)=>void;
  privateWork?:(id:string,text:string)=>Promise<void>;undo?:()=>void;history:string[];setHistory:React.Dispatch<React.SetStateAction<string[]>>;
}){
  const [input,write]=useState(draft?.input||'');
  const setInput=(value:string)=>{if(draft){draft.input=value;remember?.();}write(value);};
  const latest=useRef(plan);latest.current=plan;
  const [pending,setPending]=useState<Suggestion>();
  const [busy,setBusy]=useState(false);
  const [listening,setListening]=useState(false);
  // During an interruption keep the original draft until Stop & send succeeds.
  const [preview,setPreview]=useState<string>();
  const [partial,stream]=useState('');
  const [asked,showAsked]=useState('');
  const lastQuestion=history.length>=2&&history[history.length-2].startsWith('You · ')?history[history.length-2].slice(6):'';
  const checkFor=busy?asked:lastQuestion;
  const calculation=scope&&brief&&checkFor?commercialChecks(checkFor,busy?history:history.slice(0,-2)):undefined;
  const muted=useRef(false);
  const target=useRef(selected);target.current=selected;
  const [info,setInfo]=useState('');
  // Speech defaults to a spoken reply. An explicit mute survives the next dictation.
  const [readChoice,setVoice]=useState<boolean>();
  const voice=readChoice??listening;
  const ear=useRef<Ear>();
  const request=useRef<AbortController>();
  const log=useRef<HTMLDivElement>(null);
  const current=work?undefined:outline(plan).find(n=>n.id===selected);

  const follow=useRef(draft?.follow??true);
  const lastReply=useRef<HTMLParagraphElement>(null);
  const position=useRef<number>();
  useEffect(()=>{
    if(!remember)return;
    const flush=()=>{
      if(position.current===undefined)return;
      clearTimeout(position.current);position.current=undefined;remember();
    };
    document.addEventListener('visibilitychange',flush);
    window.addEventListener('pagehide',flush);
    return ()=>{document.removeEventListener('visibilitychange',flush);window.removeEventListener('pagehide',flush);flush();};
  },[remember]);
  const seen=useRef(history.length);
  useLayoutEffect(()=>{
    const el=log.current;
    if(!el)return;
    // The branch card follows the conversation and can fill a phone screen.
    // Land on the new answer once. Keep the reader's position on reopening.
    if(!busy){
      const added=history.length>seen.current;
      seen.current=history.length;
      if(added&&lastReply.current&&isBranchAnswer(history[history.length-1])){
        el.scrollTop+=lastReply.current.getBoundingClientRect().top-el.getBoundingClientRect().top;
        follow.current=false;
        if(draft){draft.top=el.scrollTop;draft.follow=false;}
        return;
      }
    }
    el.scrollTop=follow.current?el.scrollHeight:(draft?.top||0);
  },[history,pending,partial,draft,busy]);
  useEffect(()=>()=>{request.current?.abort();ear.current?.abort();ear.current=undefined;},[scope]);
  useEffect(()=>{setListening(false);},[scope]);
  const {say,stop,issue}=useDeviceReader(scope);
  const stale=pending&&(pending.base!==plan||pending.title!==title||pending.entry!==work?.entry);
  const accept=async()=>{
    if(!pending||stale||busy||latest.current!==plan)return;
    if(pending.personal){
      setBusy(true);
      try{if(!privateWork)return;await privateWork(pending.personal.id,pending.personal.text);}
      catch(e){setInfo(e instanceof Error?e.message:'Could not create follow-up.');return;}
      finally{setBusy(false);}
     }else if(work)work.apply(pending.next,pending.workTitle??title,pending.progress??work.entry);
    else apply?.(pending.next,pending.focus);
    setHistory(h=>[...h,pending.personal?'Saved in My work.':work?'Draft updated. Choose Save workstream to keep it.':'Applied to draft. Save tree to keep it.']);
    setPending(undefined);setInfo('');
  };
  // A pending workspace check can finish after Stop, even if its transport
  // cannot be cancelled. Release the composer now and retire its result.
  const interrupt=()=>{
    const controller=request.current;
    if(!controller||saving)return;
    request.current=undefined;
    controller.abort();
    setBusy(false);stream('');
  };
  const send=async(value:string,read=voice,rewriteKey?:string)=>{
    const question=value.trim();
    if(!question||saving||busy||request.current||latest.current!==plan)return;
    follow.current=true;
    setInfo('');
    const command=question.toLowerCase().replace(/[.!?]+$/,'').replace(/^luna,? +/,'');
    if(pending&&!pending.personal&&!stale&&/^(apply changes|apply the changes|apply it)$/.test(command)){
      setInput('');await accept();return;
    }
    if(command==='undo'&&undo){setInput('');setPending(undefined);undo();setInfo('Last draft change undone.');return;}
    if(pending&&/^(discard|discard changes|cancel)$/.test(command)){setInput('');setPending(undefined);setInfo('Discarded.');return;}
    const decision=/^(?:record|remember) (?:a |an |the )?(decision|observation|question)[,: ]+(.+)/i.exec(question.replace(/^luna[, ]+/i,''));
    if(book&&decision&&decision[2].length<=700){
      const kind=decision[1].toLowerCase()==='decision'?'Decision':decision[1].toLowerCase()==='question'?'Question':'Observation';
      book.patch({pins:[{id:crypto.randomUUID(),at:Date.now(),node:current?.id||'',kind,text:decision[2]},...plan.pins||[]]});
      setPending(undefined);setInput('');
      const message=kind+' added to the draft. Save to keep it.';
      setHistory(h=>[...h,'You · '+question,'Luna · '+message]);if(read)say(message);return;
    }
    muted.current=false;
    const controller=new AbortController();request.current=controller;
    const isCurrent=()=>request.current===controller&&!controller.signal.aborted;
    showAsked(question);
    setBusy(true);setPending(undefined);
    try{
      if(checkSnapshot){
        let valid=false;
        try{valid=await checkSnapshot(controller.signal,question);}catch{ /* An unavailable snapshot also blocks this request. */ }
        if(!isCurrent())return;
        if(!valid){
          setInfo(scope?workspaceChanged:'The evidence changed or is unavailable. Reopen the briefing to check it.');return;
        }
      }
      const notes=(book||daily)?quickAnswer(command,daily??recall(plan,current?.id)):undefined;
      const immediate=quickReview?.(command,question)||await compose?.(question,controller.signal,message=>{
        if(isCurrent())stream(message);
      })||(branches&&inspectBranch(command,branches,notes))||notes;
      if(!isCurrent())return;
      if(immediate){
        setHistory(h=>[...h,'You · '+question,'Luna · '+immediate]);setInput('');
        if(read&&!muted.current)say(immediate);
        return;
      }
      const text=brief?design?.(question)??dayPrompt(brief,modelHistory??history,question):work?workPrompt(plan,title,work.entry,history,question):prompt(plan,title,selected,history,question,branches);
      if(text.length>220000){setInfo('This draft is too large to discuss in one request.');return;}
      const turns=(text.match(/[\s\S]{1,11000}/gu)||[]).map(part=>({role:'person' as const,text:part,at:new Date().toISOString()}));
      const result=await invokeColleague({task:'colleague',today:todayISO(),turns,spoken:read,...(brief&&scope?{workspace:'discussion' as const}:{})},brief?(part)=>{
        if(isCurrent()&&!/^[`{[]/.test(part.trim()))stream(part);
      }:undefined,controller.signal,45000,!(brief&&scope));
      if(!isCurrent())return;
      if(latest.current!==plan||target.current!==selected){setInfo('The draft changed while Luna was answering. Ask again.');return;}
      if(!result.ok||result.calls?.length){setInfo('Luna could not answer. Try again. No changes made.');return;}
      if(brief){
        const reply=result.reply.trim();
        if(!reply){setInfo('No answer received. Please retry.');return;}
        setHistory(h=>[...h,'You · '+question,'Luna · '+reply]);setInput('');
        if(read&&!muted.current)say(reply);
        return;
      }
      let answer;
      try{answer=work?workProposal(plan,title,work.entry,result.reply):proposalFor(plan,result.reply,rewriteKey);}
      catch{
        if(rewriteKey){setInfo('Luna could not rewrite just the selected text. No changes made.');return;}
        if(!result.reply.trim()||/^[`{[]/.test(result.reply.trim())){setInfo(work?'Check the action, owner or date and try again. No changes made.':'Please clarify which branch and change you mean. Nothing applied.');return;}
        answer=proposalFor(plan,JSON.stringify({reply:result.reply.slice(0,1200)}));
      }
      const response=[answer.reply,...answer.notes].join('\n');
      setHistory(h=>[...h,'You · '+question,'Luna · '+response]);
      setInput('');
      if(answer.notes.length)setPending({...answer,base:plan,title,entry:work?.entry});
      if(read&&!muted.current)say(response);
    }catch{if(isCurrent())setInfo('Could not reach Luna. Nothing changed.');}
    finally{if(request.current===controller){request.current=undefined;stream('');setBusy(false);}}
  };
  // Run the original Home Send once, after the workspace and its source
  // checks have mounted. A restored draft can never trigger a request.
  const editor=useRef<HTMLTextAreaElement>(null);
  const sendNow=useRef(send);
  sendNow.current=send;
  useEffect(()=>{
    if(!opening)return;
    const timer=window.setTimeout(()=>{
      if(editor.current?.value!==opening.text||!opening.accept())return;
      if(opening.spoken)setVoice(true);
      remember?.();
      editor.current.focus({preventScroll:true});
      void sendNow.current(opening.text,opening.spoken);
    },0);
    return ()=>window.clearTimeout(timer);
  },[opening,remember]);
  const talk=async()=>{
    if(ear.current){
      const e=ear.current;
      const heard=await e.stop();
      if(ear.current!==e)return;
      ear.current=undefined;setListening(false);
      if(heard.trouble||!heard.words.trim()){setInfo(heard.trouble?troubleSaid(heard.trouble):'Nothing heard. Try again or type.');return;}
      setVoice(voice);setInput(heard.words);await send(heard.words,voice);return;
    }
    interrupt();
    const Rec=recognitionOf(window);
    if(!Rec){setInfo('Use the microphone on your keyboard or type here.');return;}
    stop();setInfo('');setPreview(undefined);
    const replacing=!!input.trim();
    const e:Ear=new Ear(Rec,{
      onWords:h=>{
        if(ear.current!==e)return;
        const words=joinWords(h.final,h.interim);
        if(replacing)setPreview(words);
        else setInput(words);
      },
      onTrouble:t=>{
        if(ear.current!==e)return;
        ear.current=undefined;e.abort();setListening(false);
        setInfo(replacing&&t==='network'?'Speech lost connection. Your original question is still here. Edit or send it again.':troubleSaid(t));
      }
    });
    ear.current=e;setListening(true);e.start();
  };
  return <section className="vt-talk" aria-label={brief?'Discuss my day':work?'Discuss workstream':'Discuss tree'}>
    {!compose&&<><b>Discuss with Luna</b>
    <small>{brief?'Private discussion · '+title:work?'Private · '+(title||'New workstream'):current?'Selected '+current.key+' · '+current.text.replace(/^\d+(?:\.\d+)+\s+/,''):'Whole tree · Click a box to discuss it'}</small></>}
      {branches&&current?.text&&<button type="button" disabled={busy||listening||!!input.trim()} onClick={()=>void send('Rewrite only '+current.key+' in clear, concise manufacturing language. Propose one rename. Preserve meaning and factual values.',voice,current.key)}>Rewrite with AI</button>}
    <div className="vt-log" role="log" ref={log} onScroll={e=>{
      const el=e.currentTarget;
      follow.current=el.scrollTop+el.clientHeight>=el.scrollHeight-12;
      if(draft){draft.top=el.scrollTop;draft.follow=follow.current;}
      if(remember){
        clearTimeout(position.current);
        position.current=window.setTimeout(()=>{position.current=undefined;remember();},250);
      }
    }}>
      {!history.length&&compose&&<div className="wa-start"><b>What are we working on?</b>
        <span>Tell me what to create or change. You’ll see a draft before you save.</span></div>}
      {!history.length&&!compose&&<p>{brief&&selected?'Ask what changed or which explanation to test. Linked extracts and readings stay local unless you include them.':brief?'Ask what changed or which explanation to test. I’ll use this customer’s briefing and leave the records untouched.':work?'Describe your work or ask for a training pack. Luna sees this tracker, recent updates and the last material. Private notes stay out.':'What’s missing from this branch? Ask me to challenge it or propose changes. I use this tree, linked progress and our discussion. File contents stay private.'}</p>}
      {history.map((s,i)=><p key={i} ref={i===history.length-1?lastReply:undefined} className={compose&&s.startsWith('You · ')?'wa-mine':undefined}>{s}</p>)}
      {calculation&&figures(calculation)&&<section className="mw-checks" aria-label="Decision checks">
        <b>From your figures · {calculation.rate||calculation.ceiling||calculation.comparison?'requirements to verify':'check the basis'}</b>
        {[calculation.rate,calculation.ceiling,calculation.contribution,calculation.comparison,calculation.question].map(line=>line&&<div key={line}>{line}</div>)}
      </section>}
      {partial&&<p>Luna · {partial}</p>}
      {card?.(text=>void send(text),!!saving||busy||listening||!!input.trim())}
    </div>
    {book&&<MemoryPanel linked={branches?.[0]?.fileLinks} key={selected} book={book} node={current?.id||''} plan={plan} history={history}/>}
    {pending&&<div>{stale?<small>Draft changed. Ask again.</small>:<button type="button" className="mw-main" disabled={busy||listening} onClick={()=>void accept()}>{pending.personal?'Save private follow-up':'Apply changes'}</button>}
      <button type="button" disabled={busy||listening} onClick={()=>{setPending(undefined);setInfo('Discarded.');}}>Discard</button></div>}
    {issue&&<small role="alert">{issue}</small>}
    {info&&<small role="status">{info}</small>}
    {info===workspaceChanged&&refreshWorkspace&&<button type="button" disabled={busy||listening||saving}
      onClick={refreshWorkspace}>Refresh workspace</button>}
     {work&&undo&&!pending&&<button type="button" disabled={busy||listening} onClick={undo}>Undo Luna’s changes</button>}
    <textarea ref={editor} aria-label={scope?'Ask about this workspace':brief?'Ask about my day':work?'Ask about my work':'Ask about this tree'} rows={2} value={listening&&preview!==undefined?preview:input} readOnly={saving||busy||listening} placeholder={brief&&selected?'Ask about this branch…':compose?'Message Luna…':brief?'What should I focus on first?':work?'Talk through your work…':'Ask about a branch…'} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&!listening){e.preventDefault();void send(input);}}}/>
    <div>
      <button type="button" disabled={saving||(busy?!request.current:!listening&&!!input.trim())} onClick={()=>void talk()}>{busy?'Interrupt':listening?'Stop & send':'Talk'}</button>
      <button type="button" onClick={()=>{
        stop();
        if(!listening&&!busy&&!voice&&history.length)say(history[history.length-1]||'');
        muted.current=voice;
        setVoice(!voice);
      }}>{voice?'Mute':listening?'Speak reply':'Read aloud'}</button>
      {saving?<span role="status">Saving…</span>:busy?<button type="button" disabled={!request.current} onClick={interrupt}>Working… Stop</button>:<button type="button" className="mw-main" disabled={listening||!input.trim()} onClick={()=>void send(input)}>Send</button>}
    </div>
  </section>;
}
