import {pageVisual} from './pageVisual';
import type {Material} from './workAdvice';

type Page = Material['pages'][number];
export type Publication = {
  title: string;
  reference: string;
  audience: 'private' | 'client';
  pages: Page[];
};

// Only a short edition reference leaves the workspace. A source title may
// itself name a private investigation, customer or person.
export function edition(item: Material) {
  const source = item.origin;
  const date = source?.at.slice(0,10);
  const ref = item.id.replace(/-/g,'').slice(0,8).toUpperCase();
  return [source ? 'Revision '+source.revision : 'Saved edition',date,ref].filter(Boolean).join(' · ');
}

export function trainerCopy(item: Material): Publication {
  const pages=item.pages.map(({steps,columns,board,...page})=>({
    ...page,...pageVisual({heading:page.heading,body:page.body,steps,columns,board}),
  }));
  return {title:item.title, reference:edition(item), audience:'private', pages};
}

// Construct a standalone value, with no reference back to a workstream,
// answer key, notes or unselected pages. Never spread a stored page here.
export function clientCopy(item: Material, title: string, selected: readonly number[]): Publication | undefined {
  const name = title.trim();
  if (!name || name.length>95 || !selected.length ||
      selected.some(i=>!Number.isInteger(i)||!item.pages[i])) return;
  const pages = item.pages.flatMap((p,i) => selected.includes(i) ?
    [{heading:p.heading,body:p.body,question:p.question,answer:'',...pageVisual(p)}] : []);
  return {title:name,reference:edition(item),audience:'client',pages};
}

export function sheets(copy: Publication) {
  const groups:{from:number;pages:Page[]}[]=[];
  // Keep the whole writable table or visual sequence on one physical page.
  // Balance consecutive text-only pages as before.
  let start=0;
  function flush(end:number){
    const count=Math.ceil((end-start)/4);
    for(let i=0;i<count;i++){
      const from=start+Math.ceil(i*(end-start)/count);
      groups.push({from,pages:copy.pages.slice(from,start+Math.ceil((i+1)*(end-start)/count))});
    }
  }
  copy.pages.forEach((p,i)=>{
    if(!p.columns&&!p.steps&&!p.board)return;
    flush(i);
    groups.push({from:i,pages:[p]});
    start=i+1;
  });
  flush(copy.pages.length);
  return groups;
}
