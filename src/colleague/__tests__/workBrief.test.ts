import { describe, expect, it } from 'vitest';
import { captureWork, pendingRequest, prepareWork, recoveredDocument, sameFiles, workChanged, workRef } from '../workBrief';
import { factsOfConversation, gatewayTurns, newConversation, requestHistory, unansweredTurns, type ColleagueTurn } from '../conversation';
import { dashboardReply, requestByReply } from '../visualWork';
import type { ConvReport } from '../../lib/data/outputs';

const facts = factsOfConversation(newConversation({id:'c',name:'Work',at:0,client:'A',folderId:'p',
  thread:{id:'t',title:'Labels',scope:{lineId:'l',machine:'Packer'}}}));
const history: ColleagueTurn[] = [{kind:'reply',id:'location',at:1,documentPlace:'Unit Two'}];
const request: ColleagueTurn = {id:'u',kind:'said',at:2,heard:'We want to measure speed and waste for bread and dough in kg.'};
const prepared = prepareWork(request.heard!,history);
const artifact = {id:'a',at:1,updatedAt:1,reportVersion:1,reportId:'r',title:'Losses',html:'sensitive'};
const outputs = {reports:[],artifacts:[artifact]};
const args = {conversation:'c',operation:'u',facts,history,prepared,open:null,outputs};
const brief = captureWork(args);
const check = (record=brief) => workChanged(record,'c','u',facts,history,outputs);
const failed: ColleagueTurn = {id:'f',kind:'reply',at:3,answering:'failed',inReplyTo:'u'};
const retry: ColleagueTurn = {id:'again',kind:'typed',at:4,text:'Luna, try that again please.'};
const source = {...request,workBrief:brief};

