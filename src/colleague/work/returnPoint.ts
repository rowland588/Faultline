import {getDB} from '../../db/core';
import {customerKey} from '../../lib/customers';
import type {Stream} from './tracker';
import type {WorkspaceSession} from './WorkspaceLuna';
import type {WorkspaceDraft} from './workspaceDraft';

// Device-private, outside the customer work records, sync, packs and prompts.
// Never restore a microphone, pending tool invocation, presentation state,
// evidence checkbox, page selection or permission to send anything.
type Point={
  owner:string;customer:string;at:number;token:string;
  objective?:string;node?:string;draft:WorkspaceSession['draft'];history:string[];
  base?:Pick<Stream,'id'|'revision'>;
  proposal?:Omit<WorkspaceDraft,'base'>;
};
export type Resume={session:WorkspaceSession;at:number;stale:boolean};
const prefix=(owner:string,customer:string)=>'luna.work.v1.'+JSON.stringify([owner,customer])+'.';
const valid=(value:unknown):value is Point=>{
  const p=value as Point;
  return !!p&&typeof p.token==='string'&&Number.isFinite(p.at)&&typeof p.draft?.input==='string'&&
    Array.isArray(p.history)&&p.history.every(line=>typeof line==='string')&&
    (!p.objective||typeof p.objective==='string')&&(!p.node||typeof p.node==='string')&&
    (!p.proposal||(p.proposal.dirty===true&&typeof p.proposal.title==='string'&&Array.isArray(p.proposal.plan?.actions)&&
      Array.isArray(p.proposal.plan?.history)&&p.proposal.owner===p.owner&&p.proposal.customer===p.customer));
};

function restore(p:Point,rows:Stream[]):Resume|undefined{
  const row=p.base&&rows.find(s=>s.id===p.base?.id&&s.owner_id===p.owner&&s.customer===p.customer&&
    !s.plan.deletedOn&&!s.plan.removedTree&&(!s.plan.collection||s.plan.collection.type==='studio'));
  if((p.base&&!row)||(p.objective&&(row?.id!==p.objective||row.plan.kind!=='tree'||!row.plan.objective)))return;
  const stale=!!row&&row.revision!==p.base?.revision;
  const item=p.proposal?{...p.proposal,base:row&&p.base?{...row,revision:p.base.revision}:undefined}:
    row?{base:row,owner:p.owner,customer:p.customer,title:row.title,plan:row.plan,dirty:false}:undefined;
  return {at:p.at,stale,session:{objective:p.objective,node:p.node,draft:p.draft,history:p.history,item}};
}

// A token check in the same IndexedDB transaction prevents two tabs silently
// replacing one another's unfinished work. Queue saves in the order of edits.
export function deviceThreads(owner:string,client:string){
  const customer=customerKey(client),start=prefix(owner,customer);
  const versions=new Map<string,string>();
  let tail=Promise.resolve();
  const key=(id?:string)=>start+(id||'');
  const read=async(rows:Stream[])=>{
    if(!owner||!customer)return [];
    await tail;
    const db=await getDB();
    const points=await db.getAll('meta',IDBKeyRange.bound(start,start+'\uffff'));
    const result:Resume[]=[];
    for(const point of points){
      if(!valid(point)||point.customer!==customer||point.owner!==owner)continue;
      versions.set(key(point.objective),point.token);
      const entry=restore(point,rows);
      if(entry&&(point.history.length||point.draft.input||point.proposal||point.node))result.push(entry);
    }
    return result.sort((a,b)=>b.at-a.at);
  };
  const write=(session:WorkspaceSession)=>{
    const {objective,node,history,draft,item}=session;
    const base=item?.base;
    if(!owner||!customer||(item&&(item.owner!==owner||item.customer!==customer))||
      (base&&(base.owner_id!==owner||base.customer!==customer))||(objective&&objective!==base?.id))return Promise.resolve();
    const proposal=item?.dirty?{...item,base:undefined}:undefined;
    const id=key(objective);
    const point:Point={owner,customer,objective,node,at:Date.now(),token:crypto.randomUUID(),
      base:base&&{id:base.id,revision:base.revision},proposal,history,draft:{...draft}};
    const save=tail.then(async()=>{
      const db=await getDB();
      const tx=db.transaction('meta','readwrite');
      const previous=await tx.store.get(id);
      if(previous&&(!valid(previous)||previous.token!==versions.get(id))){
        await tx.done;
        throw Error('Another tab changed this conversation. Reopen this workspace before continuing.');
      }
      await tx.store.put(point,id);
      await tx.done;
      versions.set(id,point.token);
    });
    tail=save.catch(()=>{});
    return save;
  };
  return {read,write};
}
