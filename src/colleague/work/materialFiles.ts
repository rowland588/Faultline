import type {Material} from './workAdvice';

export function download(m:Material,blob:Blob,extension:string){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=(m.title.replace(/[^a-z0-9 -]/gi,'').trim()||'Luna')+'.'+extension;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
export function documentFile(m:Material){
  const d=document.implementation.createHTMLDocument(m.title);
  const meta=d.createElement('meta');meta.setAttribute('charset','utf-8');d.head.prepend(meta);
  const add=(tag:string,text:string,parent:HTMLElement=d.body)=>{
    const el=d.createElement(tag);el.textContent=text;parent.appendChild(el);return el;
  };
  add('style','body{max-width:760px;margin:5% auto;padding:0 6%;font:18px/1.55 system-ui;color:#16334a}h1{font-size:2.2em;line-height:1.13}section{break-inside:avoid;border-top:2px solid #18706a;margin:2em 0}small,b{color:#176963}p{white-space:pre-line}@page{margin:18mm}',d.head);
  add('small','OPEX ELEVATE   /   LUNA');add('h1',m.title);
  m.pages.forEach((p,i)=>{
    const el=add('section','');add('h2',(i+1)+'. '+p.heading,el);add('p',p.body,el);
    if(p.question)add('b',p.question,el);if(p.answer)add('p',p.answer,el);
  });
  download(m,new Blob(['<!doctype html>',d.documentElement.outerHTML],{type:'text/html;charset=utf-8'}),'html');
}
export async function slides(m:Material){
  const {default:Pptx}=await import('pptxgenjs');
  const deck=new Pptx();deck.layout='LAYOUT_WIDE';deck.title=m.title;
  m.pages.forEach((p,i)=>{
    const s=deck.addSlide();s.background={color:'102E42'};
    const line=(text:string,y:number,h:number,fontSize:number,color:string,bold=false)=>s.addText(text,{x:.82,w:11.7,y,h,fontSize,bold,color,fit:'shrink',fontFace:'Calibri',margin:0});
    line((i+1)+' / '+m.pages.length+'     •     '+m.title,.5,.5,16,'76DED1',true);
    line(p.heading,1.2,1.25,35,'FFFFFF',true);
    line(p.body,2.65,2.85,23,'E4EFF4');
    line(p.question,5.7,1.1,19,'76DED1',true);
    if(p.answer)s.addNotes(p.answer);
  });
  await deck.writeFile({fileName:(m.title.replace(/[^a-z0-9 -]/gi,'')||'Luna')+'.pptx'});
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
