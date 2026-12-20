import {normal,savedBoardRequest} from './boardRequest';
import {otherCustomer} from './commercial';
import {requestedPoint} from './objectives';
import {pageVisual} from './pageVisual';
import type {Stream} from './tracker';
import {eligibleTrees} from './treeTarget';
import type {Material} from './workAdvice';

export const boardLabel=(m:Material)=>m.title+' · Revision '+m.origin?.revision;

// Call with the current owner's authorised customer rows. Reconstruct the
// choices from the branch each time, never from an assistant reply.
export function resolveBoards(rows:Stream[],words:string){
  const revision=savedBoardRequest(words);
  const cmd=normal(words);
  const title=(s:string)=>s.replace(/\s*lever\s*tree\s*$/i,'').trim().toLowerCase();
  const trees=eligibleTrees(rows).filter(t=>!t.plan.deletedOn&&title(t.title)===revision?.title?.toLowerCase());
  if(!revision?.title||otherCustomer.test(words)||trees.length!==1||(cmd.match(/\blever\s*tree\b/gi)||[]).length!==1)
    return 'Which tree and branch hold the board? Give the full name, for example “Revise the saved whiteboard on branch 1.1 of the Shift basics Lever Tree”.';
  const [tree]=trees;
  const point=requestedPoint(tree.plan,cmd,'');
  const branches=[...cmd.matchAll(/\b(?:branch|step|condition|point)\s+(\d+(?:\.\d+)*)/gi)];
  if(!point||branches.some(b=>b[1]!==point.key)||point.id==='purpose')
    return 'Check the branch number and open the matching objective before revising the board.';
  const matches=(tree.plan.materials||[]).filter(m=>m.origin?.node===point.id&&m.pages.some(p=>p.board));
  if(!matches.length)return 'I couldn’t find a saved whiteboard there. Check the branch or ask me to draw a new board.';
  const boards=matches.filter(m=>m.id&&m.title.trim()&&m.origin?.subject===point.text&&Number.isInteger(m.origin.revision)&&
    m.origin.revision<=tree.revision&&m.pages.length===1&&!m.origin.pages?.length&&pageVisual(m.pages[0]).board);
  if(!boards.length)return 'I couldn’t confirm a single board for the current branch. Check the original edition in Documents.';
  const candidates=boards.filter(m=>{
    if(!revision.tier)return true;
    const tiers=[...(m.title+' '+m.pages[0].heading).matchAll(/\b(?:tier[ -]?|T)(\d+)\b/gi)];
    return tiers.length>0&&tiers.every(t=>t[1]===revision.tier);
  });
  if(!candidates.length)return 'I couldn’t confirm that tier. Check the board title in Documents before revising it.';
  if(new Set(candidates.map(m=>boardLabel(m).toLowerCase())).size!==candidates.length||
    new Set(candidates.map(m=>m.id)).size!==candidates.length)
    return 'I can’t distinguish those editions. Check the original boards in Documents.';
  const [first]=candidates;
  const latest=revision.latest&&matches.length===candidates.length&&candidates.slice(1).every(m=>
    m.title.trim().toLowerCase()===first.title.trim().toLowerCase()&&first.origin&&m.origin&&m.origin.revision<first.origin.revision);
  if(matches.length>1&&candidates.length===1)
    return 'I can’t confirm which edition you meant. Check the board in Documents.';
  return {tree,point,boards:latest?[first]:candidates};
}

export function savedBoardOptions(rows:Stream[],words:string){
  const options=resolveBoards(rows,words);
  return typeof options==='string'?undefined:options;
}
