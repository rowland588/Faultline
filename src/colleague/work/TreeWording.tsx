import {useRef,useState} from 'react';
import {hasLiveTree,type Plan,type Stream,type Step} from './tracker';

type Field={key:string;label:string;text:string};
type Draft={revision:number;fields:Field[]};

// Only changed text belongs in this tab. References, private notes and tree
// structure always come from the latest saved record.
const storageKey=(row:Stream)=>'luna.treeWording.v1.'+JSON.stringify([row.owner_id,row.customer,row.id]);
const conditionKey=(id:string)=>JSON.stringify(['condition',id]);
// A move higher up the branch can leave the immediate parent unchanged.
// A missing, ambiguous or cyclic path is only safe to copy by hand.
function stepField(step:Step,plan:Plan,review=false):Field{
  const path:string[]=[];
  const positions:number[]=[];
  const invalid=()=>({key:JSON.stringify(['unmatched',step.id,step.condition,step.parent]),label:'Step',text:step.what});
  const steps=plan.steps||[],conditions=plan.conditions||[];
  if(!step.condition||conditions.filter(c=>c.id===step.condition).length!==1)return invalid();
  let node=step;
  for(;;){
    if(!node.id||path.includes(node.id)||node.condition!==step.condition||
      steps.filter(s=>s.id===node.id).length!==1||conditions.some(c=>c.id===node.id))return invalid();
    path.push(node.id);
    // Match VisualTree's numbering, including nested siblings. Never persist
    // condition text or use the current display number to apply an edit.
    if(review){
      const siblings=steps.filter(s=>s.condition===node.condition&&s.parent===node.parent);
      positions.unshift(siblings.indexOf(node)+1);
    }
    if(node.parent===undefined)break;
    const parent=steps.find(s=>s.id===node.parent);
    if(!parent)return invalid();
    node=parent;
  }
  // Root steps retain the original key. Older nested drafts lack the full path.
  const key=JSON.stringify(path.length===1?['step',step.condition,'',step.id]:['path',step.condition,...path.reverse()]);
  const index=conditions.findIndex(c=>c.id===step.condition);
  const label=review?'Step '+[index+1,...positions].join('.')+' · '+conditions[index].text:'Step';
  return {key,label,text:step.what};
}
function fields(title:string,plan:Plan,review=false):Field[]{
  return [
    {key:'title',label:'Tree name',text:title},
    {key:'purpose',label:'Purpose',text:plan.outcome||''},
    ...(plan.conditions||[]).map((c,i)=>({key:conditionKey(c.id),label:'Condition '+(i+1),text:c.text})),
    ...(plan.steps||[]).map(s=>stepField(s,plan,review)),
  ];
}

export function readWording(row:Stream):Draft|undefined {
  if(!hasLiveTree(row.plan))return;
  try{
    const copy=JSON.parse(sessionStorage.getItem(storageKey(row))||'null');
    if(Number.isSafeInteger(copy?.revision)&&copy.revision<=row.revision&&Array.isArray(copy.fields)&&copy.fields.length&&
      copy.fields.every((f:Field)=>f&&typeof f.key==='string'&&typeof f.label==='string'&&typeof f.text==='string'))return copy;
  }catch{/* Temporary storage can be disabled. */}
}

export function keepWording(base:Stream,title:string,plan:Plan,rows:Stream[]){
  const matches=rows.filter(s=>s.id===base.id);
  const latest=matches[0];
  if(matches.length!==1||latest.owner_id!==base.owner_id||latest.customer!==base.customer||
    latest.revision<=base.revision||!hasLiveTree(latest.plan)||!hasLiveTree(base.plan))return;
  const was=new Map(fields(base.title,base.plan).map(f=>[f.key,f.text]));
  const changed=fields(title,plan).filter(f=>was.get(f.key)!==f.text);
  if(!changed.length)return;
  const remaining=readWording(latest)?.fields.filter(f=>!changed.some(c=>c.key===f.key))||[];
  try{
    sessionStorage.setItem(storageKey(base),JSON.stringify({revision:latest.revision,fields:[...changed,...remaining]}));
    return latest;
  }catch{return;}
}

