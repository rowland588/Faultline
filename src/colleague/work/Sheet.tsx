import {gradeFor,gradeLabel} from './grade';
import {showProof,type Proof} from './reviewFiles';
import {branchLabels,branchRows} from './branches';
import {useLayoutEffect,useRef} from 'react';
import type {Plan} from './tracker';

export type Layout={subtitle:string;foot:string;date:string;breaks?:number[][]};
export type Page={title:string;outcome:string;branches:{condition:string;steps:string[];grade?:string;stepGrades?:string[];proof?:Proof[];stepProof?:Proof[][]}[];layout?:Layout};
export function pageFor(title:string,p:Plan):Page {
  return {title,outcome:p.outcome||'',layout:p.layout,branches:(p.conditions||[]).map((c,i)=>({
    condition:c.text,grade:gradeLabel(gradeFor(p,c.id)),stepGrades:branchRows(p.steps||[],c.id).map(({node})=>gradeLabel(gradeFor(p,node.id))),steps:branchLabels(p.steps||[],c.id,i)
  }))};
}

// A3 landscape. Coordinates are in PDF points and text remains selectable at every zoom.
export function drawSheet(d:Document,client:string,page:Page){
  const {title,outcome,branches,layout}=page;
  const ns='http://www.w3.org/2000/svg';
  const svg=d.createElementNS(ns,'svg');
  const ink='#163b4b',accent='#087b83',muted='#536a72';
  const attrs=(el:Element,a:Record<string,string|number>)=>Object.entries(a).forEach(([k,v])=>el.setAttribute(k,String(v)));
  const h=Math.max(841.89,841.89+121*(branches.length-5));
  attrs(svg,{viewBox:'0 0 1190.55 '+h,role:'img','aria-label':client+' · '+title,'font-family':'Arial, Liberation Sans, sans-serif','data-purpose-sheet':''});
  const rect=(x:number,y:number,width:number,height:number,fill:string)=>{
    const r=d.createElementNS(ns,'rect');attrs(r,{x,y,width,height,fill});svg.append(r);
  };
  const line=(x:number,y:number,x2:number,y2:number,width=1.7)=>{
    const l=d.createElementNS(ns,'line');attrs(l,{x1:x,y1:y,x2,y2,stroke:accent,'stroke-width':width});svg.append(l);
  };
  const pen=d.createElement('canvas').getContext('2d');
  const measure=(s:string,size:number,bold:boolean)=>{
    if(!pen)return s.length*size*.5;
    pen.font=(bold?'bold ':'')+size+'px Arial, "Liberation Sans", sans-serif';
    return pen.measureText(s).width;
  };
  const text=(x:number,y:number,value:string,size:number,color:string,bold=false,width=1116)=>{
    const t=d.createElementNS(ns,'text');
    const fit=Math.min(size,size*width/Math.max(1,measure(value,size,bold)));
    attrs(t,{x,y,fill:color,'font-size':fit,'font-weight':bold?700:400,'xml:space':'preserve'});
    t.style.whiteSpace='pre';t.textContent=value;svg.append(t);
  };
  const badge=(x:number,y:number,height:number,items:Proof[],label:string)=>{
    if(!items.length)return;
    svg.setAttribute('role','group');
    const g=d.createElementNS(ns,'g');
    attrs(g,{role:'button',tabindex:0,'aria-label':'Evidence for '+label});
    const r=d.createElementNS(ns,'rect');
    attrs(r,{x,y:y-height/2,width:95,height,rx:5,fill:'#086860'});
    const t=d.createElementNS(ns,'text');
    attrs(t,{x:x+47.5,y:y+height*.18,'text-anchor':'middle','font-size':Math.min(14,height*.62),fill:'white','font-weight':700});
    t.textContent='Evidence '+items.length;
    g.append(r,t);g.style.cursor='pointer';svg.append(g);
    g.onclick=()=>showProof(d,items);
    g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showProof(d,items);}};
  };
  const wrap=(value:string,width:number,size:number,breaks?:number[])=>{
    const words=value.trim().split(/\s+/);
    if(breaks && breaks.reduce((n,v)=>n+v,0)===words.length){
      const copy=words.slice();return breaks.map(n=>copy.splice(0,n).join(' '));
    }
    const lines:string[]=[];
    for(const word of words){
      const last=lines.length-1;
      if(last<0 || measure(lines[last]+' '+word,size,true)>width)lines.push(word);
      else lines[last]+=' '+word;
    }
    return lines;
  };
  rect(0,0,1190.55,h,'#f3f8f8');
  text(37.2,42.86,client.toUpperCase(),22.32,accent,true);
  text(37.2,97.48,'Purpose to action: '+title.charAt(0).toLowerCase()+title.slice(1),37.2,ink,true);
  text(37.2,135,layout?.subtitle||'Conditions for success and tangible actions',21.39,muted);
  text(37.2,181.75,'PURPOSE',18.6,accent,true);
  text(303.22,181.75,'WHAT NEEDS TO BE TRUE',18.6,accent,true);
  text(660.38,181.75,'TANGIBLE ACTIONS',18.6,accent,true);
  const offset=(h-841.89)/2;
  rect(37.2,330.19+offset,212.07,274.39,'#0b6670');
  const purpose=wrap(outcome,186,21.39,layout?.breaks?.[0]);
  const dy=Math.min(26.74,(layout?.foot?162:217)/purpose.length);
  purpose.forEach((s,i)=>text(53.95,372.2+offset+i*dy,s,dy*.8,'white',true,188));
  layout?.foot.split('\n').slice(0,2).forEach((s,i)=>text(53.95,565.05+offset+22.08*i,s,17.67,'white',false,190));
  const pitch=(h-237.31)/Math.max(1,branches.length);
  const centre=(i:number)=>197.18+(i+.5)*pitch;
  if(branches.length){
    line(249.27,466.92+offset,275.31,466.92+offset);
    line(275.31,Math.min(centre(0),466.92+offset),275.31,Math.max(centre(branches.length-1),466.92+offset));
  }
  branches.forEach((b,i)=>{
    const y=centre(i);
    const height=Math.min(107,pitch-12);
    line(275.31,y,303.22,y);rect(303.22,y-height/2+.47,318.1,height,'white');rect(303.22,y-height/2+.47,4.65,height,accent);
    line(621.32,y,647.36,y);
    const has=b.proof?.length;
    if(b.proof?.length)badge(518,y,36,b.proof,b.condition);
    const labels=wrap(b.condition,has?190:280,22.32,has?undefined:layout?.breaks?.[i+1]);
    const gap=Math.min(27.9,(b.grade?68:89)/labels.length);
    if(b.grade)text(320,y+42,b.grade,15,'#086860',true,280);
    labels.forEach((s,k)=>text(319.96,y-17.61+k*gap-(27.9-gap),s,gap*.8,ink,true,has?190:288));
    const stride=Math.min(29.764,91/Math.max(1,b.steps.length));
    b.steps.forEach((s,j)=>{
      const numbered=/^\d+(?:\.\d+)+\s/.test(s)?s.replace(/^(\d+(?:\.\d+)+)\s+/,'$1  '):(i+1)+'.'+(j+1)+'  '+s;
      const indent=Math.min(120,Math.max(0,(numbered.split(' ')[0].split('.').length-2)*18));
      const yy=y+(j-(b.steps.length-1)/2)*stride;
      const proof=b.stepProof?.[j]||[];
      const grade=b.stepGrades?.[j];
      const end=proof.length?1048:1154;
      const width=grade?Math.min(132,measure(grade,14,true)+12):0;
      text(660.38+indent,yy+stride*.2,numbered,stride*.625,ink,false,end-661-indent-width);
      if(grade)text(end-width+6,yy+stride*.17,grade,Math.min(14,stride*.54),'#086860',true,width-6);
      badge(1059,yy,Math.max(2,stride-2),proof,s);
    });
  });
  line(37.2,h-45,1153.35,h-45,2);
  text(37.2,h-17.1,'READ LEFT TO RIGHT: purpose → conditions for success → practical actions',13.95,muted);
  text(967.3,h-17.9,layout?.date||'',13.02,muted,false,182);
  return svg;
}

export function Sheet({client,page}:{client:string;page:Page}){
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{ref.current?.replaceChildren(drawSheet(document,client,page));},[client,page]);
  return <div className="mw-sheet" ref={ref}/>;
}
