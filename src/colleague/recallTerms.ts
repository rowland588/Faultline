// Related terms help locate passages. Only the original records go to the model.
const groups=[
  'stoppage stoppages downtime stopped stops breakdown breakdowns',
  'bottleneck bottlenecks constraint constraints blocking starved starvation',
  'giveaway overweight overweights overfill overfilling',
  'staffing headcount manning labour labor operators',
  'changeover changeovers setup smed',
  'reject rejects scrap waste discarded disposal',
  'prover proving proofing',
  'target setpoint settings recipe',
  'rework reprocessed reprocessing',
  'delay waiting queue queues',
  'deadline deadlines overdue due',
  'defect defects nonconformance nonconformity',
  'output throughput rate speed',
].map(s=>s.split(' '));
export function relatedTerms(query:ReadonlySet<string>){
  const related=new Set<string>();
  for(const group of groups)if(group.some(t=>query.has(t)))for(const t of group)if(!query.has(t))related.add(t);
  return related;
}
export function walkPassages(entries:string[],question:string){
  if(entries.length<=22)return entries;
  const tokens=(s:string)=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]);
  const query=tokens(question);
  for(const word of 'the a of in to for that about what was is we how you did and at on during were this earlier would could from our'.split(' '))query.delete(word);
  const related=relatedTerms(query);
  const end=entries.length-12;
  const candidates=entries.slice(4,end).map((text,i)=>({i:i+4,terms:tokens(text.replace(/(?:Observation|Photo) \d+ — /,''))}));
  const counts=new Map<string,number>();
  for(const c of candidates)for(const t of c.terms)counts.set(t,(counts.get(t)||0)+1);
  const score=(terms:Set<string>)=>[...terms].reduce((n,t)=>n+(query.has(t)?1:related.has(t)?0.35:0)/(counts.get(t)||1),0);
  const ranked=candidates.map(c=>({i:c.i,score:score(c.terms)})).filter(c=>c.score>0).sort((a,b)=>b.score-a.score||b.i-a.i);
  const keep=new Set<number>();
  for(const {i} of ranked.slice(0,3)){
    keep.add(i);
    if(i+1<end)keep.add(i+1);
  }
  for(let i=end-1;i>=4&&keep.size<6;i--)keep.add(i);
  return entries.filter((_,i)=>i<4||i>=end||keep.has(i));
}

export function revisionWords(text: string): boolean {
  return /^(?:sorry\b|actually\b|(?:one |a |another |final |one final )?correction\b|make that\b|scratch that\b|let me correct that\b|i meant\b|no[, ])/.test(text.trim().toLowerCase());
}
