import type {Material} from './workAdvice';
import {sheets,type Publication} from './publication';

export function download(m:Pick<Material,'title'>,blob:Blob,extension:string){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=(m.title.replace(/[^a-z0-9 -]/gi,'').trim()||'Luna')+'.'+extension;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

function filename(m:Publication) {
  return (m.title.replace(/[^a-z0-9 -]/gi,'').trim()||'Luna')+' - '+(m.audience==='client'?'Client':'Private')+' - '+m.reference.split(' · ').pop();
}
const label=(m:Publication)=>m.audience==='client'?'Client copy':'Private copy';

export function publicationPaper(m:Publication) {
  return {name:m.title,landscape:true,large:true,draw:(d:Document)=>{
    const add=(parent:HTMLElement,tag:string,text='')=>{
      const el=d.createElement(tag);el.textContent=text;parent.append(el);return el;
    };
    add(d.head,'style',`
      @page{size:A3 landscape;margin:12mm}
      *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
      body{margin:0;background:#f2f6f7;color:#172e3a;font:17px/1.46 Arial,sans-serif}
      nav{background:#e2f2f3;color:#153445;border-bottom:1px solid #b5d6db}
      main.sheet{max-width:1350px;margin:22px auto;background:white;padding:3.3%;overflow-wrap:anywhere}
      .sheet header{border-top:5px solid #09687a;background:#eef7f8;padding:18px 24px}
      .sheet small,.sheet footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font:600 13px/1.4 Arial,sans-serif;color:#11576a}
      .sheet h1{font-size:clamp(25px,3.2vw,46px);letter-spacing:-.025em;margin:10px 0 0;line-height:1.1}
      .sheet section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 32px;margin:26px 0}
      .sheet article{break-inside:avoid;border-top:2px solid #98b9c1;padding:16px 0 0;display:flex;flex-direction:column}
      .sheet article:only-child,.sheet article:first-child:nth-last-child(3){grid-column:1/-1}
      .sheet h2{display:flex;gap:14px;align-items:baseline;font-size:23px;line-height:1.19;margin:0 0 10px}
      .sheet h2 span{color:#087083;font-size:.8em;font-variant-numeric:tabular-nums}
      .sheet p{white-space:pre-line;margin:0 0 18px}
      .sheet aside{background:#e9f6f4;padding:12px 16px;margin-top:auto;border-left:4px solid #127a76;color:#114d50;font-weight:600}
      .sheet aside b,.sheet strong{display:block;letter-spacing:.11em;font-size:.72em;margin-bottom:3px}
      .sheet details{margin-top:10px}.sheet summary{color:#11576a;font-weight:bold}
      .sheet footer{border-top:1px solid #9cbac0;padding-top:12px;color:#415c68}
      @media screen and (max-width:720px){.sheet section{display:block}.sheet article{margin:18px 0}.sheet header{padding:14px}main.sheet{margin:0 auto;padding:18px}}
      @media screen and (min-width:1000px){
        .rows section{grid-template-columns:1fr}
        .rows article{display:grid;grid-template-columns:26% 1fr 30%;gap:24px;align-items:center;padding-top:22px}
        .rows h2,.rows p,.rows aside{margin:0}.rows h2 span{display:block;margin-bottom:6px}
        .rows h2{display:block}.rows p:last-child{grid-column:2/-1}
      }
      @media print{
        nav{display:none}body{background:white;font:13pt/1.35 Arial,sans-serif}
        main.sheet{max-width:none;margin:0;padding:0;break-before:page}
        main.sheet:first-of-type{break-before:auto}
        .sheet h1{font-size:26pt}.sheet h2{font-size:17pt}
        .sheet section{gap:5mm 9mm;margin:6mm 0}
        .sheet article{padding-top:3mm}.sheet aside{padding:2mm 3mm}
        .sheet p{margin-bottom:3mm}.sheet header{padding:4mm 5mm}
        main.concise{display:flex;flex-direction:column;min-height:267mm;font:19pt/1.35 Arial,sans-serif}
        .concise header{padding:7mm 8mm}.concise h1{font-size:34pt}
        .concise section{flex:1;gap:8mm 12mm;margin:9mm 0}
        .concise article{padding-top:6mm}.concise h2{font-size:24pt;margin-bottom:5mm}
        .concise small,.concise footer{font-size:12pt}
        .concise aside{padding:4mm 5mm;font-size:17pt}
        .concise aside b{font-size:11pt}.concise p{margin-bottom:5mm}
        .rows section{grid-template-columns:1fr;gap:3mm;margin:6mm 0}
        .rows article{display:grid;grid-template-columns:26% 1fr 30%;gap:7mm;align-items:center;padding:3mm 0}
        .rows h2{display:block;font-size:21pt;margin:0}.rows h2 span{display:block;font-size:15pt;margin-bottom:3mm}
        .rows p{margin:0}.rows p:last-child{grid-column:2/-1}
        .rows aside{margin:0;align-self:stretch;display:flex;flex-direction:column;justify-content:center}
      }
    `);
    const groups=sheets(m);
    groups.forEach(({from,pages},i)=>{
      const short = m.title.length<=60 && pages.every(p=>p.heading.length<=52 && p.body.length<=165 &&
        p.body.split('\n').length<=3 && p.question.length<=90 && !p.answer);
      const sheet=add(d.body,'main');sheet.className=short?'sheet concise'+(pages.length>=3?' rows':''):'sheet';
      const header=add(sheet,'header');
      const top=add(header,'small','OPEX ELEVATE   /   LUNA');
      add(top,'span',label(m)+'   ·   '+(i+1)+' / '+groups.length);
      add(header,'h1',m.title);
      const grid=add(sheet,'section');
      pages.forEach((p,j)=>{
        const block=add(grid,'article'), h=add(block,'h2');
        add(h,'span',String(from+j+1).padStart(2,'0'));
        h.append(p.heading);
        add(block,'p',p.body);
        if(p.question){
          const call=add(block,'aside');
          add(call,'b','CHECK');call.append(p.question);
        }
        if(p.answer && m.audience==='private'){
          const detail=add(block,'details');detail.setAttribute('open','');
          add(detail,'summary','Trainer answer');add(detail,'p',p.answer);
        }
      });
      const bottom=add(sheet,'footer',m.reference);
      add(bottom,'span','LUNA   /   '+label(m));
    });
  }};
}
export function documentFile(m:Publication){
  const d=document.implementation.createHTMLDocument(m.title);
  d.documentElement.lang='en-GB';
  const meta=d.createElement('meta');meta.setAttribute('charset','utf-8');d.head.prepend(meta);
  const viewport=d.createElement('meta');viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';d.head.append(viewport);
  publicationPaper(m).draw(d);
  download({title:filename(m)},new Blob(['<!doctype html>',d.documentElement.outerHTML],{type:'text/html;charset=utf-8'}),'html');
}

export async function slides(m:Publication){
  const {default:Pptx}=await import('pptxgenjs');
  const deck=new Pptx();deck.layout='LAYOUT_WIDE';deck.title=m.title;
  deck.author='Luna';deck.company='Opex Elevate';
  m.pages.forEach((p,i)=>{
    const s=deck.addSlide();s.background={color:'FFFFFF'};
    const bar=(x:number,y:number,w:number,h:number,color:string)=>s.addShape(deck.ShapeType.rect,{x,y,w,h,fill:{color},line:{transparency:100}});
    const line=(text:string,x:number,y:number,w:number,h:number,fontSize:number,color:string,bold=false)=>
      s.addText(text,{x,w,y,h,fontSize,bold,color,fit:'shrink',fontFace:'Arial',margin:0,valign:'middle'});
    bar(0,0,13.33,.92,'EAF5F6');bar(0,0,13.33,.065,'0C7489');
    line(m.title,.66,.18,10.4,.59,16,'135869',true);
    line((i+1)+' / '+m.pages.length,11.75,.18,1,.59,15,'135869',true);
    line(p.heading,.66,1.1,12,1.16,32,'163747',true);
    line(p.body,.66,2.4,12,2.54,21,'223E4B');
    if(p.question){
      bar(.66,5.16,12,1.29,'E8F6F3');bar(.66,5.16,.06,1.29,'167770');
      line('CHECK',.93,5.27,11.5,.23,11,'185E59',true);
      line(p.question,.93,5.55,11.5,.77,17,'144E4D',true);
    }
    line('LUNA   /   '+label(m)+'     ·     '+m.reference,.66,6.8,12,.38,12,'415C68');
    if(m.audience==='private'&&p.answer)s.addNotes(p.answer);
  });
  await deck.writeFile({fileName:filename(m)+'.pptx'});
}
export async function film(m:Material,signal:AbortSignal,progress:(s:string)=>void){
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
  const ctx=canvas.getContext('2d');
  if(!ctx||!canvas.captureStream||!window.MediaRecorder||!MediaRecorder.isTypeSupported('video/webm'))throw Error('Use a browser with WebM recording, or choose Present.');
  const stream=canvas.captureStream(15);
  try{
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm'});
    const parts:Blob[]=[];
    const result=new Promise<Blob>((resolve,reject)=>{
      recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
      recorder.onstop=()=>resolve(new Blob(parts,{type:'video/webm'}));
      recorder.onerror=()=>reject(Error('Recording failed.'));
    });
    const frames=m.pages.flatMap(p=>[p,...(p.question&&p.answer?[{heading:p.question,body:p.answer,question:''}]:[])]);
    function block(text:string,y:number,height:number,size:number,colour:string,bold=false){
      if(!ctx)return;
      let lines:string[]=[];
      do{
        ctx.font=(bold?'bold ':'')+size+'px Arial';
        lines=[''];
        for(const word of text.split(/\s+/)){
          const i=lines.length-1;
          if(lines[i]&&ctx.measureText(lines[i]+' '+word).width>1110)lines.push(word);
          else lines[i]=(lines[i]+' '+word).trim();
        }
        if(lines.length*size*1.22<=height)break;
        size-=2;
      }while(size>=14);
      ctx.fillStyle=colour;ctx.textBaseline='top';
      lines.forEach((line,i)=>ctx.fillText(line,82,y+i*size*1.22,1110));
    }
    let timer=0;
    const stop=()=>{window.clearTimeout(timer);if(recorder.state!=='inactive')recorder.stop();};
    let i=0,start=performance.now();
    const draw=()=>{
      const p=frames[i];
      const elapsed=performance.now()-start;
      const fraction=Math.min(1,elapsed/Math.max(5500,(p.body+p.heading+p.question).length*57));
      ctx.fillStyle='#102e42';ctx.fillRect(0,0,1280,720);
      block((i+1)+' / '+frames.length+'     '+m.title,54,62,24,'#76ded1',true);
      block(p.heading,135,130,51,'white',true);block(p.body,286,245,32,'#e4eff4');
      block(p.question,558,105,26,'#76ded1',true);
      ctx.fillStyle='#76ded1';ctx.fillRect(0,706,1280*(i+fraction)/frames.length,14);
      if(fraction>=1){i++;start=performance.now();if(i===frames.length){stop();return;}}
      if(recorder.state==='recording')timer=window.setTimeout(draw,100);
    };
    recorder.start();signal.addEventListener('abort',stop,{once:true});
    progress('Recording silent slides. Keep this tab open.');
    draw();
    const blob=await result;
    if(!signal.aborted){if(!blob.size)throw Error('No frames recorded.');download(m,blob,'webm');}
  }finally{stream.getTracks().forEach(t=>t.stop());}
}
