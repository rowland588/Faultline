import {branchReturns} from './studyReview';
import {StudyReview} from './StudyReviewPanel';
import {useState,useEffect} from 'react';
import type {Stream} from './tracker';
import type {Finding} from './collection';
import {indexFor} from './workspaceLinks';
import {findingBranches} from './objectives';

// Titles and excerpts are displayed locally. Selection is temporary and
// distinct from a saved link, proof of an outcome or consent to present.
export function ObjectiveEvidence({owner,client,row,node,selected,choose,disabled}:{
  owner:string;client:string;row:Stream;node:string;selected:Finding[];choose:(next:Finding[])=>void;disabled:boolean;
}){
  const [available,show]=useState<Finding[]>();
  const [query,search]=useState('');
  const [failed,report]=useState(false);
  useEffect(()=>{
    let active=true;
    void indexFor(owner,client,[]).then(index=>{if(active)show(index.findings);})
      .catch(()=>{if(active)report(true);});
    return ()=>{active=false;};
  },[client,owner]);
  if(failed)return <small>Can’t check Evidence. Refresh before using a finding.</small>;
  if(!available)return <small>Checking evidence…</small>;
  const attached=Object.values(row.plan.evidenceLinks||{}).flat();
  const linked=available.filter(f=>attached.includes(f.key));
  const missing=attached.some(k=>!available.some(f=>f.key===k));
  if(!available.length&&!missing)return null;
  const list=[...linked,...available.filter(f=>!attached.includes(f.key))].filter(f=>
    (f.name+' '+(f.folder||'')).toLowerCase().includes(query.toLowerCase()));
  const returns=branchReturns(row,node,linked);
  const latest=returns[0];
  const using=latest&&selected.some(f=>f.key===latest.key);
  return <>{latest?.receipt&&<section className="study-follow" aria-label="Latest returned study">
    <small>{returns.length>1?'Most recently filed · ':''}{latest.name}</small>
    <StudyReview receipt={latest.receipt}/>
    <button type="button" disabled={disabled||(!using&&selected.length>=3)} aria-pressed={using}
      onClick={()=>choose(using?selected.filter(x=>x.key!==latest.key):[...selected,latest])}>
      {using?'Remove from chat context':'Use these readings in chat'}</button>
  </section>}
  <details className="obj-proof">
    <summary>Evidence · {linked.length} linked{selected.length?' · '+selected.length+' selected':''}</summary>
    {missing&&<p>A linked finding is unavailable. Check the saved evidence.</p>}
    <p>Choose excerpts to use with Luna. To link one, tell Luna which branch it supports. Review before saving.</p>
    {available.length>5&&<input type="search" aria-label="Find evidence for this objective" placeholder="Search findings or folders" value={query} onChange={e=>search(e.target.value)}/>}
    {list.slice(0,20).map(f=>{
      const checked=selected.some(x=>x.key===f.key);
      const branches=findingBranches(row.plan,f.key);
      return <label key={f.key}><input type="checkbox" checked={checked} aria-label={'Use finding · '+f.name}
        disabled={disabled||(!checked&&selected.length>=3)}
        onChange={()=>choose(checked?selected.filter(x=>x.key!==f.key):[...selected,f])}/>
        <span><b>{f.name}</b> · {branches.length?'Linked to '+branches.join(', '):f.folder||'Available to link'}
          <small>{f.excerpt||'Title only. The file will stay private.'}</small></span>
      </label>;
    })}
    {list.length>20&&<small>Showing the first 20. Search to narrow the list.</small>}
    {!list.length&&<small>No available findings match.</small>}
    {!!selected.length&&<button type="button" disabled={disabled} onClick={()=>choose([])}>Clear selection</button>}
  </details></>;
}
