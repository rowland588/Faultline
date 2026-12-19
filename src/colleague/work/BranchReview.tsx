import {customerKey} from '../../lib/customers';
import {designReview} from './treeReview';
import {linkedPages,onBranch} from './materialBranches';
import {useState} from 'react';
import {todayISO} from '../../lib/weeks';
import {TreeTalk,type TalkDraft} from './TreeTalk';
import {briefPages,updatedBrief} from './branchBrief';
import {impactReview,localImpactQuestion} from './impactReview';
import {appendReading,correctReading,type ReadingKind,type Reading} from './branchResults';
import {Materials} from './Materials';
import {record,saveWork,type Stream} from './tracker';
import type {MapPoint} from './strategyMap';

export type Discussion={draft:TalkDraft;history:string[];since?:number;lastImpact?:string;brief?:{title:string;body:string;impact?:string};saved?:string};
type Props={row:Stream;point:MapPoint;owner:string;client:string;session:Discussion;updated:(s:Stream)=>void;check:()=>Promise<boolean>};
export function BranchReview({row,point,owner,client,session,updated,check}:Props){
  const [paper,setPaper]=useState(session.brief);
  const edit=(next?:Discussion['brief'])=>{session.brief=next;setPaper(next);};
  const pages=paper?briefPages(paper.title,paper.body):[];
  const [issued,show]=useState(session.saved);
  const document=row.plan.materials?.find(m=>m.id===issued);
  const [consent,include]=useState(false);
  const [mode,setMode]=useState<'talk'|'measure'>();
  const [history,change]=useState(session.history);
  const recent=history.slice(session.since||0);
  const last=recent[recent.length-1];
  const [busy,lock]=useState(false);
  const [error,fail]=useState('');
  const records=row.plan.readings||[];
  const here=records.filter(r=>r.node===point.id&&r.subject===point.text);
  const currentImpact=paper?.impact?impactReview(records,point.id,point.text):undefined;
  const stale=paper?.impact&&currentImpact!==paper.impact;
  const revised=paper?.impact&&currentImpact&&stale?updatedBrief(paper.body,paper.impact,currentImpact):undefined;
  const options=here.filter(r=>!r.baseline);
  const [amendId,amend]=useState('');
  const target=here.find(r=>r.id===amendId);
  const [proposedBasis,setBasis]=useState('');
  const linked=target?here.filter(r=>target.baseline?r.id===target.baseline:r.baseline===target.id):[];
  const mismatch=linked.some(r=>r.basis!==proposedBasis.trim());
  const revisions=here.flatMap(r=>(r.revisions||[]).map(old=>({r,old})));
  const [baseId,select]=useState(options[options.length-1]?.id||'');
  const base=options.find(r=>r.id===baseId);
  const brief=JSON.stringify({customer:client,tree:row.title,purpose:row.plan.outcome,selectedBranch:point.text,
    grade:point.status,linkedWorkCount:point.work.length,measurementCount:point.results?.length||0,
    measurements:consent?point.results:null,
    comparison:consent&&here.length?impactReview(records,point.id,point.text):null,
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
    {mode==='talk'&&<TreeTalk design={words=>designReview([row],owner,customerKey(client),words,recent,point.id)} modelHistory={consent?recent.filter(h=>!h.startsWith('Luna · ')||!point.proof.some(f=>h.includes(f.name))):recent.filter(h=>h.startsWith('You · '))} plan={row.plan} title={point.text} selected={point.id} scope={row.id+'/'+point.id}
      draft={session.draft} brief={brief} checkSnapshot={check} history={history} setHistory={next=>{
        const values=typeof next==='function'?next(session.history):next;session.history=values;change(values);
      }} quickReview={command=>{
        session.lastImpact=localImpactQuestion(command)?impactReview(records,point.id,point.text):undefined;
        if(session.lastImpact)return session.lastImpact;
        if(/^(show (me )?(the )?evidence|what evidence do we have)$/.test(command))
          return point.proof.map(f=>f.name+' · '+(f.excerpt||'Open the original to check it.')).join('\n')||'No readable finding is linked to this branch.';
      }}/>}
    {mode==='talk'&&last?.startsWith('Luna · ')&&!paper&&<button type="button" onClick={()=>edit({
      title:point.text.slice(0,82),body:last.slice('Luna · '.length),
      impact:last==='Luna · '+session.lastImpact?session.lastImpact:undefined
    })}>Make a brief from this reply</button>}
    {mode==='talk'&&paper&&<form onSubmit={async e=>{
      e.preventDefault();if(busy||stale)return;
      lock(true);fail('');
      try{
        if(!await check())throw Error('This branch changed. Reopen it before saving.');
        if(!pages.length)throw Error('Review the length of the brief before saving.');
        const item={id:crypto.randomUUID(),title:paper.title.trim(),pages,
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
        {stale&&<div>
          <p role="alert">The readings changed. Review the latest check before saving.</p>
          <p className="sm-latest">{currentImpact}</p>
          {revised!==undefined?<button type="button" onClick={()=>edit({...paper,body:revised,impact:currentImpact})}>
            Update the calculation and keep my notes
          </button>:<button type="button" disabled={!paper.body.trim()} onClick={()=>edit({...paper,impact:currentImpact})}>
            I’ve checked my wording against these results
          </button>}
        </div>}
        <small>{!paper.body.trim()?'Add the decision and next check.':pages.length?
          pages.length+(pages.length===1?' section':' sections')+' in one document':
          'Shorten the brief or split long text into words. Each document can hold ten sections of 400 characters.'}</small>
        <div className="sm-tools"><button type="submit" disabled={!!stale||!paper.title.trim()||!pages.length}>Save to Documents</button>
          <button type="button" onClick={()=>edit()}>Cancel</button></div>
      </fieldset>
    </form>}
    {mode==='talk'&&document&&!paper&&<details><summary>Saved in Documents · {document.title}</summary><Materials items={[document]}/></details>}
    {row.plan.materials?.filter(m=>onBranch(m,point.id)&&!(mode==='talk'&&document===m&&!paper)).map(m=>{
      const hand=row.plan.handoffs?.find(h=>h.document===m.id&&h.node===point.id);
      return <details key={point.id+':'+m.id}><summary>Branch document · {m.title}</summary>
        {hand&&<p>{hand.status} · {hand.who} · Return {hand.due}</p>}
        {linkedPages(m,point.id).map(l=><p key={l.page}>Page {l.page+1} · {m.pages[l.page].heading}
          {l.subject!==point.text&&<small>Created for an earlier wording · {l.subject}</small>}</p>)}
        {m.origin?.node===point.id&&m.origin?.subject!==point.text&&<p>Created for an earlier wording · {m.origin?.subject}</p>}
        <Materials items={[m]}/></details>;
    })}
    {mode==='measure'&&here.length>0&&<label>Record or correct<select aria-label="Record or correct" value={amendId} disabled={busy} onChange={e=>{amend(e.target.value);setBasis(here.find(r=>r.id===e.target.value)?.basis||'');fail('');}}>
      <option value="">New reading</option>
      {here.map(r=><option key={r.id} value={r.id}>Correct · {r.date} · {r.source} · {r.amount} {r.unit} / {r.exposure} {r.per}</option>)}
    </select></label>}
    {mode==='measure'&&<form key={amendId} onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      const data=new FormData(e.currentTarget);
      const get=(key:string)=>String(data.get(key)||'').trim();
      const id=crypto.randomUUID();
      const reading:Reading={id,kind:get('kind') as ReadingKind,node:point.id,subject:point.text,date:get('date'),amount:Number(get('amount')),
        exposure:Number(get('exposure')),source:get('source'),change:get('change'),at:new Date().toISOString(),
        baseline:base?.id,metric:base?.metric??get('metric'),unit:base?.unit??get('unit'),per:base?.per??get('per'),
        basis:base?.basis??get('basis'),higher:base?.higher??(get('direction')==='higher')};
      lock(true);fail('');
      try{
        if(target&&!await check())throw Error('The reading changed. Reopen the branch before correcting it.');
        const readings=target?correctReading(records,target.id,{...reading,basis:get('basis'),why:get('why')}):appendReading(records,reading,todayISO());
        const current=readings.find(r=>r.id===(target?.id||id));
        if(!current)throw Error('Reopen the branch and check the reading before saving.');
        const next=record({...row.plan,readings},(target?'Corrected ':'Recorded ')+current.metric+' · '+current.date);
        const saved=await saveWork(owner,client,row.title,next,row);
        if(!saved.plan.readings?.some(r=>r.id===current.id&&r.at===current.at&&r.amount===current.amount&&r.exposure===current.exposure&&
          r.source===current.source&&r.basis===current.basis&&r.kind===current.kind&&r.revisions?.length===current.revisions?.length))
          throw Error('Reading not confirmed. Reopen to check.');
        session.since=session.history.length;
        include(false);amend('');updated(saved);select(current.baseline||current.id);setMode(undefined);
      }catch(ex){fail(ex instanceof Error?ex.message:'Reading not confirmed. Reopen to check.');}
      finally{lock(false);}
    }}>
      <fieldset disabled={busy}>
        <legend>Compare like for like</legend>
        {target?<><p>{target.metric} · {target.date}. The original stays in private history.</p>
          <label>Comparison basis<input name="basis" required maxLength={220} value={proposedBasis} onChange={e=>setBasis(e.target.value)}/></label>
          {mismatch&&<p role="status">Different basis. Only matching readings will be compared. The other records stay unchanged.</p>}
          <label>Reason for correction · private<input name="why" required maxLength={180}/></label></>:<>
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
        </>}
        <label>Evidence type<select name="kind" defaultValue={target?.kind||'Measured'}>
          <option>Measured</option><option>Observation</option><option>Reported estimate</option>
        </select></label>
        <label>Measured amount or estimate {(target||base)&&'('+(target||base)?.unit+')'}<input name="amount" required type="number" defaultValue={target?.amount} min="0" step="any"/></label>
        <label>Exposure {(target||base)?'('+(target||base)?.per+')':'(total production or time)'}<input name="exposure" required type="number" defaultValue={target?.exposure} min="0" step="any"/></label>
        <label>Source reference<input name="source" required maxLength={160} defaultValue={target?.source}/></label>
        <button type="submit" className="sm-cta">{busy?'Saving…':target?'Save correction':base?'Save comparison':'Save baseline'}</button>
      </fieldset>
    </form>}
    {mode==='measure'&&revisions.length>0&&<details><summary>Private correction history</summary>
      {revisions.map(({r,old},i)=><p key={i}>{r.metric} · {r.date} · {old.source} · {old.basis||'Previous basis not recorded'} · {old.kind||'Measured'} · {old.amount} {r.unit} / {old.exposure} {r.per} · {old.why}</p>)}
    </details>}
    {error&&<small role="alert">{error}</small>}
  </div>;
}
