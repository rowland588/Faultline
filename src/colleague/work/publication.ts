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
  return {title:item.title, reference:edition(item), audience:'private', pages:item.pages};
}

// Construct a standalone value, with no reference back to a workstream,
// answer key, notes or unselected pages. Never spread a stored page here.
export function clientCopy(item: Material, title: string, selected: readonly number[]): Publication | undefined {
  const name = title.trim();
  if (!name || name.length>95 || !selected.length ||
      selected.some(i=>!Number.isInteger(i)||!item.pages[i])) return;
  const pages = item.pages.flatMap(({heading,body,question}, i) =>
    selected.includes(i) ? [{heading,body,question,answer:''}] : []);
  return {title:name,reference:edition(item),audience:'client',pages};
}

export function sheets(copy: Publication) {
  const count = Math.ceil(copy.pages.length / 4);
  const pages = copy.pages;
  return Array.from({length:count},(_,i)=>{
    const from = Math.ceil(i * pages.length/count);
    return {from, pages:pages.slice(from,Math.ceil((i+1)*pages.length/count))};
  });
}
