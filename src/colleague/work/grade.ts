import type {Plan} from './tracker';
export const stages=['Not started','In its infancy','In progress','In place','Daily practice','Sustained'] as const;
export type Grade={day:string;stage?:typeof stages[number];percent?:number;subject:string};
export function gradeFor(plan:Plan,id:string){
  const value=plan.grades?.[id];
  const subject=plan.conditions?.find(c=>c.id===id)?.text??plan.steps?.find(a=>a.id===id)?.what;
  if(!value||!subject?.trim()||value.subject!==subject.trim())return;
  return value;
}
export function gradeLabel(value?:Grade){
  if(!value)return '';
  return [value.percent!==undefined?value.percent+'%':'',value.stage].filter(Boolean).join(' · ');
}
