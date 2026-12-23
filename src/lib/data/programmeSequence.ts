import type { Programme } from './programme';

// A proposed sequence can be changed from the team's own words. A question
// about alternatives still belongs to the conversation.
export function sequenceRequest(words:string, selected=false) {
  if(!selected && !/\b(?:programme|transformation roadmap|improvement roadmap)\b/i.test(words))return false;
  if(/\b(?:should|could we|what if|what would|whether|would it|why|discuss|consider|suppose|imagine|might|don't|don’t|do not|not yet|never|without|avoid)\b/i.test(words))return false;
  const clean=words.replace(/^(?:luna[, ]+)?(?:please )?(?:(?:can|could|would) you )?(?:please )?/i,'');
  if(clean.includes('?')&& !/^(?:can|could|would) you /i.test(words))return false;
  return /(?:^|[.!:,]\s*|\b(?:and|please)\s+)(?:swap|reorder|resequence|switch the order|(?:move|put|bring)\b[^.?!]*(?:before|after|first|last|ahead of))\b/i.test(clean) ||
    /^(?:change|revise|update|amend)\b[^.?!]*\b(?:order|sequence|swap|first|last|before|after|ahead of)\b/i.test(clean) &&
    !/\b(?:keep|preserve|leave)\b[^.?!]*\b(?:order|sequence)\b/i.test(clean);
}

export type SequenceEdit = { order:string[]; turn:string };
const key=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ');

// Resolve only names in this saved edition. Do not choose a department by
// substring, regenerate the workshops or pass private trial material to files.
export function requestedOrder(plan:Programme,words:string) {
  const request=key(words);
  const commands=[...request.matchAll(/\b(swap|move|put|bring)\s+/g)];
  if(commands.length!==1 || /\b(?:either|or|unless|except|instead|if|not|only for|just for|also|then|but keep|add|remove|drop|replace|reorder|resequence)\b/.test(request))return;
  const [command]=commands;
  const phrase=request.slice((command.index??0)+command[0].length);
  const names=plan.modules.map(m=>m.name);
  const matches:string[][]=[];
  const validTail=(tail:string)=>{
    if(!/^(?:$|[.?!,]| (?:so|because|in (?:the |our |this )?(?:transformation |improvement )?programme|for the programme|to allow|to test|to check|with (?:two|three|[23])[- ]week)\b)/.test(tail))return false;
    return !/\b(?:shorten|lengthen|rewrite|edit|amend|rearrange|rename|reschedule|cancel|assign|approve)\b/.test(tail);
  };
  if(command[1]!=='swap'){
    for(const name of names){
      for(const position of ['first','last']){
        const prefix=key(name)+' '+position;
        if(!phrase.startsWith(prefix)||!validTail(phrase.slice(prefix.length)))continue;
        const rest=names.filter(n=>n!==name);
        matches.push(position==='first'?[name,...rest]:[...rest,name]);
      }
    }
  }
  for(const first of names)for(const second of names){
    if(first===second)continue;
    const a=names.indexOf(first), b=names.indexOf(second);
    for(const join of command[1]==='swap'?['and','with']:['ahead of','before','after']){
      const prefix=key(first)+' '+join+' '+key(second);
      if(!phrase.startsWith(prefix))continue;
      const rest=phrase.slice(prefix.length);
      if(!validTail(rest))continue;
      const order=names.slice();
      if(command[1]==='swap') [order[a],order[b]]=[second,first];
      else {
        order.splice(a,1);
        order.splice(order.indexOf(second)+(join==='after'?1:0),0,first);
      }
      matches.push(order);
    }
  }
  if(matches.length!==1)return;
  const order=matches[0];
  // Conflicting positional constraints need clarification, not a partial edit.
  for(const name of names){
    if(request.includes('keep '+key(name)+' first')&&order[0]!==name)return;
    if(request.includes('keep '+key(name)+' last')&&order[order.length-1]!==name)return;
  }
  return order;
}

export function reorderedModules(plan:Programme,order:readonly string[]){
  const modules=plan.modules;
  const indexed=new Map(modules.map(m=>[m.name,m]));
  if(order.length!==modules.length||new Set(order).size!==modules.length||
     order.some(name=>!indexed.has(name)))return;
  return order.map((name,i)=>{
    const previous=i?indexed.get(order[i-1]):undefined;
    const index=modules.findIndex(m=>m.name===name);
    const current=modules[index];
    const changedReceiver=order[i+1]!==modules[index+1]?.name;
    const namesAnother=modules.some(m=>m!==current && key(current.interface).includes(key(m.name)));
    if(index===i && modules[index-1]===previous && !(changedReceiver&&namesAnother))return current;
    // A changed incoming handover is a proposal based on the evidence to
    // bring, never a claim that a prior experiment succeeded.
    const handover=previous?'From '+previous.name+' · '+previous.evidence:
      'Start by checking the condition with '+name+' · '+current.condition;
    return {...current,interface:handover};
  });
}
