import {branchRows} from './branches';
import type {Plan} from './tracker';

export function MergedTree({plan}:{plan:Plan}){
  return <figure aria-label="Combined Lever Tree" tabIndex={0} className="wa-combined">
    <figcaption>
      {plan.outcome}
    </figcaption>
    <ol>
      {(plan.conditions??[]).map((c,i)=>{
        const steps=branchRows(plan.steps??[],c.id);
        return <li key={c.id}>
          <strong>{i+1} · {c.text}</strong>
          {!!steps.length&&<ol>
            {steps.map(({node,path})=><li key={node.id} data-depth={Math.min(4,path.split('.').length)}>
              <b>{i+1}.{path}</b>{' '}{node.what}
            </li>)}
          </ol>}
        </li>;
      })}
    </ol>
  </figure>;
}
