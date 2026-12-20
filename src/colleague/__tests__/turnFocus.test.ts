import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
import {expect,it,vi} from 'vitest';

it('shares one local study read in a chat turn and checks the current customer again on the next turn',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());
  try{
    const {putStudy}=await import('../../db');
    const {conversationFocus}=await import('../turnRules');
    const {newConversation}=await import('../conversation');
    const {addMeaning}=await import('../notebook');
    const {addCustomer,archiveCustomer}=await import('../../lib/customers');
    const {setActiveClient}=await import('../../lib/activeClient');
    const {registerFile}=await import('../../capabilities/data');
    const now=Date.now(),id='current';
    await putStudy(newConversation({id,name:'Shift',at:now}));
    for(const client of ['Mill','Bakery']){
      await addCustomer(client);
      await addMeaning(client,{term:'line',means:client+' meeting',kind:'word'},now);
      await registerFile({now,conversationId:id},{fileId:client,fileName:client+'.xlsx',kind:'workbook',bytes:20,status:'ready',client});
    }
    const reads=vi.spyOn(IDBObjectStore.prototype,'getAll');
    const focus=async(client:string)=>{
      setActiveClient(client);
      reads.mockClear();
      const result=await conversationFocus(id);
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
    expect(await focus('')).not.toMatch(/Mill meeting|Mill\.xlsx/);
    setActiveClient('');
  }finally{
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
},30000);
