import {useRef,useState} from 'react';
import {outline} from './branches';
import {awardOf,block,confirmLevel,levelText,needsReview,openBlocks,toggleBlock,type Obstacle} from './treeProgress';
import type {Plan,Stream} from './tracker';

type Apply=(patch:Partial<Plan>)=>Promise<void>;

export function Obstacles({plan,node,apply,draft=false}:{plan:Plan;node:string;apply:Apply;draft?:boolean}){
  const modal=useRef<HTMLDialogElement>(null);
  const [editing,edit]=useState<Obstacle>();
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const points=outline(plan).filter(n=>n.text.trim());
  const entries=(plan.obstacles||[]).filter(b=>b.nodes.includes(node));
  const active=openBlocks(plan,node);
  const selected=points.find(n=>n.id===node);
  async function save(change:()=>Partial<Plan>){
    if(busy)return;
    wait(true);fail('');
    try{
      await apply(change());
      modal.current?.querySelector('form')?.reset();edit(undefined);modal.current?.close();
    }catch(e){fail(e instanceof Error?e.message:'Could not save this change.');}
    finally{wait(false);}
  }
  return <>
    <button type="button" title={selected?.text} className={active.length?'tp-alert':'tp-control'} onClick={()=>{fail('');modal.current?.showModal();}}>
      {active.length?'Blocked · '+active.length:entries.length?'Blockers · resolved':'Add blocker'}
    </button>
    <dialog ref={modal} className="tp-modal" aria-label="Private blockers" onCancel={e=>{e.stopPropagation();if(busy)e.preventDefault();}}
      onKeyDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
      <div className="tp-panel">
        <strong>Private · {selected?.text||'Choose a named branch'}</strong>
        {entries.map(b=><section key={b.id}>
          <b>{b.events[b.events.length-1]?.closed?'Resolved':'Blocked'}</b>
          <p>{b.reason}</p>
          <details><summary>History</summary>{b.events.map((e,i)=><p key={i}>{e.at.slice(0,10)} · {e.closed?'Resolved':i?'Reopened':'Recorded'}</p>)}</details>
          <button type="button" disabled={busy} onClick={()=>edit(b)}>Edit blocker</button>
          <button type="button" disabled={busy} onClick={()=>void save(()=>({obstacles:toggleBlock(plan,b.id)}))}>
            {b.events[b.events.length-1]?.closed?'Reopen blocker':'Resolve blocker'}
          </button>
        </section>)}
        <form key={editing?.id||'new'} onSubmit={e=>{
          e.preventDefault();e.stopPropagation();
          const data=new FormData(e.currentTarget);
          void save(()=>({obstacles:block(plan,[node,...data.getAll('also').map(String)],String(data.get('reason')),String(data.get('line')),editing?.id)}));
        }}>
          <label>What’s getting in the way?<textarea name="reason" required rows={3} maxLength={500} defaultValue={editing?.reason}/></label>
          <details open={!!editing}>
            <summary>Other affected branches or wording for a meeting</summary>
            <label>Optional client wording<input name="line" maxLength={180} defaultValue={editing?.publicLine}/></label>
            <small>Only this line can be selected in Present. The reason stays private.</small>
            {points.filter(n=>n.id!==node).map(n=><label key={n.id}><input type="checkbox" name="also" value={n.id} defaultChecked={editing?.nodes.includes(n.id)}/> {n.key==='root'?'Goal':n.key} · {n.text}</label>)}
          </details>
          {draft&&<small>Save the tree to keep these changes.</small>}
          <button type="submit" disabled={busy||!selected}>{editing?'Update blocker':draft?'Add to tree':'Save blocker'}</button>
          <button type="button" disabled={busy} onClick={()=>{edit(undefined);modal.current?.querySelector('form')?.reset();modal.current?.close();}}>Close</button>
        </form>
        {error&&<p role="alert">{error}</p>}
      </div>
    </dialog>
  </>;
}

export function Maturity({row,apply,next,opened}:{row:Stream;apply:Apply;next:()=>void;opened?:boolean}){
  const plan=row.plan,award=awardOf(plan);
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  const [editing,edit]=useState(false);
  const blockers=openBlocks(plan);
  async function save(change:()=>Partial<Plan>){
    if(busy)return;
    wait(true);fail('');
    try{await apply(change());edit(false);}
    catch(e){fail(e instanceof Error?e.message:'Could not save the level.');}
    finally{wait(false);}
  }
  return <details className="tp-level" open={opened||undefined}>
    <summary>{levelText(plan)||'Maturity goal'}</summary>
    <div className="tp-panel">
      {!award&&(!plan.target||editing)?<form onSubmit={e=>{
        e.preventDefault();
        const target=Number(new FormData(e.currentTarget).get('target'));
        void save(()=>({target}));
      }}>
        <label>Achieving this tree establishes Level<input type="number" name="target" min={1} max={999} required defaultValue={plan.target}/></label>
        <button disabled={busy}>Save target</button>
        {plan.target&&<button type="button" disabled={busy} onClick={()=>void save(()=>({target:undefined}))}>Remove target</button>}
      </form>:!award?<div>
        <button type="button" onClick={()=>edit(true)}>Change target</button>
        {blockers.length?<p>Review {blockers.length} open {blockers.length===1?'blocker':'blockers'} before confirming this level.</p>:
          !plan.conditions?.length?<p>Add the conditions that define this level.</p>:
          <details><summary>Review readiness</summary>
            <form onSubmit={e=>{
              e.preventDefault();
              const data=new FormData(e.currentTarget);
              void save(()=>({awards:confirmLevel(row,new Map(plan.conditions?.map(c=>[c.id,String(data.get(c.id)||'')])))}));
            }}>
              <p>What shows that each condition holds in practice? Record observations or references, including any conflicting evidence.</p>
              {plan.conditions.map(c=><label key={c.id}>{c.text}
                <textarea name={c.id} maxLength={360} required rows={2} placeholder="Evidence or reference"/>
              </label>)}
              <label><input type="checkbox" required/> I’ve checked the evidence and this standard holds.</label>
              <button disabled={busy}>Confirm Level {plan.target} achieved</button>
            </form>
          </details>}
      </div>:<>
        {needsReview(plan)?<p>The tree changed or a blocker is open. Review the previous decision.</p>:
          <button type="button" disabled={busy} onClick={next}>Create next tree</button>}
        <button type="button" disabled={busy} onClick={()=>{if(confirm('Return this tree to review and keep its dated achievement?'))
          void save(()=>({awards:plan.awards?.map(a=>a.id===award.id?{...a,withdrawn:new Date().toISOString()}:a)}));}}>Reopen for review</button>
      </>}
      {plan.awards?.map(a=><details key={a.id}><summary>Level {a.level} record · {a.at.slice(0,10)}</summary>
        <strong>{a.title}</strong>
        {a.withdrawn&&<p>Reopened {a.withdrawn.slice(0,10)}</p>}
        {a.basis.map(n=><div key={n.id}><b>{n.key==='root'?'Goal':n.key} · {n.text}</b><p>{a.checks.find(c=>c.id===n.id)?.proof}</p></div>)}
      </details>)}
      {error&&<p role="alert">{error}</p>}
    </div>
  </details>;
}
