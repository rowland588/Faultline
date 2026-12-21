import {SaveEvidence} from './SaveEvidence';
import {registeredSource,sourcesOf} from '../../lib/data/sources';
import {WorkbookRow,type BookEntry} from './WorkbookRow';
import type {FilingSource} from './collection';
import {figures} from './continuity';
import {resultLineId} from '../../lib/data/outputs';
import {useEffect,useState} from 'react';
import {productionLines} from '../../lib/lines';
import {standardHref} from '../../tools/linestandard/standard';
import {analyse} from '../../tools/linebalance/capacity';
import {shortSays} from '../../tools/linebalance/capacitySays';
import {studyHref} from '../../lib/studyLinks';
import {handSnapshot} from '../../capabilities/hand';
import {isNote,captureLabel} from '../note';
import {allProjects,listAllStandards,onDataChange} from '../../db';
import {customerKey} from '../../lib/customers';
import {activeClientNow} from '../../lib/activeClient';
import {outputsOfConversation,standingOf} from '../../capabilities/data';
import {isConversation,conversationTitle,factsOfConversation} from '../conversation';
import {customerOfFolder,folderIdOf,folderTitle,isLunaFolder,type LunaFolderFacts} from '../lunaFolder';
import {standingArtifacts} from '../htmlArtifacts';
import {dashboardWorkHref} from '../dashboardNavigation';

