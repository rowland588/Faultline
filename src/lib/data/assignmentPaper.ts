import type {jsPDF} from 'jspdf';
import type {ConvReport} from './outputs';
import {readAssignment,type AssignmentGroup} from './assignmentPlan';
import {san} from '../reportKit';
import {font,wrap} from '../report/blocks';

// Preflight the entire pack before painting. A page that can't hold its
// evidence uses the normal flowing report instead of reducing the type.
export function assignmentPaper(doc:jsPDF,report:ConvReport,printed:string){
  if(report.look||report.cover||report.delivery||report.form!=='report'||report.sections.some(s=>
    s.kind!=='text'||s.chartId||s.resultId||s.evidence?.length||s.photos?.length||s.picture||s.drawing||
    s.unbacked?.length||s.calcs?.length||s.stage||s.severity||s.actions?.length||s.studyId||s.panels?.length||s.band||s.meaning||s.open))return;
  const plan=readAssignment(report.sections);
  if(!plan)return;
  const {kind,purpose}=plan;
  const navy='#163248',teal='#006B62',mint='#76E5D2',line='#B5CED3',fog='#EDF4F5',white='#FFFFFF';
  const L=36,W=1118,R=L+W;
  const pages:Array<()=>void>=[];
  const put=(text:string|string[],x:number,y:number,size=16,bold=false,colour=navy,right=false)=>{
    font(doc,size,bold?'bold':'normal',colour);
    doc.text(typeof text==='string'?san(text):text,x,y,{align:right?'right':'left',lineHeightFactor:1.2});
  };
  const rect=(x:number,y:number,w:number,h:number,c:string)=>{doc.setFillColor(c);doc.rect(x,y,w,h,'F');};
  const rule=(x:number,y:number,x2:number,y2:number)=>{doc.setDrawColor(line);doc.setLineWidth(1);doc.line(x,y,x2,y2);};
  const fits=(s:string,width:number,size:number,bold=false)=>wrap(doc,s,width,size,bold?'bold':'normal').length===1;
  const title=report.title;
  const source=[report.sourceNote,'Draft · '+printed].filter(Boolean).join('    /    ');
  if(!fits(title,W,30,true)||!fits(source,W-90,13))return;
  const header=(label:string)=>{
    rect(0,0,1191,106,navy);rect(0,0,11,106,'#36BAAB');
    put(label.toUpperCase(),L,31,14,true,mint);
    put('EDITION '+report.version,R,31,14,true,mint,true);
    put(title,L,79,30,true,white);
    rect(L,787,W,2,teal);
    put(source,L,816,13,false,teal);
    put(String(doc.getNumberOfPages()).padStart(2,'0'),R,816,14,true,navy,true);
  };
  const field=(label:string,x:number,y:number,width:number)=>{
    put(label,x,y,15,true);
    rule(x+doc.getTextWidth(label)+10,y+3,x+width,y+3);
  };
  const grid=(headings:string[],y:number,end:number,n:number)=>{
    const width=W/headings.length;
    rect(L,y,W,37,teal);
    const h=(end-y-37)/n;
    for(let row=0;row<n;row++){
      const top=y+37+row*h;
      if(row%2===0)rect(L,top,W,h,fog);
      rule(L,top+h,R,top+h);
    }
    headings.forEach((name,i)=>{
      put(name,L+i*width+10,y+25,16,true,white);
      rule(L+i*width,y+37,L+i*width,end);
    });
    rule(R,y+37,R,end);
  };
  function prepare({tasks,review,record}:AssignmentGroup,index:number){
    const scope=kind+'   /   '+(index+1);
    const intro=wrap(doc,purpose,W,18,'bold');
    const endText=wrap(doc,review.words,W-32,16);
    if(intro.length>3||endText.length>3||!fits(review.name,W-32,18,true))return false;
    const start=132+intro.length*23;
    const end=758-(56+endText.length*20);
    let rows=0,needed=0;
    const tables=tasks.map(task=>{
      const widths=task.headings.length===2?[295,W-295]:task.headings.length===3?[295,420,W-715]:[250,285,300,W-835];
      const cells=task.rows.map(row=>{
        const lines=row.map((v,i)=>wrap(doc,v,widths[i]-28,16,i===0?'bold':'normal'));
        const h=22+Math.max(...lines.map(l=>l.length))*20;
        needed+=h;rows++;
        return {lines,h};
      });
      needed+=82;
      return {task,widths,cells};
    });
    if(needed>end-start||!rows||tables.some(({task,widths})=>!fits(task.name,W-28,17,true)||
      task.headings.some((h,i)=>!fits(h,widths[i]-28,15,true))))return false;
    const extra=(end-start-needed)/rows;
    pages.push(()=>{
      header(scope);
      put(intro,L,140,18,true);
      let y=start;
      for(const {task,widths,cells} of tables){
        rect(L,y,W,36,teal);put(task.name,L+12,y+24,17,true,white);y+=36;
        rect(L,y,W,31,'#D6E8E7');
        let x=L;
        task.headings.forEach((h,i)=>{put(h,x+12,y+21,15,true);x+=widths[i];});y+=31;
        cells.forEach(({lines,h},k)=>{
          rect(L,y,W,h+extra,k%2?'#F8FAFB':fog);
          let x=L;
          lines.forEach((cell,i)=>{
            put(cell,x+12,y+(h+extra-cell.length*20)/2+15,16,i===0,i===0?teal:navy);
            x+=widths[i];
          });
          y+=h+extra;
        });
        y+=15;
      }
      rect(L,end,W,766-end,navy);
      put(review.name,L+16,end+28,18,true,white);
      put(endText,L+16,end+55,16,false,mint);
    });
    if(record){
      const area=tasks.map(t=>t.name).join(' / ');
      if(record.rows.length>12||!fits(area,W,21,true)||!fits(record.name,W,17)||record.headings.some(h=>!fits(h,W/record.headings.length-20,16,true)))return false;
      pages.push(()=>{
        header('Observation record   /   '+(index+1));
        put(area,L,144,21,true);put(record.name,L,177,17);
        grid(record.headings,198,721,record.rows.length);
        put('Record each observation once. Mark missing evidence as unknown. Keep different units separate.',L,755,15,true,teal);
      });
      pages.push(()=>{
        header('3C review   /   '+(index+1));
        put(area,L,144,21,true);
        field('Week ending',L,188,465);field('Review with',565,188,R-565);
        put('Describe the gap and its scale.',L,231,15,true);
        put('Cite the evidence or mark unconfirmed.',L+W/3,231,15,true);
        put('State the change and how to test it.',L+W*2/3,231,15,true);
        grid(['Concern','Cause','Countermeasure'],249,698,6);
        field('First priority',L,749,500);field('Owner',565,749,312);field('Due',920,749,R-920);
      });
    }
    return true;
  }
  if(!plan.groups.every(prepare))return;
  pages.forEach((draw,i)=>{if(i)doc.addPage('a3','landscape');draw();});
  return doc.output('blob') as Blob;
}
