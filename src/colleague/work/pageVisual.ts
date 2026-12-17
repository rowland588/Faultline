// A sheet is a blank instrument. Never infer measurements, dates, owners
// or achieved progress from a sequence of labels.
export type Visual = {steps?:string[]; columns?:string[]};
export const visualGuide='For a strategy or process sequence add "steps" to its page, an array of 2–5 short action labels (max 42 characters each). For a check sheet add a separate page with "columns", an array of 2–8 distinct field labels (max 32 characters each). Include the run identifier and units where known. Split distinct readings into separate fields. Put instructions in body and a decision check in question. Leave readings blank. Use only one visual per page. Preserve the visual on revision unless asked to change it.';

function labels(list:unknown, count:number, length:number) {
  if(!Array.isArray(list)||list.length<2||list.length>count)return;
  const result:string[]=[];
  for(const x of list){
    if(typeof x!=='string'||!x.trim()||x.trim().length>length||Array.from(x).some(c=>c.charCodeAt(0)<32))return;
    result.push(x.trim().replace(/\s+/g,' '));
  }
  if(new Set(result.map(s=>s.toLowerCase())).size===result.length)return result;
}

// Copy only visible labels, including on re-open of an earlier edition.
// A pipe-delimited header on an explicitly named recording page is the
// format used by older briefs. Keep the original words on that page.
export function pageVisual(page:Visual & {heading:string;body:string}, strict=false):Visual {
  if(page.steps!=null||page.columns!=null){
    const steps=labels(page.steps,5,42),columns=labels(page.columns,8,32);
    if(steps&&page.columns==null)return {steps};
    if(columns&&page.steps==null)return {columns};
    if(strict)throw new Error('Check the page labels before saving.');
    return {};
  }
  if(/\b(?:record(?:ing)?|check ?sheet|observation sheet|one row)\b/i.test(page.heading)){
    const first=page.body.split(/\r?\n|[.!?](?:\s|$)/,1)[0].trim().replace(/^\||\|$/g,'');
    if(first.includes('|')){
      const columns=labels(first.split('|'),8,32);
      if(columns && columns.every(c=>/[a-z]/i.test(c)))return {columns};
    }
  }
  return {};
}

export function visualText(page:Parameters<typeof pageVisual>[0]){
  const {steps,columns}=pageVisual(page);
  return steps ? steps.join('. ') : columns ? 'Record '+columns.join(', ') : '';
}
