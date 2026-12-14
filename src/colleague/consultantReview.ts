import {explorationOn,exploreSlice,trackingSlice} from './dashboardView';
import type {HtmlArtifact} from './htmlArtifacts';

/** Accept only the figures of one complete operations table. Never copy its HTML,
 * narration, sources, private discussion or dashboard metadata to the client. */
type Row = { line:string; actual:number; plan:number; minutes:number|null };
export type Review = { lead:string; rows:Row[]; stops:boolean };
const fmt = (v:number) => v.toLocaleString('en-GB',{maximumFractionDigits:2});
const quantity = (s:string) => /^\d+(?:\.\d+)?$/.test(s) ? Number(s) : NaN;

export function readReview(html:string):Review|undefined {
  if (!html.includes('data-operations-review')) return;
  const template=document.createElement('template');
  template.innerHTML=html;
  const panels=template.content.querySelectorAll('[data-operations-review]');
  if (panels.length!==1) return;
  const panel=panels[0];
  const lead=panel.querySelector('.slide-body > p:first-child > strong')?.textContent?.trim() ?? '';
  const unit=/^[\d,.]+ of [\d,.]+ (units|packs|cases|pieces|bottles) produced \([\d,.]+% of plan\)\.$/.exec(lead)?.[1];
  if (!unit) return;
  const rows:Row[]=[];
  const table=panel.querySelectorAll('details table');
  if(table.length!==1) return;
  const body=Array.from(table[0].querySelectorAll<HTMLTableRowElement>('tbody tr'));
  if(!body.length) return;
  const width=body[0].cells.length;
  if(width!==4 && width!==5) return;
  for(const tr of body){
    if(tr.cells.length!==width) return;
    const [line,a,p,d,m]=Array.from(tr.cells,c=>c.textContent?.trim() ?? '');
    const actual=quantity(a), plan=quantity(p);
    const minutes=width===4 || m==='No event recorded' ? null : quantity(m);
    if(!line || !Number.isFinite(actual+plan) || Number(d)!==actual-plan ||
       (minutes!==null && !Number.isFinite(minutes))) return;
    rows.push({line,actual,plan,minutes});
  }
  const actual=rows.reduce((s,r)=>s+r.actual,0), plan=rows.reduce((s,r)=>s+r.plan,0);
  if(plan<=0 || lead!==fmt(actual)+' of '+fmt(plan)+' '+unit+' produced ('+fmt(actual/plan*100)+'% of plan).') return;
  return {lead,rows,stops:width===5};
}

export function approvedReview(review:Review, includeLines:boolean):Review {
  return {lead:review.lead,stops:includeLines && review.stops,
    rows:includeLines ? review.rows.map(({line,actual,plan,minutes})=>({line,actual,plan,minutes})) : []};
}

export function challengeFor(review:Review){
  const deficit=Math.max(...review.rows.map(r=>r.plan-r.actual));
  const time=Math.max(...review.rows.map(r=>r.minutes ?? 0));
  const missed=review.rows.filter(r=>r.plan-r.actual===deficit).map(r=>r.line);
  const stopped=review.rows.filter(r=>r.minutes===time).map(r=>r.line);
  if(deficit<=0) return 'Every displayed line met or exceeded plan. Check whether overtime or a different mix helped before assuming the result will hold.';
  const start=missed.join(', ')+' had the largest shortfall ('+fmt(deficit)+'). ';
  if(time===0) return start+'Check event coverage and planned run hours before drawing a conclusion about downtime.';
  if(!missed.some(line=>stopped.includes(line))) return start+stopped.join(', ')+' had the most recorded stop time. Compare run hours, product mix and speed loss before attributing the gap to stops.';
  return start+'The largest recorded stop total overlaps that shortfall. Check timestamps, expected speed and product mix before claiming a cause.';
}

// Derive scope from the same rendered edition as the figures. Do not send
// raw column names, values or query text to an audience.
export function reviewCoverage(artifact:HtmlArtifact) {
  const {recipe,viewState}=artifact;
  const slice=viewState && explorationOn(viewState) && artifact.viewHtml
    ? exploreSlice(recipe?.view,viewState) : trackingSlice(recipe?.view,viewState);
  const rules=recipe?.columnFilters?.filter(f=>f.value || f.range) ?? [];
  const restricted=rules.length>0 || !!recipe?.queries.some(q=>Array.isArray(q.query.filters) && q.query.filters.length>0);
  const labels:string[]=[];
  if(slice.line)labels.push('Selected line only');
  if(restricted)labels.push('Filtered workbook figures');
  if(rules.some(f=>f.resultId))labels.push('Filters differ by measure');
  if(viewState?.hiddenKpis?.length)labels.push('Some measures hidden');
  return {slice,notice:labels.join(' · ')};
}
