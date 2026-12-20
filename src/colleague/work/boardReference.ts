import {requestedPoint} from './objectives';
import {pageVisual} from './pageVisual';
import type {Stream} from './tracker';
import {eligibleTrees} from './treeTarget';
import {privateBoundary} from './commercial';

// These IDs live only in the owner's private return point. They do not grant
// access. Resolve against the current authorised records on every use.
export type BoardChat={id:string;turn:string};
export type BoardRef={tree:string;revision:number;node:string;material:string};

export function referencedBoard(rows:Stream[],ref:BoardRef){
  const trees=eligibleTrees(rows).filter(t=>t.id===ref.tree&&!t.plan.deletedOn&&t.revision===ref.revision);
  if(trees.length!==1)return;
  const [tree]=trees;
  const point=requestedPoint(tree.plan,'',ref.node);
  const matches=tree.plan.materials?.filter(m=>m.id===ref.material);
  if(!point||matches?.length!==1)return;
  const [saved]=matches;
  if(!saved.origin||saved.origin.node!==point.id||saved.origin.subject!==point.text||
     saved.origin.revision!==tree.revision||saved.origin.pages?.length||saved.pages.length!==1||
     !pageVisual(saved.pages[0]).board)return;
  return {tree,point,saved};
}

export function approvedBoard(tree:Stream,material?:string){
  const page=tree.plan.materials?.[0];
  const node=page?.origin?.node;
  if(!material||page?.id!==material||!node)return;
  const ref={tree:tree.id,revision:tree.revision,node,material};
  return referencedBoard([tree],ref)?ref:undefined;
}

export const whichBoard='Which saved whiteboard do you mean? Give me the Lever Tree name and branch number.';
export const boardQuestion=(title:string,key:string,edition:number)=>
  'What would you like to change on “'+title+'” (branch '+key+', revision '+edition+')?';

export function boardDetail(words:string){
  if(privateBoundary(words)||/\b(?:never|not|don['’]t|save|discard|send|share|publish|approve|client|customer|branch|tree|private|files?|photo|workbook|documents?|delete|board|whiteboard)\b/i.test(words))return false;
  return /^(?:please )?(?:add|remove|include|put|show|change|swap|move|edit|rename|simplify|replace|keep|use|make|drop|split|switch|reorder|reduce|shorten)\b.+/i.test(words.trim());
}
