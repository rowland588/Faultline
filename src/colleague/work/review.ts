import {reviewBranchWork,reviewDependencies} from './dependencies';
import {gradeFor,gradeLabel} from './grade';
import {approvedFiles,type Proof} from './reviewFiles';
import {branchRows} from './branches';
import {branchLabels} from './branches';
import {drawSheet} from './Sheet';
import {Ear,joinWords,recognitionOf,troubleSaid} from '../../tools/talk/hearing';
import {WorkRevisionConflict,type Stream} from './tracker';

// Only the chosen step text crosses into the meeting, never its id or private context.
export function supportText(rows:Stream[],row:Stream){
  if(!row.plan.supports)return '';
  const matches=rows.filter(r=>r.customer===row.customer&&r.owner_id===row.owner_id&&!r.plan.collection&&!r.plan.deletedOn&&!r.plan.removedTree)
    // Older workstreams can point at a step without a saved condition list.
    .flatMap(r=>[
      ...(r.plan.steps||[]).map(a=>({id:a.id,text:a.what})),
      ...(r.plan.conditions||[])
    ].filter(a=>r.id+'/'+a.id===row.plan.supports));
  return matches.length===1?matches[0].text:'';
}

export function approved(rows:Stream[],picked:Set<string>,links=new Map<string,Proof>()){
  return rows.filter(s=>picked.has(s.id)).map(s=>{
    const p=s.plan;
    const outcome=picked.has(s.id+'-tree')?p.outcome||'':'';
    const conditions=outcome?(p.conditions||[]).filter(c=>picked.has(s.id+'-branch-'+c.id)):[];
    const grade=(id:string)=>picked.has(s.id+'-grade-'+id)?gradeLabel(gradeFor(p,id)):'';
    const branchWork=reviewBranchWork(s,rows,picked).filter(w=>picked.has(w.key)).map(w=>w.label);
    const dependencies=reviewDependencies(s,rows,picked).filter(d=>picked.has(d.key)).map(d=>d.label);
    const shown=p.actions.filter(a=>picked.has(s.id+'-'+a.id));
    const label=(a:typeof shown[number])=>[a.what,a.who,a.start&&'From '+a.start,a.due,a.done?'Complete':'Open'].filter(Boolean).join(' · ');
    return {
      ...(picked.has(s.id+'-supports')?{supports:supportText(rows,s)}:{}),
      title:s.title,status:p.status,next:picked.has(s.id+'-next')?p.next:'',
      situation:outcome && picked.has(s.id+'-now')?p.situation||'':'',outcome,
      ...(outcome && p.evidenceLinks?.purpose?{goalProof:approvedFiles(s,'purpose',picked,links)}:{}),
      ...(outcome && p.layout ? {layout:p.layout} : {}),
      branches:conditions.map((c,i)=>({condition:c.text,
        ...(p.grades?{grade:grade(c.id),stepGrades:branchRows(p.steps||[],c.id).map(({node})=>grade(node.id))}:{}),steps:branchLabels(p.steps||[],c.id,i),
        ...(p.evidenceLinks?{proof:approvedFiles(s,c.id,picked,links),
          stepProof:branchRows(p.steps||[],c.id).map(({node})=>approvedFiles(s,node.id,picked,links))}:{})})),
      ...(branchWork.length?{branchWork}:{}),
      ...(dependencies.length?{dependencies}:{}),
      actions:shown.map(a=>{
        const condition=conditions.find(c=>c.id===a.condition);
        return (condition?condition.text+' — ':'')+label(a);
      })
    };
  });
}

