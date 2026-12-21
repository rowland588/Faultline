import {branchRows} from './branches';
import type {Plan} from './tracker';

export function MergedTree({plan}:{plan:Plan}){
  return <figure aria-label="Combined Lever Tree" tabIndex={0} style={{margin:'10px 0',maxHeight:'48dvh',overflow:'auto',overflowWrap:'anywhere',lineHeight:1.4}}>
    <figcaption style={{background:'#075f68',color:'white',padding:'10px 12px',borderRadius:8,fontWeight:600}}>
      {plan.outcome}
    </figcaption>
    <ol style={{listStyle:'none',margin:0,padding:'0 0 0 8px',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,15rem),1fr))',columnGap:12}}>
      {(plan.conditions??[]).map((c,i)=>{
        const steps=branchRows(plan.steps??[],c.id);
        return <li key={c.id} style={{borderInlineStart:'2px solid var(--line)',padding:'12px 0 0 10px',minWidth:0}}>
          <strong style={{display:'block',background:'var(--bg)',padding:'8px 10px',borderInlineStart:'4px solid var(--accent)',borderRadius:6}}>{i+1} · {c.text}</strong>
          {!!steps.length&&<ol style={{listStyle:'none',margin:'0 0 0 6px',padding:0}}>
            {steps.map(({node,path})=><li key={node.id} style={{marginInlineStart:Math.min(4,path.split('.').length-1)*10,padding:'6px 0 2px 8px',borderInlineStart:'2px solid var(--line)'}}>
              <b style={{color:'var(--accent)'}}>{i+1}.{path}</b>{' '}{node.what}
            </li>)}
          </ol>}
        </li>;
      })}
    </ol>
  </figure>;
}
