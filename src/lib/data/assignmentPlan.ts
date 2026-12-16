import type {ReportSection} from './outputs';
import {comparisonTable} from './guideFigures';

export function assignmentKind(input:string) {
  if(/\b(?:no|without|not|skip) (?:an? )?(?:A3|investigation pack|weekly brief|meeting agenda)\b/i.test(input))return;
  if(/\b(?:slides?|powerpoint|presentation|A4|word document|portrait|email|instead of|no A3)\b/i.test(input))return;
  return input.match(/\b(?:investigation pack|weekly brief|assignment brief|meeting agenda|engineering review|A3 brief)\b/i)?.[0].toLowerCase();
}

export function assignmentInstructions(input:string){
  const purpose=assignmentKind(input);
  if(!purpose)return '';
  return [
    'The A3 landscape PDF is made from normal editable text sections. Use build_report with form report.',
    'Start with a text section headed "'+purpose+'" containing one short assignment or decision. Add the intended recipient on a separate line only if explicitly supplied.',
    'Use concise Markdown pipe tables with a separator row. Each table goes in its own text section. Name that section after the actual area, week or workstream. Use 2 to 4 columns, at most 6 rows and one concrete action per row. Include the check or evidence to bring back. Use only authorised facts. Avoid inventing attendees, figures or approvals.',
    purpose==='investigation pack' ?
      'For EACH investigation in order supply an action table naming evidence, competing explanations and how to test them, a short review section with the decision and check, then a blank recording table with a short instruction as heading and one row of underscores. Choose 2 to 5 useful columns for that particular measure, include units. The printed pack adds writing space and a separate Concern, Cause, Countermeasure sheet to each investigation.' :
      'Finish with a short text section headed by the review or decision. State what needs to come back, who will check if known and how to verify it. For a meeting include who needs to decide, what will go back to the team and what to escalate.',
  ].join(' ');
}

type Table=NonNullable<ReturnType<typeof comparisonTable>>;
type Grid=Table & {name:string};
type Note={name:string;words:string};
export interface AssignmentGroup {tasks:Grid[];review:Note;record?:Grid}
export type AssignmentPlan={kind:string;purpose:string;groups:AssignmentGroup[]};

export function readAssignment(sections:readonly Partial<ReportSection>[]):AssignmentPlan|undefined{
  const intro=sections[0];
  const kind=assignmentKind(intro?.heading??'');
  if((intro?.kind&&intro.kind!=='text')||!kind||kind!==intro?.heading?.trim().toLowerCase()||!intro.text?.trim()||intro.text.includes('|'))return;
  const pack=kind==='investigation pack';
  const groups:AssignmentGroup[]=[];
  let tasks:Grid[]=[];
  let review:Note|undefined;
  for(const s of sections.slice(1)){
    const name=s.heading?.trim(), words=s.text?.trim();
    if(!name||!words||(s.kind&&s.kind!=='text'))return;
    const table=comparisonTable(words);
    if(review){
      if(!table||table.headings.length>5||table.rows.length>100||
        !table.rows.every(row=>row.every(v=>/^_{3,}$/.test(v))))return;
      groups.push({tasks,review,record:{name,...table}});
      tasks=[];review=undefined;
    }else if(table){
      if(table.rows.length>6||table.headings.length>4||table.rows.some(row=>row.some(v=>!v||/_{3,}/.test(v))))return;
      tasks.push({name,...table});
    }else{
      if(!tasks.length||words.includes('|'))return;
      review={name,words};
      if(!pack){groups.push({tasks,review});tasks=[];review=undefined;}
    }
  }
  if(tasks.length||review||!groups.length)return;
  return {kind,purpose:intro.text.trim(),groups};
}
