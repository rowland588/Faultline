import {activeClientNow} from '../../lib/activeClient';
import {customerKey} from '../../lib/customers';
import {emptyPlan,loadCollections,saveWork,type Stream} from './tracker';
import type {Source} from './continuity';

export type FilingSource=Source & {studyKey?:string;edition?:number;cid?:string; workId?:string; via?:string; excerpt?:string};
export type Finding={receipt?:import('./returnedStudy').Receipt;folder?:string;file?:{id:string;name:string;size:number};key:string;at:number;name:string;kind:string;excerpt:string};
export type Collection={type:'evidence'|'presentation'|'pack'|'studio'|'strategy';strategy?:import('./strategyMap').MapConfig;title:string;entries:Finding[];pack?:import('./clientPack').Pack};
export type FileTo={type:'evidence'|'presentation';title:string};
export const foldersOf=(items:Finding[])=>[...new Set(items.map(i=>i.folder).filter((s):s is string=>!!s))].sort((a,b)=>a.localeCompare(b));
export type FilingDetails=Pick<Finding,'name'|'folder'|'excerpt'>;
export const evidence:FileTo={type:'evidence',title:'Evidence'};
export const draft=(title:string):FileTo=>({type:'presentation',title:title.trim().replace(/\s+/g,' ')});
export const keyOf=(s:FilingSource)=>s.kind+'|'+s.href;
export const findCollection=(rows:Stream[],to:FileTo)=>rows.find(s=>s.plan.collection?.type===to.type &&
  customerKey(s.plan.collection.title)===customerKey(to.title));
export function snapshot(s:FilingSource):Finding{
  return {key:keyOf(s),at:s.at,name:s.name,kind:s.kind,excerpt:(s.excerpt||s.figures||'').slice(0,1600)};
}
export async function writeCollection(owner:string,client:string,to:FileTo,entries:Finding[],before?:Stream){
  if(!to.title||to.title.length>92)throw Error('Name the presentation in 92 characters or fewer.');
  const title=to.type==='presentation'?'Presentation · '+to.title:'Evidence · Saved findings';
  const plan={...emptyPlan(),collection:{...to,entries}};
  if(before && !findCollection([before],to))throw Error('Reopen this folder to continue.');
  const saved=await saveWork(owner,client,title,plan,before);
  if((await activeClientNow()).client!==client || !saved.plan.collection ||
    JSON.stringify(saved.plan.collection.entries.map(f=>[f.key,f.at,f.excerpt,f.name,f.folder]))!==JSON.stringify(entries.map(f=>[f.key,f.at,f.excerpt,f.name,f.folder])))
    throw Error('Reopen the workspace to check the saved version.');
  return saved;
}
export async function fileItem(owner:string,client:string,to:FileTo,s:FilingSource,details?:FilingDetails){
  const {customerFiles}=await import('./CustomerFiles');
  const [sources,rows]=await Promise.all([customerFiles(client,false,true),loadCollections(owner,client)]);
  const matches=sources.filter(r=>r.href && keyOf(r)===keyOf(s) && r.at===s.at && r.edition===s.edition);
  if(matches.length!==1)throw Error('This source changed. Reopen it before filing.');
  const before=findCollection(rows,to);
  const list=before?.plan.collection?.entries||[];
  if(before&&list.some(f=>f.key===keyOf(s)))return {existing:true,saved:before};
  return {existing:false,saved:await writeCollection(owner,client,to,[...list,{...snapshot(matches[0]),...details}],before)};
}

export function filingRequest(words:string):FileTo|undefined{
  const line=words.trim().replace(/[.?!]+$/,'').replace(/^(?:hey )?luna[, ]+/i,'').replace(/\s+/g,' ').replace(/ please$/i,'');
  const match=/^(?:please )?(?:move|put|file|save|add|keep) (?:that|this|it|(?:the|this|that) (?:walk )?(?:report|document|dashboard|artifact|finding)) (?:in|into|to|as|under|for) (?:my |the )?(.+)$/i.exec(line);
  if(!match)return;
  const target=match[1];
  if(/^evidence(?: folder)?$/i.test(target))return evidence;
  const named=/^(?:a )?(?:presentation|review|meeting)(?: folder)? (?:named|called|for) (.+)$/i.exec(target);
  if(named)return draft(named[1]);
  if(/^(?:presentations?|presentation folder)$/i.test(target))return draft('Client review');
  if(/^[\p{L}\p{N} ’'-]+ (?:review|presentation|meeting)$/iu.test(target))return draft(target);
}

export async function fileFromChat(to:FileTo,owner:string,cid?:string,focus?:string,receipt?:(client:string,key:string)=>void){
  try{
    const client=(await activeClientNow()).client;
    if(!client||!owner)return 'Choose the customer first. Nothing filed.';
    if(!cid&&!focus)return 'Open the report or dashboard you want me to file.';
    const {customerFiles}=await import('./CustomerFiles');
    const sources=(await customerFiles(client,false,true)).filter(s=>s.href && (cid?s.cid===cid:!!focus));
    const candidates=focus?sources.filter(s=>s.workId===focus):sources.filter(s=>['Report','Dashboard','HTML','Document'].includes(s.kind));
    const unique=candidates.filter(s=>!s.via || !candidates.some(r=>r.workId===s.via));
    if(unique.length!==1)return unique.length?'Which one? Open the one you want, then ask me again.':'Open a saved document or dashboard for '+client+' first. Nothing filed.';
    const s=unique[0];
    const result=await fileItem(owner,client,to,s);
    if(to.type==='evidence')receipt?.(client,keyOf(s));
    return '“'+s.name+'” '+(result.existing?'is already in ':'saved in ')+client+' · '+to.title+'. '+(to.type==='presentation'?'Private draft. Nothing presented.':'The original stays where it was.');
  }catch(e){return e instanceof Error?e.message:'Could not confirm filing. Check the workspace.';}
}

// Resolve by identity again at open time. Never put finding content into the transcript.
export async function filedProof(owner:string,client:string,key:string){
  if(!owner||!client||(await activeClientNow()).client!==client)return;
  const {customerFiles}=await import('./CustomerFiles');
  const [rows,files]=await Promise.all([loadCollections(owner,client),customerFiles(client,false,true)]);
  const entry=findCollection(rows,evidence)?.plan.collection?.entries.find(f=>f.key===key);
  if(!entry||!files.some(f=>keyOf(f)===key)||(await activeClientNow()).client!==client)return;
  return {name:entry.name,excerpt:entry.excerpt};
}
