import { FACTORY_SCIENCE } from './filmLibrary';
import type { DashboardRecipe } from './dashboardTracking';

export interface BoardPage {
  name: string;
  results: string[];
  films: string[];
  layout?: 'analysis' | 'briefing' | 'wallboard';
  steps?: string[];
}
export type BoardEdit =
  | { op: 'create' | 'remove'; page: string }
  | { op: 'move' | 'film' | 'layout' | 'diagram' | 'rename'; page: string; subject: string };

const clean = (s: string) => s.trim().replace(/^["“]|["”]$/g, '').trim();
const key = (s: string) => clean(s).toLocaleLowerCase();

/** Only direct commands change a saved board. Preserve workbook names and chart titles verbatim. */
export function readBoardEdit(words: string): BoardEdit | undefined {
  const ask = words.trim().replace(/^luna[, ]+/i, '').replace(/^please\s+/i, '').replace(/[.!]$/, '').trim();
  const layout=/^(?:set|change) (?:the )?page (.+?) to (analysis|briefing|wallboard)(?: layout)?$/i.exec(ask);
  if (layout) return {op:'layout',page:clean(layout[1]),subject:key(layout[2])};
  const rename=/^rename (?:the )?page (.+?) to (.+)$/i.exec(ask);
  if (rename) return {op:'rename',page:clean(rename[1]),subject:clean(rename[2])};
  const diagram=/^add (?:a )?process diagram to (?:the )?page (.+?)\s*:\s*(.+)$/i.exec(ask);
  if (diagram) return {op:'diagram',page:clean(diagram[1]),subject:diagram[2]};
  const part = /^(create|add|remove|delete) (?:a |an |the |new )*(?:dashboard )?page (?:called |named )?(.+)$/i.exec(ask);
  if (part) return {op:/^(remove|delete)$/i.test(part[1]) ? 'remove' : 'create',page:clean(part[2])};
  const add = /^(move|put|add) (.+?) (?:to|on|onto|into) (?:a |the |its |new |separate )*(?:dashboard )?page (?:called |named )?(.+)$/i.exec(ask);
  if (!add) return;
  const film = /^(?:the )?(?:library )?(?:video|film)\s+(.+)$/i.exec(add[2]);
  return film ? {op:'film',subject:clean(film[1]),page:clean(add[3])}
    : {op:'move',subject:clean(add[2]),page:clean(add[3])};
}

export function composeBoard(recipe: DashboardRecipe, edit: BoardEdit, selected?: string): DashboardRecipe {
  const name = clean(edit.page);
  if (!name || name.length > 80 || Array.from(name).some(c => c.charCodeAt(0) < 32)) throw new Error('Choose a page name between 1 and 80 characters.');
  if (['overview','full analysis','sources'].includes(key(name))) throw new Error('Choose a different name. That page is built into this dashboard.');
  const pages = recipe.pages ?? [];
  const existing = pages.find(p => key(p.name) === key(name));
  if (edit.op === 'remove') {
    if (!existing) throw new Error('There is no custom page called '+name+'.');
    return {...recipe,pages:pages.filter(p=>p!==existing)};
  }
  const page = existing ?? {name,results:[],films:[]};
  let updated = page;
  let moved: string | undefined;
  if (edit.op === 'layout') {
    const layout=key(edit.subject);
    if (layout!=='analysis' && layout!=='briefing' && layout!=='wallboard') throw new Error('Choose analysis, briefing or wallboard.');
    updated={...page,layout};
  } else if (edit.op === 'diagram') {
    const steps=edit.subject.split(/\s*(?:→|->|\n)\s*/).map(clean).filter(Boolean);
    if (steps.length<2 || steps.length>12 || steps.some(step=>step.length>100)) throw new Error('Give two to twelve short process steps separated by arrows.');
    updated={...page,steps};
  } else if (edit.op === 'rename') {
    const target=clean(edit.subject);
    if (!existing || !target || target.length>80 || Array.from(target).some(c=>c.charCodeAt(0)<32) || ['overview','full analysis','sources'].includes(key(target)) || pages.some(p=>p!==page && key(p.name)===key(target))) throw new Error('Choose an existing custom page and an unused page name.');
    updated={...page,name:target};
  } else if (edit.op === 'move') {
    const subject = key(edit.subject);
    const matches = recipe.queries.filter(q => {
      if (q.id === edit.subject) return true;
      if (/^(?:it|this|that)(?: chart| panel| figure| workbook)?$/.test(subject)) return q.id === selected;
      const measures = Array.isArray(q.query.measures) ? q.query.measures : [];
      return [q.title,q.source.name,q.source.name.replace(/\.xlsx?$/i,''),...measures.map(m=>m?.column)]
        .some(v=>typeof v==='string' && key(v)===subject);
    });
    if (matches.length !== 1) throw new Error(matches.length ? 'Several results match. Open the intended figure and say “move this figure to page '+name+'”.' : 'Which result should I move? Choose a figure on this dashboard or give me its workbook name.');
    moved = matches[0].id;
    updated = {...page,results:[...new Set([...page.results,moved])]};
  } else if (edit.op === 'film') {
    const subject = key(edit.subject);
    const exact = FACTORY_SCIENCE.filter(f=>key(f.title)===subject || f.id===subject);
    const matches = exact.length ? exact : FACTORY_SCIENCE.filter(f=>subject.length>=3 && key(f.title).includes(subject));
    if (matches.length!==1) throw new Error(matches.length ? 'Several library films match. Give me the full film title.' : 'I could not find that title in Factory Science.');
    updated = {...page,films:[...new Set([...page.films,matches[0].id])]};
  }
  return {...recipe,pages:[...pages,...(existing ? [] : [page])].map(p=>p===page ? updated : moved ? {...p,results:p.results.filter(id=>id!==moved)} : p)};
}
