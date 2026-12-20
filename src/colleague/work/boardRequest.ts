import {privateBoundary} from './commercial';

export const normal=(s:string)=>s.trim().replace(/[.?!]+$/,'').replace(/^luna[, ]+/i,'').trim();

// A board for the branches is a document. A step about checking that
// board is still a tree edit. Only an open draft or an explicitly included
// edition supplies the subject of a short correction such as “make it six minutes”.
export function packRequest(cmd:string,revising:boolean,saved:boolean){
  const request=cmd.replace(/^(?:(?:yes|okay|ok|now|actually|please|(?:could|can|would) you|i (?:need|want) (?:you )?to|i['’]d like to)[, ]+)+/i,'');
  const pages=/\b(?:packs?|(?:white[ -]?)?boards?|agendas?|handover sheets?|(?:escalation|decision|action) logs?|templates?|supporting documentation)\b/i;
  const study=/\b(?:study|observation sheet|recording sheet|data collection sheet)\b/i;
  const structure=/\b(?:steps?|branch(?:es)?|conditions?|purpose|(?:lever\s*)?tree)\b/i;
  const create=/^(?:write|build|create|draft|produce|design|generate|make|prepare|turn|draw|sketch|lay out|put together)\b/i.test(request);
  if(!create&&!/^(?:add|edit|shorten|change|update|revise|rewrite|simplify|amend|include|keep|replace|remove|move|use|put|give|correct|split|switch)\b/i.test(request))return;
  const first=request.split(study.test(request)?study:pages,1)[0];
  if(structure.test(first)&&!/^turn .+ into\b/i.test(request))return;
  if(study.test(request)&&!pages.test(request)){
    if(create)return 'study';
    if(revising||saved||/^(?:edit|revise|change|update|rewrite|amend)\b/i.test(request))return 'revise';
  }
  if(create&&pages.test(request))return 'create';
  if(saved&&!create&&!structure.test(request)&&/\b(?:columns?|fields?|units?)\b/i.test(request))return 'revise';
  if(saved&&!create&&!structure.test(request)&&(pages.test(request)||/\b(?:pages?|slides?|deck|presentation|document|materials?)\b/i.test(request)))return 'revise';
  if(revising||pages.test(request)&&/^(?:edit|shorten|change|update|revise|rewrite|simplify|amend)\b/i.test(request))return 'revise';
}

// An existing conversation needs an explicit reference to its brief.
// "Board" alone could be a dashboard or a board of directors.
export function continuedBoardRequest(words:string){
  const cmd=normal(words);
  if(!/\b(?:white[ -]?board|board)\b/i.test(cmd)||packRequest(cmd,false,false)!=='create'||
     privateBoundary(cmd)||/\b(?:pictures?|photos?|files?|workbooks?|screenshots?|uploaded|attached|private|dashboard|directors?|presentation|report|send|publish)\b/i.test(cmd))return false;
  return (/\bwhite[ -]?board\b/i.test(cmd)||/\b(?:branch|condition|step)\s+\d/i.test(cmd))&&
    referencesBrief(cmd);
}

export function referencesBrief(request:string){
  if(/\b(?:standalone|start (?:fresh|over)|from scratch|do not use|don['’]t use|unrelated)\b/i.test(request))return false;
  return /\b(?:discussed|agreed|from (?:that|this|above)|based on (?:that|this|the above)|(?:turn|make|put|use|take|convert) (?:that|this|it|those|these)|bring it|pull it|our discussion|what we['’]ve covered)\b/i.test(request);
}
