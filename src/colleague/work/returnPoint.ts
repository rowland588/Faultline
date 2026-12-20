import {reviewableTree} from './treeReview';
import {getDB} from '../../db/core';
import {customerKey} from '../../lib/customers';
import {hasLiveTree,type Stream} from './tracker';
import type {WorkspaceSession} from './WorkspaceLuna';
import {currentVersion,type WorkspaceDraft} from './workspaceDraft';
import {continuedBoardRequest,normal,packRequest,savedBoardRequest} from './boardRequest';
import {savedBoardOptions} from './savedBoardOptions';
import {referencedBoard,type BoardChat,type BoardRef} from './boardReference';
import {privateBoundary} from './commercial';

import type {Relay,Snapshot} from './returnCloud';

// Private to this sign-in, outside customer records, packs and prompts.
// Never restore a microphone, pending tool invocation, presentation state,
// evidence checkbox, page selection or permission to send anything.
type PreviousBoard={boardChat:BoardChat;boardRef:BoardRef};
type Point={
  ack?:string;anchor?:string;
  owner:string;customer:string;at:number;token:string;
  objective?:string;node?:string;draft:WorkspaceSession['draft'];history:string[];
  base?:Pick<Stream,'id'|'revision'>;
  proposal?:Omit<WorkspaceDraft,'base'>;
  boardChoice?:{turn:number;versions:Record<string,number>};
  boardChat?:BoardChat;boardRef?:BoardRef;previousBoards?:PreviousBoard[];
};
export type Resume={session:WorkspaceSession;at:number;stale:boolean;previousBoards?:PreviousBoard[]};
const prefix=(owner:string,customer:string)=>'luna.work.v1.'+JSON.stringify([owner,customer])+'.';
const valid=(value:unknown):value is Point=>{
  const p=value as Point;
  return !!p&&typeof p.token==='string'&&Number.isFinite(p.at)&&typeof p.draft?.input==='string'&&
    Array.isArray(p.history)&&p.history.every(line=>typeof line==='string')&&
    (!p.objective||typeof p.objective==='string')&&(!p.node||typeof p.node==='string')&&
    (!p.proposal||(p.proposal.dirty===true&&typeof p.proposal.title==='string'&&Array.isArray(p.proposal.plan?.actions)&&
      Array.isArray(p.proposal.plan?.history)&&p.proposal.owner===p.owner&&p.proposal.customer===p.customer));
};

// The work journal can remember where a board conversation began even
// before it has a saved edition. Chat typing never carries either pointer.
const validId=(id:unknown)=>typeof id==='string'&&/^[a-z0-9][a-z0-9_.:-]{0,159}$/i.test(id);
function boardFields({boardChat:c,boardRef:r}:Pick<Point,'boardChat'|'boardRef'>,chat:boolean){
  const fields:Pick<Point,'boardChat'|'boardRef'>={};
  if(chat)return fields;
  if(c&&validId(c.id)&&validId(c.turn)&&Object.keys(c).length===2)
    fields.boardChat={id:c.id,turn:c.turn};
  if(r&&validId(r.tree)&&validId(r.node)&&validId(r.material)&&Number.isSafeInteger(r.revision)&&
    r.revision>0&&Object.keys(r).length===4)
    fields.boardRef={tree:r.tree,revision:r.revision,node:r.node,material:r.material};
  return fields;
}

// Only other chats' saved references survive replacement of the general
// workspace thread. Never copy an older turn, conversation or draft.
function previousBoards(p:Point,next?:Point):PreviousBoard[]|undefined{
  if(p.objective||p.anchor!==undefined||next?.objective||next?.anchor!==undefined)return;
  const kept:PreviousBoard[]=[];
  const seen=new Set([p.boardChat?.id,next?.boardChat?.id]);
  const {boardChat,boardRef}=boardFields(p,false);
  if(next&&boardChat&&boardRef&&boardChat.id!==next.boardChat?.id&&
    p.base?.id===boardRef.tree&&p.base.revision===boardRef.revision)
    kept.push({boardChat,boardRef});
  if(Array.isArray(p.previousBoards))for(const pair of p.previousBoards){
    if(!pair||typeof pair!=='object')continue;
    const {boardChat,boardRef}=boardFields(pair,false);
    if(!boardChat||!boardRef||seen.has(boardChat.id))continue;
    seen.add(boardChat.id);
    kept.push({boardChat,boardRef});
  }
  return kept.length?kept:undefined;
}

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
  const available=rows.filter(r=>r.owner_id===p.owner&&r.customer===p.customer&&reviewableTree(r));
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

// The parent identifies a conversation, never a record that this proposal
// may replace. Keep its revision on the proposal, separate from the edit base.
function newObjectiveTree(item:WorkspaceDraft,objective?:string){
  const parent=item.fromObjective;
  return !!parent&&validId(parent.id)&&parent.id===objective&&Number.isSafeInteger(parent.revision)&&
    parent.revision>0&&Object.keys(parent).length===2&&item.base===undefined&&item.dirty===true&&
    item.plan.kind==='tree'&&hasLiveTree(item.plan);
}

