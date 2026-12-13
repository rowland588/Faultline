import {Ear,joinWords,recognitionOf,troubleSaid} from '../../tools/talk/hearing';
import type {Stream} from './tracker';

export function approved(rows:Stream[],picked:Set<string>){
  return rows.filter(s=>picked.has(s.id)).map(s=>{
    const p=s.plan;
    const outcome=picked.has(s.id+'-tree')?p.outcome||'':'';
    const conditions=outcome?(p.conditions||[]).filter(c=>picked.has(s.id+'-branch-'+c.id)):[];
    const shown=p.actions.filter(a=>picked.has(s.id+'-'+a.id));
    const label=(a:typeof shown[number])=>[a.what,a.who,a.due,a.done?'Complete':'Open'].filter(Boolean).join(' · ');
    return {
      title:s.title,status:p.status,next:picked.has(s.id+'-next')?p.next:'',
      situation:outcome && picked.has(s.id+'-now')?p.situation||'':'',outcome,
      branches:conditions.map(c=>({condition:c.text,steps:shown.filter(a=>a.condition===c.id).map(label)})),
      actions:shown.filter(a=>!conditions.some(c=>c.id===a.condition)).map(label)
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
    header,small{font-weight:700;color:#007672}
    h1,h2{margin:.35em 0;line-height:1.18;letter-spacing:-.03em}
    article{padding:24px;margin:20px 0;background:white;border-radius:18px;border-left:5px solid #11868b}
    p{margin:.5em 0}button{padding:14px 20px;border:none;border-radius:12px;color:white;background:#16405b;font:inherit;cursor:pointer}
  `,d.head);
  add('header','WORKSTREAM REVIEW');add('h1',client);
  add('style',`
    details{margin-top:16px}summary{cursor:pointer;min-height:44px;padding:8px 0;color:#086875;font-weight:600}
    input,textarea{display:block;font:inherit;padding:10px;width:100%;box-sizing:border-box;margin:8px 0;border:1px solid #bad0d9;border-radius:10px}
    article button{margin:4px;font-size:16px;padding:10px 14px}article button:disabled{opacity:.55}
    label{font-size:15px;font-weight:600}
  `,d.head);
  let ear:Ear|undefined;
  let finished=false;
  const stop=()=>{finished=true;ear?.abort();ear=undefined;};
  view.addEventListener('pagehide',stop,{once:true});
  for(const item of items){
    const card=add('article','');
    add('small',item.status,card);add('h2',item.title,card);
    const branches:HTMLElement[]=[];
    if(item.outcome){
      if(item.situation)add('p','Where we are now · '+item.situation,card);
      const root=add('h3',item.outcome,card);
      root.style.cssText='background:#114759;color:white;padding:18px;text-align:center;border-radius:12px';
      if(item.branches.length)add('small','WHAT NEEDS TO BE TRUE',card);
      const grid=add('div','',card);
      grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:14px;border-top:2px solid #13818a;margin:12px 0';
      for(const branch of item.branches){
        const column=add('section','',grid);
        column.style.cssText='padding:14px;border-top:5px solid #13818a;background:#edf7f8;border-radius:0 0 12px 12px';
        add('b',branch.condition,column);
        for(const step of branch.steps)add('p',step,column);
        branches.push(column);
      }
    }
    if(item.next) add('p','Next step · '+item.next,card);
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
    if(branches.length){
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
        if(branches[branch])add('p',line,branches[branch]);
        else card.insertBefore(add('p',line,card),box);
        clear();info.textContent='Saved in My Work.';box.removeAttribute('open');
      }catch{info.textContent='Save not confirmed. Reopen My Work to check before retrying.';}
      finally{lock(false);}
    };
  }
  add('button','End review').onclick=()=>{stop();d.body.replaceChildren();add('p','Review ended');};
  return view;
}
