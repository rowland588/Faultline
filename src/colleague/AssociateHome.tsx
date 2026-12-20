import {Icon} from '../ui/Icon';
import {belongsTo} from './work/CustomerFiles';
import {DayPanel} from './work/DayPanel';
import type {Destination} from './work/briefing';
import {useEffect, useRef, useState} from 'react';
import {onDataChange} from '../db';
import {activeClientNow, onActiveClient} from '../lib/activeClient';
import {greetName} from '../lib/greetName';
import {nav} from '../state/useRoute';
import {openingBrief} from './picture';
import type {BriefItem} from '../lib/today';
import {dashboardsInHand} from '../capabilities/data';
import {dashboardWorkHref} from './dashboardNavigation';
import './associateHome.css';
import type {DesignDoor} from './work/homeDesign';
import {MyWork} from './work/MyWork';

type Brief = {client:string; items:BriefItem[]; dashboard?:{title:string; href:string}};

async function readDay():Promise<Brief>{
  const scope=await activeClientNow();
  const client=scope.client;
  if(!client) return {client:'',items:[]};
  const [items, shelf]=await Promise.all([openingBrief(Date.now(),client).catch(()=>[]),dashboardsInHand().catch(()=>({items:[]}))]);
  const latest=shelf.items.find(({artifact})=>belongsTo(client,artifact.client,artifact.recipe?.client));
  const dashboard=latest && {title:latest.artifact.title,href:dashboardWorkHref(latest.artifact)};
  return {client,items,dashboard};
}

export function AssociateHome({designRef,workspaceRequest,email,preferred,owner,onAsk,onWalk,onFile}:{designRef?:React.Ref<DesignDoor>;workspaceRequest?:{current:boolean};onFile:()=>void;onWalk:()=>void;onAsk:(text:string)=>void;owner:string;email?:string;preferred:string}){
  const [now,setNow]=useState(()=>new Date());
  const [day,setDay]=useState<Brief>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [opened,show]=useState(false);
  const launch=useRef<(target:Destination)=>void>(null);
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    let version=0;
    const load=()=>{
      const request=++version;
      setFailed(false);
      void readDay().then(next=>{if(version===request)setDay(next);}).catch(()=>{
        if(version===request){setFailed(true);setDay(undefined);}
      });
    };
    const ask=(e:Event)=>{
      if(!ref.current||document.querySelector('dialog[open]'))return;
      e.preventDefault();load();show(true);ref.current.showModal();ref.current.scrollTop=0;
    };
    window.addEventListener('luna-open-day',ask);
    const change=()=>{show(false);ref.current?.close();setDay(undefined);load();};
    const tick=()=>{setNow(new Date());load();};
    const timer=window.setInterval(tick,60000);
    const off=onActiveClient(change);
    const unlisten=onDataChange(load);
    window.addEventListener('focus',tick);
    load();
    return ()=>{window.removeEventListener('luna-open-day',ask);version++;off();unlisten();clearInterval(timer);window.removeEventListener('focus',tick);};
  },[retry]);
  const dashboard=day?.dashboard;
  const name=greetName(email,preferred).split(' ')[0];
  const hour=now.getHours();
  const intro=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
  const date=now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
  const go=(href:string)=>{ref.current?.close();nav(href);};
  return <div className="associate-home" data-associate-home>
    <div className="associate-id">Luna · Manufacturing associate</div>
    <h1>{intro}{name?', '+name:''}</h1>
    <div className="associate-date">{date}{day?.client && <> · <strong>{day.client}</strong></>}</div>
    <div className="luna-start">
      <button type="button" onClick={onWalk} data-partner-start><Icon name="wave" size={21}/>Walk with Luna</button>
      <button type="button" onClick={onFile}><Icon name="document" size={19}/>Add a file</button>
    </div>
    {day && <MyWork designRef={designRef} workspaceRequest={workspaceRequest} onWalk={onWalk} onFile={onFile} launch={launch} onAsk={onAsk} key={JSON.stringify([owner,day?.client])} owner={owner} client={day.client}/>}
    <button type="button" className="associate-open" onClick={()=>{show(true);ref.current?.showModal();if(ref.current)ref.current.scrollTop=0;}} aria-haspopup="dialog">
      <span><b>My daily briefing</b><small>{failed || (day?.client && !day.items.length)?'Review unavailable':!day?'Checking today’s work…':day.client?(day.items[0]?.key==='clear'?'Plans, priorities and recent work':day.items.map(i=>i.word).join(' · ')):'Plan my day with Luna'}</small></span>
      <span aria-hidden="true">→</span>
    </button>
    <dialog ref={ref} aria-label="My daily briefing" className="associate-sheet" onClose={()=>show(false)} onKeyDown={e=>e.stopPropagation()}>
      <div className="day-return"><div className="associate-id">For you · {date}</div>
        <button type="button" className="associate-close" onClick={()=>ref.current?.close()}>Back to Luna</button>
      </div>
      <h2>{day?.client || 'My daily briefing'}</h2>
      {opened&&day?.client&&<DayPanel key={JSON.stringify([owner,day.client])} client={day.client} owner={owner} operations={day.items} go={go}
        open={target=>{ref.current?.close();launch.current?.(target);}}/>}
      {failed || (day?.client && !day.items.length)?<button type="button" onClick={()=>setRetry(n=>n+1)}>Retry briefing</button>:!day?<p>Checking saved work…</p>:!day.client?
        <><p>Choose a customer at the top of Luna to see their priorities. You can also start a walk or ask me to prepare a study without a customer.</p>
        <p>Try “Help me plan a study to separate batch variation from divider variation.”</p></>:
        <>
          <h3 className="day-ops">Operational actions and problems</h3>
          {day.items.map(item=><button key={item.key} type="button" onClick={()=>go(item.to)}>
            <b>{item.key==='clear'?'Review actions':item.word}</b>
            {item.key==='clear'?'No overdue or upcoming actions or newly raised problems found in this review.':item.says}
          </button>)}
          {dashboard && <button type="button" onClick={()=>go(dashboard.href)}><b>Latest dashboard</b>{dashboard.title}</button>}
        </>}
    </dialog>
  </div>;
}
