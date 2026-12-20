import {signalData} from '../../db/core';
import {supabase} from '../../cloud/client';
import {activeClientNow} from '../../lib/activeClient';
import {customerKey} from '../../lib/customers';
import {evidence,findCollection,writeCollection,type Finding} from './collection';
import {pageVisual} from './pageVisual';
import {edition} from './publication';
import {loadCollections,workspaceRows,type Stream} from './tracker';
import type {Material} from './workAdvice';

const kind='Private document snapshot';
const changed='Reopen the saved document in this customer before filing it.';
type Snapshot=Finding & {workspaceDocument:Material};

// Workspace documents have no customerFiles URL. Keep an edition inside
// Evidence only, with neither a shareable file nor an indexed source link.
function visible(item:Material):Material{
  if(typeof item.id!=='string'||!item.id||typeof item.title!=='string'||!item.title.trim()||!item.pages?.length)throw Error(changed);
  return {id:item.id,title:item.title,pages:item.pages.map(page=>{
    const {heading,body,question}=page;
    if(typeof heading!=='string'||typeof body!=='string'||typeof question!=='string')throw Error(changed);
    return {heading,body,question,answer:'',...pageVisual(page,true)};
  })};
}

export function filedMaterial(f:Finding):Material|undefined{
  if(f.kind!==kind||!f.key.startsWith('material|')||f.file||!('workspaceDocument' in f))return;
  try{return visible((f as Snapshot).workspaceDocument);}
  catch{return;}
}

export async function fileMaterial(owner:string,client:string,row:Stream,item:Material,signal?:AbortSignal){
  const customer=customerKey(client);
  const scoped=(r:Stream)=>r.customer===customer&&r.owner_id===owner&&!r.plan.deletedOn;
  const verify=async()=>{
    if((await activeClientNow()).client!==client||(await supabase?.auth.getSession())?.data.session?.user.id!==owner)
      throw Error(changed);
  };
  if(signal?.aborted||!owner||!customer||!row.id||!scoped(row))throw Error(changed);
  await verify();
  const [rows,collections]=await Promise.all([workspaceRows(owner,client),loadCollections(owner,client)]);
  const matches=rows.filter(r=>r.id===row.id);
  const current=matches[0];
  if(matches.length!==1||!scoped(current)||current.revision!==row.revision||current.plan.removedTree||
     current.plan.collection&&current.plan.collection.type!=='studio')throw Error(changed);
  const materials=current.plan.materials?.filter(m=>m.id===item.id);
  if(materials?.length!==1)throw Error(changed);
  const source=materials[0];
  const document=visible(source);
  const same=(other?:Material)=>JSON.stringify(other)===JSON.stringify(document);
  if(!same(visible(item))||source.origin?.revision!==item.origin?.revision||source.origin?.at!==item.origin?.at)
    throw Error(changed);

  const folders=collections.filter(r=>findCollection([r],evidence));
  const before=folders[0];
  if(folders.length>1||before&&!scoped(before))throw Error('Reopen Evidence to check the folder.');
  const entries=before?.plan.collection?.entries??[];
  // Editions get independent material IDs. Saving unrelated work must
  // never cause a second copy of an already filed edition.
  const key='material|'+JSON.stringify([current.id,source.id]);
  const previous=entries.filter(f=>f.key===key);
  await verify();
  if(signal?.aborted)throw Error(changed);
  if(previous.length){
    if(previous.length!==1||!same(filedMaterial(previous[0])))throw Error('Check this edition in Evidence before filing it again.');
    return {existing:true,finding:previous[0]};
  }
  const finding:Snapshot={key,kind,name:document.title+' · '+edition(source),at:Date.now(),excerpt:'',workspaceDocument:document};
  const saved=await writeCollection(owner,client,evidence,[...entries,finding],before);
  const filed=saved.plan.collection?.entries.filter(f=>f.key===key);
  if(filed?.length!==1||!same(filedMaterial(filed[0])))throw Error('Reopen Evidence to check the saved document.');
  signalData(); // Refresh Evidence if it is already open beside chat.
  return {existing:false,finding:filed[0]};
}