describe('one request across chat, retries and outputs',()=>{
  it('keeps an in-flight question last for the provider when a pinned workbook finishes uploading',()=>{
    const file={id:'second',at:123,bytes:100,status:'ready',name:'Finishing.xlsx'};
    const attached={...facts,workbooks:[file]};
    const workBrief=captureWork({...args,facts:attached});
    const ready:ColleagueTurn={id:'ready',kind:'reply',at:4,workbookReceipt:true,byCode:true,text:'Ready',
      uploadReceipt:{started:1,fileIds:[file.id]}};
    for(const q of [{...request,workBrief},{id:'u',at:2,kind:'typed' as const,text:'How many kg?',workBrief}]){
      const persisted=[...history,q,ready];
      const before=requestHistory(persisted);
      expect(unansweredTurns(before)).toEqual([q]);
      expect(pendingRequest(before)).toBe(q);
      expect(gatewayTurns(before,new Map()).slice(-1)[0].role).toBe('person');
      expect(workChanged(workBrief,'c','u',facts,history,outputs)).toMatch(/workbooks/);
      expect(persisted).toEqual([...history,q,ready]);
      const done:ColleagueTurn={id:'done',at:3,kind:'reply',text:'Answered'};
      for(const other of [[q,done,ready],[{...q,struck:true},ready],[q,{...ready,uploadReceipt:undefined}],
        [q,{...ready,uploadReceipt:{started:1,fileIds:['other']}}],[q,{...ready,uploadReceipt:{started:3,fileIds:[file.id]}}]]){
        expect(requestHistory(other)).toBe(other);
        expect(unansweredTurns(other)).toEqual([]);
      }
    }
  });
  it('keeps the current analysis through a delayed receipt only for its own uploaded files',()=>{
    const results=new Map([['R1',{source:{kind:'workbook' as const,id:'f',name:'Finishing'}}]]);
    const answer:ColleagueTurn={id:'r',at:3,kind:'reply',used:[{at:3,name:'query_data',callId:'c',kind:'read',status:'done',says:'',title:'kg',refs:[{kind:'result',id:'R1',label:'kg',href:''}]}]};
    const receipt:ColleagueTurn={id:'ready',at:4,kind:'reply',workbookReceipt:true,uploadReceipt:{started:1,fileIds:['f']}};
    expect(dashboardReply([request,answer,receipt],results)).toBe(answer);
    for (const uploadReceipt of [undefined,{started:4,fileIds:['f']},{started:1,fileIds:['f','other']},{started:1,fileIds:[]}]){
      const last={...receipt,uploadReceipt};
      expect(dashboardReply([answer,last],results)).toBe(last);
    }
    expect(dashboardReply([answer,retry,receipt],results)).toBe(receipt);
    expect(dashboardReply([answer,failed,receipt],results)).toBe(receipt);
    expect(dashboardReply([answer,receipt],new Map())).toBe(receipt);
  });
  it('keeps the spoken location through the same planner without copying a transcript',()=>{
    expect(prepared.text).toMatch(/Unit Two/);
    expect(brief.output).toBe('study');
    expect(check(JSON.parse(JSON.stringify(brief)))).toBeUndefined();
    expect(JSON.stringify(brief)).not.toContain('bread');
    expect(workChanged(brief,'c','u',facts,[],outputs)).toMatch(/instruction/);
    expect(prepareWork(request.heard!,history,undefined,false).continuation).toBeUndefined();
  });
  it('retains the original operation on a spoken or typed retry and never crosses an answered or withdrawn turn',()=>{
    expect(pendingRequest([source,failed,retry])).toBe(source);
    expect(pendingRequest([source,failed,{...retry,kind:'said',heard:'Retry',text:undefined}])).toBe(source);
    expect(pendingRequest([source,{...failed,answering:undefined},retry])).toBeUndefined();
    expect(pendingRequest([source,{...request,struck:true},failed,retry])).toBeUndefined();
    expect(pendingRequest([source,failed,{...retry,text:'New question'}])?.id).toBe('again');
    expect(requestByReply([source,retry,failed]).get('f')).toBe(request.heard);
    expect(requestByReply([{...source,struck:true},retry,failed]).get('f')).toBe('');
  });
  it('rejects changed customer, thread, chat, operation and file revision',()=>{
    for (const context of [{...facts,client:'B'},{...facts,threads:[]},{...facts,projectId:'other'}])
      expect(workChanged(brief,'c','u',context,history,outputs)).toMatch(/changed/);
    expect(workChanged(brief,'c2','u',facts,history,outputs)).toBeTruthy();
    expect(workChanged(brief,'c','x',facts,history,outputs)).toBeTruthy();
    const file = {id:'w',at:123,bytes:100,status:'ready',name:'Packing.xlsx'};
    const attached = {...facts,workbooks:[file]};
    const pinned = captureWork({...args,facts:attached});
    const replacement = {...attached,workbooks:[{...file,at:234}]};
    expect(workChanged(pinned,'c','u',replacement,history,outputs)).toMatch(/workbooks/);
    expect(check(pinned)).toMatch(/workbooks/);
    expect(sameFiles([{id:'x',kind:'record'}],[{id:'x',kind:'manual'}])).toBe(false);
    expect(sameFiles([{id:'x',kind:'record'}],[{id:'y',kind:'record'}])).toBe(false);
  });
  it('reopens the selected measure only on the same accessible dashboard version',()=>{
    const selection={artifact:'a',result:'line',measure:0};
    const pin=captureWork({...args,open:{kind:'artifact',id:'a',label:'Losses',href:''},selection});
    expect(check(pin)).toBeUndefined();
    expect(pin.focus).toMatchObject({selection});
    expect(workRef(pin.focus)?.id).toBe('a');
    expect(JSON.stringify(pin)).not.toContain('sensitive');
    for (const artifacts of [[],[{...artifact,updatedAt:2}],[{...artifact,reportVersion:2}],[{...artifact,id:'b'}]])
      expect(workChanged(pin,'c','u',facts,history,{reports:[],artifacts})).toMatch(/view/);
    const selected=captureWork({...args,sourceTurn:'location',open:{kind:'artifact',id:'a',href:'',label:'x'}});
    expect(selected.focus).toBeUndefined();
    expect(workChanged(selected,'c','u',facts,[{...history[0],struck:true}],outputs)).toBeTruthy();
  });
  it('recovers an acknowledgement by saved operation only, never by matching a title or a promise',()=>{
    const report = {id:'r',title:'Review',version:2,sections:[{id:'s'}],savedOperations:['u:0']} as ConvReport;
    const doc = {...brief,output:'document'};
    expect(recoveredDocument(doc,[report])?.id).toBe('r@2');
    expect(recoveredDocument(doc,[{...report,sections:[]}])).toBeUndefined();
    expect(recoveredDocument(doc,[{...report,savedOperations:['v:0']}])).toBeUndefined();
    expect(recoveredDocument(doc,[report,report])).toBeUndefined();
    expect(recoveredDocument(brief,[report])).toBeUndefined();
    const edit = captureWork({...args,open:{kind:'convreport',id:'r@1',label:'Review',href:''},outputs:{reports:[report],artifacts:[]}});
    expect(workRef(edit.focus)?.id).toBe('r@1');
    expect(workChanged(edit,'c','u',facts,history,{reports:[report],artifacts:[]})).toMatch(/edit/);
  });
});
