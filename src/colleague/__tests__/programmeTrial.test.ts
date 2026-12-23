import { describe, expect, it } from 'vitest';
import { newConversation } from '../conversation';
import { trialQuotes } from '../programmeTrial';
import { experimentDepartment, experimentModules, experimentRequest } from '../../lib/data/programmeExperiment';
import type { ConvReport } from '../../lib/data/outputs';
import type { Programme } from '../../lib/data/programme';

const day=Date.UTC(2026,11,17);
const question='In our programme, what happened in the Paint trial?';
const report={at:day,programme:{modules:[{name:'Paint',practice:'Keep a tag'},{name:'Cut'}]}} as ConvReport;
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
  it('amends one exercise, preserving the original and all other departments',()=>{
    const updated=experimentModules(plan,'Paint',replacement);
    expect(updated?.[0].sustain).toContain('daily meeting');
    expect(updated?.[1]).toBe(plan.modules[1]);
    expect(plan.modules[0].practice).toBe('Keep a tag');
    for(const text of [replacement+'\nApproved',replacement.replace('Invite','Assigned'),replacement.replace('daily','week 5'),'Keep a tag\nReview\nConfirm','Only activity'])
      expect(experimentModules(plan,'Paint',text)).toBeUndefined();
  });
});
