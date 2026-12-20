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

const boardCommand=/\b(?:save|approve|confirm|accept|apply|sign off|send|share|publish|email|export|print|delete|discard|archive|cancel|undo|assign|link|attach)\b/i;

// This identifies a reference to a prior board, never the board itself.
// A bare edit needs a clarification before any saved pages can be used.
function priorBoardEdit(words:string){
  const cmd=normal(words).replace(/[\s\p{Dash_Punctuation}]+/gu,' ');
  const polite=/^(?:(?:please|now|actually|(?:can|could|would) you|i (?:want|need) you to|i['’]d like (?:you )?to)[, ]+)+/i;
  const request=cmd.replace(polite,'').replace(/[, ]+please$/i,'');
  const target=/\b(?:(?:that|this|the same|the last|the previous) (?:white ?)?board|the (?:white ?)?board (?:that )?(?:we|you|i) (?:just )?(?:saved|made|created|drew|drafted))\b/i.exec(request);
  if(!target||privateBoundary(cmd)||boardCommand.test(cmd))return;
  if(/\b(?:steps?|branches|branch|conditions?|(?:lever ?)?trees?|projects?|workspaces?|customers?|clients?|(?:another|other|new|different) business|directors?|meetings?|dashboard|reports?|presentations?)\b/i.test(cmd))return;
  if(/\b(?:private|personal|sensitive|secret|off record|don['’]t|do not|not yet|without changing|instead of|advice|advise|suggest|recommend|should|what if)\b/i.test(request))return;
  if(/\b(?:files?|photos?|pictures?|screenshots?|images?|attachments?|attached|uploaded|workbooks?|spreadsheets?|excel|pdf|documents?|xlsx?|csv)\b|https?:\/\/|@/i.test(cmd))return;
  if(/\b(?:create|draw|design|standalone|from scratch|start (?:again|over|fresh)|make (?:another|new)|public)\b/i.test(cmd))return;

  const before=request.slice(0,target.index).trim();
  const after=request.slice(target.index+target[0].length).replace(/^[,: ]+/,'');
  const boardFirst=/^(?:on|in|for|with)$/i.test(before);
  const edit=boardFirst?after.replace(polite,''):before;
  if(!/^(?:change|edit|update|revise|adjust|amend|alter|modify|tweak|rework|correct|simplify|shorten|add|include|put|remove|replace|swap|switch|move|rename|relabel|reorder|split|merge|make)\b/i.test(edit))return;
  if(!boardFirst&&edit.includes(' ')&&!/\b(?:on|in|from|to|of|for)$/i.test(edit))return;
  if(/\b(?:white ?)?boards?\b/i.test(before+' '+after))return;
  const action=boardFirst?edit:[before,after].join(' ').trim();
  if(/^(?:remove|move|replace|swap)$/i.test(before))return;
  if(/^(?:change|edit|update|revise|adjust|amend|alter|modify|tweak|rework|correct)(?: it)?$/i.test(action)||
     /^make (?:a |some )?(?:changes?|edits?|adjustments?) (?:to|on)$/i.test(action))return 'detail';
  if(/^make(?:$| (?:a|an|another|new|for|into|from) )/i.test(action))return;
  return 'edit';
}

export function boardFollowUp(words:string):boolean{
  return !!priorBoardEdit(words);
}

export function needsBoardDetail(words:string):boolean{
  return priorBoardEdit(words)==='detail';
}

// An existing conversation needs an explicit reference to its brief.
// "Board" alone could be a dashboard or a board of directors.
export function continuedBoardRequest(words:string){
  const cmd=normal(words);
  if(!/\b(?:white[ -]?board|board)\b/i.test(cmd)||packRequest(cmd,false,false)!=='create'||boardCommand.test(cmd)||boardFollowUp(words)||
     privateBoundary(cmd)||/\b(?:pictures?|photos?|files?|workbooks?|screenshots?|uploaded|attached|private|dashboard|directors?|presentation|report|send|publish)\b/i.test(cmd))return false;
  return (/\bwhite[ -]?board\b/i.test(cmd)||/\b(?:branch|condition|step)\s+\d/i.test(cmd))&&
    referencesBrief(cmd);
}

export function referencesBrief(request:string){
  if(/\b(?:standalone|start (?:fresh|over)|from scratch|do not use|don['’]t use|unrelated)\b/i.test(request))return false;
  return /\b(?:discussed|agreed|from (?:that|this|above)|based on (?:that|this|the above)|(?:turn|make|put|use|take|convert) (?:that|this|it|those|these)|bring it|pull it|our discussion|what we['’]ve covered)\b/i.test(request);
}

// A time limit or a design concern can qualify a review, but cannot
// initiate one. Keep context to the task, never free-form chat excerpts.
const duration=String.raw`(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty) (?:mins?|minutes?|seconds?)`;
const occasion=String.raw`(?:(?:the|our|a) )?(?:(?:morning|daily|shift|tier \d+|\b${duration}) )?(?:meeting|handover|huddle|review)`;
const decision=/to (?:decide|see|identify|work out) (?:which (?:line|area|machine) needs (?:support|help|attention)|where (?:we )?need support|what (?:needs attention|to do first))/;
const timeLimit=new RegExp(`^(?:(?:we|i) (?:only )?have|there (?:is|are)) (?:only |just )?${duration} (?:(?:at|for|during|in) ${occasion}|${decision.source})$`,'i');
const useAt=new RegExp(` (?:at|for|during|in) ${occasion}$`,'i');
const retain=/,? (?:without (?:losing|dropping|removing|changing)|(?:while )?keeping) (?:(?:any|all|the|our|existing|current) )*(?:measures|metrics|kpis|lines|units|labels|columns|rows|detail|information)$/i;
const quality=/(?:any good|(?:good|clear|simple|readable|useful|effective|easy to read)(?: enough)?|fit for purpose|(?:too )?(?:busy|crowded|cluttered|complex|confusing|hard to read|difficult to use))/i;
const concern=new RegExp(`^it (?:feels|looks|seems|is) ${quality.source}$`,'i');
const assess=new RegExp(`^(?:is it ${quality.source}|how ${quality.source} is it|(?:does|would|will) it work(?: well)?)$`,'i');
const improvement=/^(?:what (?:would|should|could) (?:you|we|i) (?:change|improve|add|remove)(?: (?:on|to|about|from|in) it)?|how (?:would|could|should|can) (?:you|we|i) (?:(?:improve|simplify|redesign|declutter) it|make it (?:clearer|simpler|less busy|more readable|easier to (?:read|use|scan|understand))))$/i;

export function boardReviewRequest(words:string):boolean{
  const cmd=normal(words).replace(/[\s\p{Dash_Punctuation}]+/gu,' ').trim();
  if(privateBoundary(cmd)||boardCommand.test(cmd))return false;
  const board=/\b(?:(?:this|that|the same) (?:white ?)?board|the (?:saved |current )?white ?board)\b/i;
  if(!board.test(cmd))return false;
  const question=cmd.replace(board,'it').replace(/^(?:on|for|about) it[, ]+/i,'');
  let asked=false;
  for(const part of question.split(/[?!.;]+\s*|,?\s+and\s+|,\s+(?=how |what |is it )/i)){
    const clause=part.trim();
    if(timeLimit.test(clause)||concern.test(clause.replace(useAt,'')))continue;
    const q=clause.replace(/^(?:(?:please|(?:can|could|would) you)[, ]+)+/i,'')
      .replace(/[, ]+please$/i,'').replace(useAt,'').replace(retain,'').replace(useAt,'');
    if(!assess.test(q)&&!improvement.test(q)&&
       !/^(?:review|critique|assess|evaluate) it$/i.test(q)&&
       !/^(?:what do you think|what['’]s your (?:opinion|view)|what is your (?:opinion|view)) (?:of|about) it$/i.test(q)&&
       !/^(?:suggest (?:changes|improvements) to it|what(?:['’]s| is) missing(?: (?:on|from) it)?)$/i.test(q))return false;
    asked=true;
  }
  return asked;
}

// Only the immediate reply to an open design review can refer to
// “those” or “that”. Limit any preamble to a measurement period,
// a decision priority, or a release constraint the author has stated.
const measurePeriod=/^(?:(?:the|our) )?(?:plan|target|output|actuals?|good (?:parts|units|output)|rejects?|waste|downtime|production|counts?) (?:covers?|is for|are for|reflects?|counts?) (?:just |only )?(?:(?:the|this|each|a|our) )?(?:whole |full |current )?(?:day|week|shift|hour)$/i;
const priority=/^(?:(?:the|our) )?(?:first off (?:holds?|checks?|release)|quality (?:holds?|checks?|release)|safety|quality|rejects?|downtime|output) (?:(?:is|are) (?:the |our )?(?:first|main|top) (?:decision|priority|check)|comes? first|must come first)$/i;
const release=/^we (?:cannot|can['’]t|must not) (?:release|ship|run|move) (?:the )?(?:parts|units|product|them) (?:until|before) quality (?:clears|checks|releases) (?:them|it|the parts)$/i;
const reconsider=/^(?:how (?:would|does|should|could)|(?:would|does|should|could)) (?:that|this) (?:change|affect) (?:the|your|our) (?:design|layout|order|recommendation|advice|suggestion|priorities|sequence)$/i;
const grouping=/^(?:would|should|could) (?:you|we) still (?:put|keep|group|show|display|place) (?:those|these|them) (?:together|apart|separately|side by side|in the same (?:row|column|group))$/i;

export function boardRethink(words:string):boolean{
  const cmd=normal(words).replace(/[\s\p{Dash_Punctuation}]+/gu,' ').trim();
  if(privateBoundary(cmd)||boardCommand.test(cmd))return false;
  const clauses=cmd.split(/[?!.;]+\s*|,?\s+(?:but|and|whereas)\s+|,\s+(?=how |would |should |does )/i);
  const question=clauses.pop()||'';
  return (reconsider.test(question)||grouping.test(question))&&
    clauses.every(c=>timeLimit.test(c)||measurePeriod.test(c)||priority.test(c)||release.test(c));
}

// The caller must also have a live review of this board. A bare yes,
// a request to save or a question about the proposal is not an edit.
export function applyBoardReview(words:string):boolean{
  const request=normal(words).replace(/\s+/g,' ')
    .replace(/^(?:(?:yes|ok|okay|please|now|go ahead(?: and)?|(?:can|could|would) you)[, ]+)+/i,'')
    .replace(/[, ]+please$/i,'');
  return /^(?:(?:make|apply|use|implement) (?:those|these|your|the suggested) (?:changes|improvements|suggestions)|show me (?:that|the revised|your suggested) version)$/i.test(request);
}
