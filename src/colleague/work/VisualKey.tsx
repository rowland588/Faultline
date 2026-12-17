import {pageVisual} from './pageVisual';
import type {Material} from './workAdvice';

export function VisualKey({page}:{page:Material['pages'][number]}) {
  const {steps,columns}=pageVisual(page);
  if(!steps&&!columns)return null;
  return <span style={{display:'block',overflowWrap:'anywhere',marginBlock:8}}>
    <strong>{steps?'Sequence':'Recording sheet'}</strong>
    {(steps??columns)?.map((label,i)=><span key={i} style={{display:'block'}}>{i+1} · {label}</span>)}
  </span>;
}
