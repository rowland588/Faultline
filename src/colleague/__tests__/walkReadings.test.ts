import {describe,expect,it} from 'vitest';
import {newConversation, conversationTitle, factsOfConversation, turnsOfConversation} from '../conversation';
import {walkReceipt} from '../liveWalk';
import {walkReadings} from '../walkReadings';
import {buildWalkReport} from '../walkReport';
import {walkInvestigation} from '../walkInvestigation';
import {pickRecall} from '../recall';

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
  it('keeps the time and unit of the original weighed sample',()=>{
    const result=walkReadings([said('Bread waste 14.5 kg.'),said('Correction, 13.2 kilograms, not 14.5 kg.',1)]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({at,text:'Bread waste 13.2 kg.'});
  });
  it('retains an approved task once, omitting a declined request',()=>{
    const request=said('Luna, assign Sam an action to replace the roll.');
    const receipt=(status:string)=>({kind:'reply',at:at+3000,used:[{name:'assign_action',status,input:{what:'Replace the roll',owner:'Sam'}}]});
    expect(walkReceipt([request,receipt('declined')])).not.toContain('replace the roll');
    expect(walkReceipt([request,receipt('done')])).toContain('Action for Sam — Replace the roll');
    expect(walkReceipt([said('Sam will replace the roll.'),request,receipt('done')]).match(/replace the roll/gi)).toHaveLength(1);
  });
});
