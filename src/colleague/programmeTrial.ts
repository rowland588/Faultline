import type { ToolStudy } from '../lib/study';
import type { ConvReport } from '../lib/data/outputs';
import { factsOfConversation, turnsOfConversation } from './conversation';

export interface TrialQuote {
  source:string;
  day:string;
  words:string;
  correction:boolean;
}

// Only an explicit question about events can bring reports into a private
// review. Ordinary questions about a proposal need the schedule alone.
export function trialQuestion(words:string) {
  return /\b(?:actually|happened|observed|observations?|found|decision|decide[ds]?|correction|reported|outcome|results?|disagree\w*|did (?:the|our|we))\b/i.test(words);
}

export function trialQuotes(chats:ToolStudy[], report:ConvReport, question:string, before:number): TrialQuote[] {
  if(!report.programme||!trialQuestion(question))return [];
  const tokens=(s:string)=>' '+s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
  const names=report.programme.modules.map(m=>tokens(m.name));
  const targets=names.filter(n=>tokens(question).includes(n));
  if(targets.length!==1)return [];
  const rows:{at:number;quote:TrialQuote}[]=[];
  for(const chat of chats){
    let linked=false;
    for(const turn of turnsOfConversation(factsOfConversation(chat))){
      if(turn.kind!=='typed' && turn.kind!=='said')continue;
      const words=(turn.text||turn.heard||'').trim();
      if(turn.struck || !(turn.at>report.at && turn.at<before) || !words || words.length>500 ||
        /\?|\b(?:private|confidential|off the record|hypothetical|suppose|imagine|should we|could we|do not share)\b/i.test(words)){
        linked=false;
        continue;
      }
      const mentioned=names.filter(n=>tokens(words).includes(n));
      const correction=/^(?:correction|actually|i meant|to clarify|let me correct)\b/i.test(words);
      const direct=mentioned.length===1 && mentioned[0]===targets[0] &&
        /\b(?:trial|experiment|test|workshop)\b/i.test(words) &&
        /\b(?:observed|saw|found|noticed|reported|disputed|agreed|decided|chose|measured|recorded|failed|passed|showed|corrected)\b/i.test(words);
      linked=direct || (linked && correction && !mentioned.length);
      if(!linked)continue;
      rows.push({at:turn.at,quote:{source:chat.id,day:new Date(turn.at).toISOString().slice(0,10),words,correction}});
    }
  }
  // Do not silently drop half of an observation/correction pair.
  if(rows.length>10 || rows.reduce((n,row)=>n+row.quote.words.length,0)>2600)return [];
  return rows.sort((a,b)=>a.at-b.at).map(row=>row.quote);
}
