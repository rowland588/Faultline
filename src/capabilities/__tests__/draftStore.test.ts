import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
import {expect,it,vi} from 'vitest';
import type {ColleagueDraft} from '../types';

it('checks server owner access only for an eligible project draft outside the current customer or line',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());
  const {setActiveClient}=await import('../../lib/activeClient');
  try{
    const db=await import('../../db');
    const {newConversation}=await import('../../colleague/conversation');
    const {projectDocumentDrafts,writeDrafts}=await import('../draftStore');
    const review=vi.spyOn(await import('../ownerReview'),'canReviewCustomers').mockResolvedValue(false);
    const now=Date.now(),userId='consultant';
    const a=await db.createWorkspace('Primary'),b=await db.createWorkspace('Secondary');
    await db.updateWorkspace({...a,clientName:'Bakery'});
    await db.updateWorkspace({...b,clientName:'Mill'});
    const project=await db.createProject('Shift control','#333');
    setActiveClient('Bakery');
    const chat=(id:string,client?:string,ownerId=userId)=>newConversation({id,name:id,at:now,ownerId,client});
    const here=chat('here');
    const read=async(client?:string)=>(await projectDocumentDrafts({now,userId},client?chat('here',client):here,project.id))
      .map(row=>row.d.id).sort();
    const add=async(id:string,client:string,lineId?:string,ownerId=userId,projectId=project.id)=>{
      await db.putStudy(chat(id,client,ownerId));
      const draft:ColleagueDraft={id,kind:'doc',key:'charter',title:id,scope:{lineId,projectId},values:{},status:'draft',at:now};
      await writeDrafts(id,()=>[draft]);
    };
    await db.putStudy(here);
    expect(await read()).toEqual([]);
    await add('mine','Bakery',a.id);
    await add('wrong user','Mill',b.id,'another-user');
    await add('wrong project','Mill',b.id,userId,'other-project');
    expect(await read()).toEqual(['mine']);
    await add('outside customer','Mill',b.id);
    expect(await read('Bakery')).toEqual(['mine']);
    expect(review).not.toHaveBeenCalled();

    expect(await read()).toEqual(['mine']);
    expect(review).toHaveBeenCalledOnce();
    review.mockClear();
    await add('outside line','Bakery',b.id);
    expect(await read('Bakery')).toEqual(['mine']);
    expect(review).toHaveBeenCalledOnce();
    review.mockResolvedValue(true);
    expect(await read('Bakery')).toEqual(['mine','outside line']);
    expect(await read()).toEqual(['mine','outside customer','outside line']);
  }finally{
    setActiveClient('');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
},30000);
