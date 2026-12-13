import type { DataResult } from './outputs';

/** Pair additive quantities only when both headings explicitly name the same unit. */
export function productionQuantity(name: string) {
  const words = name.toLowerCase().trim().replace(/[_-]+/g, ' ').split(/\s+/);
  if (words.length !== 2) return;
  const unit = words.find(w => /^(units?|packs?|cases?|pieces?|bottles?)$/.test(w));
  if (!unit) return;
  const role = words.find(w => w !== unit);
  const kind = /^(actual|good|produced|completed)$/.test(role ?? '') ? 'actual'
    : /^(planned|plan|target|budgeted)$/.test(role ?? '') ? 'plan' : undefined;
  if (kind) return {kind, unit:unit.replace(/s$/, '')};
}

export function productionPair(columns: readonly string[]) {
  const actuals = columns.filter(name => productionQuantity(name)?.kind === 'actual');
  const plans = columns.filter(name => productionQuantity(name)?.kind === 'plan');
  if (actuals.length !== 1 || plans.length !== 1) return;
  const unit = productionQuantity(actuals[0])?.unit;
  if (unit && unit === productionQuantity(plans[0])?.unit) return {actual:actuals[0], plan:plans[0], unit};
}

export const lineAxis = /^(?:(?:production|packing) )?line(?: name| id| number)?$/i;
export const siteAxis = /^(?:site|plant|factory)(?: name| id| code)?$/i;
const fmt = (n:number) => n.toLocaleString('en-GB',{maximumFractionDigits:2});

function lineReading(r:DataResult, indices:number[]) {
  const q = r.result;
  const line = q.groupBy.findIndex(label => lineAxis.test(label));
  const date = q.groupBy.findIndex(label => / by (?:day|week|month|year)$/i.test(label));
  const site = q.groupBy.findIndex(label => siteAxis.test(label));
  const labels = new Map<string, string>();
  if (line < 0 || q.groupBy.length !== 1 + Number(date >= 0) + Number(site >= 0) || !q.rowsMatched || !q.groups.length
    || q.top || q.only || q.groups.length !== q.groupsTotal || q.notes.some(note=>/rest were not counted/i.test(note))
    || q.skipped.some(s=>s.count && indices.some(i=>q.measures[i]===s.measure))) return;
  const lines = new Map<string, number[]>(), periods = new Set<string>();
  const linePeriods = new Set<string>();
  for (const group of q.groups) {
    const name = group.key[line]?.trim();
    const location = site >= 0 ? group.key[site]?.trim() : undefined;
    if (!name || name === '(blank)' || (site >= 0 && (!location || location === '(blank)'))) return;
    const key = JSON.stringify([location ?? null, name]);
    labels.set(key, location ? location + ' · ' + name : name);
    const values = lines.get(key) ?? indices.map(()=>0);
    for (const [j,index] of indices.entries()) {
      const value = group.values[index];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return;
      values[j] += value;
    }
    lines.set(key,values);
    if (date >= 0) {
      const period=group.key[date];
      if (!period || period==='(blank)') return;
      periods.add(period);
      linePeriods.add(JSON.stringify([key,period]));
    }
  }
  const grain = date < 0 ? undefined : q.groupBy[date].split(' ').pop()?.toLowerCase();
  return {lines,labels,periods,linePeriods,grain,bySite:site >= 0};
}

function matchingScope(a: DataResult, p: DataResult) {
  if (a.id===p.id) return true;
  const group=a.result.groupBy;
  if (!group.some(s=>siteAxis.test(s)) || !group.some(s=>lineAxis.test(s)) || !group.some(s=>/ by (day|week|month|year)$/i.test(s))
      || JSON.stringify(group)!==JSON.stringify(p.result.groupBy)) return false;
  const comparableFilters=(r: DataResult,lifecycle: string)=> ((r.query.filters ?? []) as {column:string;op:string;value?:unknown}[])
    .filter(f=>!(f.column.toLowerCase()==='state' && f.op==='eq' && String(f.value).toLowerCase()===lifecycle))
    .map(f=>JSON.stringify(f)).sort();
  if (JSON.stringify(comparableFilters(a,'posted'))!==JSON.stringify(comparableFilters(p,'current'))) return false;
  const keys=(r: DataResult)=>r.result.groups.map(g=>JSON.stringify(g.key)).sort();
  return [a,p].every(r=>r.result.groups.length && r.result.groupsTotal===r.result.groups.length && !r.result.top && !r.result.only)
    && JSON.stringify(keys(a))===JSON.stringify(keys(p));
}

