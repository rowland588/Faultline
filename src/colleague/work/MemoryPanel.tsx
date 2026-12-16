import {useEffect,useState} from 'react';
import {customerFiles} from './CustomerFiles';
import {date,memory,type Pin,type Reading,type Source} from './continuity';
import type {Plan} from './tracker';

export type Notebook={client:string;patch:(p:Partial<Plan>)=>void;keep:boolean;setKeep:(v:boolean)=>void};
export function MemoryPanel({book,plan,node,history,linked}:{linked?:number;book:Notebook;plan:Plan;node:string;history:string[]}){
  const [open,toggle]=useState(false);
  const [items,set]=useState<Source[]|null>();
  const [index,choose]=useState('');
  const [kind,select]=useState<Pin['kind']>('Decision');
  const [text,write]=useState('');
  const [metric,name]=useState('');
  const [unit,units]=useState('');
  const [value,read]=useState('');
  const [goal,aim]=useState<Reading['goal']>('Compare');
  const [measure,enable]=useState(false);
  const pins=plan.pins||[],entries=memory(plan,node);
  const source=index?items?.[Number(index)]:undefined;
  useEffect(()=>{
    if(!open)return;
    let live=true;
    choose('');set(undefined);
    void customerFiles(book.client).then(list=>{if(live)set(list);}).catch(()=>{if(live)set(null);});
    return ()=>{live=false;};
  },[open,book.client]);
  function add(){
    const reading=measure?{metric:metric.trim(),unit:unit.trim(),value:Number(value),goal}:undefined;
    book.patch({pins:[{id:crypto.randomUUID(),at:Date.now(),node,kind,text:text.trim(),source,reading},...pins]});
    write('');choose('');read('');enable(false);
  }
  const words=[...history].reverse().find(s=>s.startsWith('You · '));
  return <details className="luna-memory" onToggle={e=>toggle(e.currentTarget.open)}>
    <summary>{linked?'Notes · '+entries.length+' / Evidence links · '+linked:'Memory & evidence · '+entries.length}</summary>
    <label><input type="checkbox" checked={book.keep} onChange={e=>book.setKeep(e.target.checked)}/> Keep last 8 messages on save</label>
    <small>Private to this {node?'selection':plan.kind==='tree'?'tree':'workstream'}. Save the draft to keep changes. Luna can use entries in your private briefing.</small>
    <select aria-label="Entry type" value={kind} onChange={e=>select(e.target.value as Pin['kind'])}>
      {['Decision','Question','Observation','Evidence'].map(k=><option key={k}>{k}</option>)}
    </select>
    <textarea aria-label="Memory entry" placeholder="What did we learn or agree?" maxLength={700} value={text} onChange={e=>write(e.target.value)}/>
    {words&&<button type="button" onClick={()=>write(words.slice(6,706))}>Use my last words</button>}
    <select aria-label="Link customer source" value={index} onChange={e=>choose(e.target.value)}>
      <option value="">{items===null?'Sources unavailable':!items?'Checking sources…':items.length?'Link customer source (optional)':'No sources found'}</option>
      {items?.map((f,i)=><option key={i} value={i}>{f.kind} · {f.name} · {date(f.at)}</option>)}
    </select>
    {source&&<p>{source.figures||'Reference only. Record your finding above.'}</p>}
    <label><input type="checkbox" checked={measure} onChange={e=>enable(e.target.checked)}/> Record a reading</label>
    {measure&&<>
      <small>Enter in time order. Reuse a measure and unit only for comparable periods and methods.</small>
      <input placeholder="Measure, e.g. Line 2 waste" aria-label="Measure" maxLength={80} value={metric} onChange={e=>name(e.target.value)}/>
      <input type="number" step="any" placeholder="Value" aria-label="Value" value={value} onChange={e=>read(e.target.value)}/>
      <input placeholder="Unit, e.g. %" aria-label="Unit" maxLength={25} value={unit} onChange={e=>units(e.target.value)}/>
      <select aria-label="Better direction" value={goal} onChange={e=>aim(e.target.value as Reading['goal'])}>
        <option>Compare</option><option value="Lower">Lower is better</option><option value="Higher">Higher is better</option>
      </select>
    </>}
    <button type="button" className="mw-main" disabled={!text.trim()||!!index&&!source||measure&&(!metric.trim()||!unit.trim()||!value||!Number.isFinite(Number(value)))} onClick={add}>Add to draft</button>
    {entries.map(({p,detail})=>{
      const f=items?.find(i=>i.href===p.source?.href&&i.kind===p.source.kind&&i.name===p.source.name&&i.at===p.source.at);
      return <article key={p.id}><p>{detail}</p>
        {f?.href?<a href={'#'+f.href} target="_blank" rel="noopener noreferrer">Open source ↗</a>:p.source&&items&&!f&&<small>Source changed or unavailable</small>}
        {p.kind==='Question'&&<button type="button" onClick={()=>book.patch({pins:pins.map(x=>x===p?{...p,closed:!p.closed}:x)})}>{p.closed?'Reopen':'Resolve'}</button>}
        <button type="button" onClick={()=>book.patch({pins:pins.filter(x=>x!==p)})}>Remove entry</button>
      </article>;
    })}
  </details>;
}
