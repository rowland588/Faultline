import type {Strategy} from './strategyMap';

// Only the projected meeting copy is available to this renderer. Use plain
// text for every supplied field and never serialise callbacks or source URLs.
export function packHtml(map:Strategy,name:string,client:string,issued:string){
  const esc=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const row=(s:string)=>'<p>'+esc(s)+'</p>';
  const title=(id:string)=>map.trees.find(t=>t.id===id);
  const path=(id:string,point:string)=>{const t=title(id);return (t?.title||'')+' / '+(t?.points.find(p=>p.id===point)?.text||'');};
  const links=map.links.map(e=>row(path(e.parent,e.branch)+' → '+path(e.child,e.focus))).join('');
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;"><title>'+esc(name)+'</title><style>'+
    'body{margin:4% auto;max-width:1050px;padding:0 5%;font:17px/1.5 system-ui;color:#13364b;overflow-wrap:anywhere}header{border-bottom:5px solid #15736f}h1,h2,h3,p{margin:.4em 0}h2{color:#13675f}article{margin:1.4em 0}section{break-inside:avoid;padding:1em 0;border-top:1px solid #afc4ce}strong{color:#126558}small{display:block}aside{padding-left:1em;border-left:4px solid #15736f}@page{size:A3 landscape;margin:14mm}@media print{body{margin:0;padding:0;max-width:none}article+article{break-before:page}h2{break-after:avoid}}'+
    '</style><header><small>'+esc(client)+' · '+esc(issued)+'</small><h1>'+esc(name)+'</h1></header>'+
    (links?'<h2>Connections</h2>'+links:'')+map.trees.map(tree=>'<article><h2>'+esc(tree.title)+'</h2>'+(tree.level?row(tree.level):'')+tree.points.map(n=>
      '<section><strong>'+esc(n.label)+(n.status?' · '+esc(n.status):'')+'</strong><h3>'+esc(n.text)+'</h3>'+
      (n.lines||[]).map(line=>row('Blocked · '+line)).join('')+n.work.map(row).join('')+(n.results||[]).map(row).join('')+
      n.proof.map(f=>'<aside><b>'+esc(f.name)+'</b>'+row(f.excerpt)+'</aside>').join('')+'</section>').join('')+'</article>').join('')+'</html>';
}
export function downloadPack(map:Strategy,name:string,client:string){
  const html=packHtml(map,name.trim(),client,new Date().toISOString());
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const a=document.createElement('a');a.download=(name.trim().replace(/[^a-zA-Z0-9 _-]/g,'_')||'Review')+'.html';
  a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
