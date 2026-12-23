import { describe, expect, it } from 'vitest';
import { newConversation } from '../conversation';
import { compareTrialEditions, comparesTrials, trialQuotes } from '../programmeTrial';
import { revisesEvidence, experimentDepartment, experimentModules, experimentRequest } from '../../lib/data/programmeExperiment';
import type { ConvReport } from '../../lib/data/outputs';
import type { Programme } from '../../lib/data/programme';

const day=Date.UTC(2026,11,17);
const question='In our programme, what happened in the Paint trial?';
const report={at:day,programme:{weeks:2,modules:[{name:'Paint',practice:'Keep a tag'},{name:'Cut'}]}} as ConvReport;
const plan=report.programme as Programme;
const edit='Adapt the Paint trial in the programme. Compare changes across shifts.';
const replacement='Invite the teams to pick a reference tag\nAgree whether to keep it\nCheck another rack at the daily meeting';

describe('Revisiting a proposed experiment',()=>{
  it('keeps a correction with the right speaker evidence across days',()=>{
    const chat=newConversation({id:'test',at:day,name:'Workshop'});
    const words='Day shift reported the Paint trial passed.';
    const correction='Correction. The tags were different.';
    Object.assign(chat.facts,{turns:[
      {at:day-1,kind:'typed',text:words},
      {at:day+1,kind:'typed',text:words},
      {at:day+2,kind:'reply',text:'The Paint trial failed.'},
      {at:day+86400000,kind:'said',heard:correction},
      {at:day+86400001,kind:'typed',text:'The Cut trial passed.'},
      {at:day+86400002,kind:'typed',text:'Correction. Different trial.'},
      {at:day+86400003,kind:'typed',text:'The Paint trial failed.',struck:true},
      {at:day+86400004,kind:'typed',text:'Private. The Paint trial failed.'},
      {at:day+86400005,kind:'typed',text:'The Paint trial failed.'},
    ].map((t,i)=>({...t,id:'t'+i}))});
    const quotes=trialQuotes([chat],report,question,day+86400005);
    expect(quotes).toEqual([
      {day:'2026-12-17',source:'test',words,correction:false},
      {day:'2026-12-18',source:'test',words:correction,correction:true},
    ]);
    expect(trialQuotes([chat],report,'When is the Paint workshop?',Infinity)).toEqual([]);
    expect(trialQuotes([chat],report,question+' And Cut?',Infinity)).toEqual([]);
  });
  it('requires one named department and an explicit revision',()=>{
    expect(experimentRequest(edit,false)).toBe(true);
    expect(experimentDepartment(plan,edit)).toBe('Paint');
    for(const q of ['We decided to adapt the Paint trial in our programme.', 'Should we revise the Paint trial?', 'Change the trial if they agree.'])
      expect(experimentRequest(q,true)).toBe(false);
    for(const q of ['Revise the Painter trial','Revise the Cut and Paint experiment',edit+' Swap Paint and Cut.'])
      expect(experimentDepartment(plan,q)).toBeUndefined();
  });
  it('limits a paired change to practice and evidence, only when requested',()=>{
    const request='Adapt the Paint trial and evidence to collect in our programme. Keep the review.';
    expect(experimentDepartment(plan,request)).toBe('Paint');
    expect(revisesEvidence(request)).toBe(true);
    expect(revisesEvidence(edit+' Keep the evidence.')).toBe(false);
    expect(experimentDepartment(plan,'Change the Paint trial and evidence and Cut trial')).toBeUndefined();
    const lines='Choose a tagged panel\nBring the tag and a copy of each call';
    expect(experimentModules(plan,'Paint',lines)).toBeUndefined();
    expect(experimentModules(plan,'Paint',replacement,true)).toBeUndefined();
    expect(experimentModules(plan,'Paint',lines+'\nApproved',true)).toBeUndefined();
    expect(experimentModules(plan,'Paint',lines,true)).toEqual([
      {...plan.modules[0],practice:'Choose a tagged panel',evidence:'Bring the tag and a copy of each call'},plan.modules[1]]);
  });
  it('amends one exercise, preserving the original and all other departments',()=>{
    const updated=experimentModules(plan,'Paint',replacement);
    expect(updated?.[0].sustain).toContain('daily meeting');
    expect(updated?.[1]).toBe(plan.modules[1]);
    expect(plan.modules[0].practice).toBe('Keep a tag');
    for(const text of [replacement+'\nApproved',replacement.replace('Invite','Assigned'),replacement.replace('daily','week 5'),'Keep a tag\nReview\nConfirm','Only activity'])
      expect(experimentModules(plan,'Paint',text)).toBeUndefined();
  });
});

