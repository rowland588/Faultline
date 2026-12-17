import {useState} from 'react';
import {drawSheet,type Page} from './Sheet';
import {bar,monthGrid,overlaps,type Item} from './schedule';
import type {Plan} from './tracker';
import type {approved} from './review';

type Paper={name:string;landscape?:boolean;large?:boolean;draw:(d:Document)=>void};
function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text=''){
  const el=parent.ownerDocument.createElement(tag);el.textContent=text;parent.append(el);return el;
}

// Print from a fresh document with no chat, editor, form controls or hidden records.
export function PrintWork({label,paper,previewOnly}:{label:string;paper:()=>Paper;previewOnly?:boolean}){
  const [error,set]=useState('');
  function open(){
    set('');
    const view=window.open('','_blank');
    if(!view){set('Allow pop-ups to open the print preview.');return;}
    view.opener=null;
    try{
      const {name,landscape,large,draw}=paper();
      const d=view.document;
      d.title=name;d.documentElement.lang='en-GB';
      const meta=add(d.head,'meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';
      add(d.head,'style',`
        @page{size:${large?'A3':'A4'} ${landscape?'landscape':'portrait'};margin:${large?'5mm':'12mm'}}
        *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
        body{margin:0;color:#132e45;font:11pt/1.4 system-ui;overflow-wrap:anywhere}
        nav{position:sticky;top:0;background:#102d46;color:white;padding:12px;z-index:2}
        button{font:inherit;border:0;padding:12px 18px;border-radius:8px;margin-right:10px;cursor:pointer}
        h1,h2,h3{margin:4mm 0 2mm;line-height:1.15;break-after:avoid}
        h1{font-size:21pt}h2{font-size:15pt}h3,small{color:#07685f}p{margin:2mm 0;white-space:pre-line}
        article{border-top:2pt solid #0d746f;padding-bottom:5mm;break-inside:avoid}
        svg{display:block;width:100%;height:auto;break-inside:avoid}
        table{width:100%;border-collapse:collapse;table-layout:fixed;font:9.5pt/1.3 system-ui;margin:4mm 0}
        tr{break-inside:avoid}th,td{padding:2mm;text-align:left;border:1px solid #b0c4ce;vertical-align:top}
        th{background:#173e52;color:white}td small{display:block}td div{background:#e1edf2;position:relative;margin:1mm 0}
        td i{display:block;position:relative;background:#08746e;height:4mm;border-radius:2mm}
        .calendar td{height:18mm}.calendar p{margin:1mm 0;color:#175868}
        .timeline th:last-child{width:52%}th span{display:inline-block;font-size:7pt;text-align:center}
        @media screen{main{padding:3vw}table{min-width:760px}}
        @media print{nav{display:none}svg{height:285mm;break-before:page;break-after:page}svg:first-child{break-before:auto}svg:last-child{break-after:auto}}
      `);
      const nav=add(d.body,'nav');
      add(nav,'button','Print or save PDF').onclick=()=>view.print();
      add(nav,'button','Close').onclick=()=>view.close();
      draw(d);
      view.focus();if(!previewOnly)view.print();
    }catch{view.close();set('Could not prepare the print preview. Reopen the item and try again.');}
  }
  return <><button type="button" onClick={open}>{label}</button>{error&&<span role="alert">{error}</span>}</>;
}

export function treePaper(client:string,page:Page):Paper{
  return {name:client+' — '+page.title,large:true,landscape:true,draw:d=>{
    add(d.body,'main').append(drawSheet(d,client,page));
  }};
}

export function workPaper(client:string,title:string,rows:{title:string;plan:Plan}[]):Paper{
  return {name:client+' — '+title,draw:d=>{
    const main=add(d.body,'main');add(main,'small',client+' · PRIVATE · '+new Date().toLocaleDateString('en-GB'));
    add(main,'h1',title);
    for(const {title,plan:p} of rows){
      const card=add(main,'article');add(card,'h2',title);add(card,'small',p.status);
      for(const [label,value] of [['Finding',p.finding],['Next step',p.next],['Review',p.review]]){
        if(value){add(card,'h3',label);add(card,'p',value);}
      }
      if(p.actions.length)add(card,'h3','Actions');
      for(const a of p.actions)add(card,'p',[a.done?'Done':'Open',a.what,a.who,a.start&&'Start '+a.start,a.due&&'Due '+a.due].filter(Boolean).join(' · '));
    }
  }};
}

export function selectionPaper(client:string,items:ReturnType<typeof approved>):Paper{
  const large=items.some(i=>i.outcome);
  return {name:client+' — Client review',large,landscape:large,draw:d=>{
    const main=add(d.body,'main');
    if(!large)add(main,'h1',client);
    for(const item of items){
      if(item.outcome)main.append(drawSheet(d,client,item));
      const details=[item.situation,item.supports,item.next,...item.actions,...(item.branchWork?.length?['Work by branch',...item.branchWork]:[]),...(item.dependencies?.length?['Dependencies',...item.dependencies]:[])].filter(Boolean);
      if(!item.outcome||details.length){
        const card=add(main,'article');add(card,'h2',item.title);add(card,'small',item.status);
        for(const line of details)add(card,'p',line);
      }
    }
  }};
}

export function schedulePaper(client:string,view:string,day:string,items:Item[],filters:string):Paper{
  const {days,offset,first,last}=monthGrid(day);
  const dated=items.filter(i=>overlaps(i,first,last));
  const month=view==='Calendar'?dated:dated.filter(i=>i.action);
  const title=view+' · '+new Date(day+'T12:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
  return {name:client+' — '+title,landscape:true,draw:d=>{
    const main=add(d.body,'main');add(main,'small',client+' · PRIVATE · '+filters);add(main,'h1',title);
    const calendar=view==='Calendar';
    if(calendar){
      const table=add(main,'table');table.className='calendar';
      const head=add(add(table,'thead'),'tr');
      for(const dow of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])add(head,'th',dow);
      const body=add(table,'tbody');
      for(let i=-offset;i<days.length;i+=7){
        const week=add(body,'tr');
        for(let j=i;j<i+7;j++){
          const date=days[j];const cell=add(week,'td');if(!date)continue;
          add(cell,'b',String(j+1));
          const ids=month.flatMap((m,n)=>overlaps(m,date)?[n+1]:[]);
          if(ids.length)add(cell,'p',ids.map(n=>'#'+n).join(' '));
        }
      }
    }
    const table=add(main,'table');const head=add(add(table,'thead'),'tr');
    add(head,'th',calendar?'Calendar item and workstream':'Action and workstream');add(head,'th','Owner and dates');
    if(!calendar){
      table.className='timeline';const scale=add(head,'th');
      for(let i=1;i<=days.length;i++)add(scale,'span',String(i)).style.width=100/days.length+'%';
    }
    const body=add(table,'tbody');
    for(const [n,item] of month.entries()){
      const tr=add(body,'tr'),task=add(tr,'td');
      add(task,'b','#'+(n+1)+' '+item.title);add(task,'small',item.row.title);
      const due=add(tr,'td',[item.action?.who,item.done?'Done':'Open'].filter(Boolean).join(' · '));
      add(due,'small',item.from===item.to?item.from:item.from+' – '+item.to);
      if(!calendar)Object.assign(add(add(add(tr,'td'),'div'),'i').style,bar(item,days));
    }
    if(!month.length)add(main,'p',calendar?'No matching dates this month.':'No matching actions this month.');
    if(!calendar&&dated.length>month.length){
      add(main,'h3','Review dates');
      for(const item of dated.filter(i=>!i.action))add(main,'p',item.row.title+' · '+item.to);
    }
    const unscheduled=items.filter(i=>!i.from);
    if(unscheduled.length)add(main,'h3','Unscheduled');
    for(const i of unscheduled)add(main,'p',[i.row.title,i.title,i.action?.who,i.done?'Done':'Open'].filter(Boolean).join(' · '));
  }};
}
