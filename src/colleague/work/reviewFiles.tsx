import {useEffect,useState} from 'react';
import {evidence,findCollection,keyOf,type Finding} from './collection';
import {loadCollections,type Stream} from './tracker';
import {outline} from './branches';
import {downloadEvidence,fileType} from './EvidenceFiles';

export type Proof={name:string;excerpt:string;openPrivate?:()=>void;original?:{name:string;mime:string;read:()=>Promise<Blob>}};
export function shareable(owner:string,client:string,item:Finding):Proof {
  const file=item.file;
  return {name:item.name,excerpt:item.excerpt,...(file?{original:{
    name:file.name,mime:fileType(file.name)||'',read:()=>downloadEvidence(owner,client,item)
  }}:{})};
}
export function useReviewEvidence(client:string,owner:string,active:boolean,openSource?:(href:string)=>void){
  const [loaded,set]=useState<{client:string;owner:string;links:Map<string,Proof>}>();
  useEffect(()=>{
    let live=true;
    set(undefined);
    if(active)void Promise.all([loadCollections(owner,client),import('./CustomerFiles').then(m=>m.customerFiles(client)).catch(()=>[])]).then(([rows,files])=>{
      const originals=new Map(files.filter(s=>s.href).map(s=>[keyOf(s),s.href]));
      const list=findCollection(rows,evidence)?.plan.collection?.entries||[];
      const links=new Map<string,Proof>();
      for(const item of list){
        const href=originals.get(item.key);
        if(!item.file&&(!href||(!item.excerpt&&!openSource)))continue;
        const proof=shareable(owner,client,item);
        if(openSource&&href)proof.openPrivate=()=>openSource(href);
        links.set(item.key,proof);
      }
      if(live)set({client,owner,links});
    }).catch(()=>{if(live)set(undefined);});
    return ()=>{live=false;};
  },[active,client,owner,openSource]);
  return active&&loaded?.owner===owner&&loaded.client===client?loaded.links:new Map<string,Proof>();
}
const tag=(row:Stream,node:string,key:string)=>JSON.stringify(['proof',row.id,node,key]);
export function approvedFiles(row:Stream,node:string,picked:Set<string>,links:Map<string,Proof>){
  return (row.plan.evidenceLinks?.[node]||[]).flatMap(k=>{
    const item=links.get(k);
    return item&&picked.has(tag(row,node,k))?[item]:[];
  });
}
export function ReviewChoices({row,links,picked,choice}:{row:Stream;links:Map<string,Proof>;picked:Set<string>;choice:(id:string,text:string)=>React.ReactNode}){
  if(!row.plan.evidenceLinks)return null;
  const branches=new Set(row.plan.conditions?.filter(c=>picked.has(row.id+'-branch-'+c.id)).map(c=>c.id));
  return <>{outline(row.plan).map(node=>{
    const branch=row.plan.steps?.find(s=>s.id===node.id)?.condition||node.id;
    if(node.id==='purpose'?!picked.has(row.id+'-tree'):!branches.has(branch))return null;
    return (row.plan.evidenceLinks?.[node.id]||[]).map(k=>{
      if(k.startsWith('material|'))return <small key={k}>Filed documents on {node.key} stay private. Check Evidence in the visual tree.</small>;
      const file=links.get(k);
      return file?choice(tag(row,node.id,k),'Show evidence on '+(node.id==='purpose'?'goal':node.key)+' · '+file.name+(file.original?' (whole file)':'')):
        <small key={k}>Evidence unavailable for {node.key}. Excluded from this review.</small>;
    });
  })}</>;
}

// The meeting document receives selected findings only, never a tree plan, file picker or chat.
export function showProof(d:Document,items:Proof[]){
  const dialog=d.createElement('dialog');
  dialog.style.cssText='width:min(90vw,960px);max-height:88dvh;overflow:auto;padding:22px;border:none;border-radius:18px;color:#173447;background:white;font:18px/1.5 system-ui;overflow-wrap:anywhere';
  d.body.append(dialog);
  const close=d.createElement('button');close.textContent='Close evidence';
  close.style.cssText='position:sticky;top:0;z-index:2;min-height:44px;padding:8px 14px;color:white;background:#124357;border:none;border-radius:10px;font:inherit;cursor:pointer';
  close.onclick=()=>dialog.close();dialog.append(close);
  const urls:string[]=[];
  const cleanup=()=>{urls.splice(0).forEach(u=>URL.revokeObjectURL(u));dialog.remove();d.defaultView?.removeEventListener('pagehide',cleanup);};
  dialog.onclose=cleanup;
  d.defaultView?.addEventListener('pagehide',cleanup);
  dialog.showModal();
  for(const item of items){
    const heading=d.createElement('h2');heading.textContent=item.name;dialog.append(heading);
    if(item.excerpt){const text=d.createElement('p');text.textContent=item.excerpt;text.style.whiteSpace='pre-wrap';dialog.append(text);}
    if(item.openPrivate&&d===document){
      const button=d.createElement('button');button.textContent='Open original';
      button.onclick=()=>{dialog.close();item.openPrivate?.();};dialog.append(button);
    }
    const file=item.original;
    if(!file)continue;
    const status=d.createElement('p');status.textContent='Opening…';dialog.append(status);
    void file.read().then(blob=>{
      if(!dialog.isConnected||!dialog.open)return;
      const url=URL.createObjectURL(blob);urls.push(url);
      const media=file.mime.startsWith('image/')?d.createElement('img'):file.mime.startsWith('video/')?d.createElement('video'):file.mime==='application/pdf'?d.createElement('iframe'):null;
      if(media){
        if('controls' in media)media.controls=true;
        if('alt' in media)media.alt=item.name;
        media.title=item.name;media.src=url;
        media.style.cssText='display:block;object-fit:contain;width:100%;max-height:62vh;border:none;'+(file.mime==='application/pdf'?'height:60vh':'');
        status.before(media);
      }
      const link=d.createElement('a');link.href=url;link.download=file.name;link.textContent='Download '+file.name;
      status.replaceChildren(link);
    }).catch(()=>{status.textContent='The file could not be opened. Check your connection.';});
  }
}
