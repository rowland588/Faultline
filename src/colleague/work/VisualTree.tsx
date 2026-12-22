import {WordingReview} from './TreeWording';
import {Obstacles} from './TreeProgress';
import {openBlocks} from './treeProgress';
import {moveBranch,outline} from './branches';
import {createPortal} from 'react-dom';
import {FieldWriter} from '../../ui/FieldWriter';
import type {BranchSave} from './BranchWork';
import {Dependencies} from './DependencyPanel';
import {linkedWork,progress,supportingWork} from './dependencies';
import type {Stream} from './tracker';
import {GradeControl} from './GradeControl';
import {TreeEvidence,type UploadRetries} from './EvidenceFiles';
import {branchContext} from './branchContext';
import {TreeTalk,type TalkDraft} from './TreeTalk';
import {useLayoutEffect,useRef,useState} from 'react';
import type {Plan} from './tracker';
import {Sheet,pageFor} from './Sheet';
import './visualTree.css';

type NodeProps={writer:HTMLElement|null;label:string;value:string;placeholder:string;change:(v:string)=>void;another:()=>void};
function Words({writer,label,value,placeholder,change,another}:NodeProps){
  const ref=useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(()=>{
    const t=ref.current;
    if(!t)return;
    const resize=()=>{t.style.height='0px';t.style.height=Math.ceil(t.scrollHeight+3)+'px';};
    resize();
    window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[value]);
  return <><textarea ref={ref} aria-label={label} value={value} rows={1} placeholder={placeholder}
    onChange={e=>change(e.target.value)} onKeyDown={e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();another();}
    }}/>
    {writer&&createPortal(<FieldWriter label={label} value={value} apply={change}/>,writer)}
  </>;
}

