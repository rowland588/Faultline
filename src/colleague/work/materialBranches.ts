import {pageVisual} from './pageVisual';
import {outline} from './branches';
import type {Material} from './workAdvice';
import type {Plan} from './tracker';

// A document has one issuing branch and one edition. Other branches can
// point into the same edition. They cannot issue or receive it on its behalf.
export type PageLink={page:number;node:string;subject:string};
type Source={at?:unknown;heading?:unknown};
export function pageLinks(plan:Plan,pages:Source[],previous?:Material):PageLink[]{
  const nodes=outline(plan);
  const links:PageLink[]=[];
  for(const [index,page] of pages.entries()){
    const prior=previous?.pages.filter(p=>p.heading===page.heading);
    const previousIndex=prior?.length===1&&pages.filter(p=>p.heading===page.heading).length===1&&previous?previous.pages.indexOf(prior[0]):-1;
    const old=previous?.origin?.pages?.find(x=>x.page===previousIndex);
    const matches=nodes.filter(n=>page.at===undefined?
      old&&n.id===old.node&&n.text===old.subject:
      typeof page.at==='string'&&page.at.trim()===n.key);
    if(matches.length===1&&matches[0].id!=='purpose'){
      const {id,text}=matches[0];
      links.push({page:index,node:id,subject:text});
    }
  }
  return links;
}

export function linkedPages(item:Material,node:string){
  return item.origin?.pages?.filter(link=>link.node===node&&item.pages[link.page])||[];
}
export function onBranch(item:Material,node:string){
  return item.origin?.node===node||linkedPages(item,node).length>0;
}
export function revisionPages(item:Material,plan:Plan,draft=false){
  const nodes=outline(plan);
  return item.pages.map((page,i)=>{
    const {heading,body,question,answer}=page;
    const link=item.origin?.pages?.find(l=>l.page===i);
    const at=link&&nodes.find(n=>n.id===link.node&&n.text===link.subject)?.key;
    return {heading,body,...pageVisual(page),question,...(draft&&answer?{answer}:{}),...(at?{at}:{})};
  });
}

export function needsPlacement(request:string){
  return /\b(?:link|attach|connect|map|file|place|tie)\w*\b.{0,120}\b(?:branches|steps|conditions)\b/is.test(request);
}


// A correction may arrive as just the affected pages. Only patch an
// unambiguous subset. A branch can hold several pages, so is not a page ID.
export function patchPages(prior:ReturnType<typeof revisionPages>,changes:Source[],validated:Material['pages']){
  const key=(s:unknown)=>typeof s==='string'?s.trim().toLowerCase():'';
  const result:Array<Material['pages'][number]&{at?:string}>=prior.map(p=>({...p,answer:p.answer??''}));
  const seen=new Set<number>();
  for(const [index,page] of changes.entries()){
    const heading=key(page?.heading);
    const i=prior.findIndex(p=>key(p.heading)===heading);
    if(!heading||i<0||seen.has(i)||prior.filter(p=>key(p.heading)===heading).length!==1)return;
    if(page.at!==undefined&&page.at!==prior[i].at)return;
    result[i]={...validated[index],at:prior[i].at};
    seen.add(i);
  }
  return result;
}