describe('Comparing the trial before and after a programme revision',()=>{
  const when=(n:number)=>day+n*86400000;
  const previous={conversation:'start',report:{...report,id:'a',version:1}};
  const current={conversation:'new',report:{...report,id:'b',version:2,at:when(3),programme:{
    ...plan,weeks:2,from:{conversation:'start',id:'a',version:1},
    modules:[{...plan.modules[0],practice:'Match a tag'},plan.modules[1]],
  }}};
  const words='Why did we change this experiment, what happened when we retried it, and is it holding across shifts?';
  const chat=newConversation({id:'notes',at:day,name:'Trial'});
  const old='Days reported the Paint trial passed.';
  const correction='Correction. These were different items.';
  const follow='Nights reported a disagreement during the Paint retry.';
  Object.assign(chat.facts,{turns:[
    {kind:'typed',text:old,at:when(1)},
    {kind:'reply',text:'Both shifts reported the Paint trial passed.',at:when(2)},
    {kind:'said',heard:correction,at:when(4)},
    {kind:'typed',text:follow,at:when(5)},
    {kind:'typed',text:'The Paint trial passed.',at:when(6)},
  ].map((t,i)=>({...t,id:String(i)}))});
  it('preserves a correction to the initial account after the revision',()=>{
    const result=compareTrialEditions([previous,current],current,[chat],words,when(6));
    expect(result?.previous.reports.map(q=>[q.words,q.day])).toEqual([[old,'2026-12-18'],[correction,'2026-12-21']]);
    expect(result?.current.reports.map(q=>q.words)).toEqual([follow]);
    expect(result?.current.practice).toBe('Match a tag');
    expect(result?.previous.practice).toBe('Keep a tag');
  });
  const timing={conversation:'later',report:{...current.report,id:'c',version:3,at:when(5)+100,programme:{
    ...current.report.programme,weeks:3,from:{conversation:'new',id:'b',version:2},
  }}};
  it('uses the experiment boundary even if the consultant later changes the cadence',()=>{
    const result=compareTrialEditions([timing,previous,current],timing,[chat],words,when(7));
    expect(result?.schedule).toEqual({version:3,weeks:3});
    expect(result?.previous.reports.map(q=>q.words)).toEqual([old,correction]);
    expect(result?.current.version).toBe(2);
    expect(result?.current.reports.map(q=>q.words)).toEqual([follow,'The Paint trial passed.']);
  });
  it('includes accounts before a cadence edit that preceded the retry',()=>{
    const intermediate={...current,report:{...current.report,at:when(2),programme:{
      ...current.report.programme,weeks:3,modules:plan.modules,
    }}};
    const retry={...timing,report:{...timing.report,at:when(3)}};
    const result=compareTrialEditions([previous,intermediate,retry],retry,[chat],words,when(6));
    expect(result?.previous.version).toBe(1);
    expect(result?.previous.reports.map(q=>q.words)).toEqual([old,correction]);
    expect(result?.current.version).toBe(3);
    expect(result?.current.reports.map(q=>q.words)).toEqual([follow]);
  });
  it('will not cross a missing or duplicate link or mistake a reorder for a retry',()=>{
    const query='Compare the original Paint trial in our programme with the retry.';
    for(const chain of [[timing,current],[timing,previous],[timing,previous,current,current]]){
      expect(compareTrialEditions(chain,timing,[chat],query,when(7))).toBeUndefined();
    }
    const reorder={...timing,report:{...timing.report,programme:{...timing.report.programme,
      modules:[...timing.report.programme.modules].reverse(),
    }}};
    expect(compareTrialEditions([previous,current,reorder],reorder,[chat],query,when(7))).toBeUndefined();
  });
  it('never substitutes a namesake, missing, ambiguous, wrong-version or later source',()=>{
    for(const records of [[],[previous,previous],[{...previous,conversation:'elsewhere'}],
      [{...previous,report:{...previous.report,version:3}}],[{...previous,report:{...previous.report,at:when(4)}}]]){
      expect(compareTrialEditions([...records,current],current,[chat],words,when(6))).toBeUndefined();
    }
    for(const q of ['Compare Paint and Cut trials in our programme','Compare Dispatch trials in our programme'])
      expect(compareTrialEditions([previous,current],current,[chat],q,when(6))).toBeUndefined();
  });
  it('leaves ordinary requests alone and recognises explicit comparisons',()=>{
    expect(comparesTrials(words)).toBe(true);
    expect(comparesTrials('In this chat, compare the Paint trials in our programme before and after the change.')).toBe(true);
    for(const q of [edit,'What is a controlled trial?','Compare these two experiments.',
      'Compare the trials in the programme and send a summary.','When is our programme review?'])
      expect(comparesTrials(q)).toBe(false);
  });
});