type Item=FilingSource & {paper?:boolean;book?:BookEntry; removed?:boolean};
export function belongsTo(client:string,...owners:(string|undefined)[]){
  const named=owners.map(customerKey).filter(Boolean);
  return !!named.length && named.every(name=>name===customerKey(client));
}
export async function customerFiles(client:string,includeRemoved=false,filing=false){
  const [{studies,lines,scope,active},projects,standards]=await Promise.all([handSnapshot(),allProjects(),listAllStandards()]);
  if(customerKey(scope.client)!==customerKey(client))return [];
  // Use the same source visibility rules as sourcesInHand without reloading
  // either store. Recheck the active customer independently before returning.
  const files=sourcesOf(studies).filter(file=>standingOf(file,active,scope.lineClient).in);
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
  // Capacity and line layouts share a standard ID but open different views.
  // Use the same placement rules for project tools and independent studies.
  const liveProjects=new Set(projects.filter(p=>!p.deletedAt&&!p.archivedAt).map(p=>p.id));
  const placed=(s:{workspaceId?:string;projectId?:string},stamp?:string)=>{
    const w=s.workspaceId?workspaceById.get(s.workspaceId):undefined;
    if(s.workspaceId && (!w||w.archived||('deletedAt' in w && w.deletedAt)))return false;
    if(s.projectId && !liveProjects.has(s.projectId))return false;
    return belongsTo(client,stamp,w?.clientName,...projectNames(s.projectId));
  };
  for(const s of standards){
    if(!placed(s))continue;
    const line=s.workspaceId&&workspaceById.get(s.workspaceId)?.name;
    const name=[s.product,line].filter(Boolean).join(' · ');
    if(s.capacity){
      const excerpt=shortSays(analyse(s.capacity));
      items.push({studyKey:'capacity:'+s.id,kind:'Line capacity',name,at:s.updatedAt,href:standardHref(s,'balance'),excerpt});
    }
    if(s.marks.length||!s.capacity)items.push({studyKey:'standard:'+s.id,kind:'Line standard',name,at:s.updatedAt,href:standardHref(s,'map')});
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
    const stamp=(s.facts as {client?:unknown}).client;
    if(!placed(s,typeof stamp==='string'?stamp:undefined))continue;
    const href=studyHref(s);
    if(href)items.push({studyKey:'study:'+s.id,kind:s.tool==='doc'?'Document':s.facts.video?'Video':'Study',name:s.name||s.tool,at:s.updatedAt,href});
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
  const removed=includeRemoved ? live.flatMap(row=>{
    const file=registeredSource(row);
    return file?.facts.inBinAt && file.facts.kind==='workbook' ? [file] : [];
  }) : [];
  const artifacts=await standingArtifacts(live);
  for(const f of [...files,...removed]){
    const a=f.facts;
    if(!allowed(a.conversationId,a.folderId,a.client,scope.lineClient(f.lineId),...projectNames(f.projectId)))continue;
    const href=a.conversationId && chats.has(a.conversationId)?path(a.conversationId):'';
    const book=includeRemoved && a.kind==='workbook'?{id:f.id,fileId:a.fileId,fileName:a.fileName,status:a.status,at:f.at,
      linked:artifacts.filter(d=>d.recipe && allowed(d.conversationId,d.folderId,d.client,d.recipe.client) &&
        d.recipe.queries.some(q=>{
          const key=q.source.sourceId??q.source.id;
          const ids=[key,...(d.recipe?.manual?.[key]?.active??[]).map(e=>e.sourceId)];
          return ids.some(id=>[f.id,a.fileId].includes(id.replace(/^file:/,'')));
        })).map(d=>({name:d.title,href:dashboardWorkHref(d)}))}:undefined;
    items.push({kind:'Source',name:a.name||a.fileName,at:f.at,href,...(book?{book,removed:!!a.inBinAt}:{})});
  }
  for(const c of chats.values()){
    if(!allowed(c.id))continue;
    const facts=factsOfConversation(c);
    items.push({kind:isNote(facts)?captureLabel(facts):'Chat',name:conversationTitle(facts,c.name),href:path(c.id),at:c.updatedAt});
    const o=outputsOfConversation(c);
    for(const r of o.reports){
      const excerpt=filing?r.sections?.filter(s=>s.text?.trim() && !s.id.endsWith('-about')).map(s=>s.heading+' — '+s.text).join('\n').slice(0,1600):undefined;
      items.push({kind:'Report',name:r.title,at:r.updated||r.at||c.updatedAt,href:path(c.id,'convreport:'+r.id),
        ...(filing?{cid:c.id,workId:r.id,edition:r.version,excerpt}:{} )});
    }
    for(const r of o.results)if(r.source&&belongsTo(client,client,scope.lineClient(resultLineId(r))))items.push({figures:figures(r),kind:'Analysis',name:r.title,at:r.at,href:path(c.id,'result:'+r.id)});
    for(const r of o.charts)items.push({kind:'Chart',name:r.versions[r.versions.length-1]?.title||'Chart',at:r.at,href:path(c.id,'chart:'+r.id)});
  }
  for(const a of artifacts){
    if(!allowed(a.conversationId,a.folderId,a.client,a.recipe?.client))continue;
    items.push({kind:a.recipe?'Dashboard':'HTML',paper:a.format==='observation-sheet',name:a.title,at:a.updatedAt,href:dashboardWorkHref(a),
      ...(filing?{cid:a.conversationId,workId:a.id,via:a.reportId,
        excerpt:items.find(r=>r.kind==='Report' && r.cid===a.conversationId && r.workId===a.reportId)?.excerpt}:{} )});
  }
  if((await activeClientNow()).client!==client)return [];
  return items.sort((a,b)=>b.at-a.at);
}
type Tab='documents'|'artifacts'|'walks'|'site'|'chats'|'files';
const sections:Record<Tab,string[][]>={
  documents:[['Saved forms and studies','HTML'],['Reports and documents','Report','Document']],
  artifacts:[['Reports and documents','Report','Document'],['HTML and dashboards','HTML','Dashboard'],['Charts and videos','Chart','Video']],
  walks:[['Saved line walks','Walk','Meeting · walk']],
  site:[['Production lines','Line'],['Projects','Project'],['Saved tool results','Line capacity','Line standard','Study','Video'],['Documents','Document']],
  chats:[['Chats','Chat'],['Meetings and notes','Meeting','Meeting · walk','Note']],
  files:[['Customer data','Source'],['Analysis and charts','Analysis','Chart'],['Dashboards, reports and HTML','Dashboard','Report','HTML']],
};
export function CustomerFiles({client,owner,go,ask,tab,onWalk,onFile}:{tab:Tab;owner:string;onWalk:()=>void;onFile:()=>void;ask:(prompt:string)=>void;client:string;go:(href:string)=>void}){
  const [bin,setBin]=useState(false);
  const [message,say]=useState('');
  const [items,set]=useState<Item[]>();
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let seq=0;
    const run=()=>{const n=++seq;void customerFiles(client,tab==='files').then(list=>{if(n===seq){set(list);fail(false);}}).catch(()=>{if(n===seq){set([]);fail(true);}});};
    run();const off=onDataChange(run);
    return ()=>{seq++;off();};
  },[client,tab]);
  const groups=sections[tab];
  const visible=items?.filter(i=>(tab!=='documents'||i.kind!=='HTML'||i.paper)&&!!i.removed===bin && groups.some(g=>g.slice(1).includes(i.kind)));
  const deleted=items?.filter(i=>i.removed).length || 0;
  return <>
    {tab==='documents' && <>
      <section>
        <h3>Make a document</h3>
        <p>Tell Luna what the form should help you record. A new blank form uses your brief. It saves here in {client}.</p>
        <div className="mw-tools">
          <button className="mw-main" onClick={()=>ask('Design a blank form for ')}>New blank form</button>
          <button onClick={()=>ask('Create a document for ')}>New document</button>
          <button onClick={onFile}>Use a file</button>
        </div>
        <p>To work from a walk or conversation, open it below and tell Luna what to make.</p>
        <details><summary>Choose a walk, meeting or conversation</summary>
          {items?.filter(i=>['Walk','Meeting · walk','Note','Meeting','Chat'].includes(i.kind)).map(i=>
            <button key={i.href} className="mw-file" onClick={()=>go(i.href)}><small>{i.kind}</small><b>{i.name}</b><span>Open →</span></button>)}
          {items&&!items.some(i=>['Walk','Meeting · walk','Note','Meeting','Chat'].includes(i.kind))&&<p>No saved conversations here yet.</p>}
        </details>
      </section>
    </>}
    {tab==='walks' && <div className="mw-tools"><button className="mw-main" onClick={onWalk}>Start a walk</button></div>}
    {tab==='site' && <div className="mw-tools"><button className="mw-main" onClick={()=>go('/tools')}>Open toolkit</button>
      <span>Save a study on a line for {client} to see it here. For an unfiled study, choose Change beside its location.</span></div>}
    {tab==='chats' && <div className="mw-tools"><button className="mw-main" onClick={()=>ask('')}>New chat</button></div>}
    {tab==='files' && <>
      <div className="mw-tools">
        {!bin && <><button className="mw-main" onClick={onFile}>Add a file</button>
          <button onClick={()=>go(dashboardWorkHref(undefined))}>Connect data or upload workbooks</button>
          <button onClick={()=>ask('Analyse the following data for '+client+' and show me ')}>Ask Luna for analysis</button>
          <button onClick={()=>ask('Create an HTML report for '+client+' about ')}>Ask Luna for HTML</button></>}
        {(bin||deleted>0)&&<button onClick={()=>{say('');setBin(!bin);}}>{bin?'Back to data':'Workbook bin ('+deleted+')'}</button>}
      </div>
      {message&&<p role="status">{message}</p>}
    </>}
    {failed?<p role="alert">Customer files unavailable. Reopen this workspace to retry.</p>:!visible?<p>Loading…</p>:!visible.length?<p>{bin?'The workbook bin is empty.':tab==='walks'?'Start a walk to save your observations here for '+client+'.':'No matching work saved for this customer yet.'}</p>:
    groups.map(([title,...kinds])=>{
      const group=visible.filter(i=>kinds.includes(i.kind));
      return group.length>0 && <section key={title}><h3>{bin?'Workbook bin':title}</h3>{group.map(i=>i.book?
        <WorkbookRow key={i.book.id} book={i.book} check={async()=> (await customerFiles(client,true)).some(current=>
          current.book?.id===i.book?.id && current.book?.fileId===i.book?.fileId && current.removed===i.removed)} client={client} owner={owner} name={i.name} href={i.href} removed={!!i.removed} go={go} say={say}/>:
        <div key={i.href||i.name}><button className="mw-file" disabled={!i.href} onClick={()=>go(i.href)}><small>{tab==='documents'&&i.paper?'Form':i.kind}</small><b>{i.name}{i.excerpt&&tab==='site'&&<small>{i.excerpt}</small>}</b><span>{tab==='walks'||tab==='site'?new Date(i.at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' · Open →':i.href?'Open →':'Source only'}</span></button>
        {i.href && !['Line','Project','Chat'].includes(i.kind)&&<SaveEvidence title={i.name} client={client} source={i}/>}</div>)}</section>;
    })}
  </>;
}
