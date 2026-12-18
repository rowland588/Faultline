import {useState} from 'react';
import {todayISO} from '../../lib/weeks';
import {TreeTalk,type TalkDraft} from './TreeTalk';
import {appendReading,type Reading} from './branchResults';
import {Materials} from './Materials';
import {record,saveWork,type Stream} from './tracker';
import type {MapPoint} from './strategyMap';

export type Discussion={draft:TalkDraft;history:string[];brief?:{title:string;body:string};saved?:string};
type Props={row:Stream;point:MapPoint;owner:string;client:string;session:Discussion;updated:(s:Stream)=>void;check:()=>Promise<boolean>};
export function BranchReview({row,point,owner,client,session,updated,check}:Props){
  const [paper,setPaper]=useState(session.brief);
  const edit=(next?:Discussion['brief'])=>{session.brief=next;setPaper(next);};
  const [issued,show]=useState(session.saved);
  const document=row.plan.materials?.find(m=>m.id===issued);
  const [consent,include]=useState(false);
  const [mode,setMode]=useState<'talk'|'measure'>();
  const [history,change]=useState(session.history);
  const last=history[history.length-1];
  const [busy,lock]=useState(false);
  const [error,fail]=useState('');
  const records=row.plan.readings||[];
  const options=records.filter(r=>r.node===point.id&&r.subject===point.text&&!r.baseline);
  const [baseId,select]=useState(options[options.length-1]?.id||'');
  const base=options.find(r=>r.id===baseId);
  const brief=JSON.stringify({customer:client,tree:row.title,purpose:row.plan.outcome,selectedBranch:point.text,
    grade:point.status,linkedWorkCount:point.work.length,measurementCount:point.results?.length||0,
    measurements:consent?point.results:null,
    findings:consent?point.proof.map(f=>f.excerpt).filter(Boolean):null,
    evidenceLinks:row.plan.evidenceLinks?.[point.id]?.length||0,
    agreements:row.plan.actions.filter(a=>a.condition===point.id).map(({due,done})=>({due,done}))});
  return <div className="sm-review">
    <div className="sm-tools">
      <button type="button" disabled={busy} aria-pressed={mode==='talk'} onClick={()=>setMode(mode==='talk'?undefined:'talk')}>Ask Luna</button>
      <button type="button" disabled={busy} aria-pressed={mode==='measure'} onClick={()=>setMode(mode==='measure'?undefined:'measure')}>Check impact</button>
    </div>
    {mode==='talk'&&!!(point.proof.length||point.results?.length)&&<label>
      <input type="checkbox" checked={consent} onChange={e=>include(e.target.checked)}/>
      Use this branch’s readings and finding extracts in AI replies
    </label>}
    {mode==='talk'&&<TreeTalk modelHistory={consent?history.filter(h=>!h.startsWith('Luna · ')||!point.proof.some(f=>h.includes(f.name))):history.filter(h=>h.startsWith('You · '))} plan={row.plan} title={point.text} selected={point.id} scope={row.id+'/'+point.id}
      draft={session.draft} brief={brief} checkSnapshot={check} history={history} setHistory={next=>{
        const values=typeof next==='function'?next(session.history):next;session.history=values;change(values);
      }} quickReview={command=>{
        if(/^(what changed|what has changed|show (me )?(the )?results)$/.test(command))
          return point.results?.join('\n')||'No comparable readings recorded for this branch yet. Start with a baseline.';
        if(/^(show (me )?(the )?evidence|what evidence do we have)$/.test(command))
          return point.proof.map(f=>f.name+' · '+(f.excerpt||'Open the original to check it.')).join('\n')||'No readable finding is linked to this branch.';
      }}/>}
    {mode==='talk'&&last?.startsWith('Luna · ')&&!paper&&<button type="button" onClick={()=>edit({
      title:point.text.slice(0,82),body:last.slice('Luna · '.length)
    })}>Make a brief from this reply</button>}
    {mode==='talk'&&paper&&<form onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      lock(true);fail('');
      try{
        if(!await check())throw Error('This branch changed. Reopen it before saving.');
        const item={id:crypto.randomUUID(),title:paper.title.trim(),pages:[{heading:paper.title.trim(),body:paper.body.trim(),question:'',answer:''}],
          origin:{node:point.id,subject:point.text,title:row.title+' / '+point.label,at:new Date().toISOString(),revision:row.revision,links:point.proof.length}};
        const plan=record({...row.plan,materials:[item,...row.plan.materials||[]]},'Branch brief · '+point.text);
        const saved=await saveWork(owner,client,row.title,plan,row);
        if(!saved.plan.materials?.some(m=>m.id===item.id))throw Error('Check Documents before trying again.');
        session.saved=item.id;show(item.id);updated(saved);edit();
      }catch(ex){fail(ex instanceof Error?ex.message:'Check Documents before trying again.');}
      finally{lock(false);}
    }}>
      <fieldset disabled={busy}>
        <legend>Private brief · review the wording</legend>
        <label>Brief title<input value={paper.title} required maxLength={82} onChange={e=>edit({...paper,title:e.target.value})}/></label>
        <label>Decision and next check<textarea rows={6} value={paper.body} required onChange={e=>edit({...paper,body:e.target.value})}/></label>
        <small>{paper.body.length} / 400 characters for one page</small>
        <div className="sm-tools"><button type="submit" disabled={!paper.title.trim()||!paper.body.trim()||paper.body.length>400}>Save to Documents</button>
          <button type="button" onClick={()=>edit()}>Cancel</button></div>
      </fieldset>
    </form>}
    {mode==='talk'&&document&&!paper&&<details><summary>Saved in Documents · {document.title}</summary><Materials items={[document]}/></details>}
    {row.plan.materials?.filter(m=>m.origin?.node===point.id&&!(mode==='talk'&&document===m&&!paper)).map(m=>{
      const hand=row.plan.handoffs?.find(h=>h.document===m.id&&h.node===point.id);
      return <details key={m.id}><summary>Branch document · {m.title}</summary>
        {hand&&<p>{hand.status} · {hand.who} · Return {hand.due}</p>}
        {m.origin?.subject!==point.text&&<p>Created for an earlier wording · {m.origin?.subject}</p>}
        <Materials items={[m]}/></details>;
    })}
    {mode==='measure'&&<form onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      const data=new FormData(e.currentTarget);
      const get=(key:string)=>String(data.get(key)||'').trim();
      const id=crypto.randomUUID();
      const reading:Reading={id,node:point.id,subject:point.text,date:get('date'),amount:Number(get('amount')),
        exposure:Number(get('exposure')),source:get('source'),change:get('change'),at:new Date().toISOString(),
        baseline:base?.id,metric:base?.metric??get('metric'),unit:base?.unit??get('unit'),per:base?.per??get('per'),
        basis:base?.basis??get('basis'),higher:base?.higher??(get('direction')==='higher')};
      lock(true);fail('');
      try{
        const readings=appendReading(records,reading,todayISO());
        const next=record({...row.plan,readings},'Recorded '+reading.metric+' · '+reading.date);
        const saved=await saveWork(owner,client,row.title,next,row);
        if(!saved.plan.readings?.some(r=>r.id===id))throw Error('Reading not confirmed. Reopen to check.');
        updated(saved);select(base?.id||id);setMode(undefined);
      }catch(ex){fail(ex instanceof Error?ex.message:'Reading not confirmed. Reopen to check.');}
      finally{lock(false);}
    }}>
      <fieldset disabled={busy}>
        <legend>Compare like for like</legend>
        {options.length>0&&<label>Compare with<select value={baseId} onChange={e=>select(e.target.value)}>
          <option value="">Start a new baseline</option>
          {options.map(r=><option key={r.id} value={r.id}>{r.metric} · {r.date} · {r.source}</option>)}</select></label>}
        {base?<><p>{base.metric} · {base.basis} · {base.amount} {base.unit} / {base.exposure} {base.per}</p>
          <label>What changed?<input name="change" required maxLength={240}/></label>
          <label><input type="checkbox" required/> Same product, process and measurement basis</label></>:<>
          <label>Measure<input name="metric" placeholder="Waste" required maxLength={80}/></label>
          <label>Unit<input name="unit" required placeholder="kg" maxLength={32}/></label>
          <label>Compare per<input name="per" required placeholder="tonne produced" maxLength={50}/></label>
          <label>Better direction<select name="direction" required defaultValue=""><option value="">Choose direction</option><option value="lower">Lower</option><option value="higher">Higher</option></select></label>
          <label>Comparison basis<input name="basis" required placeholder="Line, product and operating conditions" maxLength={220}/></label>
        </>}
        <label>Observation date<input type="date" name="date" required max={todayISO()} defaultValue={todayISO()}/></label>
        <label>Measured amount {base&&'('+base.unit+')'}<input name="amount" required type="number" min="0" step="any"/></label>
        <label>Exposure {base?'('+base.per+')':'(total production or time)'}<input name="exposure" required type="number" min="0" step="any"/></label>
        <label>Source reference<input name="source" required maxLength={160}/></label>
        <button type="submit" className="sm-cta">{busy?'Saving…':base?'Save comparison':'Save baseline'}</button>
      </fieldset>
    </form>}
    {error&&<small role="alert">{error}</small>}
  </div>;
}
