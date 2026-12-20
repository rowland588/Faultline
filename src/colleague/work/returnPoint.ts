import {getDB} from '../../db/core';
import {customerKey} from '../../lib/customers';
import type {Stream} from './tracker';
import type {WorkspaceSession} from './WorkspaceLuna';
import type {WorkspaceDraft} from './workspaceDraft';
import {continuedBoardRequest,normal,packRequest,savedBoardRequest} from './boardRequest';
import {savedBoardOptions} from './savedBoardOptions';
import {privateBoundary} from './commercial';

import type {Relay,Snapshot} from './returnCloud';

// Private to this sign-in, outside customer records, packs and prompts.
// Never restore a microphone, pending tool invocation, presentation state,
// evidence checkbox, page selection or permission to send anything.
type Point={
  ack?:string;anchor?:string;
  owner:string;customer:string;at:number;token:string;
  objective?:string;node?:string;draft:WorkspaceSession['draft'];history:string[];
  base?:Pick<Stream,'id'|'revision'>;
  proposal?:Omit<WorkspaceDraft,'base'>;
  boardChoice?:{turn:number;versions:Record<string,number>};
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

// A board clarification points back to the author's own words. Only the
// offered tree revisions travel with it, never a selected edition or action.
function boardChoice({choice,history}:WorkspaceSession):Point['boardChoice']{
  if(!choice?.edit?.board||(choice.kind!=='Lever Tree'&&choice.kind!=='whiteboard'))return;
  const {request,versions}=choice.edit;
  if((choice.kind==='whiteboard')!==!!savedBoardRequest(request))return;
  const turn=history.lastIndexOf('You · '+request);
  if(turn<0)return;
  return {turn,versions:Object.fromEntries(choice.ids.map(id=>[id,versions[id]]))};
}

function restoreBoard(p:Point,rows:Stream[]):Pick<WorkspaceSession,'choice'|'draft'>{
  const {draft,boardChoice:pending}=p;
  if(!pending||p.proposal||!Number.isInteger(pending.turn)||
    !pending.versions||typeof pending.versions!=='object'||Array.isArray(pending.versions))return {draft};
  const line=p.history[pending.turn];
  if(!line?.startsWith('You · '))return {draft};
  const request=line.slice('You · '.length);
  const cmd=normal(request);
  const revision=savedBoardRequest(request);
  if(!revision&&(p.objective||privateBoundary(cmd)||packRequest(cmd,false,false)!=='create'||
    !(/\bwhite[ -]?boards?\b/i.test(cmd)||continuedBoardRequest(request))))return {draft};
  const available=rows.filter(r=>r.owner_id===p.owner&&r.customer===p.customer&&r.plan.kind==='tree'&&
    !r.plan.deletedOn&&!r.plan.removedTree&&!r.plan.collection);
  const reconsider={draft:draft.input.trim()?draft:{...draft,input:request}};
  if(revision){
    // Re-resolve the name before checking the recorded ID. Another tree with
    // the same name makes the original request ambiguous on this device.
    const options=savedBoardOptions(available,request);
    if(!options||options.boards.length<2||Object.keys(pending.versions).length!==1)return reconsider;
    const {tree,point}=options;
    if(pending.versions[tree.id]!==tree.revision||
      p.objective&&(p.objective!==tree.id||p.node!==point.id||p.base?.revision!==tree.revision))return reconsider;
    return {draft,choice:{kind:'whiteboard',ids:[tree.id],edit:{board:true,request,versions:{[tree.id]:tree.revision}}}};
  }
  const trees=available.filter(r=>pending.versions[r.id]===r.revision);
  if(!trees.length)return reconsider;
  const versions=Object.fromEntries(trees.map(r=>[r.id,r.revision]));
  return {draft,choice:{kind:'Lever Tree',ids:trees.map(r=>r.id),edit:{board:true,request,versions}}};
}

function restore(p:Point,rows:Stream[]):Resume|undefined{
  const row=p.base&&rows.find(s=>s.id===p.base?.id&&s.owner_id===p.owner&&s.customer===p.customer&&
    !s.plan.deletedOn&&!s.plan.removedTree&&(!s.plan.collection||s.plan.collection.type==='studio'));
  if((p.base&&!row)||(p.objective&&(row?.id!==p.objective||row.plan.kind!=='tree'||!row.plan.objective)))return;
  const stale=!!row&&row.revision!==p.base?.revision;
  const item=p.proposal?{...p.proposal,base:row&&p.base?{...row,revision:p.base.revision}:undefined}:
    row?{base:row,owner:p.owner,customer:p.customer,title:row.title,plan:row.plan,dirty:false}:undefined;
  return {at:p.at,stale,session:{objective:p.objective,node:p.node,...restoreBoard(p,rows),history:p.history,item}};
}

export type Delivery='syncing'|'synced'|'local'|'conflict';
export type Divergence={id:string;title:string;otherText:string};
export type SyncOptions={relay:Relay;status:(state:Delivery)=>void;chat?:{id:string;anchor:string}};

// A device token serialises tabs. The last acknowledged cloud token is
// separate: editing offline must never advance it. Only send the newest
// pending snapshot per thread, and never hold a local transaction over I/O.
export function deviceThreads(owner:string,client:string,sync?:SyncOptions){
  const customer=customerKey(client),chat=sync?.chat;
  const start=chat?'luna.chat.v1.'+JSON.stringify([owner,customer,chat.id])+'.':prefix(owner,customer);
  const thread=(p:Pick<Point,'objective'>)=>chat?.id||p.objective||'general';
  const key=(p:Pick<Point,'objective'>)=>start+(p.objective||'');
  const versions=new Map<string,string>();
  const queue=new Set<string>();
  const conflicts=new Map<string,Point>();
  let tail=Promise.resolve(),sending:Promise<void>|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  function serial<T>(fn:()=>Promise<T>){
    const job=tail.then(fn);
    tail=job.then(()=>{},()=>{});
    return job;
  }
  // Server timestamps order the cross-device return list. A second edit to
  // an already queued thread must move it behind the intervening edits.
  function enqueue(id:string){
    queue.delete(id);
    queue.add(id);
  }
  function schedule(){
    if(!sync)return;
    sync.status(conflicts.size?'conflict':'syncing');
    clearTimeout(timer);
    timer=setTimeout(()=>void flush(),550);
  }
  function flush(){
    if(!sending)sending=drain().finally(()=>{sending=undefined;});
    return sending;
  }
  async function drain(){
    if(!sync)return;
    try{
      await tail;
      const db=await getDB();
      if(!queue.size)return;
      while(queue.size){
        const id=Array.from(queue)[0];
        const p=await db.get('meta',id);
        if(!valid(p)||p.token!==versions.get(id)||p.token===p.ack||conflicts.has(id)){
          queue.delete(id);continue;
        }
        // Do not send device-only state or permissions with the private draft.
        const body={objective:p.objective,node:p.node,base:p.base,proposal:p.proposal,
          draft:p.draft,history:p.history,anchor:p.anchor,boardChoice:p.boardChoice};
        const date=await sync.relay.put(thread(p),p.token,body,p.ack);
        if(!date){
          const remote=(await sync.relay.read()).find(s=>s.thread===thread(p));
          if(remote?.token!==p.token){
            const other=remote&&incoming(remote);
            if(!other)throw Error('Reopen to check this conversation.');
            conflicts.set(id,other);
            queue.delete(id);
            continue;
          }
        }
        await serial(async()=>{
          const tx=db.transaction('meta','readwrite');
          const latest=await tx.store.get(id);
          if(valid(latest)&&latest.ack===p.ack){
            await tx.store.put({...latest,ack:p.token,at:latest.token===p.token&&date?Date.parse(date):latest.at},id);
          }
          await tx.done;
          if(versions.get(id)===p.token)queue.delete(id);
        });
      }
      sync.status(conflicts.size?'conflict':'synced');
    }catch{sync.status('local');}

  }
  function incoming(row:Snapshot):Point|undefined{
    const data=row.payload as Point;
    if(!data||typeof data!=='object')return;
    const p={owner,customer,token:row.token,ack:row.token,at:Date.parse(row.updated_at),
      history:data.history,draft:data.draft,base:data.base,proposal:data.proposal,
      objective:data.objective,node:data.node,anchor:data.anchor,boardChoice:chat?undefined:data.boardChoice};
    if(!valid(p)||thread(p)!==row.thread||chat&&(p.base||p.objective||p.proposal||p.history.length||
      p.anchor!==chat.anchor||p.draft.input.length>4000))return;
    if(chat)return {...p,draft:{input:p.draft.input},node:undefined};
    return p;
  }
  const read=async(rows:Stream[])=>{
    if(!owner||!customer)return [];
    const range=IDBKeyRange.bound(start,start+'\uffff');
    // A tab can finish syncing while a relay read is in flight. Compare the
    // acknowledged token in shared storage, never device and server clocks.
    const before=new Map<string,string|undefined>();
    if(sync){
      for(const p of await (await getDB()).getAll('meta',range)){
        if(valid(p)&&p.customer===customer&&p.owner===owner)before.set(key(p),p.ack);
      }
    }
    const remote=sync?await sync.relay.read().catch(()=>undefined):undefined;
    return serial(async()=>{
      const db=await getDB();
      const tx=db.transaction('meta','readwrite');
      const points=await tx.store.getAll(range);
      const changed=new Set<string>();
      const records=new Map<string,Point>();
      const result:Resume[]=[];
      for(const p of points){
        if(!valid(p)||p.customer!==customer||p.owner!==owner)continue;
        versions.set(key(p),p.token);
        if(remote&&before.get(key(p))!==p.ack)changed.add(key(p));
        if(chat&&p.anchor!==chat.anchor)continue;
        if(restore(p,rows))records.set(key(p),p);
      }
      for(const snapshot of remote||[]){
        const p=incoming(snapshot);
        if(!p||!restore(p,rows))continue;
        const id=key(p),local=records.get(id);
        if(changed.has(id))continue;
        if(local&&local.token!==p.token&&local.ack!==local.token){
          if(local.ack!==p.token)conflicts.set(id,p);
          continue;
        }
        await tx.store.put(p,id);
        versions.set(id,p.token);
        records.set(id,p);
        queue.delete(id);conflicts.delete(id);
      }
      await tx.done;
      for(const [id,p] of [...records].sort((a,b)=>a[1].at-b[1].at)){
        const entry=restore(p,rows);
        if(!entry)continue;
        if(p.history.length||p.draft.input||p.proposal||p.node)result.push(entry);
        if(sync&&p.token!==p.ack&&!conflicts.has(id))enqueue(id);
      }
      if(sync){
        if(queue.size)schedule();
        else if(conflicts.size)sync.status('conflict');
        else if(!remote&&records.size)sync.status('local');
        else if(records.size)sync.status('synced');
      }
      return result.sort((a,b)=>b.at-a.at);
    });
  };
  const write=(session:WorkspaceSession)=>{
    const {objective,node,history,draft,item}=session;
    const base=item?.base;
    if(!owner||!customer||(item&&(item.owner!==owner||item.customer!==customer))||
      (base&&(base.owner_id!==owner||base.customer!==customer))||(objective&&objective!==base?.id))return Promise.resolve();
    if(sync&&!conflicts.size)sync.status('syncing');
    const proposal=item?.dirty?{...item,base:undefined}:undefined;
    const id=key(session);
    const point:Point={owner,customer,objective,node,at:Date.now(),token:crypto.randomUUID(),anchor:chat?.anchor,
      base:base&&{id:base.id,revision:base.revision},proposal,history,draft:{...draft},boardChoice:chat?undefined:boardChoice(session)};
    return serial(async()=>{
      const db=await getDB();
      const tx=db.transaction('meta','readwrite');
      const previous=await tx.store.get(id);
      if(previous&&(!valid(previous)||previous.token!==versions.get(id))){
        await tx.done;
        throw Error('Another tab changed this conversation. Reopen this workspace before continuing.');
      }
      if(valid(previous))point.ack=previous.ack;
      await tx.store.put(point,id);
      await tx.done;
      versions.set(id,point.token);
      if(sync&&!conflicts.has(id)){enqueue(id);schedule();}
    });
  };
  const choices=()=>Array.from(conflicts,([id,p])=>({id,title:p.proposal?.title||p.node||'Conversation',
    otherText:(p.draft.input||p.history[p.history.length-1]||'Empty draft').slice(0,95)}));
  // Conflict resolution is only invoked from the two explicit choices. Recheck
  // this browser's token. A newer cloud change will still fail the next CAS.
  const choose=(id:string,other:boolean)=>serial(async()=>{
    const remote=conflicts.get(id);
    if(!remote)throw Error('Reopen this draft.');
    const db=await getDB();
    const tx=db.transaction('meta','readwrite');
    const local=await tx.store.get(id);
    if(!valid(local)||local.token!==versions.get(id))throw Error('Check the other tab.');
    const next=other?remote:{...local,ack:remote.token};
    await tx.store.put(next,id);
    await tx.done;
    versions.set(id,next.token);
    conflicts.delete(id);
    if(!other){enqueue(id);schedule();}
    else sync?.status(conflicts.size?'conflict':'synced');
    return next.draft.input;
  });
  return {read,write,flush,choices,choose};
}
