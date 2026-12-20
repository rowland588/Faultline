import {customerKey} from '../../lib/customers';
import {privateBoundary} from './commercial';
import {activeTrees,points,validateLink,type MapConfig,type RouteLink} from './strategyMap';
import type {Stream} from './tracker';

export type TreeJoin={message:string;edge?:RouteLink};
const clarify='Which two saved Lever Trees should I link? Give both full names and the parent branch, or use the goals.';
const clean=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const title=(s:string)=>clean(s).replace(/\s+lever\s*tree$/,'');
const pointName='(?:branch|condition|step) (\\d+(?:\\.\\d+)*)';
const before=new RegExp('^(?:the )?'+pointName+' (?:of|on|in) (.+)$');
const after=new RegExp('^(.+?),? '+pointName+'$');

function endpoint(words:string,trees:Stream[]){
  const text=clean(words);
  const prefix=before.exec(text);
  const suffix=after.exec(text);
  const number=prefix?.[1]??suffix?.[2];
  const name=(prefix?.[2]??suffix?.[1]??text)
    .replace(/^(?:the )?(?:goal|purpose) of /,'')
    .replace(/^(?:the |my |our )?(?:lever\s*tree|tree) (?:called |named )?/,'');
  const names=[name,name.replace(/^(?:the|my|our) /,'')].map(s=>title(s).replace(/^[“"](.+)[”"]$/,'$1'));
  const matches=trees.filter(t=>names.includes(title(t.title)));
  if(matches.length!==1)return;
  const tree=matches[0];
  const options=points(tree).filter(p=>p.label===(number||'Goal'));
  if(options.length!==1||!tree.id||tree.id==='new')return;
  return {tree,point:options[0],number};
}

// A proposed route only. MapWindow loads the latest map and asks the person
// to review the endpoints before its normal save and revision checks.
export function treeJoin(rows:Stream[],owner:string,client:string,words:string,config?:MapConfig):TreeJoin|undefined{
  const cmd=clean(words).replace(/^luna[, ]+/,'').replace(/[.?!]+$/,'').replace(/[, ]+please$/,'');
  const intent=/^(?:(?:please|can you|could you|would you|i want to|i need to)[, ]+)*(join|link|connect|merge|combine) (.+)$/.exec(cmd);
  if(!intent||privateBoundary(cmd)||/\b(?:do not|don['’]t|not yet|save|approve|send|share|publish|delete|archive|private|customer|client|workspace)\b/.test(cmd))return;
  if(/^(?:a |the |this |that )?(?:file|document|report|action|task|evidence|finding|workstream|dashboard|photo|workbook)\b/.test(intent[2]))return;
  const explicit=/\b(?:lever\s*)?trees?\b/.test(cmd);
  const merge=/^(?:merge|combine)$/.test(intent[1])||/\b(?:into one|into a single|merge|combine)\b/.test(intent[2]);
  const body=intent[2].replace(/^(?:(?:the|my|our|these|those|two|both|saved) )*(?:lever\s*)?trees(?: called| named)?[:, ]+/,'')
    .replace(/ together$/,'').replace(/ (?:lever\s*)?trees$/,'');
  if(!owner.trim()||!customerKey(client)||client.includes('\0'))return explicit?{message:'Choose a customer workspace first.'}:undefined;
  const trees=activeTrees(rows,owner,client);
  // Try every split so “Health and Safety” remains one complete title.
  const pairs=[];
  for(const split of body.matchAll(/ (and|to|with|under|below|above|into|&) /g)){
    const index=split.index??0;
    const a=endpoint(body.slice(0,index),trees),b=endpoint(body.slice(index+split[0].length),trees);
    if(!a||!b)continue;
    const reverse=/^(?:under|below)$/.test(split[1])||split[1]==='to'&&!a.number&&!!b.number;
    pairs.push(reverse?{parent:b,child:a}:{parent:a,child:b});
  }
  if(!explicit&&!pairs.length)return;
  if(merge)return {message:'A connection keeps the trees separate. To combine them into one draft, what shared goal and branches should it keep? Both originals are unchanged.'};
  if(pairs.length!==1)return {message:clarify};
  const [{parent,child}]=pairs;
  if(parent.tree.id===child.tree.id)return {message:'Choose two different Lever Trees.'};
  const edge={parent:parent.tree.id,branch:parent.point.id,child:child.tree.id,focus:child.point.id};
  const mapTrees=[parent,child].map(({tree,point})=>({id:tree.id,title:tree.title,points:[{...point,status:'',proof:[],work:[]}]}));
  try{validateLink(mapTrees,config?.links??[],edge);}
  catch(e){return {message:e instanceof Error?e.message:clarify};}
  return {edge,message:'Review the proposed connection from '+parent.tree.title+' ('+parent.point.label+') to the supporting tree '+child.tree.title+' ('+child.point.label+'). Nothing has changed.'};
}
