import {pageVisual,visualText,sheetFields,sheetInstructions} from './pageVisual';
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

const escalation=['Issue','Action','Owner','Check time'];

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

      .sheet.visual{display:flex;flex-direction:column}
      .visual header{background:#132f44;color:white;border-top:0;border-left:7px solid #169787}
      .visual header small{color:#92e1d7;letter-spacing:.075em}
      .visual section{display:block}
      .visual article{border:none;padding:0}
      .visual h2{color:#153b51;font-size:clamp(22px,2.3vw,34px)}
      .visual h2 span{display:none}
      .visual aside{margin-top:15px}
      .visual ol{display:flex;gap:22px;list-style:none;margin:12px 0 18px;padding:0}
      .visual li{position:relative;flex:1;min-width:0;border-top:5px solid #148574;background:#ebf5f4;padding:20px;font:bold 21px/1.25 Arial,sans-serif;color:#12384a}
      .visual li b{display:block;color:#087669;font-size:1.45em;margin-bottom:1em}
      .visual li+li:before{position:absolute;content:'';top:50%;left:-16px;border:6px solid transparent;border-right:0;border-left:9px solid #126d74}
      .visual footer{margin-top:auto}
      .write,.run-fields{display:flex;gap:24px;margin:4px 0 16px}
      .write span,.run-fields span{flex:1;border-bottom:1px solid #668693;color:#34566b;font-size:.86em;padding-bottom:12px}
      .grid-window{overflow:auto}
      .visual table{border-collapse:collapse;table-layout:fixed;width:100%;font:16px/1.2 Arial,sans-serif;margin:0}
      .visual :is(td,th){border:1px solid #90abb4;padding:9px 10px;vertical-align:middle}
      .visual th{background:#16465a;color:white;text-align:left}
      .visual tbody th,.visual tr>:first-child{width:46px;text-align:center}
      .visual tbody th{background:#e6f2f1;color:#105954}
      .visual td{height:44px}
      .board .grid-window{margin-top:3mm}
      .board table tr>:first-child{width:auto;text-align:left}
      .board .matrix{height:480px}
      .board .matrix thead th{height:14mm}
      .board .matrix thead th:first-child{width:20%}
      .board .matrix thead th:not(:first-child){text-align:center}
      .board .escalation{margin-top:4mm}
      .board .escalation th{background:#11695f}
      .board .escalation th:nth-child(-n+2){width:32%}
      .board .escalation td{height:68px}
      @media screen{
        .visual table{min-width:760px}
        .visual li{padding:15px;font-size:clamp(16px,1.6vw,21px)}
      }
      @media screen and (max-width:800px){
        .visual ol{flex-direction:column;gap:8px}
        .visual li{display:flex;align-items:baseline;gap:15px;border:0;border-left:4px solid #148574}
        .visual li b{font-size:1em;margin:0}
        .visual li+li:before{display:none}
        .write,.run-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      }
      @media print{
        main.visual{min-height:266mm;line-height:1.24}
        .visual header{padding:4mm 6mm;background:#eef7f8;color:#132f44}
        .visual header small{color:#105954}
        .visual thead th{background:#d9ecee;color:#12384a}
        .visual h1{font-size:23pt;margin:2mm 0 0}.visual h2{font-size:18pt;margin:0 0 2mm}
        .visual p{white-space:normal;margin:0 0 3mm}
        .visual section{margin:5mm 0}
        .visual:not(.path) p{font-size:13pt;line-height:1.35}
        .write,.run-fields{margin:0 0 4mm;gap:6mm}
        .write span,.run-fields span{font-size:11pt;font-weight:bold;padding-bottom:6mm}
        .visual small,.visual footer{font-size:11pt}
        .visual aside{margin-top:4mm}
        .visual .grid-window{overflow:visible}
        .visual table{min-width:0;font-size:12pt}
        .visual td{height:13mm}
        .visual:has(.run-fields) td{height:12mm}
        .visual :is(td,th){padding:2mm}
        .board .matrix{height:135mm;font-size:14pt}
        .board .matrix td{height:auto}
        .board .escalation th{background:#ccebe5;color:#084f47}
        .board .escalation td{height:17mm}
        .board.dense .matrix{height:108mm;font-size:11pt}
        .board.dense :is(td,th){padding:1.4mm}
        .board.dense h1{font-size:20pt}
        .board.dense h2{font-size:15pt}
        .board.dense article,.board.dense article p{font-size:11pt;white-space:normal}
        .visual ol{gap:7mm;margin:12mm 0}
        .visual li{padding:6mm;min-height:64mm;font-size:18pt}
        .visual.focus section{flex:1;margin:14mm 7mm;display:flex;align-items:center}
        .visual.focus article{width:100%;gap:9mm}
        .visual.focus h2{font-size:31pt}
        .visual.focus p{font-size:22pt;line-height:1.42;white-space:normal}
        .visual.focus aside{font-size:21pt;padding:7mm 8mm}
        .visual.path h2{font-size:25pt;margin:3mm 0}
        .visual.path p{font-size:17pt}
        .visual.path aside{font-size:17pt;padding:4mm 6mm}
        .visual.path li+li:before{left:-5mm}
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
      const special=pages[0];
      // A single instruction between two recording forms stands alone on
      // paper. Give it room to read from the board without enlarging dense notes.
      if(pages.length===1&&!special.steps&&!special.columns&&!special.board&&!special.answer&&
        special.body.length<=350&&!special.body.includes('\n')&&(special.question?.length||0)<=120){
        sheet.className='sheet visual focus';
      }
      if(special.board){
        const dense=!!special.answer||special.body.length+special.question.length>275||
          [...special.board.lines,...special.board.kpis].some(text=>text.length>22);
        sheet.className='sheet visual board'+(dense?' dense':'');
        if(top.firstChild)top.firstChild.textContent='LUNA   /   WHITEBOARD';
      }else if(special.steps||special.columns){
        sheet.className='sheet visual'+(special.steps?' path':'');
        if(top.firstChild)top.firstChild.textContent='LUNA   /   '+(special.steps?'PLAN OF WORK':'OBSERVATION SHEET');
      }
      pages.forEach((p,j)=>{
        const block=add(grid,'article'), h=add(block,'h2');
        add(h,'span',String(from+j+1).padStart(2,'0'));
        h.append(p.heading);
        const instructions=p.columns?sheetInstructions(p.body):undefined;
        add(block,'p',instructions?.body??p.body);
        if(p.board){
          const {lines,kpis}=p.board;
          const wrapper=add(block,'div');wrapper.className='grid-window';
          wrapper.tabIndex=0;
          wrapper.setAttribute('role','region');
          wrapper.setAttribute('aria-label','Whiteboard');
          const tableWithHead=(kind:string,name:string,labels:string[])=>{
            const table=add(wrapper,'table');table.className=kind;
            table.setAttribute('aria-label',name);
            const tr=add(add(table,'thead'),'tr');
            for(const text of labels)add(tr,'th',text).setAttribute('scope','col');
            return add(table,'tbody');
          };
          const rows=tableWithHead('matrix','KPIs by line',['Line',...kpis]);
          for(const text of lines){
            const row=add(rows,'tr');
            add(row,'th',text).setAttribute('scope','row');
            for(const _ of kpis)add(row,'td');
          }
          const actions=add(tableWithHead('escalation','Escalation',escalation),'tr');
          for(const _ of escalation)add(actions,'td');
        }
        if(p.steps){
          const list=add(block,'ol');
          p.steps.forEach((step,n)=>{
            const card=add(list,'li');
            add(card,'b',String(n+1).padStart(2,'0'));
            card.append(step);
          });
        }
        if(p.columns){
          const context=add(block,'div');context.className='write';
          for(const name of sheetFields)add(context,'span',name);
          if(instructions?.extra.length){
            const extra=add(block,'div');extra.className='run-fields';
            for(const name of instructions.extra)add(extra,'span',name);
          }
          const wrapper=add(block,'div');wrapper.className='grid-window';
          wrapper.tabIndex=0;
          wrapper.setAttribute('role','region');
          wrapper.setAttribute('aria-label','Recording sheet');
          const table=add(wrapper,'table');
          const tr=add(add(table,'thead'),'tr');
          for(const name of ['No.',...p.columns])add(tr,'th',name).setAttribute('scope','col');
          const rows=add(table,'tbody');
          for(let row=1;row<=10;row++){
            const r=add(rows,'tr');
            add(r,'th',String(row)).setAttribute('scope','row');
            for(const _ of p.columns)add(r,'td');
          }
        }
        if(p.question){
          const call=add(block,'aside');
          add(call,'b',p.steps?'DECISION CHECK':'CHECK');call.append(p.question);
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
    if(p.board){
      const {lines,kpis}=p.board;
      line(p.heading,.66,.99,12,.39,20,'163747',true);
      line([p.body,p.question].filter(Boolean).join('  '),.66,1.4,12,.86,12,'223E4B');
      // Keep the grid and follow-up strip as native PowerPoint tables.
      const header=(text:string,color:string)=>({text,options:{bold:true,color:'FFFFFF',fill:{color}}});
      const head=['Line',...kpis].map(text=>header(text,'16465A'));
      const rows=lines.map(text=>[
        {text,options:{bold:true,color:'105954',fill:{color:'E6F2F1'}}},
        ...kpis.map(()=>({text:''}))
      ]);
      const table={x:.66,w:12,autoPage:false,fontFace:'Arial',margin:.035,
        valign:'middle' as const,border:{color:'90ABB4',pt:.8}};
      const longest=Math.max(...[...lines,...kpis].map(text=>text.length));
      s.addTable([head,...rows],{...table,objectName:'KPIs by line',y:2.33,h:3.48,
        colW:[2.4,...kpis.map(()=>9.6/kpis.length)],rowH:[.55,...lines.map(()=>2.93/lines.length)],
        fontSize:longest>24?9:longest>14?11:14});
      s.addTable([escalation.map(text=>header(text,'11695F')),escalation.map(()=>({text:''}))],
        {...table,objectName:'Escalation',y:5.96,h:.76,rowH:[.29,.47],colW:[3.84,3.84,2.16,2.16],fontSize:12});
    }else if(p.columns||p.steps){
      line(p.heading,.66,.98,12,.68,24,'163747',true);
      line(p.body,.66,1.7,12,1,15,'223E4B');
    }else{
      line(p.heading,.66,1.1,12,1.16,32,'163747',true);
      line(p.body,.66,2.4,12,2.54,21,'223E4B');
    }
    if(p.columns){
      const head=p.columns.map(text=>({text,options:{bold:true,color:'FFFFFF',fill:{color:'16465A'}}}));
      const rows=Array.from({length:4},()=>head.map(()=>({text:''})));
      s.addTable([head,...rows],{x:.66,y:2.84,w:12,h:2.12,rowH:[.64,.37,.37,.37,.37],autoPage:false,
        fontFace:'Arial',fontSize:11,margin:.055,valign:'middle',border:{color:'90ABB4',pt:.7}});
    }
    if(p.steps){
      const width=12/p.steps.length;
      p.steps.forEach((text,n)=>{
        const left=.66+n*width;
        bar(left,2.91,width-.14,2,'EAF5F4');
        bar(left,2.91,width-.14,.055,'148574');
        line(String(n+1).padStart(2,'0'),left+.15,3.08,width-.44,.43,19,'087669',true);
        line(text,left+.15,3.56,width-.44,1.18,16,'163747',true);
      });
    }
    if(p.question&&!p.board){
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
    const frames=m.pages.flatMap(p=>{
      const visual=visualText(p);
      return [p,...(visual?[{heading:pageVisual(p).steps?'Plan of work':'What to record',body:visual,question:''}]:[]),...(p.question&&p.answer?[{heading:p.question,body:p.answer,question:''}]:[])];
    });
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
