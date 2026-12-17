/** Read the observation as corrected without rewriting the original transcript, its
 * photo, or any earlier issued document. Recognition can join two phrases. */
type Line = {kind?:string;walkAdvice?:boolean; text?:string; heard?:string; transcript?:string; struck?:boolean; at:number; who?:string;
  used?: readonly {name:string; status:string; input?:Record<string,unknown>}[]};
const words=(t:Line)=>(t.text || t.heard || t.transcript || '').trim();
const quantity=String.raw`\d+(?:\.\d+)?`;
const units=String.raw`(?:minutes?|mins?|seconds?|secs?|hours?|hrs?|kilograms?|kg|grams?|g|packs?|units?|pieces?|racks?|cases?|bottles?|trays?|pallets?|rpm|mm|%)`;
const correction=new RegExp(String.raw`^(.*?)(?:^|[\s,.!])(?:luna[, ]+)?(?:correction\b|actually\b|sorry\b|i said\b|no(?=[,.:]))[,:.\s]*(.{0,110}?)\b(${quantity})\s*(${units})\s*[,–-]?\s+not\s+(${quantity})(?:\s*(${units}))?[.!]?$`,'i');
const measure=new RegExp(String.raw`(?<![\d.,:+-])\b(${quantity})\s*(${units})(?![\w/])`,'gi');
function unit(s:string){
  return s.toLowerCase().replace(/^(minutes?|mins?)$/,'min').replace(/^(seconds?|secs?)$/,'sec')
    .replace(/^(hours?|hrs?)$/,'hr').replace(/^kilograms?$/,'kg').replace(/^grams?$/,'g').replace(/s$/,'');
}
function corrected(before:string, prefix:string, to:string, u:string, from:string){
  // Do not guess between readings or silently change the equipment or the units.
  if(before.includes('?')||/^(?:luna[, ]+)?(?:how|why|what|was|were|did|is|can|could|should|would|which|when)\b/i.test(before.trim()))return;
  const amounts=Array.from(before.matchAll(measure));
  // A single explicit sample duration is context for a count or weight.
  // Never choose between two readings, or change a duration by inference.
  const values=amounts.length===2&&!['min','sec','hr'].includes(unit(u))?
    amounts.filter(m=>!(['min','sec','hr'].includes(unit(m[2]))&&/\b(?:in|over|during|for)\s+$/i.test(before.slice(0,m.index)))):amounts;
  if(values.length!==1 || values[0][1]!==from || unit(values[0][2])!==unit(u))return;
  const pos=values[0].index;
  if(pos===undefined)return;
  const lead=prefix.toLowerCase().trim();
  const prior=before.slice(0,pos).trim().toLowerCase().replace(/^at \d{1,2}:\d{2}[, ]+/,'');
  if(!/^(?:(?:it|that) (?:was|is)|make that|i meant|i said)?$/.test(lead) && prior!==lead)return;
  return before.slice(0,pos)+to+before.slice(pos+from.length);
}
// A projected explicit correction that could not be tied to a single reading
// remains evidence to clarify, not a second measurement.
export const unresolvedWalkCorrection=(text:string)=>!text.includes('?')&&correction.test(text.trim());
export const correctionReview=(text:string)=>'Unresolved correction — review the original reading: '+text;
export function walkReadings<T extends Line>(turns:readonly T[], onCorrection?:(reading:T,revision:T)=>void):T[]{
  const out:T[]=[];
  for(const [index,t] of turns.entries()){
    const raw=words(t);
    // The instruction is not another action. Use the local write receipt,
    // never an assistant's claim. Keep unrelated observations intact.
    if(!t.struck && (t.kind==='said'||t.kind==='typed') &&
       /^(?:hey\s+)?luna[, ]+(?:please\s+)?assign\b[^!?.]*\baction\b[^!?.]*[.!]?$/i.test(raw)){
      const reply=turns[index+1];
      const assignments=reply?.kind==='reply' && !reply.struck
        ? reply.used?.filter(u=>u.name==='assign_action') : undefined;
      if(assignments?.length===1){
        const {status,input}=assignments[0];
        if(status!=='done')continue;
        const what=input?.what,owner=input?.owner;
        if(typeof what==='string' && what.trim() && typeof owner==='string' && owner.trim()){
          const text=owner.trim()+' will '+what.trim();
          const normal=(line:string)=>line.trim().toLowerCase().replace(/[.!]+$/,'').replace(/\s+/g,' ');
          const last=out[out.length-1];
          if(last && !last.struck && (last.kind==='typed'||last.kind==='said') && normal(words(last))===normal(text))continue;
          out.push({...t,text:'Action for '+owner.trim()+' — '+what.trim()});
          continue;
        }
      }
    }
    const match=!t.struck && (t.kind==='said'||t.kind==='typed') && !raw.includes('?') && raw.match(correction);
    if(match){
      const [,part,prefix,to,u,from,oldUnit]=match;
      const inline=part.trim().length>0;
      let position=out.length-1;
      while(position>=0&&out[position].kind==='reply')position--;
      // An answered comparison question is discussion, not a new observation.
      // Cross just that one exchange. Any other reading, photo, speaker or
      // unresolved cue is still a boundary.
      const question=out[position],answer=out[position+1];
      if(!inline&&question&&!question.struck&&question.who===t.who&&
          (question.kind==='typed'||question.kind==='said')&&answer?.walkAdvice&&!answer.struck&&
          !/\d/.test(words(question))&&/^(?:luna[, ]+)?(?:how|did|what|compare|has|have)\b.*\b(?:last|previous|prior) (?:walk|visit)\b/i.test(words(question)))
        position--;
      const prev=inline?t:out[position];
      if(prev && !prev.struck && (prev.kind==='said'||prev.kind==='typed') &&
          prev.who===t.who && t.at>=prev.at && t.at-prev.at<=120000 && (!oldUnit || unit(oldUnit)===unit(u))){
        const text=corrected(inline?part.trim():words(prev),prefix,to,u,from);
        if(text){
          onCorrection?.(prev,t);
          if(inline)out.push({...prev,text});
          else out[position]={...prev,text};
          continue;
        }
      }
    }
    out.push(t);
  }
  return out;
}
