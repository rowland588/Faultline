import {Maturity,Obstacles} from './TreeProgress';
import {openBlocks,awardOf} from './treeProgress';
import {BranchReview,type Discussion} from './BranchReview';
import {downloadPack} from './mapPack';
import {type CSSProperties,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {onActiveClient} from '../../lib/activeClient';
import {emptyPlan,loadCollections,loadWork,saveWork,type Stream} from './tracker';
import {showProof,type Proof} from './reviewFiles';
import {buildStrategy,connect,forRoom,pickId,sameLinkSource,resultPick,routeKey,strategyLayout,validateLink,type MapConfig,type MapPoint,type MapTree,type RouteLink,type Strategy} from './strategyMap';
import styles from './strategyMap.css?inline';

export type Destination={join?:RouteLink;maturity?:boolean;blocked?:boolean;id?:string;focus?:string;all?:boolean;present?:boolean;evidence?:boolean};
type Path={expanded?:boolean;id:string;via?:RouteLink;focus?:string}[];
type LinkRequest={above:boolean;node:string;other?:string;focus?:string};
type Editor={progress:React.ReactNode;detail:(n:MapPoint)=>React.ReactNode;remember:(node:string,tree:string)=>void;link:(r:LinkRequest)=>void;unlink:(e:RouteLink)=>void;master:()=>void;edit:()=>void};
const start=(id:string):Path=>[{id}];

function Overview({map,open,back}:{map:Strategy;open:(p:Path)=>void;back:()=>void}){
  const {cards,width,height,W,H,split}=strategyLayout(map);
  const monitor=useRef<HTMLDivElement>(null);
  const [size,resize]=useState({w:0,h:0});
  const [zoom,scale]=useState<number>();
  const [active,pick]=useState('');
  const selected=cards.get(active);
  const edges=map.links.filter(e=>!selected||e.parent===active||e.child===active);
  const related=new Set(edges.flatMap(e=>[e.parent,e.child]));
  const fit=Math.min(1.15,(size.w||width)/width,(size.h||height)/height);
  const ratio=zoom??Math.max(fit,.68);
  useEffect(()=>{
    const host=monitor.current;
    if(!host)return;
    const ob=new ResizeObserver(()=>resize({w:host.clientWidth,h:host.clientHeight}));
    ob.observe(host);
    return ()=>ob.disconnect();
  },[]);
  function point(id:string,node:string){
    return cards.get(id)?.tree.points.find(n=>n.id===node)?.text||'';
  }
  // The layout supplies geometry. The stylesheet controls presentation.
  const geometry={
    '--map-width':width+'px','--map-height':height+'px','--map-scale':ratio,
    '--map-split':(split??0)+'px','--card-width':W+'px','--card-height':H+'px',
  } as CSSProperties;
  const position=(x:number,y:number)=>({'--card-x':x+'px','--card-y':y+'px'} as CSSProperties);
  const via=(e:RouteLink)=>open([{id:e.parent,focus:e.branch},{id:e.child,via:e,focus:e.focus}]);
  return <div className="sm-overview">
    <div className="sm-head">
      <div><small>{map.trees.length} {map.trees.length===1?'tree':'trees'} · {map.links.length} {map.links.length===1?'connection':'connections'}</small><h1>All trees</h1></div>
      <div className="sm-tools" aria-label="Map scale">
        <button type="button" aria-label="Reduce map" onClick={()=>scale(Math.max(.15,ratio/1.25))}>−</button>
        <button type="button" onClick={()=>scale(fit)}>Fit all</button>
        <button type="button" aria-label="Enlarge map" onClick={()=>scale(Math.min(2,ratio*1.25))}>+</button>
        <button type="button" onClick={back}>Tree view</button>
      </div>
    </div>
    <div className="sm-network" ref={monitor} role="region" aria-label="Connected trees" tabIndex={0}>
      <div className="sm-frame" style={geometry}>
        <div className="sm-plane">
          {split!==undefined&&<strong className="sm-independent">Independent trees</strong>}
          <svg width={width} height={height} aria-hidden="true">
            {map.links.map((e,i)=>{
              const parent=cards.get(e.parent),child=cards.get(e.child);
              if(!parent||!child)return null;
              const x=parent.x+W/2,y=parent.y+H,X=child.x+W/2,Y=child.y;
              const hot=edges.includes(e);
              // Across multiple levels, travel in the outer margin instead of behind cards.
              const cross=Y-y>100;
              const gutter=x<width/2?14:width-14;
              const d=cross?'M'+x+' '+y+'v25 H'+gutter+' V'+(Y-25)+' H'+X+' V'+Y:
                'M'+x+' '+y+' C'+x+' '+(y+53)+' '+X+' '+(Y-53)+' '+X+' '+Y;
              const repeated=map.links.filter(l=>l.parent===e.parent&&l.child===e.child);
              const mid=cross?gutter:(x+X)/2+(repeated.indexOf(e)-(repeated.length-1)/2)*30;
              return <g key={routeKey(e)} opacity={hot?1:.2}>
                <path d={d} fill="none" stroke="#298077" strokeWidth="2.5"/>
                <path d={'M'+X+' '+Y+'l-6 -11h12z'} fill="#298077"/>
                <circle cx={mid} cy={(y+Y)/2} r="12" fill="#165b5c"/>
                <text x={mid} y={(y+Y)/2+4} textAnchor="middle" fill="white" fontSize="12">{i+1}</text>
              </g>;
            })}
          </svg>
          {[...cards.values()].map(({tree,x,y,section})=><button key={tree.id} type="button"
            style={position(x,y)} data-muted={!!selected&&tree.id!==active&&!related.has(tree.id)}
            className={'sm-card'+(tree.id===map.master?' sm-master':'')} aria-label={'Open tree · '+tree.title}
            onClick={()=>open(start(tree.id))}>
            <small>{tree.id===map.master?'Master tree':section}
              {tree.points.some(p=>p.blocked||p.lines?.length)&&<b className="tp-alert"> · Blocked</b>}</small>
            <b>{tree.title}</b>
            <span>{point(tree.id,'purpose')||'Goal pending'}</span>
          </button>)}
        </div>
      </div>
    </div>
    <aside className="sm-index-list">
      {map.trees.some(t=>t.points.some(p=>p.blocked||p.lines?.length))&&<details className="tp-level">
        <summary>Show blockers</summary>
        {map.trees.map(t=>t.points.filter(p=>p.blocked||p.lines?.length).map(p=>
          <button type="button" key={t.id+'/'+p.id} onClick={()=>open([{id:t.id,focus:p.id,expanded:true}])}>{t.title} · {p.text}</button>))}
      </details>}
      <label>Trace connections<select aria-label="Trace connections" value={active} onChange={e=>pick(e.target.value)}>
        <option value="">All trees</option>{map.trees.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}
      </select></label>
      {selected&&<button type="button" onClick={()=>open(start(active))}>Open {selected.tree.title}</button>}
      {!edges.length&&<p>No connections yet. {selected?.tree.title||'Each tree'} can stand alone.</p>}
      {edges.map(e=><button className="sm-edge" type="button" key={routeKey(e)} onClick={()=>via(e)}>
        <b>{map.links.indexOf(e)+1}</b>
        <span><strong>{cards.get(e.parent)?.tree.title}</strong>{point(e.parent,e.branch)}</span>
        <span aria-hidden="true">→</span>
        <span><strong>{cards.get(e.child)?.tree.title}</strong>{point(e.child,e.focus)}</span>
      </button>)}
    </aside>
  </div>;
}

function Canvas({map,path,navigate,edit,all}:{all?:boolean;map:Strategy;path:Path;navigate:(p:Path)=>void;edit?:Editor}){
  const [overview,showAll]=useState(!!all);
  const tree=(id:string)=>map.trees.find(t=>t.id===id);
  const here=path[path.length-1];
  const current=tree(here.id);
  const area=useRef<HTMLDivElement>(null);
  const [selected,pick]=useState('');
  const options=map.trees.map(t=><option key={t.id} value={t.id}>{t.title}</option>);
  useEffect(()=>{
    const host=area.current;
    if(!host)return;
    host.scrollTop=0;
    pick(here.expanded?here.focus||'':'');
    const pin=Array.from(host.querySelectorAll<HTMLElement>('[data-pin]')).find(el=>el.dataset.pin===here.focus);
    if(here.expanded)pin?.querySelector<HTMLButtonElement>('.sm-name')?.focus({preventScroll:true});
    pin?.scrollIntoView({block:'center'});
  },[here,overview]);
  if(overview)return <Overview map={map} open={p=>{navigate(p);showAll(false);}} back={()=>showAll(false)}/>;
  if(!current)return <p>Choose an available tree.</p>;
  const parents=map.links.filter(e=>e.child===current.id);
  const point=(id:string)=>current.points.find(n=>n.id===id);
  const chain=(edge:RouteLink)=>navigate([
    ...path.slice(0,-1),{...here,expanded:selected===edge.branch},
    {id:edge.child,via:edge,focus:edge.focus}
  ]);
  const up=(ix:number)=>{
    const back=path.slice(0,ix+1);
    const focus=path[ix+1]?.via?.branch;
    back[ix]={...back[ix],focus};
    if(focus)edit?.remember(focus,back[ix].id);
    navigate(back);
  };
  const parent=(edge:RouteLink)=>{
    if(path.length>1&&here.via&&routeKey(here.via)===routeKey(edge))return up(path.length-2);
    edit?.remember(edge.branch,edge.parent);
    navigate([{id:edge.parent,focus:edge.branch}]);
  };
  const branchLinks=(id:string)=>map.links.filter(e=>e.parent===current.id&&e.branch===id);
  const portals=(id:string)=>branchLinks(id).map(e=>{
    const destination=tree(e.child);
    const target=destination?.points.find(p=>p.id===e.focus);
    return <div key={routeKey(e)} className="sm-route">
      <button type="button" aria-label={'Explore '+destination?.title} onClick={()=>chain(e)}>
        <span>Explore {destination?.title} <b aria-hidden="true">›</b></span>
        <strong>{target?.text}</strong>
      </button>
      {edit&&selected===id&&<button type="button" onClick={()=>edit.unlink(e)}>Unlink</button>}
    </div>;
  });
  const node=(n:MapTree['points'][number])=>{
    const hasDetail=!!(n.lines?.length||n.work.length||n.proof.length||n.results?.length||edit);
    const expanded=selected===n.id;
    return <div data-pin={n.id} key={n.id} className={'sm-node'+(expanded||(!selected&&here.focus===n.id)?' sm-focus':'')}>
      <button className="sm-name" type="button" disabled={!hasDetail} aria-expanded={hasDetail?expanded:undefined}
        onClick={()=>{if(!expanded)edit?.remember(n.id,current.id);pick(expanded?'':n.id);}}>
        <span>{n.label}</span><strong>{n.text}</strong>
        {(n.blocked||!!n.lines?.length)&&<small className="tp-alert">Blocked</small>}
        {n.status&&<small>{n.status}</small>}
        {!!n.results?.length&&<small>{n.results.length} recorded {n.results.length===1?'reading':'readings'}</small>}
        {n.work.length+n.proof.length>0&&<small>{[n.work.length?n.work.length+' linked work':'',n.proof.length?n.proof.length+' evidence':''].filter(Boolean).join(' · ')}</small>}
      </button>
      {(n.condition!==n.id||n.id==='purpose')&&portals(n.id)}
      {expanded&&hasDetail&&<div className="sm-more">
        {!edit&&n.lines?.map((line,i)=><p key={'reason'+i}>Blocked · {line}</p>)}
        {n.results?.map((r,i)=><p className="sm-result" key={i}>{r}</p>)}
        {n.work.map((w,i)=><p key={i}>{w}</p>)}
        {n.proof.map((f,i)=><button type="button" key={i} onClick={e=>showProof(e.currentTarget.ownerDocument,[f])}>Open evidence · {f.name}</button>)}
        {edit?.detail(n)}
        {edit&&<button type="button" onClick={()=>edit.link({node:n.id,above:false})}>Link a supporting tree</button>}
      </div>}
    </div>;
  };
  const goal=point('purpose');
  const groups=current.points.filter(n=>n.condition===n.id&&n.id!=='purpose');
  return <>
    {map.trees.length>0&&<nav className="sm-crumb" aria-label="Strategy path">
      <button type="button" className="sm-all" onClick={()=>showAll(true)}>All trees</button>
      {map.master&&map.master!==here.id&&<button type="button" onClick={()=>navigate(start(map.master||''))}>Master tree</button>}
      {path.length>1&&<button type="button" aria-label="Zoom out" onClick={()=>up(path.length-2)}>↖ Zoom out</button>}
      {path.length===1?null:path.map((step,i)=>i===path.length-1?<b key={step.id}>{current.title}</b>:
        <button type="button" key={step.id} onClick={()=>up(i)}>{tree(step.id)?.title} ›</button>)}
      {map.trees.length>1&&<select aria-label="Go to tree" value={here.id} onChange={e=>navigate(start(e.target.value))}>{options}</select>}
    </nav>}
    <div ref={area} className="sm-space">
      <div className="sm-head">
        <div><small>{map.master===here.id?'Master tree':'Lever tree'}</small><h1>{current.title}</h1></div>
        {edit&&<div className="sm-tools">
          <button type="button" onClick={()=>edit.link({node:'purpose',above:true})}>Add above</button>
          {map.master!==here.id&&<button type="button" onClick={edit.master}>Set as master</button>}
          <button type="button" onClick={edit.edit}>Edit this tree</button>
        </div>}
      </div>
      {edit?edit.progress:current.level&&<p className="tp-level">{current.level}</p>}
      {parents.length>0&&<div className="sm-tools">Supports {parents.map(e=><button type="button" key={routeKey(e)}
        onClick={()=>parent(e)}>{tree(e.parent)?.title} · {tree(e.parent)?.points.find(n=>n.id===e.branch)?.text}</button>)}</div>}
      <div key={here.id} className="sm-board">
        {goal?<div className="sm-goal">{node(goal)}</div>:<p>Set a goal in the editor to connect this tree.</p>}
        <div className="sm-columns"><b>What needs to be true</b><b>What needs to be done{map.links.some(e=>e.parent===here.id)?' · supporting trees':''}</b></div>
        {groups.map(c=><section key={c.id} className="sm-lane">
          <div className="sm-when">{node(c)}</div><div className="sm-do">
            {current.points.filter(n=>n.condition===c.id&&n.id!==c.id).map(node)}
            {portals(c.id)}
          </div>
        </section>)}
      </div>
    </div>
  </>;
}

type Draft={title:string;goal:string;condition:string};
type Join={other:string;branch:string;focus:string;draft?:Draft;insert:boolean};
function LinkForm({map,path,request,apply,cancel,busy}:{map:Strategy;path:Path;request:LinkRequest;apply:(j:Join)=>void;cancel:()=>void;busy:boolean}){
  const here=path[path.length-1];
  const current=map.trees.find(t=>t.id===here.id);
  const others=map.trees.filter(t=>t.id!==here.id&&t.points.length);
  const {above,node}=request;
  const [other,choose]=useState(request.other||'');
  const [branch,from]=useState(above?'':node);
  const [focus,to]=useState(above?here.via?.focus||'purpose':request.focus||'');
  const [title,name]=useState(''),[goal,aim]=useState(''),[condition,when]=useState('');
  const [insert,between]=useState(!!here.via);
  const fresh=other==='new';
  const target=map.trees.find(t=>t.id===other);
  const options=(row?:MapTree)=>row?.points.map(p=><option value={p.id} key={p.id}>{p.label} · {p.text}</option>);
  return <div className="sm-space"><fieldset className="sm-form" disabled={busy}>
    <h2>{above?'Add above ':'Link below '}{current?.title}</h2>
    {request.other&&<p>Review the supporting tree and where it opens. Choose Connect trees to save the link.</p>}
    {above&&here.via&&<label className="sm-tick"><input type="checkbox" checked={insert} onChange={e=>between(e.target.checked)}/>
      Insert between {map.trees.find(t=>t.id===here.via?.parent)?.title} and {current?.title}. Clear to add another parent.</label>}
    {!above&&<p>{current?.points.find(p=>p.id===node)?.text}</p>}
    <label>{above?'Wider tree':'Supporting tree'}<select value={other} onChange={e=>{
      const v=e.target.value;choose(v);
      if(above)from(v==='new'?'condition':'');else to(v==='new'?'purpose':'');
    }}>
      <option value="">Choose a tree</option><option value="new">Create a new tree</option>
      {others.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}
    </select></label>
    {fresh&&<>
      <label>New tree name<input maxLength={100} value={title} onChange={e=>name(e.target.value)}/></label>
      <label>Wider goal or purpose<input maxLength={240} value={goal} onChange={e=>aim(e.target.value)}/></label>
      <label>First condition<input maxLength={240} value={condition} onChange={e=>when(e.target.value)}/></label>
    </>}
    {above&&!!other&&<label>Connect at<select value={branch} onChange={e=>from(e.target.value)}>
      <option value="">Choose the parent branch</option>{fresh?<><option value="purpose">Goal · {goal}</option><option value="condition">Condition · {condition}</option></>:options(target)}
    </select></label>}
    {other&&<label>Open on<select value={focus} onChange={e=>to(e.target.value)}>
      <option value="">Choose where to arrive</option>{fresh&&!above?<><option value="purpose">Goal · {goal}</option><option value="condition">Condition · {condition}</option></>:options(above?current:target)}
    </select></label>}
    {above&&!here.via&&here.id===map.master&&<p>The wider tree will become the new master.</p>}
    <p>Original trees, work and evidence stay in place. No tasks are created.</p>
    <div className="sm-tools"><button type="button" onClick={cancel}>Cancel</button>
      <button className="sm-cta" type="button" disabled={!other||!branch||!focus||(fresh&&!(goal.trim()&&condition.trim()&&title.trim()))}
        onClick={()=>apply({other,branch,focus,insert:above&&insert,draft:fresh?{title:title.trim(),goal:goal.trim(),condition:condition.trim()}:undefined})}>
        {busy?'Saving…':fresh?'Create and connect':'Connect trees'}</button></div>
  </fieldset></div>;
}

function Approve({client,map,open,cancel}:{client:string;map:Strategy;open:(map:Strategy,name:string)=>void;cancel:()=>void}){
  const [picked,set]=useState(new Set<string>());
  const [title,name]=useState(client+' · Progress review');
  const choice=(id:string,text:string)=><label className="sm-tick" key={id}>
    <input type="checkbox" checked={picked.has(id)} onChange={e=>{
      const next=new Set(picked);if(e.target.checked)next.add(id);else next.delete(id);set(next);
    }}/>{text}</label>;
  const approved=forRoom(map,picked);
  return <div className="sm-space"><div className="sm-form">
    <h2>Choose what the room can see</h2>
    <label>Review title<input value={title} maxLength={120} onChange={e=>name(e.target.value)}/></label>
    <p>Include a tree to show its title, goal and all branch wording below. Only connections between included trees appear. Select any supporting detail separately.</p>
    {map.trees.map(t=><section key={t.id}>
      <strong>{choice(pickId(t.id,'','tree'),'Include tree · '+t.title)}</strong>
      {picked.has(pickId(t.id,'','tree'))&&t.level&&choice(pickId(t.id,t.level,'level'),t.level)}
      {picked.has(pickId(t.id,'','tree'))&&t.points.map(n=><div key={n.id} className="sm-check">
        <b>{n.label} · {n.text}</b>
        {n.lines?.map(line=>choice(pickId(t.id,JSON.stringify([n.id,line]),'obstacle'),'Blocked · '+line))}
        {n.status&&choice(pickId(t.id,n.id,'grade'),n.status)}
        {n.results?.map((r,i)=>choice(resultPick(t.id,n.id,r,i),r))}
        {n.work.map((w,i)=>choice(pickId(t.id,n.id,'work',i),w))}
        {n.proof.map((f,i)=>(f.original||f.excerpt)&&<div key={i}>
          {choice(pickId(t.id,n.id,'file',i),f.name+(f.original?' (whole file)':'')+' · '+f.excerpt)}
          {f.original&&<button type="button" onClick={()=>showProof(document,[f])}>Review file</button>}
        </div>)}
      </div>)}
    </section>)}
    <p>{approved.trees.length} selected · {approved.links.length} connections. Download includes approved wording and evidence extracts. Original attachments open in the meeting only.</p>
    <div className="sm-tools"><button type="button" onClick={cancel}>Back</button>
      <button type="button" className="sm-cta" disabled={!approved.trees.length||!title.trim()} onClick={()=>open(approved,title.trim())}>Present selected trees</button>
      <button type="button" disabled={!approved.trees.length||!title.trim()} onClick={()=>downloadPack(approved,title,client)}>Download review</button>
    </div>
  </div></div>;
}

function Projector({room,map,client}:{room:Window;map:Strategy;client:string}){
  const [path,navigate]=useState(start(map.master||map.trees[0].id));
  return createPortal(<div className="sm-shell sm-room">
    <style>{styles}</style>
    <div className="sm-bar"><b>{client}</b><button type="button" onClick={()=>room.close()}>End presentation</button></div>
    <Canvas all={map.trees.length>1} map={map} path={path} navigate={navigate}/>
  </div>,room.document.body);
}

type Props={successor:(s:Stream)=>void;owner:string;client:string;rows:Stream[];files:Map<string,Proof>;remember:(id:string,focus:string)=>void;created:(s:Stream)=>void;edit:(s:Stream)=>void};
const empty:MapConfig={links:[]};
export function MapWindow({owner,client,rows,files,created,edit,close,destination,remember,successor}:{destination:Destination;close:()=>void}&Props){
  const [initial]=useState(()=>({rows,files,close,destination,remember}));
  const opener=useRef(document.activeElement);
  const dialog=useRef<HTMLDialogElement>(null);
  const [stored,store]=useState<Stream>();
  const config=stored?.plan.collection?.strategy??empty;
  const [path,navigate]=useState<Path>([]);
  const [startAll,setStartAll]=useState(!!destination.all);
  const [request,link]=useState<LinkRequest>();
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const [message,say]=useState('');
  const [preview,select]=useState(!!destination.present);
  const [room,show]=useState<{screen:Window;map:Strategy;name:string}>();
  const [sessions]=useState(()=>new Map<string,Discussion>());
  const audience=useRef<Window>();
  const map=buildStrategy(rows,owner,client,config,files);
  const here=path[path.length-1];
  const current=rows.find(t=>t.id===here?.id);
  useEffect(()=>{
    let live=true;
    const node=dialog.current,trigger=opener.current;node?.showModal();

    const target=initial.destination;
    void Promise.all([loadCollections(owner,client),target.join?loadWork(owner,client):initial.rows]).then(([all,fresh])=>{
      if(!live)return;
      const configs=all.filter(s=>s.plan.collection?.type==='strategy');
      if(configs.length>1)throw Error('More than one strategy map found. Check the saved versions before editing.');
      const record=configs[0];
      const savedConfig=record?.plan.collection?.strategy??empty;
      const first=buildStrategy(fresh,owner,client,savedConfig,initial.files);
      store(record);
      const edge=target.join;
      if(edge){
        // The chat proposed a route. Check both editions and the saved map
        // before offering it. Only the form's confirmation calls update.
        if(target.id!==edge.parent||target.focus!==edge.branch||
          [edge.parent,edge.child].some(id=>!sameLinkSource(initial.rows,fresh,id))){
          fail('A tree has changed. Reopen the workspace.');return;
        }
        try{validateLink(first.trees,savedConfig.links,edge);}
        catch(e){fail(e instanceof Error?e.message:'Reopen the map to check the link.');return;}
        navigate([{id:edge.parent,focus:edge.branch,expanded:true}]);
        link({above:false,node:edge.branch,other:edge.child,focus:edge.focus});
        return;
      }
      const id=first.master||first.trees.find(t=>!first.links.some(e=>e.child===t.id))?.id;
      if(!id)throw Error('No available trees.');
      if(target.id){
        if((target.maturity||target.blocked)&&first.trees.some(t=>t.id===target.id)){navigate(start(target.id));return;}
        if(!target.focus||!first.trees.find(t=>t.id===target.id)?.points.some(p=>p.id===target.focus)){
          fail('That branch is unavailable. Return to the finding and check its links.');return;
        }
        initial.remember(target.id,target.focus);navigate([{id:target.id,focus:target.focus,expanded:true}]);
      }else navigate(start(id));
    }).catch(()=>{if(live)fail('Could not load a single current map. Close and reopen to retry.');});
    const stop=onActiveClient(()=>{audience.current?.close();node?.close();initial.close();});
    const end=()=>audience.current?.close();
    window.addEventListener('pagehide',end);
    return ()=>{live=false;stop();end();node?.close();if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});window.removeEventListener('pagehide',end);};
    // This is one editing session. Do not reset navigation when a new row arrives.
  },[owner,client,initial]);
  async function apply(change:Partial<Stream['plan']>){
    if(!current||busy)throw Error('Reopen the tree to make this change.');
    wait(true);fail('');say('');
    try{
      const saved=await saveWork(owner,client,current.title,{...current.plan,...change},current);
      if(saved.id!==current.id||saved.revision!==current.revision+1)throw Error('Reopen the tree to verify this change.');
      created(saved);
    }finally{wait(false);}
  }
  const visible=rows.filter(s=>map.trees.some(t=>t.id===s.id));
  const previous=visible.find(t=>t.id===current?.plan.predecessor?.tree);
  const following=visible.filter(t=>t.plan.predecessor?.tree===current?.id);
  const blockers=current?openBlocks(current.plan):[];
  const pointsHere=map.trees.find(t=>t.id===current?.id)?.points||[];
  const detached=blockers.filter(b=>!pointsHere.some(n=>b.nodes.includes(n.id)));
  function present(approved:Strategy,name:string){
    audience.current?.close();
    const screen=window.open('','_blank');
    if(!screen){fail('Allow a second window to present the selected trees.');return;}
    screen.opener=null;screen.document.title=name;
    const meta=screen.document.createElement('meta');meta.name='viewport';meta.content='width=device-width, initial-scale=1';screen.document.head.append(meta);
    screen.addEventListener('pagehide',()=>{if(audience.current===screen)show(undefined);},{once:true});
    audience.current=screen;show({screen,map:approved,name});select(false);
  }
  async function update(action:'join'|'master'|'unlink',choice?:Join,remove?:RouteLink){
    if(busy||!current)return;
    wait(true);fail('');say('');
    let added:Stream|undefined;
    try{
      const [fresh,all]=await Promise.all([loadWork(owner,client),loadCollections(owner,client)]);
      const records=all.filter(s=>s.plan.collection?.type==='strategy');
      const before=records[0];
      if(records.length>1||before?.id!==stored?.id||before?.revision!==stored?.revision)throw Error('This map has changed. Reopen the workspace.');
      const required=[here.id,here.via?.parent,choice?.other,remove?.child].filter((id):id is string=>!!id&&id!=='new');
      if(required.some(id=>!fresh.some(r=>r.id===id&&r.revision===rows.find(s=>s.id===id)?.revision)||
        request?.other&&!sameLinkSource(initial.rows,fresh,id)))throw Error('A tree has changed. Reopen the workspace.');
      let next:MapConfig;
      let nextPath=path;
      if(action==='master')next={...config,master:here.id};
      else if(remove)next={...config,links:config.links.filter(e=>routeKey(e)!==routeKey(remove))};
      else if(choice&&request){
        const {draft,insert}=choice;
        let other=choice.other;
        let branch=choice.branch,focus=choice.focus;
        if(draft){
          const id=crypto.randomUUID();
          if(focus==='condition')focus=id;
          if(branch==='condition')branch=id;
          const plan={...emptyPlan(),kind:'tree' as const,outcome:draft.goal,conditions:[{id,text:draft.condition}]};
          // Check both halves before creating a tree. On a later save conflict the
          // wider tree remains usable independently and is never recreated silently.
          const mock={...current,id:'new',title:draft.title,plan};
          const edge=request.above?{parent:'new',child:here.id,branch,focus}:{parent:here.id,child:'new',branch,focus};
          connect(config,buildStrategy([...fresh,mock],owner,client,config,files).trees,edge,insert?here.via:undefined,request.above);
          added=await saveWork(owner,client,draft.title,plan);
          other=added.id;fresh.push(added);created(added);
        }
        const edge=request.above?{parent:other,child:here.id,branch,focus}:{parent:here.id,child:other,branch,focus};
        next=connect(config,buildStrategy(fresh,owner,client,config,files).trees,edge,insert?here.via:undefined,request.above);
        nextPath=request.above?(insert&&here.via?[...path.slice(0,-1),{id:other,via:{...here.via,child:other,focus:'purpose'},focus:branch}]:
          [{id:other,focus:branch}]):[...path,{id:other,via:edge,focus}];
      }else return;
      const saved=await saveWork(owner,client,'Workspace · Strategy map',{...emptyPlan(),collection:{
        type:'strategy',title:'Strategy map',entries:[],strategy:next,
      }},before);
      const result=saved.plan.collection?.strategy;
      if(!result||result.master!==next.master||JSON.stringify(result.links.map(routeKey))!==JSON.stringify(next.links.map(routeKey)))
        throw Error('Save not confirmed. Reopen the map to check it.');
      store(saved);navigate(nextPath);link(undefined);
      say(action==='master'?'Master tree saved.':remove?'Link removed. Both trees kept.':'Connection saved.');
    }catch(e){
      if(added){link(undefined);fail('Tree saved separately. Reopen and choose the saved tree to check the connection.');}
      else fail(e instanceof Error?e.message:'Reopen the map to check the change.');
    }finally{wait(false);}
  }
  return createPortal(<dialog className="sm-shell" ref={dialog} aria-label="Strategy map" onCancel={e=>{e.preventDefault();if(!busy)close();}}
      onKeyDown={e=>e.stopPropagation()}>
    <style>{styles}</style>
    <header className="sm-bar"><b>{client} · Strategy map</b><div className="sm-tools">
      {current&&!preview&&!request&&<button type="button" disabled={busy} onClick={()=>{fail('');select(true);}}>Prepare client view</button>}
      <button type="button" disabled={busy} onClick={close}>{destination.evidence?'Back to Evidence':'Close map'}</button>
    </div></header>
    {error&&<p role="alert">{error}</p>}
    {message&&<small role="status">{message}</small>}
    {room&&<Projector room={room.screen} map={room.map} client={room.name}/>}
    {preview&&current?<Approve client={client} map={map} cancel={()=>select(false)} open={present}/>:!current?!error&&<p>Loading trees…</p>:request?
      <LinkForm request={request} map={map} path={path} busy={busy} apply={j=>void update('join',j)} cancel={()=>{fail('');link(undefined);}}/>:
      <Canvas all={startAll} map={map} path={path} navigate={p=>{if(!busy){setStartAll(false);navigate(p);fail('');say('');}}} edit={{
        progress:<div key={'progress:'+current.id} className="tp-progress" >
          {previous&&<button type="button" onClick={()=>navigate(start(previous.id))}>Previous · {previous.title}</button>}
          {following.map(t=><button type="button" key={t.id} onClick={()=>navigate(start(t.id))}>Next · {t.title}</button>)}
          <Maturity opened={destination.id===current.id&&destination.maturity} row={current} apply={apply}
            next={()=>{
              const saved=following.find(s=>s.plan.predecessor?.award===awardOf(current.plan)?.id);
              if(saved)navigate(start(saved.id));else{close();successor(current);}
            }}/>
          {(blockers.length>0||destination.blocked)&&<details className="tp-level" open={destination.id===current.id&&destination.blocked||undefined}>
            <summary>{blockers.length?'Show blockers · '+blockers.length:'Manage blockers'}</summary>
            <div className="tp-panel">
              {detached.length>0&&<p>Some original branches were removed. Review their blockers.</p>}
              {[...new Set(detached.map(b=>b.nodes[0]))].map(node=><Obstacles key={'removed:'+node} node={node} plan={current.plan} apply={apply}/>)}
              {pointsHere.map(n=>
                <div key={n.id}>{n.text} <Obstacles node={n.id} plan={current.plan} apply={apply}/></div>)}
            </div>
          </details>}
        </div>,
        detail:point=>{
          const key=JSON.stringify([current.id,point.id]);
          const session=sessions.get(key)||{history:[],draft:{input:''}};
          sessions.set(key,session);
          return <><Obstacles node={point.id} plan={current.plan} apply={apply}/><BranchReview key={key} owner={owner} client={client} row={current} point={point}
            session={session} updated={created} check={async()=>{
              const [saved,folders]=await Promise.all([loadWork(owner,client),loadCollections(owner,client)]);
              const fresh=buildStrategy(saved,owner,client,config,files).trees.find(t=>t.id===current.id)?.points.find(n=>n.id===point.id);
              const items=folders.filter(f=>f.plan.collection?.type==='evidence').flatMap(f=>f.plan.collection?.entries||[]);
              const keys=current.plan.evidenceLinks?.[point.id]||[];
              return saved.some(r=>r.id===current.id&&r.revision===current.revision)&&JSON.stringify(fresh)===JSON.stringify(point)&&
                keys.every(k=>{const original=files.get(k);const f=items.find(i=>i.key===k);
                  return !original||!!f&&original.name===f.name&&original.excerpt===f.excerpt;});
            }}/></>;
        },
        remember:(node,id)=>remember(id,node),
        link:r=>{if(!busy){setStartAll(false);fail('');say('');link(r);}},
        master:()=>void update('master'),
        unlink:e=>{if(!busy&&confirm('Remove only this link? Both trees and their evidence will stay.'))void update('unlink',undefined,e);},
        edit:()=>{if(!busy){close();edit(current);}},
      }}/>}
  </dialog>,document.body);
}

