import {figures,type Source} from './continuity';
import {resultLineId} from '../../lib/data/outputs';
import {useEffect,useState} from 'react';
import {productionLines} from '../../lib/lines';
import {studyHref} from '../../lib/studyLinks';
import {handScope} from '../../capabilities/hand';
import {isNote,captureLabel} from '../note';
import {allProjects,listAllStudies,listWorkspaces,onDataChange} from '../../db';
import {customerKey} from '../../lib/customers';
import {activeClientNow} from '../../lib/activeClient';
import {outputsOfConversation,sourcesInHand} from '../../capabilities/data';
import {isConversation,conversationTitle,factsOfConversation} from '../conversation';
import {customerOfFolder,folderIdOf,folderTitle,isLunaFolder,type LunaFolderFacts} from '../lunaFolder';
import {standingArtifacts} from '../htmlArtifacts';
import {dashboardWorkHref} from '../dashboardNavigation';

type Item=Source;
export function belongsTo(client:string,...owners:(string|undefined)[]){
  const named=owners.map(customerKey).filter(Boolean);
  return !!named.length && named.every(name=>name===customerKey(client));
}
export async function customerFiles(client:string){
  const [studies,lines,files,scope,projects]=await Promise.all([listAllStudies(),listWorkspaces(),sourcesInHand(),handScope(),allProjects()]);
  if(customerKey(scope.client)!==customerKey(client))return [];
  const live=studies.filter(s=>!s.deletedAt && s.facts && !(s.facts as {archivedChat?:boolean}).archivedChat);
  // A folder can have a separate method project. Keep all its attributions
  // together, including when checking the children of that folder.
  const folders=new Map(live.filter(s=>isLunaFolder(s) && !(s.facts as LunaFolderFacts).projectArchivedAt)
    .map(s=>[s.id,[customerOfFolder(s),...scope.projectClients((s.facts as LunaFolderFacts).faultlineProjectId)]]));
  const chats=new Map(live.filter(isConversation).map(c=>[c.id,c]));
  const items:Item[]=[];
  const projectNames=(id?:string)=>scope.projectClients(id);
  const projectIds=new Set<string>();
  const workspaceById=new Map(lines.map(w=>[w.id,w]));
  for(const w of productionLines(lines)){
    if(!w.archived && !('deletedAt' in w && w.deletedAt) && belongsTo(client,w.clientName))
      items.push({kind:'Line',name:w.name,href:'/lines/'+encodeURIComponent(w.id),at:w.updatedAt});
  }
  for(const s of live){
    const folderOwners=folders.get(s.id);
    if(folderOwners){
      const method=(s.facts as LunaFolderFacts).faultlineProjectId;
      if(!belongsTo(client,...folderOwners))continue;
      if(method)projectIds.add(method);
      items.push({kind:'Project',name:folderTitle(s),at:s.updatedAt,href:'/ai?'+new URLSearchParams({folder:s.id,projectView:'overview'})});
      continue;
    }
    if(s.tool==='talk'||s.tool==='story')continue;
    const w=s.workspaceId?workspaceById.get(s.workspaceId):undefined;
    if(s.workspaceId && (!w||w.archived||('deletedAt' in w && w.deletedAt)))continue;
    if(s.projectId && !projects.some(p=>p.id===s.projectId && !p.archivedAt && !p.deletedAt))continue;
    const stamp=(s.facts as {client?:unknown}).client;
    if(!belongsTo(client,typeof stamp==='string'?stamp:'',w?.clientName,...projectNames(s.projectId)))continue;
    const href=studyHref(s);
    if(href)items.push({kind:s.tool==='doc'?'Document':s.facts.video?'Video':'Study',name:s.name||s.tool,at:s.updatedAt,href});
  }
  for(const p of projects)if(!p.deletedAt && !p.archivedAt && !projectIds.has(p.id) && belongsTo(client,...projectNames(p.id)))
    items.push({kind:'Project',name:p.name,at:p.updatedAt,href:'/project/'+encodeURIComponent(p.id)});
  const allowed=(cid?:string,fid?:string,...owners:(string|undefined)[])=>{
    const chat=cid && chats.get(cid);
    if(cid && !chat && studies.some(s=>s.id===cid))return false;
    const home=chat?folderIdOf(chat):undefined;
    if((home && !folders.has(home)) || (fid && !folders.has(fid)))return false;
    // Opening the conversation reveals parked threads as well as the active
    // one. An explicit customer label must never mask a conflicting line.
    if(chat){
      const facts=factsOfConversation(chat);
      owners.push(typeof facts.client==='string'?facts.client:undefined,scope.lineClient(chat.workspaceId),...projectNames(chat.projectId));
      for(const thread of facts.threads??[]){
        owners.push(scope.lineClient(thread.scope?.lineId),...projectNames(thread.scope?.projectId));
      }
    }
    return belongsTo(client,...owners,...(home?folders.get(home)??[]:[]),...(fid?folders.get(fid)??[]:[]));
  };
  const path=(id:string,work?:string)=>'/ai?'+new URLSearchParams({c:id,...(work?{work}:{})});
  for(const f of files){
    const a=f.facts;
    if(!allowed(a.conversationId,a.folderId,a.client,scope.lineClient(f.lineId)))continue;
    items.push({kind:'Source',name:a.name||a.fileName,at:f.at,href:a.conversationId && chats.has(a.conversationId)?path(a.conversationId):''});
  }
  for(const c of chats.values()){
    if(!allowed(c.id))continue;
    const facts=factsOfConversation(c);
    items.push({kind:isNote(facts)?captureLabel(facts):'Chat',name:conversationTitle(facts,c.name),href:path(c.id),at:c.updatedAt});
    const o=outputsOfConversation(c);
    for(const r of o.reports)items.push({kind:'Report',name:r.title,at:c.updatedAt,href:path(c.id,'convreport:'+r.id)});
    for(const r of o.results)if(r.source&&belongsTo(client,client,scope.lineClient(resultLineId(r))))items.push({figures:figures(r),kind:'Analysis',name:r.title,at:r.at,href:path(c.id,'result:'+r.id)});
    for(const r of o.charts)items.push({kind:'Chart',name:r.versions[r.versions.length-1]?.title||'Chart',at:r.at,href:path(c.id,'chart:'+r.id)});
  }
  for(const a of await standingArtifacts(live)){
    if(!allowed(a.conversationId,a.folderId,a.client,a.recipe?.client))continue;
    items.push({kind:a.recipe?'Dashboard':'HTML',name:a.title,at:a.updatedAt,href:dashboardWorkHref(a)});
  }
  if((await activeClientNow()).client!==client)return [];
  return items.sort((a,b)=>b.at-a.at);
}
export function CustomerFiles({client,go,ask,site}:{site:boolean;ask:(prompt:string)=>void;client:string;go:(href:string)=>void}){
  const [items,set]=useState<Item[]>();
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let seq=0;
    const run=()=>{const n=++seq;void customerFiles(client).then(list=>{if(n===seq){set(list);fail(false);}}).catch(()=>{if(n===seq){set([]);fail(true);}});};
    run();const off=onDataChange(run);
    return ()=>{seq++;off();};
  },[client]);
  const groups=site?[['Production lines','Line'],['Projects','Project'],['Studies and documents','Study','Document','Video'],['Notes and conversations','Chat','Walk','Note','Meeting','Meeting · walk']]:[['Customer data','Source'],['Analysis and charts','Analysis','Chart'],['Dashboards, reports and HTML','Dashboard','Report','HTML']];
  const visible=items?.filter(i=>groups.some(g=>g.slice(1).includes(i.kind)));
  return <>
    {!site && <><div className="mw-tools"><button className="mw-main" onClick={()=>go(dashboardWorkHref(undefined))}>Connect data or upload workbooks</button>
    <button onClick={()=>ask('Analyse the following data for '+client+' and show me ')}>Ask Luna for analysis</button>
    <button onClick={()=>ask('Create an HTML report for '+client+' about ')}>Ask Luna for HTML</button></div>
    <p>Open a source to return to its conversation. Saved results and HTML open in Luna for {client}.</p></>}
    {failed?<p role="alert">Customer files unavailable. Reopen this workspace to retry.</p>:!visible?<p>Loading…</p>:!visible.length?<p>No matching work saved for this customer yet.</p>:
    groups.map(([title,...kinds])=>{
      const group=visible.filter(i=>kinds.includes(i.kind));
      return group.length>0 && <section key={title}><h3>{title}</h3>{group.map((i,n)=><button key={n} className="mw-file" disabled={!i.href} onClick={()=>go(i.href)}><small>{i.kind}</small><b>{i.name}</b><span>{i.href?'Open →':'Source only'}</span></button>)}</section>;
    })}
  </>;
}