function restore(p:Point,rows:Stream[]):Resume|undefined{
  // A combined proposal has no edit base. Verify both source editions
  // before exposing either its conversation or its draft on this device.
  const sources=p.proposal?.mergeSources;
  const invalidMerge=sources!==undefined&&(p.base!==undefined||p.anchor!==undefined||
    !Array.isArray(sources)||!sources[0]||!sources[1]||!p.proposal||!currentVersion(p.proposal,rows,p.owner,p.customer));
  if(p.proposal?.fromObjective!==undefined){
    if(invalidMerge||p.base!==undefined||p.anchor!==undefined||!newObjectiveTree(p.proposal,p.objective))return;
    const parent=p.proposal.fromObjective;
    if(!rows.some(row=>row.id===parent.id&&row.revision===parent.revision&&
      row.owner_id===p.owner&&row.customer===p.customer&&row.plan.objective===true&&hasLiveTree(row.plan)))return;
    return {at:p.at,stale:false,session:{objective:p.objective,node:p.node,history:p.history,draft:p.draft,
      item:{...p.proposal,base:undefined}}};
  }
  const row=p.base&&rows.find(s=>s.id===p.base?.id&&s.owner_id===p.owner&&s.customer===p.customer&&
    !s.plan.deletedOn&&!s.plan.removedTree&&(!s.plan.collection||s.plan.collection.type==='studio'));
  if(p.objective&&(row?.id!==p.objective||!hasLiveTree(row.plan)||!row.plan.objective))return;
  const prior=previousBoards(p);
  const authorised=prior?rows.filter(s=>s.owner_id===p.owner&&s.customer===p.customer):[];
  const previous=prior?.filter(pair=>referencedBoard(authorised,pair.boardRef));
  // An inaccessible current record can't supply a conversation. An unrelated
  // board from a different chat may still have an authorised destination.
  if(invalidMerge||p.base&&!row)return previous?.length?{at:p.at,stale:true,previousBoards:previous,session:{draft:{input:''},history:[]}}:undefined;
  const stale=!!row&&row.revision!==p.base?.revision;
  const item=p.proposal?{...p.proposal,base:row&&p.base?{...row,revision:p.base.revision}:undefined}:
    row?{base:row,owner:p.owner,customer:p.customer,title:row.title,plan:row.plan,dirty:false}:undefined;
  const {boardChat,boardRef}=boardFields(p,p.anchor!==undefined);
  const current=boardRef&&row&&!stale&&row.id===boardRef.tree&&row.revision===boardRef.revision&&
    (!p.objective||p.node===boardRef.node)&&referencedBoard([row],boardRef);
  return {at:p.at,stale,...(previous?.length?{previousBoards:previous}:{}),session:{objective:p.objective,node:p.node,...restoreBoard(p,rows),history:p.history,item,
    boardChat,boardRef:current?boardRef:undefined}};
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
          draft:p.draft,history:p.history,anchor:p.anchor,boardChoice:p.boardChoice,...boardFields(p,!!chat),
          previousBoards:chat?undefined:previousBoards(p)};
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
      objective:data.objective,node:data.node,anchor:data.anchor,boardChoice:chat?undefined:data.boardChoice,...boardFields(data,!!chat)};
    if(!valid(p)||thread(p)!==row.thread||chat&&(p.base||p.objective||p.proposal||p.history.length||
      p.anchor!==chat.anchor||p.draft.input.length>4000))return;
    if(chat)return {...p,draft:{input:p.draft.input},node:undefined};
    return {...p,previousBoards:previousBoards(data)};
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
        if(p.history.length||p.draft.input||p.proposal||p.node||entry.session.boardRef||entry.previousBoards)result.push(entry);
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
      (base&&(base.owner_id!==owner||base.customer!==customer)))return Promise.resolve();
    if(item?.fromObjective!==undefined){
      if(chat||!newObjectiveTree(item,objective))return Promise.resolve();
    }else if(objective&&objective!==base?.id)return Promise.resolve();
    if(sync&&!conflicts.size)sync.status('syncing');
    const proposal=item?.dirty?{...item,base:undefined,
      fromObjective:item.fromObjective&&{...item.fromObjective}}:undefined;
    const id=key(session);
    const point:Point={owner,customer,objective,node,at:Date.now(),token:crypto.randomUUID(),anchor:chat?.anchor,
      base:base&&{id:base.id,revision:base.revision},proposal,history,draft:{...draft},
      boardChoice:chat?undefined:boardChoice(session),...boardFields(session,!!chat)};
    if(point.boardRef&&(!base||objective&&node!==point.boardRef.node||!referencedBoard([base],point.boardRef)))
      point.boardRef=undefined;
    return serial(async()=>{
      const db=await getDB();
      const tx=db.transaction('meta','readwrite');
      const previous=await tx.store.get(id);
      if(previous&&(!valid(previous)||previous.token!==versions.get(id))){
        await tx.done;
        throw Error('Another tab changed this conversation. Reopen this workspace before continuing.');
      }
      if(valid(previous)){
        point.ack=previous.ack;
        if(!chat&&previous.owner===owner&&previous.customer===customer)
          point.previousBoards=previousBoards(previous,point);
      }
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
