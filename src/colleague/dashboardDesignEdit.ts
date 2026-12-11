import { composeBoard, readBoardEdit, type BoardEdit } from './dashboardComposition';
import { readColumnEdit, type ColumnEdit } from './dashboardColumnFilter';
import {chartNow, type ChartType} from '../lib/data/outputs';
import type { DashboardRecipe } from './dashboardTracking';

export interface DashboardEdit { undoPages?:boolean; board?:BoardEdit; type?:ChartType; position?:'first'|'last'; dates?:boolean; column?:ColumnEdit }
export const multiPageEdit=(words:string)=>/\bpage\b/i.test(words) && /\b(?:and|then)\s+(?:then\s+)?(?:create|add|move|rename|put|set|change|remove|delete)\b/i.test(words);

/** Narrow, explicit edits can run without a model. Leave ordinary questions alone. */
export function dashboardEdit(words:string): DashboardEdit | undefined {
  if (/\b(?:do not|don't|never)\s+(?:change|switch|move|replace|use|make)\b/i.test(words)) return;
  // Send multi-step page requests to the composition tool as one transaction.
  if (multiPageEdit(words)) return;
  if (/^(?:luna[, ]+)?(?:please )?undo (?:the |my )?(?:last |previous )?(?:dashboard )?page (?:change|edit)[.! ]*$/i.test(words.trim())) return {undoPages:true};
  const board=readBoardEdit(words);
  if (board) return {board};
  const column=readColumnEdit(words);
  if(column) return {column};
  const dates = /\b(?:show|display|include|add|see)\b.*\bdate (?:range|ranges|window)\b/i.test(words);
  if (dates && !/\b(?:chart|move)\b/i.test(words)) return {dates:true};
  if (!/\b(?:change|switch|move|put|show|use|make|turn|we(?:'d| would) like)\b/i.test(words) || /^(?:what|why|how|would it|should)/i.test(words.trim())) return;
  const charts = [...words.matchAll(/\b(bar|column|line|pie|pareto)\s+(?:chart|graph)\b/gi)];
  const type = charts[charts.length - 1]?.[1]?.toLowerCase() as ChartType | undefined;
  const position = /\b(?:at |to |on )?the top\b|\bfirst\b/i.test(words) ? 'first' : /\bthe bottom\b|\blast\b/i.test(words) ? 'last' : undefined;
  if (!type && (!position || !/\b(?:move|put)\b/i.test(words))) return;
  if (type && !/\b(?:instead|switch|change|turn|make (?:it|that|this|the)|as a|use a|would like|we'd like|put|move)\b/i.test(words)) return;
  return {type,position,...(dates ? {dates:true} : {})};
}

export function reviseDashboard(recipe:DashboardRecipe, words:string, edit:DashboardEdit, selectedResult?:string): DashboardRecipe {
  if(edit.board) return composeBoard(recipe,edit.board,selectedResult);
  if(edit.column) {
    const {field,value,range,remove}=edit.column;
    const resultId=edit.column.selected ? selectedResult : edit.column.resultId;
    if ((edit.column.selected || resultId) && !recipe.queries.some(q=>q.id===resultId))
      throw new Error('Which figure should this filter apply to? Open its KPI card, then ask me again.');
    const matches=(rule:{field:string;resultId?:string})=>rule.field.toLowerCase()===field.toLowerCase() && rule.resultId===resultId;
    const rules=recipe.columnFilters ?? [];
    if(remove && !rules.some(matches)) throw new Error('This dashboard has no '+field+' filter to remove.');
    if(!remove && !range && value===undefined && rules.some(matches)) return recipe;
    const rest=rules.filter(rule=>!matches(rule));
    return {...recipe,columnFilters:remove ? rest : [...rest,{field,value,range,...(resultId ? {resultId} : {})}]};
  }
  if (edit.dates && !edit.type && !edit.position) return {...recipe,showDates:true};
  const cards = recipe.report.sections.filter(s=>!edit.type || s.chartId);
  const meaningful = (s:string) => s.toLowerCase().match(/[a-z0-9]+/g)?.filter(w=>!['chart','graph','the','from','line','show','table','by','of','a','to'].includes(w)) ?? [];
  const requested = new Set(meaningful(words));
  const rank = cards.map(card=>({card, score:meaningful(card.heading ?? '').filter(w=>requested.has(w)).length}));
  const best = Math.max(0,...rank.map(r=>r.score));
  const named = best ? rank.filter(r=>r.score === best).map(r=>r.card) : [];
  const current = selectedResult ? cards.filter(s=>s.resultId === selectedResult || s.evidence?.includes(selectedResult)) : [];
  const candidates = named.length ? named : current.length ? current : cards;
  if (candidates.length !== 1) throw new Error(cards.length ? 'Which panel should I change? ' + cards.map(s=>s.heading).join(', ') + '.' : 'This dashboard has no chart to change.');
  const card = candidates[0];
  const others = recipe.report.sections.filter(s=>s.id !== card.id);
  const sections = edit.position === 'first' ? [card,...others] : edit.position === 'last' ? [...others,card] : recipe.report.sections;
  const charts = recipe.charts.map(c=>edit.type && c.id === card.chartId ? {...c,versions:[{...chartNow(c),type:edit.type}]} : c);
  return {...recipe,...(edit.dates ? {showDates:true} : {}),report:{...recipe.report,sections},charts};
}


/** One checkpoint per successful composition, regardless of how many operations it contains.
 * Only page descriptors are kept, so undo always reads the current workbook editions. */
export function applyDashboardEdits(recipe:DashboardRecipe, changes:readonly {words:string;edit:DashboardEdit;selectedResult?:string}[]):DashboardRecipe {
  if (changes.some(c=>c.edit.undoPages)) {
    if (changes.length!==1) throw new Error('Undo the last page change on its own.');
    const history=recipe.pageHistory ?? [];
    if (!history.length) throw new Error('There is no earlier page layout to restore.');
    return {...recipe,pages:history[history.length-1],pageHistory:history.slice(0,-1)};
  }
  const updated=changes.reduce((draft,c)=>reviseDashboard(draft,c.words,c.edit,c.selectedResult),recipe);
  if (changes.some(c=>c.edit.board) && JSON.stringify(updated.pages ?? [])!==JSON.stringify(recipe.pages ?? [])) {
    return {...updated,pageHistory:[...(recipe.pageHistory ?? []).slice(-7),recipe.pages ?? []]};
  }
  return updated;
}