export function forgetWording(row:Stream){
  try{sessionStorage.removeItem(storageKey(row));return true;}catch{return false;}
}

export function compareWording(draft:Draft,title:string,plan:Plan){
  const current=fields(title,plan,true);
  return draft.fields.map(mine=>{
    const matches=current.filter(c=>c.key===mine.key);
    const unique=!mine.key.startsWith('["unmatched",')&&matches.length===1&&draft.fields.filter(c=>c.key===mine.key).length===1;
    return {mine,now:unique?matches[0]:undefined};
  });
}

// Save confirms only the text actually written. Keep unselected, undone
// and copy-only changes until the writer chooses to forget them.
export function settleWording(saved:Stream){
  const draft=readWording(saved);
  if(!draft)return;
  const remaining=compareWording(draft,saved.title,saved.plan)
    .filter(({mine,now})=>!now||now.text!==mine.text).map(c=>c.mine);
  if(!remaining.length){forgetWording(saved);return;}
  try{sessionStorage.setItem(storageKey(saved),JSON.stringify({revision:saved.revision,fields:remaining}));}
  catch{/* Leave the earlier copy intact if storage is unavailable. */}
}

export function WordingReview({row,title,plan,apply}:{
  row:Stream;title:string;plan:Plan;apply:(title:string,changes:Partial<Plan>)=>void;
}){
  const [draft,setDraft]=useState(()=>readWording(row));
  const dialog=useRef<HTMLDialogElement>(null);
  const [selected,choose]=useState<string[]>([]);
  const [error,fail]=useState(false);
  if(!draft)return null;
  const choices=compareWording(draft,title,plan);
  const useSelected=()=>{
    const edits=new Map(choices.filter(c=>c.now&&selected.includes(c.mine.key)).map(c=>[c.mine.key,c.mine.text]));
    const changes:Partial<Plan>={};
    if(edits.has('purpose'))changes.outcome=edits.get('purpose');
    if(plan.conditions)changes.conditions=plan.conditions.map(c=>({...c,text:edits.get(conditionKey(c.id))??c.text}));
    if(plan.steps)changes.steps=plan.steps.map(s=>({...s,what:edits.get(stepField(s,plan).key)??s.what}));
    apply(edits.get('title')??title,changes);
    dialog.current?.close();
  };
  return <>
    <button type="button" onClick={()=>{choose([]);dialog.current?.showModal();}}>Review my wording</button>
    <dialog className="vt-confirm vt-wording" ref={dialog} aria-label="Review my wording" onCancel={e=>e.stopPropagation()}>
      <h3>Review my wording</h3>
      <p>Select the words to bring back. Everything else stays as it is. Save tree to confirm. Other wording stays in this tab until you forget the copy.</p>
      {choices.map(({mine,now},i)=><section key={i}>
        <strong>{now?.label||mine.label}</strong>
        {now?<p>In the tree · {now.text}</p>:<p>Branch changed or missing. Copy your words by hand.</p>}
        <p>My edit · {mine.text}</p>
        {now&&<label><input type="checkbox" aria-label={'Use my wording for '+now.label} checked={selected.includes(mine.key)}
          onChange={e=>choose(e.target.checked?[...selected,mine.key]:selected.filter(k=>k!==mine.key))}/>
          Use my wording</label>}
      </section>)}
      <button type="button" className="mw-main" disabled={!selected.length} onClick={useSelected}>Apply selected wording</button>
      <button type="button" onClick={()=>dialog.current?.close()}>Close</button>
      <button type="button" onClick={()=>{if(forgetWording(row))setDraft(undefined);else fail(true);}}>Forget this local copy</button>
      {error&&<p role="alert">Could not clear the copy in this tab.</p>}
    </dialog>
  </>;
}