// Local example only. The same canvas, path and evidence viewer as the meeting.
export function StrategyExample(){
  const [example,showBoard]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const [path,navigate]=useState(start('site'));
  const point=(id:string,label:string,text:string,status='',condition=id):MapPoint=>({id,label,text,condition,status,work:[],proof:[]});
  const map:Strategy={master:'site',links:[{parent:'site',branch:'repeat',child:'reliability',focus:'faults'}],trees:[
    {id:'site',title:'Back to basics',level:'Working towards Level 2',points:[
      point('purpose','Goal','Meet the production plan without compromising quality.'),
      point('reliable','1','Equipment runs reliably','In progress'),
      point('repeat','1.1','Prevent repeat stops on the packing line.','','reliable'),
      point('quality','2','Every batch meets the standard','In place'),
      point('sample','2.1','Check the first pack after every restart.','','quality'),
      point('team','3','Teams hand over outstanding risks','In progress'),
      point('review','3.1','Confirm who will check open issues on the next shift.','','team'),
    ]},
    {id:'reliability',title:'Engineering',points:[
      point('purpose','Goal','Keep the packing line available for production.'),
      point('faults','1','We can distinguish repeat faults from isolated stops','In progress'),
      {...point('log','1.1','Record the symptom at the sealer before assigning a cause.','','faults'),
        results:['Baseline · 12 min / 2 hours · Shift log','Improved · 8 min / 2 hours · Check run · 6 → 4 min per hour. Repeat on the next comparable shift.'],
        proof:[{name:'Sealer observation',excerpt:'The same alarm appeared after three stops. The cause is still unconfirmed.'}]},
      point('verify','2','A repair is checked under comparable conditions'),
      {...point('compare','2.1','Compare the next run with the same product and planned speed.','','verify'),
        lines:['Agree an access window with Production.'],work:['Confirm the next comparable run · Shift lead · Open']},
    ]},
  ]};
  return <>
    <button type="button" className="btn" onClick={()=>{showBoard(false);navigate(start('site'));dialog.current?.showModal();}}>Try the strategy map</button>
    {createPortal(<dialog ref={dialog} className="sm-shell" aria-label="Example strategy map">
      <style>{styles}</style><div className="sm-bar"><b>Example · Packing line</b>
        <button type="button" onClick={()=>showBoard(!example)}>{example?'Back to map':'Example T1 board'}</button><button type="button" onClick={()=>dialog.current?.close()}>Close example</button></div>
      {example?<section className="sm-space" aria-label="Example objective">
        <small>MY OBJECTIVES · PROPOSED DESIGN</small>
        <h2>Return decisions to the next shift</h2>
        <p><b>What needs to be true?</b> The team can see who will act on a repeat stop and when they will hear back.</p>
        <p><b>What does T1 mean here?</b> The shift lead’s eight-minute huddle at the packing board.</p>
        <h3>At each shift change</h3>
        <details><summary>What comes back from a study?</summary>
          <p>Example · A printed waste check reports 2.4 kg at the sealer and 1.1 kg at packing. Compare both rows with the photo before using the 3.5 kg recorded.</p>
          <p>The printed reference leads to the original branch. Keep the photo and checked rows in Evidence. A returned sheet alone cannot prove the cause.</p>
        </details>
        <ol><li>2 min · Check the last commitment against the shift log.</li>
          <li>3 min · Mark repeat stops. Separate symptoms from suspected causes.</li>
          <li>3 min · Agree one owner and return time. Take unresolved access requests to the next tier.</li></ol>
        <h3>One row per exception</h3>
        <div className="sm-route"><b>Gap</b> Sealer stopped three times <b>Decision</b> Confirm safe access with Engineering
          <b>Owner</b> Shift lead <b>Return by</b> Next handover</div>
        <p><b>Check</b> Can the incoming team explain the decision and find the next comparable run?</p>
      </section>:<Canvas map={map} path={path} navigate={navigate}/>}
    </dialog>,document.body)}
  </>;
}
