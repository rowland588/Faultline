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
},60000);
