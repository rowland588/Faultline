import 'fake-indexeddb/auto';
import {createWorkspace,putStudy,putPaceTodo,patchPaceTodo} from '../../db';
import {newConversation} from '../conversation';
import {walkReportTurn} from '../walkReport';
import {expect,it} from 'vitest';
import {linkedActions,shiftAnswer,shiftRequest} from '../walkShift';
import {skipWalkEvidence} from '../walkReport';
import type {ColleagueTurn} from '../conversation';

const base={workspaceId:'a',projectId:'project',what:'Follow the tin',who:'Priya',due:'2026-12-13',state:'waiting' as const,
  sources:[{kind:'conversation' as const,id:'walk',label:'Walk',href:'/ai',how:'record' as const}]};
const rows=[base,{...base,who:'',what:'Check counters',due:'2026-12-14'},{...base,what:'Weigh skip',due:undefined},{...base,state:'done' as const,what:'Finished'}];
const ask=(s:string)=>shiftAnswer(shiftRequest(s)!,rows,[],skipWalkEvidence,'2026-12-14');
it('uses only actions linked to the exact conversation, project and line',()=>{
  const result=linkedActions([base,{...base,workspaceId:'b'},{...base,projectId:'other'},{...base,sources:[]}],{line:'a',project:'project',id:'walk'});
  expect(result).toEqual([base]);
});
it('distinguishes overdue, waiting, due today and completed',()=>{
  expect(ask('Luna, what’s overdue?')).toContain('Priya · waiting · overdue');
  expect(ask('Which actions are overdue?')).not.toMatch(/Finished|Check counters|Weigh skip/);
  expect(ask('Which actions are due today?')).toContain('Check counters');
  expect(ask('Who owns what?')).not.toContain('Finished');
});
it('separates missing owners from missing dates',()=>{
  expect(ask('Which actions need owners?')).toContain('owner missing');
  expect(ask('Which actions need owners?')).not.toContain('Weigh skip');
  expect(ask('Which actions are missing deadlines?')).toContain('Weigh skip');
  expect(ask('Which actions need an owner or a due date?')).toContain('Check counters');
});
it('uses corrected observations, omits suggestions and distinguishes unavailable data',()=>{
  const history:ColleagueTurn[]=['Stopped 40 minutes','Correction, 14 minutes not 40','Action for Ann — weigh the skip','Give me a shift handover'].map((text,i)=>({text,id:String(i),at:i,kind:'typed'}));
  history.push({id:'s',at:10,kind:'reply',text:'Assistant theory',walkAdvice:true});
  const result=shiftAnswer('shift',undefined,history,skipWalkEvidence,'2026-12-14');
  expect(result).toContain('14 minutes');
  expect(result).toContain('couldn’t verify');
  expect(result).toContain('Mentioned in the notes');
  expect(result).not.toMatch(/40 minutes|Assistant theory|Give me a shift handover|No open actions/);
});
it('re-reads ownership and completion from a saved walk instead of repeating an old answer',async()=>{
  const w=await createWorkspace('Test bakery');
  const chat=newConversation({id:'walk',name:'Walk',at:10,note:true,startedWalk:true});
  await putStudy({...chat,workspaceId:w.id});
  await putPaceTodo({...base,id:'tin-1',workspaceId:w.id,standalone:true,projectId:undefined,createdAt:11,updatedAt:11,where:'',why:'',when:''});
  const read=async()=> (await walkReportTurn(chat.id,'Luna, who owns what?',30))?.words;
  expect(await read()).toContain('Priya');
  await patchPaceTodo('tin-1',{who:'Helen'});
  expect(await read()).toContain('Helen');
  await patchPaceTodo('tin-1',{state:'done'});
  expect(await read()).toContain('No open actions');
  for(const q of ['Luna, did the actions work?', 'Luna, which actions still need evidence?']){
    const answer=(await walkReportTurn(chat.id,q,40))?.words;
    expect(answer).toContain('Helen');
    expect(answer).toContain('No linked comparison');
  }
});