const arms=<><i className="lt-arm lt-arm-up"/><i className="lt-arm lt-arm-dn"/></>;
const clamp=(n:number)=>Math.max(.15,Math.min(2,n));
export function VisualTree({base,wordingKept,reviewed,fromForm,saveBranch,returnNode,initialNode,sources,self,owner,history,setHistory,keep,setKeep,privateWork,reviewTree,openSource,saved,removal,client,title,setTitle,plan,patch,busy,save,back,error}:{
  base?:Stream;wordingKept:boolean;reviewed:()=>void;
  saveBranch?:BranchSave;initialNode?:string;sources:Stream[];self?:string;
  openSource:(href:string,node:string,key:string)=>void;returnNode?:string;saved:boolean;removal?:React.ReactNode;
  reviewTree:React.ReactNode;history:string[];setHistory:React.Dispatch<React.SetStateAction<string[]>>;keep:boolean;setKeep:(v:boolean)=>void;
  owner:string;privateWork:(id:string,text:string)=>Promise<void>;
  client:string;title:string;setTitle:(s:string)=>void;plan:Plan;patch:(p:Partial<Plan>)=>void;
  fromForm:boolean;busy:boolean;save:()=>void;back:()=>void;error:string;
}){
  const conditions=plan.conditions||[],steps=plan.steps||[];
  const area=useRef<HTMLDivElement>(null),inner=useRef<HTMLUListElement>(null);
  const draft=useRef<TalkDraft>({input:plan.predecessor&&!self?
    'Draft the next stage of this tree. These conditions were the baseline at Level '+plan.predecessor.level+'. Propose specific changes and observable checks to build on it. Keep what should be sustained.':''});
  const [chat,setChat]=useState(!!plan.predecessor&&!self);
  const {input,connection,treePair,pendingBoard}=draft.current;
  const [attaching,setAttaching]=useState(false);
  // Folding unmounts child controls. Keep their unconfirmed writes in this
  // editor only, keyed by tree and node identity, never by display number.
  const [retries]=useState<UploadRetries>(()=>new Map());
  const leave=saved&&!attaching&&!busy&&!chat&&!input.trim()&&!connection&&!treePair&&!pendingBoard?openSource:null;
  const [dependencies,showDependencies]=useState(!!initialNode);
  const links=linkedWork(plan,sources,self);
  const support=supportingWork(plan,sources,self);
  const badge=(node:string,label:string)=>{
    const items=links.filter(i=>i.ref.node===node);
    const count=support.filter(i=>i.node.id===node).length;
    const agreed=plan.kind==='tree'?plan.actions.filter(a=>a.condition===node).length:0;
    if(!items.length&&!count&&!agreed&&!dependencies&&!self)return null;
    return <button type="button" className="dep-badge" aria-pressed={dependencies&&selected===node} aria-label={'Dependencies for '+label}
      onClick={()=>{select(node);setChat(false);showDependencies(true);}}>
      {[count?count+' workstream'+(count===1?'':'s'):'',agreed?agreed+' agreed':'',items.length?progress(items):''].filter(Boolean).join(' · ')||'+ Work'}
    </button>;
  };
  // A single control in the toolbar. Focusing a field must never resize a
  // branch beneath the pointer or move the user's next tap target.
  const [host,mount]=useState<HTMLDivElement|null>(null);
  const [selected,select]=useState(initialNode||'');
  const current=steps.find(s=>s.id===selected);
  const [destination,setDestination]=useState('');
  useLayoutEffect(()=>{
    if(!dependencies||!selected)return;
    const node=Array.from(inner.current?.querySelectorAll<HTMLElement>('[data-vt-node]')||[]).find(el=>el.dataset.vtNode===selected);
    node?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[dependencies,selected]);
  const [zoom,setZoom]=useState(1);
  const [paper,setPaper]=useState(false);
  const [fold,setFold]=useState<string[]>([]);
  const [undo,setUndo]=useState<Plan[]>([]);
  const pending=useRef<string>('');
  const drag=useRef<{x:number;y:number;left:number;top:number}|undefined>(undefined);
  const scale=useRef(1);
  useLayoutEffect(()=>{inner.current?.style.setProperty("zoom",String(zoom));},[zoom,paper]);
  useLayoutEffect(()=>{
    if(!returnNode)return;
    const box=Array.from(inner.current?.querySelectorAll<HTMLElement>('[data-vt-node]')||[]).find(el=>el.dataset.vtNode===returnNode);
    const evidence=box?.querySelector<HTMLDetailsElement>('.mw-tree-evidence');
    if(!evidence)return;
    evidence.open=true;
    const frame=requestAnimationFrame(()=>{
      evidence.querySelector('summary')?.focus({preventScroll:true});
      evidence.scrollIntoView({block:'center',inline:'center'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[returnNode]);
  const focus=(id:string)=>{pending.current=id;};
  const fit=()=>{
    const el=area.current,tree=inner.current;
    if(!el||!tree)return;
    setZoom(clamp(Math.min((el.clientWidth-36)/tree.offsetWidth,(el.clientHeight-52)/tree.offsetHeight,1.1)));
  };
  // Fit once on desktop. Adding a step or returning from preview must respect the chosen zoom.
  useLayoutEffect(()=>{if(window.innerWidth>=800)fit();},[]);
  useLayoutEffect(()=>{
    if(!pending.current)return;
    const id=pending.current;
    const target=Array.from(inner.current?.querySelectorAll<HTMLElement>('[data-vt-node]')||[]).find(t=>t.dataset.vtNode===id);
    pending.current='';
    target?.querySelector('textarea')?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center',inline:'center'});
  });
  const change=(p:Partial<Plan>)=>{
    setUndo(list=>[...list.slice(-39),plan]);patch(p);
  };
  const addCondition=(at=conditions.length)=>{
    const id=crypto.randomUUID();focus(id);
    change({conditions:[...conditions.slice(0,at),{id,text:''},...conditions.slice(at)]});
  };
  const addStep=(condition:string,parent?:string,at=steps.length)=>{
    const id=crypto.randomUUID();focus(id);setFold(f=>f.filter(x=>x!==condition&&x!==parent));
    change({steps:[...steps.slice(0,at),{id,condition,parent,what:''},...steps.slice(at)]});
  };
  const collapse=(id:string)=>setFold(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
  const nodes=(condition:string,prefix:string,parent?:string):React.ReactNode=>{
    const list=steps.filter(a=>a.condition===condition&&a.parent===parent);
    if(!list.length||fold.includes(parent||condition))return null;
    return <ul className="lt-kids">{list.map((a,j)=>{
      const number=prefix+'.'+(j+1);
      const below=()=>addStep(condition,parent,steps.indexOf(a)+1);
      const children=steps.some(t=>t.parent===a.id);
      return <li key={a.id} className="lt-node">{arms}
        <div className="vt-box vt-step" data-vt-node={a.id}>
          <small className="vt-number">Step {number}</small>
          <Words writer={selected===a.id?host:null} label={'Step '+number} value={a.what} placeholder="What needs doing?" change={what=>change({steps:steps.map(t=>t.id===a.id?{...t,what}:t)})} another={below}/>
          <GradeControl plan={plan} node={a.id} label={"Step "+number} patch={change}/><TreeEvidence retries={retries} treeId={self} attaching={setAttaching} owner={owner} client={client} plan={plan} node={a.id} patch={change} openSource={leave}/>
          {!!openBlocks(plan,a.id).length&&<b className="tp-alert">Blocked</b>}
          {badge(a.id,'step '+number)}
          <button title="Add at the same level" aria-label={'Add below '+number} onClick={below}>+↓</button>
          <button title="Branch to the right" aria-label={'Branch from '+number} onClick={()=>addStep(condition,a.id)}>+→</button>
          {children?<button aria-label={'Toggle branch '+number} onClick={()=>collapse(a.id)}>{fold.includes(a.id)?'▸':'▾'}</button>:
            <button aria-label={'Remove step '+number} onClick={()=>change({steps:steps.filter(t=>t.id!==a.id)})}>×</button>}
        </div>
        {nodes(condition,number,a.id)}
      </li>;
    })}</ul>;
  };
  const distance=(t:React.TouchList)=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
  const revert=()=>{
    // patch merges fields. The snapshot before the first link has no
    // evidenceLinks key, so clear the association explicitly. Files stay filed.
    patch({obstacles:undefined,grades:undefined,dependencies:undefined,evidenceLinks:undefined,...undo[undo.length-1]});
    setUndo(undo.slice(0,-1));
    setFold([]);
  };
  const options=useRef<HTMLDetailsElement>(null);
  const confirm=useRef<HTMLDialogElement>(null);
  const closeTools=()=>{if(options.current)options.current.open=false;};
  const move=()=>{
    if(!current||current.condition===destination||!conditions.some(c=>c.id===destination))return;
    closeTools();
    setFold(f=>f.filter(id=>id!==destination));
    focus(current.id);
    change({steps:moveBranch(steps,current.id,destination)});
  };
  // The selected field renders its writer into Tree options through a portal.
  const outsideTools=(e:React.SyntheticEvent<HTMLDivElement>)=>{
    if(e.currentTarget.contains(e.target as Node))closeTools();
  };
  const goBack=()=>{
    const d=draft.current;
    if((!saved&&!fromForm)||d.input.trim()||d.connection||d.treePair||d.pendingBoard)confirm.current?.showModal();
    else back();
  };
  return <div className="vt" ref={el=>{if(el)el.inert=busy;}} data-visual-tree
    onKeyDown={e=>{
      if(e.key==='Escape'&&options.current?.open&&e.currentTarget.closest('dialog')=== (e.target as Element).closest('dialog')){
        e.preventDefault();closeTools();options.current.querySelector('summary')?.focus();
      }
    }}>
    <header onFocusCapture={closeTools}>
      {paper?<button onClick={()=>setPaper(false)}>Continue editing</button>:<button onClick={goBack} disabled={busy||attaching}>Back</button>}
      <div><small><span>{client} · </span>{saved?(plan.objective?'Saved in My objectives':'Saved in Lever Trees'):self?'Unsaved changes':'New Lever Tree · Not saved'}</small><input aria-label="Tree name" placeholder="Name your plan" value={title} maxLength={120} onChange={e=>setTitle(e.target.value)}/></div>
      <button className="mw-main" disabled={busy||attaching} onClick={save}>{busy?'Saving…':'Save tree'}</button>
    </header>
    {attaching&&<small role="status">Attaching file… Wait for it to appear before saving.</small>}
    <dialog onCancel={e=>e.stopPropagation()} className="vt-confirm" ref={confirm} aria-label="Unsaved changes">
      <p>{wordingKept&&!fromForm?'This tab keeps only the wording from your last save attempt. Other unsaved changes will be lost.':fromForm?'Your tree edits stay in the form. Leave your unsent Luna draft behind?':'Leave without saving your changes? Any unsent Luna draft will also be lost.'}</p>
      <button className="mw-main" onClick={()=>confirm.current?.close()}>Keep editing</button>
      <button onClick={()=>{confirm.current?.close();back();}}>{fromForm?'Discard draft':wordingKept?'Leave with wording':'Discard changes'}</button>
    </dialog>
    {paper?<div className="vt-tools">{reviewTree}</div>:<div className="vt-tools" ref={el=>{if(el)el.inert=attaching;}} onClick={e=>{if((e.target as Element).parentElement===e.currentTarget)closeTools();}}>
      {base&&<WordingReview key={JSON.stringify([base.owner_id,base.customer,base.id,base.revision])}
        row={base} title={title} plan={plan} apply={(name,words)=>{setTitle(name);change(words);reviewed();}}/>}
      <button onClick={()=>addCondition()} disabled={busy}>+ Condition</button>
      <button className="vt-undo" disabled={!undo.length || busy} onClick={revert}>Undo</button>
      <button onClick={fit}>Fit tree</button>
      {chat&&<button onClick={()=>setChat(false)}>Hide Luna</button>}
      <details className="vt-options" ref={options} onToggle={e=>{if(!e.currentTarget.open)setDestination('');}}>
        <summary>Tree options</summary>
        <div className="vt-shelf">
          {current&&conditions.length>1&&<div className="vt-move">
            <label>Move step {outline(plan).find(n=>n.id===selected)?.key}{steps.some(s=>s.parent===selected)?' and its branches':''} to
              <select aria-label="Move step to condition" value={destination} onChange={e=>setDestination(e.target.value)}>
                <option value="">Choose a condition</option>
                {conditions.map((c,i)=>c.id!==current.condition&&<option key={c.id} value={c.id}>{i+1} · {c.text||'Untitled condition'}</option>)}
              </select>
            </label>
            <button type="button" disabled={!destination} onClick={move}>Move</button>
          </div>}
          <div>
            <button aria-label="Zoom out" onClick={()=>setZoom(clamp(zoom-.12))}>−</button>
            <button title="Reset zoom" onClick={()=>setZoom(1)}>{Math.round(zoom*100)}%</button>
            <button aria-label="Zoom in" onClick={()=>setZoom(clamp(zoom+.12))}>+</button>
            <button onClick={()=>setFold(fold.length?[]:conditions.map(c=>c.id))}>{fold.length?'Expand all':'Fold all'}</button>
            <button onClick={()=>{setChat(false);showDependencies(false);setPaper(true);}}>A3 preview</button>
          </div>
          <div>
            <button type="button" className="dep-toggle" aria-pressed={dependencies} onClick={()=>{
              closeTools();setChat(false);showDependencies(!dependencies);
            }}>Dependencies</button>
            {outline(plan).some(n=>n.id===(selected||'purpose')&&n.text.trim())&&
              <Obstacles key={selected} plan={plan} node={selected||'purpose'} draft apply={async patch=>change(patch)}/>}
            {!chat&&<button onClick={()=>{closeTools();showDependencies(false);setChat(true);}}>Ask Luna</button>}
            <div ref={mount} className="vt-writer"/>
          </div>
          {self&&<div>{removal||<p>{saved?'Open the saved tree in Lever Trees to manage it.':'Save or cancel your edits before deleting this tree.'}</p>}</div>}
        </div>
      </details>
    </div>}
    <div className="vt-body" ref={el=>{if(el)el.inert=attaching;}} onPointerDownCapture={outsideTools} onFocusCapture={outsideTools}>
    {paper?<Sheet client={client} page={pageFor(title,plan)}/>:<div className="vt-area" ref={area}
      onFocusCapture={e=>{const id=e.target.closest<HTMLElement>('[data-vt-node]')?.dataset.vtNode;if(id)select(id);}}
      onTouchStart={e=>{if(e.touches.length===2)scale.current=zoom/Math.max(1,distance(e.touches));}}
      onTouchMove={e=>{if(e.touches.length===2)setZoom(clamp(scale.current*distance(e.touches)));}}
      onPointerDown={e=>{
        const node=(e.target as HTMLElement).closest<HTMLElement>('[data-vt-node]');
        if(node?.dataset.vtNode)select(node.dataset.vtNode);
        if(e.pointerType!=='mouse'||e.button!==0||(e.target as HTMLElement).closest('button,input,textarea,summary,details,select,a,video'))return;
        const t=e.currentTarget;t.setPointerCapture(e.pointerId);
        drag.current={x:e.clientX,y:e.clientY,left:t.scrollLeft,top:t.scrollTop};
      }}
      onLostPointerCapture={()=>{drag.current=undefined;}}
      onPointerMove={e=>{const a=drag.current;if(a && e.currentTarget.hasPointerCapture(e.pointerId)){e.currentTarget.scrollTo(a.left+a.x-e.clientX,a.top+a.y-e.clientY);}}}>
      <div className="vt-stage">
        <ul ref={inner} className="lt-root">
          <li className="lt-node">
            <div className="vt-box vt-purpose" data-vt-node="purpose">
              <small>Purpose</small>
              <Words writer={!selected||selected==='purpose'?host:null} label="Purpose" value={plan.outcome||''} placeholder="What do we want to achieve?" change={outcome=>change({outcome})} another={addCondition}/>
              {!!openBlocks(plan,'purpose').length&&<b className="tp-alert">Blocked</b>}
              <TreeEvidence retries={retries} treeId={self} attaching={setAttaching} owner={owner} client={client} plan={plan} node="purpose" patch={change} openSource={leave}/>
            </div>
            {conditions.length>0 && <ul className="lt-kids">{conditions.map((c,i)=>{
              const kids=steps.filter(s=>s.condition===c.id);
              return <li className="lt-node" key={c.id}>{arms}
                <div className="vt-box vt-condition" data-vt-node={c.id}>
                  <small>{i+1} · What needs to be true</small>
                  <Words writer={selected===c.id?host:null} label={'Condition '+(i+1)} value={c.text} placeholder="Describe the condition" change={text=>change({conditions:conditions.map(x=>x.id===c.id?{...x,text}:x)})} another={()=>addStep(c.id)}/>
                  <GradeControl plan={plan} node={c.id} label={"Condition "+(i+1)} patch={change}/><TreeEvidence retries={retries} treeId={self} attaching={setAttaching} owner={owner} client={client} plan={plan} node={c.id} patch={change} openSource={leave}/>
                  {!!openBlocks(plan,c.id).length&&<b className="tp-alert">Blocked</b>}
                  {badge(c.id,'condition '+(i+1))}
                  <div><button onClick={()=>addStep(c.id)}>+ Add step</button><button aria-label={'Add condition below '+(i+1)} onClick={()=>addCondition(i+1)}>+↓</button>
                  {kids.length?<button onClick={()=>collapse(c.id)}>{fold.includes(c.id)?'Show '+kids.length:'Fold'}</button>:
                    !plan.actions.some(a=>a.condition===c.id) && <button onClick={()=>change({conditions:conditions.filter(v=>v.id!==c.id)})}>Remove</button>}</div>
                </div>
                {nodes(c.id,String(i+1))}
              </li>;
            })}</ul>}
          </li>
        </ul>
      </div>
    </div>}
    {dependencies&&<Dependencies saveBranch={saveBranch} key={selected} sources={sources} self={self} plan={plan} node={selected}
      select={id=>{select(id);if(id)setFold([]);}}
      patch={change} close={()=>showDependencies(false)}/>}
    {chat&&<TreeTalk draft={draft.current} branches={branchContext(plan,selected,sources,self)} book={{client,patch:change,keep,setKeep}} plan={plan} title={title} selected={selected} privateWork={privateWork}
      undo={undo.length?revert:undefined} history={history} setHistory={setHistory}
      apply={(next,id)=>{setFold([]);select(id);if(id)focus(id);change(next);}}/>}
    </div>
    {error?<p role="alert">{error}</p>:!paper&&<footer>Tap text to edit · +↓ adds below · +→ adds a branch</footer>}
  </div>;
}