export function present(client:string,items:ReturnType<typeof approved>,save:(title:string,text:string,who:string,due:string,branch:number)=>Promise<void>){
  if(!items.length) return;
  const view=window.open('','_blank');
  if(!view) return;
  view.opener=null;
  const d=view.document;
  d.title='Workstream review';
  const viewport=d.createElement('meta');
  viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';d.head.append(viewport);
  const add=(tag:string,text:string,parent:HTMLElement=d.body)=>{
    const el=d.createElement(tag);el.textContent=text;parent.append(el);return el;
  };
  add('style',`
    body{background:#f0f7fa;color:#112d42;font:18px/1.5 system-ui;max-width:960px;margin:auto;padding:5vw;overflow-wrap:anywhere}
    @media print{details,button{display:none}}
    header,small{font-weight:700;color:#007672}
    h1,h2{margin:.35em 0;line-height:1.18;letter-spacing:-.03em}
    article{padding:24px;margin:20px 0;background:white;border-radius:18px;border-left:5px solid #11868b}
    p{margin:.5em 0}button{padding:14px 20px;border:none;border-radius:12px;color:white;background:#16405b;font:inherit;cursor:pointer}
  `,d.head);
  if(!items.some(i=>i.outcome)){add('header','WORKSTREAM REVIEW');add('h1',client);}
  else add('style',`
    body{max-width:none;padding:0;margin:0;background:#faf8f4}
    article{padding:0;margin:0;background:#faf8f4;border:0}
    .review-sheet>svg{display:block;width:100%;height:calc(100dvh - 64px)}
    article>section,article>details,article>p,article>h2,article>small{max-width:940px;margin:auto;padding:8px 20px}
    article>details:not([open]){padding:0 155px 0 16px}
    @media screen{body{padding-bottom:72px}}
    body>button{position:fixed;bottom:6px;right:10px;font-size:14px}
    @media screen and (max-width:700px){.review-sheet{overflow-x:auto}.review-sheet>svg{min-width:1040px;height:auto}}
    @media print{@page{size:A3 landscape;margin:0}.review-sheet>svg{height:100vh}}
  `,d.head);
  add('style',`
    details{margin-top:16px}summary{cursor:pointer;min-height:44px;padding:8px 0;color:#086875;font-weight:600}
    input,textarea{display:block;font:inherit;padding:10px;width:100%;box-sizing:border-box;margin:8px 0;border:1px solid #bad0d9;border-radius:10px}
    article button{margin:4px;font-size:16px;padding:10px 14px}article button:disabled{opacity:.55}
    label{font-size:15px;font-weight:600}
  `,d.head);
  let ear:Ear|undefined;
  const keepDraft=(box:HTMLElement,draft:string)=>{
    box.replaceChildren();
    const summary=add('summary','Unsaved agreement',box);
    const message=add('p','This plan changed elsewhere. Copy the agreement before ending this review. Reopen My work and check the latest plan before saving.',box);
    message.setAttribute('role','alert');
    const field=d.createElement('textarea');
    field.readOnly=true;field.rows=4;field.value=draft;
    field.setAttribute('aria-label','Unsaved agreement text');
    box.append(field);
    const copy=add('button','Copy agreement',box);
    const status=add('p','',box);status.setAttribute('role','status');
    copy.onclick=async()=>{
      try{
        await view.navigator.clipboard.writeText(draft);
        status.textContent='Copied. The agreement is still unsaved.';
      }catch{
        field.focus();field.select();
        status.textContent='Text selected. Use Copy on your device.';
      }
    };
    summary.focus();
  };
  let finished=false;
  const stop=()=>{finished=true;ear?.abort();ear=undefined;};
  view.addEventListener('pagehide',stop,{once:true});
  for(const item of items){
    const card=add('article','');
    if(item.outcome){
      const sheet=add('div','',card);
      sheet.className='review-sheet';
      sheet.append(drawSheet(d,client,item));
      if(item.situation)add('p','Where we are now · '+item.situation,card);
    }else{add('small',item.status,card);add('h2',item.title,card);}
    if(item.supports)add('p','Supports · '+item.supports,card);
    if(item.next) add('p','Next step · '+item.next,card);
    if(item.branchWork?.length){
      const panel=add('section','',card);
      add('h3','Work by branch',panel);
      for(const entry of item.branchWork)add('p',entry,panel);
    }
    if(item.dependencies?.length){
      const panel=add('section','',card);
      add('h3','Dependencies',panel);
      for(const dep of item.dependencies)add('p',dep,panel);
    }
    for(const action of item.actions) add('p',action,card);
    if(item.status==='Complete')continue;
    const box=add('details','',card);
    add('summary','Record an agreement',box);
    const text=d.createElement('textarea');
    add('label','Agreed action or update',box).append(text);
    const input=(label:string,type='text')=>{
      const el=d.createElement('input');el.type=type;add('label',label,box).append(el);return el;
    };
    const who=input('Owner · leave blank for a progress update');
    const due=input('Due date','date');
    const select=d.createElement('select');
    if(item.branches.length){
      add('label','Link action to a condition',box).append(select);
      select.style.cssText='display:block;width:100%;padding:12px;font:inherit;margin-bottom:10px';
      for(const label of ['Independent action',...item.branches.map(b=>b.condition)])add('option',label,select);
    }
    const mic=d.createElement('button');mic.textContent='Dictate';box.append(mic);
    const confirm=d.createElement('button');confirm.textContent='Save and show';box.append(confirm);
    const info=add('p','Check the wording before saving. No messages are sent.',box);
    info.setAttribute('role','status');
    let listening:Ear|undefined;
    mic.onclick=async()=>{
      if(listening){
        const e=listening;mic.disabled=true;
        const result=await e.stop();
        if(finished || listening!==e)return;
        text.value=joinWords(prefix,result.words);
        ear=listening=undefined;mic.textContent='Dictate';confirm.disabled=mic.disabled=false;
        text.readOnly=false;info.textContent='Check the wording before saving.';return;
      }
      if(ear){info.textContent='Stop dictation on the other workstream first.';return;}
      const Rec=recognitionOf(view);
      if(!Rec){info.textContent='Dictation unavailable here. Type instead.';return;}
      prefix=text.value.trim();
      const e:Ear=new Ear(Rec,{
        onWords:h=>{if(!finished && listening===e)text.value=joinWords(prefix,joinWords(h.final,h.interim));},
        onTrouble:t=>{if(listening!==e)return;e.abort();ear=listening=undefined;
          mic.textContent='Dictate';confirm.disabled=text.readOnly=false;info.textContent=troubleSaid(t);}
      });
      ear=listening=e;confirm.disabled=text.readOnly=true;mic.textContent='Stop dictation';
      info.textContent='Listening…';e.start();
    };
    let prefix='';
    const lock=(disabled:boolean)=>{for(const field of [select,confirm,mic,text,who,due])field.disabled=disabled;};
    const clear=()=>{select.selectedIndex=0;text.value=who.value=due.value='';};
    confirm.onclick=async()=>{
      const words=text.value.trim(),owner=who.value.trim(),day=due.value;
      if(!words){info.textContent='Enter the agreement first.';return;}
      const branch=select.selectedIndex-1;
      if(branch>=0 && !owner){info.textContent='Add an owner to link an action.';return;}
      if(day && !owner){info.textContent='Add an owner for a dated action.';return;}
      lock(true);
      try{
        await save(item.title,words,owner,day,branch);
        if(finished)return;
        const line=[words,owner,day,owner?'Open':'Update'].filter(Boolean).join(' · ');
        card.insertBefore(add('p',branch>=0?item.branches[branch].condition+' · '+line:line,card),box);
        clear();info.textContent='Saved in My Work.';box.removeAttribute('open');
      }catch(error){
        if(finished)return;
        if(error instanceof WorkRevisionConflict){
          // A newer edition may have different conditions. Never retry against it automatically.
          const draft=[item.title,branch>=0?item.branches[branch].condition:'',words,owner,day].filter(Boolean).join(' · ');
          keepDraft(box,draft);
          return;
        }
        info.textContent='Save not confirmed. Reopen My Work to check before retrying.';
      }
      lock(false);
    };
  }
  add('button','End review').onclick=()=>{stop();d.body.replaceChildren();add('p','Review ended');};
  return view;
}
