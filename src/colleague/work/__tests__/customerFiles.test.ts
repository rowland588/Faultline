import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
import {expect,it,vi} from 'vitest';

it('reads each store once for placement and once for the final customer check, with no cache between loads',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());
  try{
    const {customerFiles}=await import('../CustomerFiles');
    const {registerFile}=await import('../../../capabilities/data');
    const {addCustomer,archiveCustomer}=await import('../../../lib/customers');
    const {setActiveClient,PERSONAL}=await import('../../../lib/activeClient');
    const {createWorkspace,updateWorkspace}=await import('../../../db');
    const file=(client:string,id:string,lineId?:string)=>registerFile({now:Date.now()},
      {fileId:id,fileName:id+'.xlsx',kind:'workbook',bytes:20,status:'ready',client,lineId});
    await addCustomer('Press');
    await addCustomer('Bakery');
    const line=await createWorkspace('Stamping');
    await updateWorkspace({...line,clientName:'Press'});
    const visible=await file('Bakery','Shift');
    const other=await file('Press','Output',line.id);
    await file('Bakery','Conflicting placement',line.id);
    const listed=async(client:string)=>(await customerFiles(client,true)).filter(r=>r.book).map(r=>r.book?.id);
    const reads=vi.spyOn(IDBObjectStore.prototype,'getAll');
    expect(await listed('Bakery')).toEqual([visible!.id]);
    const stores=reads.mock.contexts.map(store=>(store as IDBObjectStore).name);
    for(const name of ['studies','workspaces'])expect(stores.filter(s=>s===name)).toHaveLength(2);
    reads.mockRestore();
    setActiveClient('Press');
    expect(await listed('Bakery')).toEqual([]);
    expect(await listed('Press')).toEqual([other!.id]);
    setActiveClient(PERSONAL);
    expect(await listed('Press')).toEqual([]);
    expect((await archiveCustomer('Press')).ok).toBe(true);
    setActiveClient('Bakery');
    expect(await listed('Press')).toEqual([]);
    expect(await listed('Bakery')).toEqual([visible!.id]);
  }finally{
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
},30000);
