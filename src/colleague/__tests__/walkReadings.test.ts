import {describe,expect,it} from 'vitest';
import {type ColleagueTurn,newConversation, conversationTitle, factsOfConversation, turnsOfConversation} from '../conversation';
import {walkReceipt} from '../liveWalk';
import {walkReadings} from '../walkReadings';
import {buildWalkReport} from '../walkReport';
import {walkInvestigation} from '../walkInvestigation';
import {pickRecall} from '../recall';
import {shiftAnswer} from '../walkShift';
import {followUpCheck} from '../walkFollowUp';
import {skipWalkEvidence} from '../walkReport';
import {describePriorWalk} from '../../capabilities/memory';

const at = new Date(2026,11,14,10,15).getTime();
const said=(heard:string,offset=0)=>({kind:'said' as const,who:'Operator',heard,id:String(offset),at:at+offset});
const before=said('At 10:15 the sealer stopped for 18 minutes.');
const correction=said('Correction, the sealer stopped for 12 minutes, not 18.',10000);
const current='At 10:15 the sealer stopped for 12 minutes.';
const state={reportId:'test',status:'done' as const,audience:'out' as const,askedAt:at};

describe('walk readings',()=>{
  for(const [mode,turns] of [
    ['separate turns',[before,correction]],
    ['one voice turn',[said(before.heard+' '+correction.heard)]],
  ] as const)it('retains the original and counts only the corrected measurement in '+mode,()=>{
    const walk=newConversation({id:'walker',name:'Walk',at,startedWalk:true});
    const facts=factsOfConversation(walk);
    facts.turns=[...turns];
    const original=JSON.stringify(walk);
    expect(walkReadings(turns)[0]).toMatchObject({at,text:current});
    const report=buildWalkReport(walk,state,at+30000);
    expect(report.said).toBe(1);
    expect(walkInvestigation(walk,state,report.report.title).measurements.map(m=>m.value)).toEqual([12]);
    const recall=pickRecall([walk],{day:{kind:'last'},walk:true},at+86400000);
    for(const words of [walkReceipt(turnsOfConversation(facts)),JSON.stringify(report.report),
      conversationTitle(facts,'walk'),recall?.last]){
      expect(words).toContain(current);
      expect(words).not.toContain('18 minutes');
    }
    expect(JSON.stringify(walk)).toBe(original);
  });
  it('keeps distinct shifts, speakers, subjects, photos, questions, units and ambiguous readings',()=>{
    for(const turns of [
      [before,{...correction,who:'Someone else'}],[before,{...correction,at:at+86400000}],
      [before,said('Correction, the mixer stopped for 12 minutes, not 18.',1)],
      [before,said('Correction, -12 minutes, not 18.',1)],
      [before,said('Correction, 12 kg, not 18.',1)],[before,said('Correction, 12 minutes, not 19.',1)],
      [before,said('Correction, 12 minutes, not 18?',1)],
      [before,{...correction,kind:'photo'}],[{...before,struck:true},correction],
      [said('Loss 18 minutes and downtime 18 minutes.'),said('Correction 12 minutes not 18.',1)],
    ])expect(walkReadings(turns)).toEqual(turns);
  });
  it('understands natural spoken corrections and keeps the original transcript',()=>{
    for(const text of ['Actually, it was 12 minutes, not 18.',
      'Sorry, I meant 12 minutes, not 18.', 'No, that was 12 minutes, not 18.',
      'Luna, I said 12 minutes, not 18.']){
      const turns=[before,said(text,1000)];
      const original=JSON.stringify(turns);
      expect(walkReadings(turns)).toHaveLength(1);
      expect(walkReadings(turns)[0]).toMatchObject({at,text:current});
      expect(JSON.stringify(turns)).toBe(original);
    }
  });
  it('never applies an ambiguous correction across a photo, and flags it for review',()=>{
    const photo={kind:'photo' as const,id:'other-place',at:at+500,text:'Mixer display'};
    const turns=[before,photo,correction];
    const walk=newConversation({id:'walker',name:'Walk',at,startedWalk:true});
    factsOfConversation(walk).turns=turns;
    const original=JSON.stringify(walk);
    expect(walkReadings(turns)).toEqual(turns);
    const report=buildWalkReport(walk,state,at+30000);
    expect(report.open).toBe(1);
    expect(JSON.stringify(report.report)).toContain('Unresolved correction');
    const investigation=walkInvestigation(walk,state);
    expect(investigation.measurements.map(m=>m.value)).toEqual([18]);
    expect(investigation.openItems.join(' ')).toContain('Unresolved correction');
    expect(walkReceipt(turns)).toContain('Unresolved correction');
    expect(pickRecall([walk],{day:{kind:'last'},walk:true},at+86400000)?.last).toContain('Unresolved correction');
    expect(shiftAnswer('shift',undefined,turns,skipWalkEvidence,'2026-12-14')).toContain('Readings to clarify before using them');
    expect(followUpCheck('What should we check next?',turns,skipWalkEvidence)).toContain('Which original reading');

    expect(JSON.stringify(walk)).toBe(original);
  });
  it('recalls the coded corrected reading from a prior walk, with audit words and unresolved status',()=>{
    const walk=newConversation({id:'walker',name:'Walk',at,note:true,startedWalk:true});
    const memory={studies:[walk],clientOf:()=>undefined,projectLines:()=>[]};
    factsOfConversation(walk).turns=[before,said('Actually, I meant 12 minutes, not 18.',1000)];
    const answer=()=>describePriorWalk(memory,'What did we say about downtime on our last walk?',at+86400000);
    expect(answer()).toContain('correctedReading');
    expect(answer()).toContain(current);
    expect(answer()).toContain('18 minutes');
    factsOfConversation(walk).turns=[before,{kind:'photo',id:'p',at:at+500,text:'Mixer display'},correction];
    expect(answer()).toContain('readingsToCheck');
    expect(answer()).toContain('Unresolved correction');
    expect(answer()).not.toContain('"correctedReading":');
  });
  it('recalls an overnight correction by observation date without including the next shift',()=>{
    const midnight=new Date(2026,11,15).getTime();
    const walk=newConversation({id:'overnight',name:'Sealer',at,note:true,startedWalk:true});
    const memory={studies:[walk],clientOf:()=>undefined,projectLines:()=>[]};
    const initial={...before,at:midnight-10000};
    const revised={...correction,at:midnight+5000};
    const later={...said('Private sealer downtime on the next shift.',20000),at:midnight+10000};
    const answer=(turns:ColleagueTurn[])=>{
      factsOfConversation(walk).turns=turns;
      return describePriorWalk(memory,'What downtime did we see on yesterday’s walk?',midnight+3600000);
    };
    const text=answer([initial,revised,later]);
    expect(text).toContain('18 minutes');
    expect(text).toContain(current);
    expect(text).toContain('"correctedAt":"'+new Date(revised.at).toISOString()+'"');
    expect(text).not.toContain('Private sealer');
    for(const turn of [{...revised,who:'Another operator'},{...revised,struck:true},
        {...revised,at:midnight+180000},{...revised,at:midnight+7200000}]){
      expect(answer([initial,turn])).not.toContain('"correctedReading":');
    }
    const barrier={...said('A different observation.',1),at:midnight-5000,struck:true};
    expect(answer([initial,barrier,revised])).not.toContain('"correctedReading":');
  });
  it('keeps the time and unit of the original weighed sample',()=>{
    const result=walkReadings([said('Bread waste 14.5 kg.'),said('Correction, 13.2 kilograms, not 14.5 kg.',1)]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({at,text:'Bread waste 13.2 kg.'});
  });
  it('corrects manufacturing count units outside a bakery consistently',()=>{
    const turns=[said('The anodising queue reached 47 racks.'),said('Actually, 37 racks, not 47.',1000)];
    const walk=newConversation({id:'m',name:'Walk',at,note:true,startedWalk:true});
    factsOfConversation(walk).turns=turns;
    expect(walkReadings(turns)[0]).toMatchObject({text:'The anodising queue reached 37 racks.'});
    expect(walkInvestigation(walk,state).measurements).toMatchObject([{value:37,unit:'racks'}]);
  });
  it('retains an approved task once, omitting a declined request',()=>{
    const request=said('Luna, assign Sam an action to replace the roll.');
    const receipt=(status:string)=>({kind:'reply',at:at+3000,used:[{name:'assign_action',status,input:{what:'Replace the roll',owner:'Sam'}}]});
    expect(walkReceipt([request,receipt('declined')])).not.toContain('replace the roll');
    expect(walkReceipt([request,receipt('done')])).toContain('Action for Sam — Replace the roll');
    expect(walkReceipt([said('Sam will replace the roll.'),request,receipt('done')]).match(/replace the roll/gi)).toHaveLength(1);
  });
});

it('corrects a unique rack count while preserving a separate timed sample',()=>{
  const reading=said('At press H we counted 18 racks of rework in 30 minutes.');
  const update=said('Correction, 24 racks not 18.',1000);
  expect(walkReadings([reading,update] as ColleagueTurn[]).map(t=>t.text||t.heard)).toEqual(['At press H we counted 24 racks of rework in 30 minutes.']);
  expect(reading.heard).toContain('18 racks');
  for(const other of ['At press H we counted 18 racks and 12 racks in 30 minutes.','At press H we counted 18 racks and 12 pieces in 30 minutes.']){
    const rows=[said(other),update];
    expect(walkReadings(rows)).toEqual(rows);
  }
});

it('keeps comparison advice as history while projecting a subsequent correction',()=>{
  const first=said('At press H we counted 18 racks of rework in 30 minutes.');
  const q=said('Did rework improve since our last visit?',1000);
  const advice={kind:'reply' as const,at:at+2000,text:'A lead only.',walkAdvice:true};
  const update=said('Correction, 24 racks not 18.',3000);
  const rows=[first,q,advice,update];
  const read=walkReadings<ColleagueTurn>(rows.map((t,i)=>({...t,id:String(i)})));
  expect(read.map(t=>t.text||t.heard)).toEqual(['At press H we counted 24 racks of rework in 30 minutes.',q.heard,advice.text]);
  for(const barrier of [said('Was that 18 racks last visit?'),said('We visited another press.'),{...q,who:'Someone else'}]){
    const items=[first,barrier,advice,update];
    expect(walkReadings(items)).toEqual(items);
  }
});
