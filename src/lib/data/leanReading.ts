import {processSteps,type ConvReport,type ReportSection} from './outputs';

// One hierarchy for chat, print, Word, HTML and slides. The author chooses
// the message. Layout never invents a summary, inferred status or new limit.
export function leanReading(report:ConvReport,s:ReportSection) {
  if(report.look||s.kind!=='text'||!s.text?.trim()||s.photos?.length||s.chartId||s.resultId||s.studyId||s.drawing||s.evidence?.length||
     s.panels?.length||s.calcs?.length||s.actions?.length||s.meaning||s.band||s.stage||s.severity||s.picture||s.open||
     /[|]|_{3,}|^\s*(?:[-*•]|\d+[.)])\s/m.test(s.text))return;
  const text=s.text.trim();
  // Keep abbreviations, decimal units and conditions with their instruction.
  const lead=text.match(/^([^\n]{8,170}?[.!?])\s+(?=[A-Z])/u)?.[1];
  const first=lead&&!/\b(?:[A-Z]|Mr|Mrs|Ms|Dr|Prof|No|Fig|e\.g|i\.e)\.$/i.test(lead)
    ?lead:text.split('\n')[0];
  const detail=text.slice(first.length).trim();
  return {first,detail};
}

// Each slide holds a bounded amount of editable text. Split at an
// existing boundary and carry the remainder forward, including caveats.
export function readingSlides(reading:{first:string;detail:string}) {
  const pages:string[][]=[];
  let page:string[]=[], used=0;
  for (const part of [reading.first,reading.detail]) {
    for (let rest of part.split(/\n+/).map(line=>line.trim()).filter(Boolean)) {
      while(rest){
        const room=page.length?180:166;
        const prefix=rest.slice(0,room+1);
        const end=rest.length<=room?rest.length:Math.max(prefix.lastIndexOf(' '),prefix.lastIndexOf('\t'));
        const cut=end>0?end:room;
        const line=rest.slice(0,cut);
        const cost=Math.ceil(line.length/(page.length?66:52))+1;
        if(used+cost>8){pages.push(page);page=[];used=0;continue;}
        page.push(line);
        used+=cost;
        rest=rest.slice(cut).trim();
      }
    }
  }
  if(page.length)pages.push(page);
  return pages;
}

// Only self-contained, valid process sections can be rendered in Word without
// losing the evidence, measurements, pictures or warnings of richer reports.
export function editableProcess(report:ConvReport,s:ReportSection) {
  if(report.look||report.cover||s.ownPage||s.kind!=='process'||s.photos?.length||s.chartId||s.resultId||s.studyId||s.drawing||s.evidence?.length||s.unbacked?.length||
     s.panels?.length||s.calcs?.length||s.actions?.length||s.meaning||s.band||s.stage||s.severity||s.picture||s.open||s.poster||s.tiles)return;
  const steps=processSteps(s.text);
  return steps.length>=2&&steps.length<=8&&steps.every(step=>step.length<=120)?steps:undefined;
}
