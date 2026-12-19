import {privateBoundary} from './commercial';
import type {Stream} from './tracker';

const noun=/\b(lever\s*tree|libre\s*tree|work\s*stream|document)\b/i;
const change=/\b(?:add|insert|include|put|apply|attach|link|changes?|edits?|updates?|revise|amend|rename|move|rewrite|extend|remove|replace|reword|simplify|shorten|correct|restructure|incorporate|implement|expand)\b/i;
const advice=/\b(?:do not|don['’]t|not yet|without (?:changing|editing)|hypothetical|what (?:would|should|could|can)|how (?:would|should|could|can|do)|should (?:we|i)|suggestions? for)\b/i;
const refer=/\b(?:it|these|those|that|this|above|discussed|suggested|proposed|as agreed|your changes)\b/i;
const clean=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const kindOf=(row:Stream)=>row.plan.collection?'document':row.plan.kind==='tree'?'lever tree':'workstream';
const kindIn=(text:string)=>{
  const mention=noun.exec(text)?.[0].toLowerCase();
  return !mention?undefined:mention==='document'?mention:mention.startsWith('work')?'workstream':'lever tree';
};
const contains=(s:string,name:string)=>!!name&&(' '+s+' ').includes(' '+name+' ');

// Only match eligible records supplied by the workspace. A model never chooses
// a database id. Unknown and ambiguous names must not default to an open draft.
export function workspaceTarget(words:string,history:string[],rows:Stream[],selected?:Stream){
  if(advice.test(words)||/^(?:please )?(?:create|draft|prepare|write|make|generate|produce|design) (?:me )?(?:a |an |new )/i.test(words))return;
  const opening=/^(?:please )?(?:open|reopen|show me|bring up)\b/i.test(words);
  const follow=refer.test(words)&&/^(?:(?:please|yes|ok|okay)[, ]+)*(?:apply|make|add|put|include|implement|do|use|update|incorporate)\b/i.test(words);
  const edit=change.test(words)||follow;
  if(!opening&&!edit)return;
  let query=words;
  let kind=kindIn(query);
  if(!kind&&follow&&!selected){
    const previous=[...history].reverse().find(line=>line.startsWith('You · '))?.slice(6);
    if(!previous||privateBoundary(previous))return;
    query=previous;
    kind=kindIn(query);
  }
  if(!kind)return;
  const items=rows.filter(row=>kindOf(row)===kind);
  const normal=clean(query.replace(noun,' '));
  const candidates=items.map(row=>({row,name:clean(row.title.replace(noun,' '))}));
  const exact=candidates.filter(({name})=>contains(normal,name));
  const prefix=candidates.filter(({name})=>{
    const first=name.split(' ')[0];
    return first.length>=3&&contains(normal,first);
  });
  const unqualified=/\b(?:this|that|current|open|selected) (?:lever\s*tree|work\s*stream|document)\b/i.test(query);
  const matches=exact.length?exact.map(m=>m.row):unqualified&&selected&&kindOf(selected)===kind?[selected]:[];
  if(!matches.length&&selected&&!opening&&kindOf(selected)===kind&&
     /\b(?:the|my) (?:lever\s*tree|work\s*stream|document)(?:$|[,.!?]|\s+(?:with|by|to|and|so)\b)/i.test(query))return;
  return {kind,items:prefix.length?prefix.map(m=>m.row):items,matches,edit};
}

