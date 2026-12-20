import {namedTrees,recentReview} from './treeReview';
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

export const eligibleTrees=(rows:Stream[])=>rows.filter(r=>kindOf(r)==='lever tree'&&!r.plan.removedTree);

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
  if(!kind&&follow&&!privateBoundary(words)){
    // A design discussion can point to a different tree from the open card.
    // Keep only advice from consecutive turns about the same saved tree.
    const items=eligibleTrees(rows);
    const review=recentReview(items,history,undefined,selected?.id);
    if(review)return {kind:'lever tree',items,matches:review.targets,edit,discussion:review.discussion};
    const [ask,reply]=history.slice(-2);
    if(selected||!ask?.startsWith('You · ')||!reply?.startsWith('Luna · ')||privateBoundary(reply.slice(7)))return;
    const previous=ask.slice(6);
    if(privateBoundary(previous))return;
    query=previous;
    kind=kindIn(query);
  }
  if(!kind)return;
  const items=kind==='lever tree'?eligibleTrees(rows):rows.filter(row=>kindOf(row)===kind);
  const normal=clean(query.replace(noun,' '));
  const candidates=items.map(row=>({row,name:clean(row.title.replace(noun,' '))}));
  const exact=kind==='lever tree'?namedTrees(items,query):candidates.filter(({name})=>contains(normal,name)).map(m=>m.row);
  const prefix=candidates.filter(({name})=>{
    const first=name.split(' ')[0];
    return first.length>=3&&contains(normal,first);
  });
  const unqualified=/\b(?:this|that|current|open|selected) (?:lever\s*tree|work\s*stream|document)\b/i.test(query);
  const matches=exact.length?exact:unqualified&&selected&&kindOf(selected)===kind?[selected]:[];
  if(!matches.length&&selected&&!opening&&kindOf(selected)===kind&&
     /\b(?:the|my) (?:lever\s*tree|work\s*stream|document)(?:$|[,.!?]|\s+(?:with|by|to|and|so)\b)/i.test(query))return;
  return {kind,items:prefix.length?prefix.map(m=>m.row):items,matches,edit,discussion:undefined};
}

