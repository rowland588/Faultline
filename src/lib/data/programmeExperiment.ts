import type { Programme } from './programme';

const action=/^(?:luna[, ]+)?(?:please )?(?:(?:can|could|would) you )?(?:revise|adapt|change|update|replace|adjust)\s+(?:only\s+)?(?:the\s+)?/i;
const activity=/\b(?:experiment|trial|practice)\b/i;

export function experimentRequest(words:string, open:boolean) {
  const first=words.trim().split(/[.!?\n]/,1)[0];
  return (open || /\b(?:programme|roadmap)\b/i.test(first)) && action.test(first) && activity.test(first)
    && !/\b(?:if|suppose|imagine|not|never|decided|agreed|reported)\b|n['’]t\b/i.test(first);
}

// Evidence is normally preserved. Only an explicit paired request may
// replace it, and the review and confirmation then stay unchanged.
const withEvidence=/^(?:experiment|trial|practice)\s+(?:and|&)\s+(?:the\s+)?evidence(?: to (?:bring|collect))?(?: in (?:the|our|my|this) (?:programme|roadmap))?$/i;
export function revisesEvidence(words:string) {
  const first=words.trim().split(/[.!?\n]/,1)[0];
  return withEvidence.test(first.slice(first.search(activity)));
}

export function experimentDepartment(plan:Programme, words:string) {
  if (/\b(?:reorder|resequence|swap|move|cadence|sequence|reschedule|weeks?|also|instead|except|unless|private|confidential)\b/i.test(words))return;
  const first=words.trim().split(/[.!?\n]/,1)[0];
  const target=first.replace(action,'').split(activity,1)[0].trim().toLowerCase();
  const match=plan.modules.find(m=>m.name.toLowerCase()===target);
  if (!match || !revisesEvidence(words) && /\b(?:and|or|plus)\b/i.test(first.slice(first.search(activity))))return;
  return match.name;
}

export const evidenceInstructions='Use build_report once for a private proposal. Send one plain text section headed with the requested department name. Exactly two lines under 96 characters each. First a proposed between-session experiment with a team choice. Second the evidence to bring back, including unsuccessful attempts. Keep the existing review and confirmation. No labels, figures, dates, private notes, assignments, approvals or claims of completion.';
export const experimentInstructions='Use build_report once for a private proposal. Send only one plain text section. Its heading must match the requested department exactly. Its text must contain exactly three lines, each under 96 characters. First the team’s proposed between-session experiment with a choice of who or how, then a review and decision, then confirmation on another shift with a management meeting link. Retain the existing evidence to bring. Do not include headings within the text, figures, dates, private notes, assignments, approvals or claims of completion.';

export function experimentModules(plan:Programme,department:string,lines:string,withProof=false) {
  const parts=lines.split(/\r?\n/).map(s=>s.trim());
  if(parts.length!==(withProof?2:3)||parts.some(s=>!s||s.length>95||
    /[\d@\r\u2028\u2029]|\b(?:weeks?|months?|years?|approved|assigned|completed|decided|agreed|confidential|private|yesterday|tomorrow)\b/i.test(s)))return;
  const [practice,second,sustain]=parts;
  const current=plan.modules.find(m=>m.name===department);
  if(!current||practice===current.practice)return;
  const change=withProof?{practice,evidence:second}:{practice,review:second,sustain};
  return plan.modules.map(m=>m===current?{...m,...change}:m);
}
