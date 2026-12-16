// A film is a separate, private edition. Reuse the authored lesson verbatim,
// never an unrelated chart, private conversation or global media match.
import {textDocument,type ConvReport} from '../lib/data/outputs';
import type {FilmScene} from './lessonFilm';

export function documentFilmRequest(input:string){
  const source='(?:(?:this|that|the|my|our) )?((?:training )?(?:document|guide|lesson|briefing|handout|report))';
  const destination='(?:a |an )?(?:short )?(?:training |educational )?(?:video|film|animation)';
  return new RegExp('^(?:turn|convert|transform|make) '+source+' (?:into|to|as) '+destination+'$','i').test(input)||
    new RegExp('^(?:make|build|create|produce) (?:(?:me|us) )?'+destination+' (?:of|from|using|based on) '+source+'$','i').test(input);
}

export function selectLesson(reports:ConvReport[],selection?:string[]){
  // An explicit but stale choice must not fall back to the last report.
  const eligible=reports.filter(r=>r.sections.length&&(!selection||selection.includes(r.id)||selection.includes(r.id+'@'+r.version)));
  if(eligible.length!==1)return;
  const report=eligible[0];
  return {id:report.id,version:report.version};
}

export function documentScenes(report:ConvReport): FilmScene[]|undefined {
  if(!textDocument(report)||report.look||report.cover||report.delivery||report.purpose==='sop'||report.purpose==='instruction')return;
  const scenes:FilmScene[]=[];
  for(const s of report.sections){
    // No silent loss of tables, visual evidence or unverified figures.
    if(!s.text?.trim()||s.photos?.length||s.picture||s.studyId||s.unbacked?.length||s.drawing||s.panels?.length||s.band||s.calcs?.length||s.meaning||s.open||s.stage||s.severity||s.actions?.length||s.text.includes('|'))return;
    const lines=s.text.trim().split(/\s*\n+\s*|(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
    const parts:string[]=[];
    for(const line of lines){
      if(line.length>360)return;
      const last=parts.length-1;
      if(last>=0&&parts[last].length+line.length<245)parts[last]+=' '+line;
      else parts.push(line);
    }
    for(const [i,say] of parts.entries()){
      const title=s.heading||report.title;
      scenes.push({
        kicker:report.title+' · Edition '+report.version,
        title:parts.length===1?title:title+' ('+(i+1)+'/'+parts.length+')',
        figure:'',body:'',say,
        lesson:true,
        ...(i===parts.length-1&&say.endsWith('?')?{pauseForAnswer:true}:{}),
      });
      if(scenes.length>48)return;
    }
  }
  return scenes.length?scenes:undefined;
}
