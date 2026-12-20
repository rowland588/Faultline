import {namedTrees,recentReview,reviewableTree} from './treeReview';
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

export const eligibleTrees=(rows:Stream[])=>rows.filter(reviewableTree);

// A general edit of a workstream uses its personal actions. Only the
// objective editor may edit an embedded strategy as a tree.
const standalone=(r:Stream)=>r.plan.kind==='tree';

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
    const trees=eligibleTrees(rows);
    const review=recentReview(trees,history,undefined,selected?.id);
    if(review){
      const items=review.targets.every(standalone)?trees.filter(standalone):[];
      return {kind:'lever tree',items,matches:review.targets.filter(standalone),edit,discussion:review.discussion};
    }
    const [ask,reply]=history.slice(-2);
    if(selected||!ask?.startsWith('You · ')||!reply?.startsWith('Luna · ')||privateBoundary(reply.slice(7)))return;
    const previous=ask.slice(6);
    if(privateBoundary(previous))return;
    query=previous;
    kind=kindIn(query);
  }
  if(!kind)return;
  // Resolve the whole name first. An embedded “Shift control” must not
  // silently redirect edits to a separate tree called “Control”.
  const trees=kind==='lever tree'?eligibleTrees(rows):[];
  const named=namedTrees(trees,query);
  if(!named.every(standalone))return {kind,items:[],matches:[],edit,discussion:undefined};
  const items=kind==='lever tree'?trees.filter(standalone):rows.filter(row=>!row.plan.deletedOn&&kindOf(row)===kind);
  const normal=clean(query.replace(noun,' '));
  const candidates=items.map(row=>({row,name:clean(row.title.replace(noun,' '))}));
  const exact=kind==='lever tree'?named:candidates.filter(({name})=>contains(normal,name)).map(m=>m.row);
  const prefix=candidates.filter(({name})=>{
    const first=name.split(' ')[0];
    return first.length>=3&&contains(normal,first);
  });
  const unqualified=/\b(?:this|that|current|open|selected) (?:lever\s*tree|work\s*stream|document)\b/i.test(query);
  const current=selected&&items.find(r=>r.id===selected.id&&r.revision===selected.revision&&
    r.owner_id===selected.owner_id&&r.customer===selected.customer);
  const matches=exact.length?exact:unqualified&&current?[current]:[];
  if(!matches.length&&current&&!opening&&
     /\b(?:the|my) (?:lever\s*tree|work\s*stream|document)(?:$|[,.!?]|\s+(?:with|by|to|and|so)\b)/i.test(query))return;
  return {kind,items:prefix.length?prefix.map(m=>m.row):items,matches,edit,discussion:undefined};
}

