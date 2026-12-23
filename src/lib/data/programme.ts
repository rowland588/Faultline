import type { ReportSection } from './outputs';
import type { StrategyRef } from './strategy';

export interface Programme {
  purpose: string;
  diagnosis: string;
  conditions: string[];
  modules: Department[];
  weeks: number;
  from?: StrategyRef;
  /** The private request on this edition. Never copied to client views. */
  sequenceTurn?: string;
}
interface Department {
  name:string; condition:string; objective:string; habit:string; interface:string;
  workshop:string; practice:string; evidence:string; review:string; sustain:string;
}

export const programmeInstructions = [
  'Draft a proposal for one consultant working sequentially. Teams decide. Ask about essential gaps, otherwise tailor the proposal to the actual conversation.',
  'Use build_report once with a short title and plain text sections only. No numbers, dates, bullets, field labels within text, private notes, assignments or claims of approval or completion. Luna calculates the weeks.',
  'First headings Purpose (site purpose), Question (diagnostic question), Conditions (five distinct success conditions on separate lines, each under 48 characters). Purpose and question each under 135 characters.',
  'Then one section per department in sequence, two to five departments. Heading is only the department name under 28 characters.',
  'Each department text must have exactly nine newline-separated lines under 95 characters each in this order:',
  'exact matching condition, team objective, personal trust habit, interface and reason for sequence, practical workshop, between-session experiment with team choice of owner, tangible evidence to bring, PDCA decision at review, process confirmation linked to daily or weekly management.',
].join(' ');

const subject = /\b(?:transformation|improvement|change) (?:program(?:me)?|roadmap|blueprint)\b/i;
export function programmeRequest(input:string, formats?:RegExp) {
  const topic=input.search(subject);
  if (topic<0) return false;
  // A programme can be the subject of a different deliverable, including
  // an existing catalogue lesson. Respect the requested format first.
  const before=input.slice(0,topic);
  if (formats?.test(before) || /\b(?:about|covering|explaining|critique of|summary of|introduction to)\b/i.test(before))return false;
  return /^(?:make|build|create|prepare|draft|write|produce|design|develop|generate|give)\b/i.test(input)
    && !/\b(?:avoid|don't|don’t|do not|instead of|no programme|about the|critique of)\b/i.test(input);
}

export function cadence(words:string) {
  const matches = [...words.matchAll(/\b(\w+)[\s-]+weeks?(?:[\s-]+(?:long|per|for each))?[\s-]+(?:modules?|cycles?|cadence|sprints?)\b|\b(?:modules?|cycles?|cadence|sprints?) (?:to |of |every |to last )?(\w+) weeks?\b/gi)];
  if (!matches.length) return /\bfortnightly\b/i.test(words) ? 2 : undefined;
  if (matches.length!==1) return 0;
  const value = (matches[0][1] || matches[0][2]).toLowerCase();
  return /^(?:two|2)$/.test(value) ? 2 : /^(?:three|3)$/.test(value) ? 3 : 0;
}

export function changeCadence(words:string) {
  const request = words.trim().replace(/^(?:luna[, ]+)?(?:please )?(?:(?:can|could|would) you )?/i,'');
  if (!subject.test(request) || !/^(?:revise|amend|change|update|move|switch|adjust|extend|shorten)\b/i.test(request)) return;
  if (/\b(?:don't|don’t|not|never|without|instead|either|also|except|only for|just for|then|from|or)\b/i.test(request) ||
      /\b(?:and|,)\s*(?:change|move|revise|drop|add|swap|reorder|make|replace)\b/i.test(request)) return 0;
  return cadence(request);
}

export function readProgramme(sections: readonly Partial<ReportSection>[],weeks:number): Programme | undefined {
  if (![2,3].includes(weeks) || sections.length<5 || sections.length>8) return;
  if (sections.some(s=>s.kind!=='text'||!s.heading?.trim()||!s.text?.trim()||s.unbacked?.length||
    s.chartId||s.evidence?.length||s.picture||s.photos?.length||s.drawing||s.studyId||s.resultId||
    s.actions?.length||s.panels?.length||s.calcs?.length||
    /\d|\b(?:fortnightly|fortnight|weeks?|approved|completed|assigned)\b/i.test(s.heading+' '+s.text))) return;
  const [a,b,c,...rest]=sections;
  if ([a,b,c].map(s=>(s.heading??'').trim().toLowerCase()).join('/')!=='purpose/question/conditions') return;
  const purpose=(a.text??'').trim(), diagnosis=(b.text??'').trim();
  if ([purpose,diagnosis].some(t=>t.length>135 || /\n/.test(t))) return;
  const lines=(text:string)=>text.trim().split(/\n/).map(t=>t.trim());
  const conditions=lines(c.text??'');
  const unique=(values:string[])=>new Set(values.map(v=>v.toLowerCase())).size===values.length;
  if (conditions.length!==5||!unique(conditions)||conditions.some(c=>!c||c.length>48)) return;
  const modules:Department[]=[];
  for(const s of rest){
    const name=(s.heading??'').trim(), fields=lines(s.text??'');
    if(name.length>28||fields.length!==9||fields.some(f=>!f||f.length>95)||!conditions.includes(fields[0]))return;
    const [condition,objective,habit,dependency,workshop,practice,evidence,review,sustain]=fields;
    modules.push({name,condition,objective,habit,interface:dependency,workshop,practice,evidence,review,sustain});
  }
  if(!unique(modules.map(m=>m.name)))return;
  return {purpose,diagnosis,conditions,modules,weeks};
}

export function schedule(plan:Programme) {
  return plan.modules.map((m,i)=>{
    const start=i*plan.weeks+1, end=(i+1)*plan.weeks;
    return {...m,start,end,span:'Weeks '+start+'–'+end};
  });
}
