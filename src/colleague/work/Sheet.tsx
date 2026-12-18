import {gradeFor,gradeLabel} from './grade';
import {showProof,type Proof} from './reviewFiles';
import {branchLabels,branchRows} from './branches';
import {useLayoutEffect,useRef} from 'react';
import type {Plan} from './tracker';

export type Layout={subtitle:string;foot:string;date:string;breaks?:number[][]};
export type Page={goalProof?:Proof[];title:string;outcome:string;branches:{condition:string;steps:string[];grade?:string;stepGrades?:string[];proof?:Proof[];stepProof?:Proof[][]}[];layout?:Layout};
export function pageFor(title:string,p:Plan,privateFiles?:Map<string,Proof>):Page {
  // Only the signed-in workspace supplies this map. Print and client selection
  // construct their own pages and cannot inherit private files.
  const at=(node:string)=>p.evidenceLinks?.[node]?.flatMap(k=>privateFiles?.get(k)||[])||[];
  return {title,outcome:p.outcome||'',layout:p.layout,...(privateFiles?{goalProof:at('purpose')}:{}),branches:(p.conditions||[]).map((c,i)=>({
    ...(privateFiles?{proof:at(c.id),stepProof:branchRows(p.steps||[],c.id).map(({node})=>at(node.id))}:{}),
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
  attrs(svg,{role:'img','aria-label':client+' · '+title,'font-family':'Arial, Liberation Sans, sans-serif','data-purpose-sheet':''});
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
    attrs(r,{x,y:y-height/2,width:95,height,rx:5,fill:items===page.goalProof?'#fff':'#086860'});
    const t=d.createElementNS(ns,'text');
    attrs(t,{x:x+47.5,y:y+height*.18,'text-anchor':'middle','font-size':Math.min(14,height*.62),fill:items===page.goalProof?'#07565a':'white','font-weight':700});
    t.textContent='Evidence '+items.length;
    g.append(r,t);g.style.cursor='pointer';svg.append(g);
    g.onclick=()=>showProof(d,items);
    g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showProof(d,items);}};
  };
  // Lay out whole rows before drawing. A crowded branch takes more space
  // without changing the type of individual conditions, actions or grades.
  const wrap=(value:string,width:number,size:number,breaks?:number[],bold=true)=>{
    const words=value.trim().split(/\s+/);
    const fits=(s:string)=>measure(s,size,bold)<=width;
    if(breaks && breaks.reduce((n,v)=>n+v,0)===words.length){
      const copy=words.slice();
      const lines=breaks.map(n=>copy.splice(0,n).join(' '));
      if(lines.every(fits))return lines;
    }
    const lines:string[]=[];
    let current='';
    for(const word of words){
      if(current && fits(current+' '+word)){current+=' '+word;continue;}
      if(current)lines.push(current);
      current='';
      if(fits(word)){current=word;continue;}
      for(const ch of word){
        if(current && !fits(current+ch)){lines.push(current);current='';}
        current+=ch;
      }
    }
    if(current)lines.push(current);
    return lines;
  };
  const rows=branches.map((b,i)=>{
    const has=b.proof?.length;
    const labels=wrap(b.condition,has?190:280,20,has?undefined:layout?.breaks?.[i+1]);
    const actions=b.steps.map((s,j)=>{
      const numbered=/^\d+(?:\.\d+)+\s/.test(s)?s:(i+1)+'.'+(j+1)+' '+s;
      const indent=Math.min(120,Math.max(0,(numbered.split(' ')[0].split('.').length-2)*18));
      const proof=b.stepProof?.[j]||[];
      const grade=b.stepGrades?.[j];
      const end=proof.length?1048:1154;
      const gradeWidth=grade?measure(grade,14,true)+12:0;
      const x=660.38+indent;
      const lines=wrap(numbered,end-x-gradeWidth-3,17,undefined,false);
      return {x,lines,grade,gradeX:end-gradeWidth+6,proof,s,height:lines.length*21+8};
    });
    const actionHeight=actions.reduce((n,a)=>n+a.height,0);
    const height=Math.max(92,labels.length*24+(b.grade?22:0)+16,actionHeight);
    return {b,labels,actions,actionHeight,height};
  });
  const purpose=wrap(outcome,186,21,layout?.breaks?.[0]);
  const purposeHeight=Math.max(274,purpose.length*26+44+(page.goalProof?.length?50:0)+(layout?.foot?48:0));
  const space=rows.reduce((n,r)=>n+r.height+14,0);
  const body=Math.max(604.58,space,purposeHeight+14);
  const h=body+237.31;
  svg.setAttribute('viewBox','0 0 1190.55 '+h);
  rect(0,0,1190.55,h,'#f3f8f8');
  text(37.2,42.86,client.toUpperCase(),22.32,accent,true);
  text(37.2,97.48,'Purpose to action: '+title.charAt(0).toLowerCase()+title.slice(1),37.2,ink,true);
  text(37.2,135,layout?.subtitle||'Conditions for success and tangible actions',21.39,muted);
  text(37.2,181.75,'PURPOSE',18.6,accent,true);
  text(303.22,181.75,'WHAT NEEDS TO BE TRUE',18.6,accent,true);
  text(660.38,181.75,'TANGIBLE ACTIONS',18.6,accent,true);
  const mid=197.18+body/2;
  const top=mid-purposeHeight/2;
  rect(37.2,top,212.07,purposeHeight,'#0b6670');
  purpose.forEach((s,i)=>text(53.95,top+42+i*26,s,21,'white',true,188));
  if(page.goalProof?.length)badge(54,top+purposeHeight-(layout?.foot?84:32),36,page.goalProof,outcome);
  layout?.foot.split('\n').slice(0,2).forEach((s,i)=>text(53.95,top+purposeHeight-39+i*22,s,17.67,'white',false,190));
  const extra=(body-space)/Math.max(1,rows.length);
  let cursor=197.18;
  const centres=rows.map(r=>{
    const pitch=r.height+14+extra;
    const y=cursor+pitch/2;
    cursor+=pitch;
    return y;
  });
  if(rows.length){
    line(249.27,mid,275.31,mid);
    line(275.31,centres[0],275.31,centres[centres.length-1]);
  }
  rows.forEach(({b,labels,height,actions,actionHeight},i)=>{
    const y=centres[i];
    line(275.31,y,303.22,y);
    rect(303.22,y-height/2,318.1,height,'white');
    rect(303.22,y-height/2,4.65,height,accent);
    line(621.32,y,647.36,y);
    if(b.proof?.length)badge(518,y,36,b.proof,b.condition);
    const first=y-(labels.length-1)*12-(b.grade?11:0)+7;
    labels.forEach((s,k)=>text(319.96,first+k*24,s,20,ink,true));
    if(b.grade)text(320,first+labels.length*24-2,b.grade,15,'#086860',true,280);
    let start=y-actionHeight/2;
    for(const a of actions){
      const centre=start+a.height/2;
      a.lines.forEach((s,k)=>text(a.x,start+21+k*21,s,17,ink));
      if(a.grade)text(a.gradeX,centre+5,a.grade,14,'#086860',true);
      badge(1059,centre,27,a.proof,a.s);
      start+=a.height;
    }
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
