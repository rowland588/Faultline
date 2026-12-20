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

// A saved board is a source. Only a direct instruction naming it can
// bring an edition into chat. Never infer a source from a prior reply.
export function savedBoardRequest(words:string){
  const cmd=normal(words);
  if(privateBoundary(cmd)||/\b(?:don['’]t|do not|not yet|without changing|private|off[- ](?:the[- ])?record|publish|send|email|share|files?|pictures?|photos?|uploaded|attached|screenshots?|workbooks?|delete|discard|approve|save)\b/i.test(cmd))return;
  const board=/\b(?:saved|existing|(?:current|latest)(?: saved)?) (?:tier[ -]?(\d+) )?white[ -]?board\b/i.exec(cmd);
  if(!board)return;
  const before=cmd.slice(0,board.index);
  if(!/^(?:(?:please|(?:can|could|would) you|i (?:want|need) (?:you )?to)[, ]+)*(?:edit|amend|change|correct|update|revise|simplify|rework|redesign|adjust)\b/i.test(before)&&
    !/^(?:on|for|in|under) .+[, ]+(?:please )?(?:edit|amend|change|correct|update|revise|simplify|rework|redesign|adjust)\b/i.test(before))return;
  const reference=/\b(?:on|for|under|at|in)?\s*(?:branch|condition|step)\s+\d+(?:\.\d+)*\s+(?:of|on|in|under)\s+(?:the |my |our )?([^,;!?\n]+?)\s+lever\s*tree\b/i.exec(cmd);
  return {title:reference?.[1].trim(),tier:board[1],latest:/^(?:current|latest)\b/i.test(board[0])};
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
