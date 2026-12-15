import {activeClientNow} from '../../lib/activeClient';
import {emptyPlan,saveWork,type Stream} from './tracker';
import {keyOf,type FilingSource} from './collection';
import type {Proof} from './reviewFiles';
import type {Update} from './DirectorBoard';

export type Cover={title:string;recipient:string;message:string};
export type Pack=Cover & {selection:string[];comments:Record<string,string>};
export const blankCover:Cover={title:'Progress update',recipient:'',message:''};

export async function savePack(owner:string,client:string,pack:Pack,previous?:Stream){
  const title=pack.title.trim();
  if(!title||title.length>96)throw Error('Give the pack a name of up to 96 characters.');
  if(previous&&previous.plan.collection?.type!=='pack')throw Error('Reopen the pack before saving.');
  const collection={type:'pack' as const,title,entries:[],pack:{...pack,title}};
  const row=await saveWork(owner,client,'Client pack · '+title,{...emptyPlan(),collection},previous);
  if((await activeClientNow()).client!==client || row.plan.collection?.type!=='pack'||row.plan.collection.title!==title)
    throw Error('Reopen this workspace to check your saved pack.');
  return row;
}

// The reference stays private. Only a reviewed caption, display name and date leave Luna.
export const sourceId=(s:FilingSource)=>JSON.stringify(['source',keyOf(s),s.at,s.name]);
export function sourceGroup(kind:string){
  switch(kind){
    case 'Source':case 'Dashboard':case 'Analysis':case 'Chart':return 'Data & analysis';
    case 'Report':case 'HTML':case 'Document':case 'Video':return 'Reports & artifacts';
    case 'Project':case 'Line':case 'Line capacity':case 'Line standard':case 'Study':return 'Projects & tools';
    default:return 'Walks, notes & conversations';
  }
}
export function sourceUpdate(s:FilingSource,comment:string):Update{
  return {source:true,status:s.kind+' · '+new Date(s.at).toLocaleDateString('en-GB'),title:s.name,finding:comment.trim(),
    next:'',review:'',progress:'',need:'',actions:[],proof:[]};
}

export const originals=(updates:Update[])=>[...new Set(updates.flatMap(u=>u.proof.flatMap(p=>p.original?[p.original]:[])))];
function safeName(name:string){
  return name.normalize('NFKC').replace(/[^\p{L}\p{N} ._()-]+/gu,'-').replace(/^[. ]+|[. ]+$/g,'').replace(/\.{2,}/g,'.')||'Update';
}

// Serialize a detached, freshly rendered board. No workspace DOM, routes, scripts or login required.
export async function downloadPack(board:HTMLElement,cover:Cover,updates:Update[],stillOpen:()=>Promise<boolean>){
  const doc=document.implementation.createHTMLDocument(cover.title);
  doc.documentElement.lang='en';
  doc.head.insertAdjacentHTML('afterbegin','<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">');
  doc.body.style.cssText='margin:0;background:#edf3f6';
  doc.body.append(doc.importNode(board,true));
  const attachments=new Map<NonNullable<Proof['original']>,string>();
  const parts:Record<string,Uint8Array>={};
  let size=0;
  for(const file of originals(updates)){
    if(!await stillOpen())throw Error('Reopen this pack before downloading.');
    const path='Evidence/'+(attachments.size+1)+'-'+safeName(file.name);
    const blob=await file.read();
    size+=blob.size;
    if(size>150*1024*1024)throw Error('Over 150 MB of files. Split the evidence between two packs.');
    parts[path]=new Uint8Array(await blob.arrayBuffer());
    attachments.set(file,path);
  }
  const buttons=doc.querySelectorAll('.dr-proof button');
  const proofs=updates.flatMap(u=>u.proof);
  if(buttons.length!==proofs.length)throw Error('Check the evidence in preview before downloading.');
  buttons.forEach((button,i)=>{
    const file=proofs[i].original;
    const path=file&&attachments.get(file);
    if(!path){button.replaceWith(button.textContent||'');return;}
    const link=doc.createElement('a');link.setAttribute('href',path);link.textContent=proofs[i].name;
    button.replaceWith(link);
  });
  const html='<!doctype html>'+doc.documentElement.outerHTML;
  let blob:Blob;
  if(attachments.size){
    const {zipSync,strToU8}=await import('fflate');
    parts['index.html']=strToU8(html);
    blob=new Blob([zipSync(parts,{level:0})],{type:'application/zip'});
  }else blob=new Blob([html],{type:'text/html;charset=utf-8'});
  if(!await stillOpen())throw Error('Reopen this pack before downloading.');
  const anchor=document.createElement('a');
  anchor.href=URL.createObjectURL(blob);
  anchor.download=safeName(cover.title)+(attachments.size?'.zip':'.html');
  document.body.append(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(anchor.href),60000);
}
