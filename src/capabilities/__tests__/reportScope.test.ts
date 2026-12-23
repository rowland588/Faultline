import { expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';

it('only lists and copies presentations in the same customer project even without factory lines', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
  const { putStudy, getStudy } = await import('../../db');
  const { newLunaFolder } = await import('../../colleague/lunaFolder');
  const { newConversation } = await import('../../colleague/conversation');
  const { runCall } = await import('../registry');
  const now = Date.now();
  const ctx = { now, userId:'owner', conversationId:'today' };
  const save = (id:string, name:string, input:Record<string,unknown>) =>
    runCall({...ctx,conversationId:id}, {id:name,name,input},{confirmed:false});
  const ids = new Map<string,string>();
  for (const [folderId,client] of [['a','Elm'],['b','Ash'],['c','Elm']]) {
    await putStudy(newLunaFolder({id:folderId, name:'Handover', at:now, client, ownerId:'owner'}));
    for (const id of folderId==='a' ? ['today','prior','archived','otherOwner'] : [folderId+'-prior']) {
      const chat = newConversation({id,client,folderId,at:now,name:'Pilot',ownerId:id==='otherOwner'?'different':'owner'});
      await putStudy(chat);
      if (id==='today') continue;
      const created = await runCall({...ctx,userId:chat.ownerId,conversationId:id},
        {id:'save',name:'build_report',input:{form:'presentation',title:'Decision '+id,sections:[{kind:'text',heading:'Decision',text:'Pilot Dispatch.'}]}},
        {confirmed:false});
      if (!created.ok) throw Error(created.why);
      ids.set(id,(created.data as {reportId:string}).reportId);
      if (id==='archived') {
        const row = (await getStudy(id))!;
        await putStudy({...row,facts:{...row.facts,archivedChat:true} as typeof row.facts});
      }
    }
  }
  for (const conversationId of [undefined,'missing','archived','otherOwner']) {
    const read = await runCall({...ctx,level:'client',conversationId},
      {id:'find',name:'earlier_reports',input:{}},{confirmed:false});
    expect(read).toMatchObject({ok:true,refs:[],data:{reports:[]}});
    if (read.ok) expect(read.says).not.toContain('Decision');
  }
  const list = await save('today','earlier_reports',{});
  if (!list.ok) throw Error(list.why);
  expect((list.data as {reports:{conversation:string}[]}).reports.map(r=>r.conversation)).toEqual(['prior']);
  for (const [fromConversation,reportId] of ids) {
    const reply = await save('today','refresh_report',{fromConversation,reportId});
    expect(reply.ok,fromConversation).toBe(fromConversation==='prior');
  }
  const output = (await getStudy('today'))?.facts as unknown as {reports:{title:string}[]};
  expect(output.reports).toHaveLength(1);
  expect(output.reports[0].title).toContain('Decision prior');
  const { strategySource } = await import('../strategySource');
  const { setActiveClient } = await import('../../lib/activeClient');
  const { addCustomer } = await import('../../lib/customers');
  await addCustomer('Ash');
  await addCustomer('Elm');
  setActiveClient('Elm');
  const proposal = async (conversationId:string) => {
    const created = await runCall({...ctx,conversationId,strategyDraft:{create:true}},
      {id:'a3',name:'build_report',input:{form:'report',title:'Pilot',sections:
        ['Purpose','Dispatch','Engineering','Stores','Support','Quality'].map(heading=>({kind:'text',heading,text:'Follow a decision.'}))}},
      {confirmed:false});
    if (!created.ok) throw Error(created.why);
    return (created.data as {reportId:string}).reportId;
  };
  await proposal('c-prior');
  const id = await proposal('prior');
  expect(await strategySource('today','owner',true)).toBeUndefined();
  const source = await strategySource('today','owner',false);
  expect(source?.source).toEqual({conversation:'prior',id,version:1});
  expect((await save('prior','build_report',{reportId:id,title:'Changed'})).ok).toBe(false);
  if (!source) throw Error('Missing proposal');
  const update = () => runCall({...ctx,strategyDraft:{source:source.source}},
    {id:'edit',name:'build_report',input:{reportId:id,op:'replace',sectionId:source.report.sections[1].id,
      section:{text:'Test with one shift.'}}},{confirmed:false});
  setActiveClient('Ash');
  expect((await update()).ok).toBe(false);
  setActiveClient('Elm');
  const second = await proposal('today');
  expect(await strategySource('today','owner',false)).toBeUndefined();
  expect((await update()).ok).toBe(false);
  expect((await strategySource('today','owner',false,second))?.source.id).toBe(second);
  setActiveClient('');
},60000);
