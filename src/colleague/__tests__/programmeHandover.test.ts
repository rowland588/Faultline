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

describe('Bringing a decision back from the other department',()=>{
  const raised='At the weekly tier meeting we asked Dispatch who will provide the batch release sheet and when.';
  const board=conversation('board',1,anchor,decision,raised,offer);
  const reply='Dispatch and Grinding agreed that the Grinding lead will bring the batch release sheet.';
  const time='Grinding and Dispatch agreed to review the batch release sheet at eight.';
  const seen='Dispatch and Grinding checked the batch release sheet at handover. The first copy was missing.';
  const data=(chats:typeof notes[])=>JSON.parse(read(chats).split('\n').pop()!);

  it('can ask about a response by partner and keeps a short follow-up local to the review',()=>{
    const ask='What came back from Dispatch at the weekly tier meeting?';
    const short='What came back from Dispatch?';
    const history=[{kind:'typed',text:question},{kind:'said',heard:amend}] as ColleagueTurn[];
    expect(handoverQuestion(ask,[])).toBe(ask);
    expect(handoverQuestion(short,[])).toBeUndefined();
    expect(handoverQuestion(short,history)).toContain('Dispatch');
    expect(read([board,conversation('answer',7,reply)],ask)).toContain(reply);
    expect(read([board,notes,conversation('answer',7,reply)],ask)).not.toContain(reply);
    expect(read([board],ask.replace('Dispatch','Logistics'))).not.toContain(anchor);
    const side=conversation('other',5,'Dispatch reported a failed trial of the forklift sign.');
    expect(read([board,side],ask)).toContain('Ask for the department');
    expect(handoverQuestion(short,[{kind:'typed',text:'In this chat, '+question}] as ColleagueTurn[])).toBeUndefined();
  });
  it('orders a partial answer, timing and a missing copy across visits without rewriting the issue',()=>{
    const owner=conversation('answer',6,reply);
    const timing=conversation('date',10,time);
    const check=conversation('visit',14,seen);
    const partial=data([board,owner]);
    expect(partial.updates).toEqual([{day:'2026-11-07',source:'answer',words:reply,kind:'decision',correction:false}]);
    const result=data([check,review,timing,owner,board]);
    expect(result.reports.map((r: {words:string})=>r.words)).toEqual([anchor,decision,raised,offer,amend]);
    expect(result.updates.map((r: {words:string})=>r.words)).toEqual([reply,time,seen]);
    expect(result.updates[2]).toMatchObject({source:'visit',day:'2026-11-15',kind:'check'});
    expect(read([owner,board])).toContain('not proof of delivery');
    expect(read([board,check],question,at+14*86400000)).not.toContain(seen);
  });
  it('retains a dispute alongside a dated explicit correction',()=>{
    const dispute='Grinding and Dispatch disputed the batch release sheet deadline.';
    const corrected='Correction. Dispatch and Grinding agreed to review the batch release sheet at nine.';
    const result=data([board,conversation('owner',7,time,dispute,corrected)]);
    expect(result.updates.map((r: {correction:boolean})=>r.correction)).toEqual([false,false,true]);
  });
  it('excludes a namesake issue, inaccessible evidence, suggestions and unrelated decisions',()=>{
    const unrelated=conversation('other',5,'Dispatch and Grinding agreed to a new paint colour.',
      'Dispatch and Packing agreed a batch release sheet time.',
      'Both teams agreed to it.', 'Private. '+reply, 'Could Dispatch and Grinding have agreed the batch release sheet?',
      'Grinding and Dispatch might have agreed to issue the batch release sheet.',
      {kind:'reply',text:reply},{text:reply,struck:true});
    expect(data([board,unrelated,conversation('earlier',2,reply)]).updates).toEqual([]);
    expect(read([unrelated,conversation('alone',8,reply)])).not.toContain(reply);
  });
  it('asks when two matching escalations could own the answer',()=>{
    expect(read([conversation('duplicate',1,anchor,raised,raised),conversation('answer',9,reply)])).not.toContain(reply);
  });
});

describe('Revisiting a missed handover after the proposed exercise changes',()=>{
  const issue='At the weekly tier review we asked Dispatch about the batch release sheet.';
  const trial=conversation('grinding',1,anchor,decision,issue,offer);
  const missed='Grinding and Dispatch checked the batch release sheet. It was missing.';
  const seen='Dispatch and Grinding checked the batch release sheet and received a signed copy.';
  const history=[conversation('second',9,missed),trial,conversation('first',5,missed)];
  const first={conversation:'one',report:{...plan,id:'first',version:1,programme:{...plan.programme!,
    modules:plan.programme!.modules.map(m=>({...m,practice:'Test the batch tags'}))}}};
  const revised=structuredClone(first);
  revised.conversation='two';
  Object.assign(revised.report,{id:'second',version:2,at:at+10*86400000});
  revised.report.programme.from={id:'first',conversation:'one',version:1};
  Object.assign(revised.report.programme.modules[0],{practice:'Choose a batch and test receipt',evidence:'Bring both signatures'});
  const later=structuredClone(revised);
  later.conversation='three';
  Object.assign(later.report,{id:'third',version:3,at:at+15*86400000});
  Object.assign(later.report.programme,{weeks:3,from:{id:'second',conversation:'two',version:2}});
  const review=(editions=[first,revised],chats=history)=>{
    const source=editions[editions.length-1];
    return handoverEvidence(chats,source.report,question,now,{editions,source});
  };
  const data=(s:string)=>JSON.parse(s.split('\n').pop()!);
  it('preserves two distinct missed copies without crediting a proposed fix',()=>{
    const focus=review();
    expect(focus).toContain(missed);
    expect(data(focus).previous.updates.map((u:{source:string})=>u.source)).toEqual(['first','second']);
    expect(data(focus).updates).toEqual([]);
    expect(data(focus).previous.version).toBe(1);
    expect(data(focus).module.evidence).toBe('Bring both signatures');
    expect(focus).toMatch(/no follow-up/i);
  });
  it('keeps new checks distinct even after timing changes and excludes boundary and private turns',()=>{
    const chats=[...history,conversation('boundary',10,missed),conversation('new',11,seen,'Private. '+missed),
      conversation('future',20,missed)];
    const focus=review([first,revised,later],chats);
    expect(focus).toContain(seen);
    expect(data(focus).version).toBe(3);
    expect(data(focus).activityVersion).toBe(2);
    expect(data(focus).updates.map((u:{source:string})=>u.source)).toEqual(['new']);
    expect(data(focus).previous.updates).toHaveLength(2);
  });
  it('rejects hidden, duplicate, wrong or mixed parentage and ambiguous issues',()=>{
    const changed=structuredClone(revised);
    changed.report.programme.modules[2].practice='A second edit';
    for(const editions of [[revised],[{...first,conversation:'elsewhere'},revised],[first,first,revised],
      [first,{...revised,report:{...revised.report,version:4}}],[first,changed]]){
      expect(review(editions)).not.toContain(missed);
    }
    expect(review([first,revised],[...history,conversation('extra',6,anchor,issue)])).not.toContain(missed);
  });
});
