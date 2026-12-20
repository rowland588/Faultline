// A sheet is a blank instrument. Never infer measurements, dates, owners
// or achieved progress from a sequence of labels.
export type Visual = {steps?:string[]; columns?:string[]; board?:{lines:string[]; kpis:string[]}};
export const visualGuide='For a strategy or process sequence add "steps" to its page, an array of 2–5 short action labels (max 42 characters each). For a check sheet add a separate page with "columns", an array of 2–8 distinct field labels (max 32 characters each). Include the run identifier and units where known. Split distinct readings into separate fields. The sheet already prints Date, Area / line, Shift and Observer. Do not repeat those fields or draw blank lines in body. Put short instructions in body and a decision check in question. Leave readings blank. For a whiteboard, make one blank writable page with "board":{"lines":["line label"],"kpis":["KPI label with unit"]} instead of steps or columns. Use 1–6 distinct line labels as rows and 1–6 distinct KPI labels as columns, each up to 32 characters. Keep the exact supplied labels, order and units. Ask for missing labels or units before drafting. Never invent readings or targets. Use a short heading and one short instruction in body. Do not repeat labels, draw the grid in text or duplicate instructions. Split larger boards across pages without dropping labels. Use only one visual per page. Preserve the visual on revision unless asked to change it.';

function labels(list:unknown, count:number, length:number, minimum=2) {
  if(!Array.isArray(list)||list.length<minimum||list.length>count)return;
  const result:string[]=[];
  for(const x of list){
    if(typeof x!=='string'||!x.trim()||x.trim().length>length||Array.from(x).some(c=>c.charCodeAt(0)<32))return;
    result.push(x.trim().replace(/\s+/g,' '));
  }
  if(new Set(result.map(s=>s.toLowerCase())).size===result.length)return result;
}

// Some editions put blank header fields in the instructions. Only lift
// entire lines of blanks. Never strip filled values or parts of sentences.
export const sheetFields=['Date','Area / line','Shift','Observer'];
export function sheetInstructions(body:string){
  const extra:string[]=[];
  const lines=body.split(/\r?\n/);
  while(lines.length){
    const line=lines[0].trim();
    const fields=[...line.matchAll(/(?:^|\s+)([A-Za-z][A-Za-z0-9 /()-]{0,25}):\s*_{2,}(?=\s|$)/g)];
    if(!fields.length||fields.map(m=>m[0]).join('')!==line)break;
    for(const match of fields){
      const name=match[1].trim();
      if(![...sheetFields,'Line',...extra].some(label=>label.toLowerCase()===name.toLowerCase()))extra.push(name);
    }
    lines.shift();
  }
  if(extra.length>6||!lines.join('').trim())return {body,extra:[]};
  return {body:lines.join('\n').trim(),extra};
}

// Copy only visible labels, including on re-open of an earlier edition.
// A pipe-delimited header on an explicitly named recording page is the
// format used by older briefs. Keep the original words on that page.
export function pageVisual(page:Visual & {heading:string;body:string}, strict=false):Visual {
  if(page.board!==undefined){
    const board=page.board;
    if(board && typeof board==='object' && !Array.isArray(board) && page.steps==null && page.columns==null){
      const lines=labels(board.lines,6,32,1),kpis=labels(board.kpis,6,32,1);
      if(lines && kpis)return {board:{lines,kpis}};
    }
    if(strict)throw new Error('Check the board labels before saving.');
    return {};
  }
  if(page.steps!=null||page.columns!=null){
    // Ask for short labels but allow a wrapped line rather than losing a whole
    // revised pack for a small overrun. Never truncate a time or safety step.
    const steps=labels(page.steps,5,60),columns=labels(page.columns,8,32);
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
  const {steps,columns,board}=pageVisual(page);
  if(board)return 'Lines · '+board.lines.join(', ')+'. KPIs · '+board.kpis.join(', ');
  return steps ? steps.join('. ') : columns ? 'Record '+columns.join(', ') : '';
}
