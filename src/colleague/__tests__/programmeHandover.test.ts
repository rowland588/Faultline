import { describe, expect, it } from 'vitest';
import type { ConvReport } from '../../lib/data/outputs';
import { newConversation, type ColleagueTurn } from '../conversation';
import { handoverEvidence, handoverQuestion } from '../programmeHandover';

const at=Date.UTC(2026,10,1);
const plan={at,title:'Brake components',version:2,programme:{weeks:2,modules:[
  {name:'Grinding',evidence:'Two matching batch tags'},{name:'Dispatch'},{name:'Packing'},
]}} as ConvReport;
const question='What did our team decide and what is still open for the next shift handover?';
const anchor='Grinding reported an inconclusive test. One batch was checked twice.';
const decision='We decided to try another batch.';
const issue='At the weekly review Dispatch asked for a loading time.';
const offer='Cass volunteered to meet Dev from Dispatch.';
const amend='Correction. Mei offered to meet Dev, not Cass.';
const now=at+20*86400000;
function conversation(id:string,start:number,...lines:(string|Partial<ColleagueTurn>)[]){
  const chat=newConversation({id,name:'Review',at});
  Object.assign(chat.facts,{turns:lines.map((line,i)=>({
    kind:'typed',id:String(i),at:at+(start+i)*86400000,...(typeof line==='string'?{text:line}:line),
  }))});
  return chat;
}
const notes=conversation('source',1,anchor,decision,issue,offer);
const review=conversation('review',7,question,{kind:'reply',text:'Invented commitment.'},{kind:'said',heard:amend});
const read=(chats:typeof notes[],words=question,before=now)=>handoverEvidence(chats,plan,words,before);

describe('Returning to the weekly decision',()=>{
  it('uses person reports, a later spoken correction and the proposal for the right department',()=>{
    const focus=read([review,notes]);
    const data=JSON.parse(focus.split('\n').pop()!);
    expect(data.module).toMatchObject({name:'Grinding',span:'Weeks 1–2',evidence:'Two matching batch tags'});
    expect(data.reports.map((q:{words:string})=>q.words)).toEqual([anchor,decision,issue,offer,amend]);
    expect(data.reports[data.reports.length-1]).toMatchObject({correction:true,day:'2026-11-10',source:'review'});
    expect(focus).not.toContain('Invented');
    expect(read([review,notes],question,at+9*86400000)).not.toContain(amend);
    expect(read([review])).not.toContain(amend);
  });
  it('asks when the trial is ambiguous and lets the person distinguish the trial from a dependency',()=>{
    const another=conversation('another',5,'Packing reported an inconclusive test.', 'We chose a different label.');
    expect(read([notes,another])).toMatch(/Ask for the department/);
    const scoped=read([notes,another],'What did Grinding choose at the weekly tier meeting?');
    expect(scoped).toContain(issue);
    expect(scoped).not.toContain('different label');
    expect(read([notes,conversation('other',6,anchor)])).not.toContain(offer);
  });
  it('breaks the chain at withheld, withdrawn or unrelated reports',()=>{
    for(const line of ['Private. Cass offered to resign.',{text:issue,struck:true},'Can we use a different method?','We switched to the annual budget.']){
      const result=read([conversation('source',1,anchor,line,offer)]);
      expect(result).not.toContain(offer);
      expect(result).not.toContain('resign');
      expect(result).not.toContain(issue);
    }
    expect(read([conversation('old',-1,anchor,offer)])).not.toContain(offer);
  });
  it('does not transfer a correction from another topic, a chat-only question or another volunteer',()=>{
    for(const lines of [[question,'Let’s discuss something else.',amend],['In this chat, '+question,amend],
      [question,'Correction. Kim offered to meet Dev, not Sol.']]){
      expect(read([notes,conversation('other',6,...lines)])).not.toContain(lines[lines.length-1]);
    }
  });
  it('keeps an unrelated department offer and its correction out of the handover',()=>{
    const unrelated='Cass volunteered to meet Dev from Packing about stock counts.';
    const other=conversation('elsewhere',6,'What did Packing decide at the weekly tier review?',amend);
    const focus=read([conversation('source',1,anchor,decision,issue,offer,unrelated),other]);
    expect(focus).toContain(offer);
    expect(focus).not.toContain(unrelated);
    expect(focus).not.toContain(amend);
  });
  it('routes a direct correction without turning general advice or a request to write into a review',()=>{
    const turns=[{kind:'typed',text:question}] as ColleagueTurn[];
    expect(handoverQuestion(question,[])).toBe(question);
    expect(handoverQuestion(amend,turns)).toBe(question);
    expect(handoverQuestion(amend,[])).toBeUndefined();
    for(const words of ['How should a team choose a shift handover format?', 'Draft a weekly review of what the team decided.',
      'What is a tier meeting?', 'How should we handle a handover?']){
      expect(handoverQuestion(words,[])).toBeUndefined();
    }
  });
});