/** Reconcile one actual measure with one plan in the same units and scope. */
export function productionComparisons(results: readonly DataResult[]) {
  const measures=results.flatMap(result=>result.result.measures.flatMap((measure,index)=>{
    const q=productionQuantity(/^sum of (.+)$/i.exec(measure)?.[1] ?? '');
    return q ? [{result,index,...q}] : [];
  }));
  const pairs=measures.filter(m=>m.kind==='actual').flatMap(actual=>{
    const plans=measures.filter(p=>p.kind==='plan' && actual.unit===p.unit && matchingScope(actual.result,p.result));
    return plans.length===1 ? [{actual,plan:plans[0]}] : [];
  });
  return pairs.filter(pair=>pairs.filter(other=>other.plan===pair.plan).length===1);
}

export function operationsReview(results:readonly DataResult[]) {
  const candidates=productionComparisons(results);
  if(candidates.length!==1) return;
  const {actual:output,plan:target}=candidates[0];
  const r=output.result;
  const reading=lineReading(r,[output.index]), planned=lineReading(target.result,[target.index]);
  if (!reading || !planned) return;
  const rows = [];
  for (const [key,[actual]] of reading.lines) {
    const plan=planned.lines.get(key)?.[0];
    if (plan===undefined) return;
    rows.push({key,line:reading.labels.get(key) ?? key,actual,plan,gap:plan-actual});
  }
  rows.sort((a,b)=>b.gap-a.gap || a.line.localeCompare(b.line));
  const actual=rows.reduce((n,row)=>n+row.actual,0), plan=rows.reduce((n,row)=>n+row.plan,0);
  if (plan <= 0) return;
  const missed=rows.filter(row=>row.gap>0);
  const lead = fmt(actual)+' of '+fmt(plan)+' '+output.unit+'s produced ('+fmt(actual/plan*100)+'% of plan).';
  const net=plan-actual;
  const balance = net===0 ? 'Output met plan overall.' : 'Output was '+fmt(Math.abs(net))+' '+output.unit+'s '+(net>0?'below':'above')+' plan overall.';
  let mismatchedStops = false;
  const stops = results.flatMap(s=>{
    if (s===r || !reading.periods.size || JSON.stringify(s.query.filters ?? [])!==JSON.stringify(r.query.filters ?? [])) return [];
    const indices=s.result.measures.flatMap((m,i)=> /^sum of (?:stop|lost|downtime) minutes$/i.test(m) || (/^sum of minutes$/i.test(m) && /\b(?:stops?|downtime)\b/i.test(s.source.name+' '+s.result.sheet)) ? [i] : []);
    if (indices.length!==1) return [];
    const found=lineReading(s,indices);
    if (!found || found.bySite!==reading.bySite || [...found.lines.keys()].some(key=>!reading.lines.has(key)) || found.periods.size!==reading.periods.size || [...found.periods].some(p=>!reading.periods.has(p))) return [];
    // Missing events are unknown. Every recorded event must belong to a production
    // period on that specific site and line, even when the file dates agree overall.
    if (found.grain !== reading.grain || [...found.linePeriods].some(key=>!reading.linePeriods.has(key))) {
      mismatchedStops = true;
      return [];
    }
    return [{s,lines:found.lines,labels:found.labels}];
  });
  const stop = stops.length===1 ? stops[0] : undefined;
  const investigation:string[]=[];
  if (rows.length===1 && missed.length) {
    investigation.push(rows[0].line+' finished '+fmt(rows[0].gap)+' '+output.unit+'s below plan.');
  } else if (missed.length) {
    const first=missed.filter(row=>row.gap===missed[0].gap).map(row=>row.line).join(', ');
    investigation.push('Start with '+first+' for the largest output shortfall ('+fmt(missed[0].gap)+' '+output.unit+'s).');
  }
  if (!stop && mismatchedStops) investigation.push('Stop minutes excluded. Check that the reporting periods match production on each line.');
  if (stop) {
    const max=[...stop.lines.values()].reduce((highest,[n])=>Math.max(highest,n),0);
    const leaders=[...stop.lines].filter(([,v])=>v[0]===max).map(([k])=>stop.labels.get(k) ?? k);
    if (max>0 && stop.lines.size===1) investigation.push(leaders[0]+' recorded '+fmt(max)+' min of stops in this view.');
    else if (max>0) investigation.push(leaders.join(', ')+' recorded the most stop time ('+fmt(max)+' min). Check the event records before attributing the output gap to stops.');
  }
  return {lead,balance,investigation,rows:rows.map(({key,...row})=>({...row, minutes:stop?.lines.get(key)?.[0]})),hasStops:!!stop,
    sources:[...new Set([r,target.result]),...(stop?[stop.s]:[])].map(s=>s.source.name+' › '+s.result.sheet)};
}
