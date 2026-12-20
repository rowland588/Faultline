import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
import {expect,it,vi} from 'vitest';

it('shares one local study read in a chat turn and checks the current customer again on the next turn',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());
  try{
    const {putStudy}=await import('../../db');
    const {firstConversationRound}=await import('../turnRules');
    const {newConversation}=await import('../conversation');
    const {addMeaning}=await import('../notebook');
    const {addCustomer,archiveCustomer}=await import('../../lib/customers');
    const {setActiveClient,PERSONAL}=await import('../../lib/activeClient');
    const {registerFile}=await import('../../capabilities/data');
    const now=Date.now(),id='current';
    await putStudy(newConversation({id,name:'Shift',at:now}));
    for(const client of ['Mill','Bakery']){
      await addCustomer(client);
      await addMeaning(client,{term:'line',means:client+' meeting',kind:'word'},now);
      await registerFile({now,conversationId:id},{fileId:client,fileName:client+'.xlsx',kind:'workbook',bytes:20,status:'ready',client});
    }
    const reads=vi.spyOn(IDBObjectStore.prototype,'getAll');
    const focus=async(client:string,expected=client)=>{
      setActiveClient(client);
      reads.mockClear();
      const turn=firstConversationRound(id);
      const [result,attributed,earlier]=await Promise.all([turn.focus,turn.client,turn.earlier]);
      expect(attributed).toBe(expected);
      expect(earlier).toEqual([]);
      expect(reads.mock.contexts.filter(s=>(s as IDBObjectStore).name==='studies')).toHaveLength(1);
      return result;
    };
    const first=await focus('Mill');
    expect(first).toContain('Mill meeting');
    expect(first).toContain('Mill.xlsx');
    expect(first).not.toMatch(/Bakery meeting|Bakery\.xlsx/);
    const second=await focus('Bakery');
    expect(second).toContain('Bakery meeting');
    expect(second).toContain('Bakery.xlsx');
    expect(second).not.toMatch(/Mill meeting|Mill\.xlsx/);
    expect((await archiveCustomer('Mill')).ok).toBe(true);
    expect(await focus('','Bakery')).not.toMatch(/Mill meeting|Mill\.xlsx/);
    expect(await focus(PERSONAL,'')).not.toMatch(/Mill meeting|Mill[.]xlsx|Bakery meeting|Bakery[.]xlsx/);
    setActiveClient('');
  }finally{
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
},30000);

it('leaves moved lines and their notebooks out of the first round without rewriting the thread',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());
  vi.resetModules();
  const {setActiveClient,PERSONAL}=await import('../../lib/activeClient');
  try {
    const db=await import('../../db');
    const {firstConversationRound}=await import('../turnRules');
    const {newConversation,factsOfConversation}=await import('../conversation');
    const {newLunaFolder}=await import('../lunaFolder');
    const {addMeaning}=await import('../notebook');
    const {addCustomer}=await import('../../lib/customers');
    const at=Date.now();
    for(const client of ['Mill','Bakery']){
      await addCustomer(client);
      await addMeaning(client,{term:'handover',means:client+' notebook',kind:'word'},at);
    }
    const line=await db.createWorkspace('Mill press');
    await db.updateWorkspace({...line,clientName:'Mill'});
    const thread={id:'topic',title:'Shut-down check',scope:{lineId:line.id}};
    const chat=newConversation({id:'shift',name:'Shift',at,thread});
    const folder=newLunaFolder({id:'method',name:'Press renewal',at,client:'Mill'});
    await db.putStudy(chat);
    await db.putStudy(folder);
    await db.putStudy(newConversation({id:'project',name:'Plan',at,folderId:folder.id,thread}));
    const focus=async(id:string,client:string)=>{
      setActiveClient(client);
      const turn=firstConversationRound(id,{names:()=> 'Resolved line'});
      const [text]=await Promise.all([turn.focus,turn.client,turn.earlier]);
      return text;
    };
    expect(await focus(chat.id,'Mill')).toContain('Mill notebook');
    await db.updateWorkspace({...line,clientName:'Bakery',name:'Bakery oven',assets:['Proof chamber']});
    const old=await focus(chat.id,'Mill');
    expect(old).toContain('Mill notebook');
    expect(old).not.toMatch(/Bakery notebook|Bakery oven|Proof chamber|Resolved line/);
    const project=await focus('project','');
    expect(project).toContain('Press renewal');
    expect(project).not.toMatch(/Bakery oven|Proof chamber|Resolved line/);
    expect(await focus('project',PERSONAL)).not.toMatch(/Press renewal|Proof chamber|Resolved line|all clients/);
    expect(await focus(chat.id,PERSONAL)).not.toMatch(/Mill notebook|Bakery notebook|Proof chamber|Resolved line/);
    expect(await focus(chat.id,'Bakery')).toContain('Bakery notebook');
    expect(factsOfConversation((await db.getStudy(chat.id))!).threads?.[0].scope.lineId).toBe(line.id);
  } finally {
    setActiveClient('');
    vi.unstubAllGlobals();
  }
},60000);
