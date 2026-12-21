import {changedConnection,correctConnection,pendingConnection,reviewedConnection,treeJoin} from './treeJoin';
import {linkedTreeRequest} from './linkedTree';
import {MergedTree} from './MergedTree';
import type {RouteLink} from './strategyMap';
import {filingRequest} from './collection';
import {fileMaterial} from './fileMaterial';
import {eligibleTrees} from './treeTarget';
import {boardLabel,savedBoardOptions} from './savedBoardOptions';
import {recentReview,designReview,homeTreeReview} from './treeReview';
import {discussionOnly,workspaceImpact,objectiveQuestion,objectiveReview} from './impactReview';
import {ReturnedSheet} from './ReturnedSheet';
import {ObjectiveDesk} from './ObjectiveDesk';
import {ObjectiveEvidence} from './ObjectiveEvidence';
import type {Finding} from './collection';
import {VisualKey} from './VisualKey';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Connections} from './WorkspaceOutputs';
import {LinkError,indexFor} from './workspaceLinks';
import {Materials} from './Materials';
import type {Material} from './workAdvice';
import {compose,currentVersion,locationOf,type Choice,type WorkspaceDraft} from './workspaceDraft';
import {outline} from './branches';
import {directorUpdate} from './DirectorReview';
import {useReviewEvidence,showProof} from './reviewFiles';
import {workSources} from './dependencies';
import {activeClientNow} from '../../lib/activeClient';
import {customerKey} from '../../lib/customers';
import {customerFiles} from './CustomerFiles';
import {shiftBriefs,type ShiftBrief} from './shiftBrief';
import {ShiftReading} from './ShiftReading';
import {dayContext,reviewAnswer,type Evidence} from './briefing';
import {emptyPlan,hasLiveTree,workspaceUnchanged,type Stream} from './tracker';
import {TreeTalk,type TalkDraft} from './TreeTalk';
import {capabilities,reviewWorkspace,sections,type Layout,type Section,type Focus} from './workspaceReview';
import {Calculator,WorkspaceStudio} from './WorkspaceStudio';
import './workspaceLuna.css';

import {referencedBoard,type BoardRef,type BoardChat} from './boardReference';
import {boardRethink,applyBoardReview,boardReviewRequest,boardFollowUp} from './boardRequest';
import type {DesignRequest} from './homeDesign';
export type WorkspaceSession={boardChat?:BoardChat;boardRef?:BoardRef;opening?:DesignRequest;objective?:string;node?:string;choice?:Choice;item?:WorkspaceDraft;draft:TalkDraft;history:string[];request?:string;proposal?:string;view?:Layout};
export const newSession=():WorkspaceSession=>({draft:{input:''},history:[]});
const signature=(files:Evidence[])=>JSON.stringify(files.map(r=>[r.name,r.kind,r.at,r.href]).sort());

export function WorkspaceLuna({reviewLink,showTree,draftStatus,checkpoint,storageIssue,studio,persist,go,initial,rows,client,owner,area,areas,config,apply,create,session,close,open,refresh}:{
  showTree:(id?:string)=>void;draftStatus:React.ReactNode;checkpoint:(thread:WorkspaceSession)=>void;storageIssue:string;
  reviewLink:(edge:RouteLink)=>void;studio:Stream[];persist:(item:WorkspaceDraft)=>Promise<Stream>;go:(href:string)=>void;initial:'Ask'|'Briefing';rows:Stream[];client:string;owner:string;area:string;areas:readonly (readonly string[])[];
  config:Layout;apply:(l:Layout)=>boolean;create:(prompt:string)=>void;session:WorkspaceSession;
  close:()=>void;open:(item:Focus)=>void;refresh:()=>void;
}){
  const savedItems=useMemo(()=>[...rows,...studio],[rows,studio]);
  const [history,setHistory]=useState(session.history);
  const [choice,setChoice]=useState(session.choice);
  const choose=(next?:Choice)=>{session.choice=next;setChoice(next);};
  const [item,focus]=useState(session.item);
  const [saving,lock]=useState(false);
  const [excerpts,selectFindings]=useState<Finding[]>([]);
  const [include,selectEdition]=useState<string>();
  // A workstream keeps its own identity. Only an explicit objective or a
  // branch document opens its tree in place of the personal work card.
  const objective=item?.base&&session.objective===item.base.id&&item.base.plan.objective&&
    item.plan.objective&&hasLiveTree(item.base.plan)&&hasLiveTree(item.plan)?item:undefined;
  const treeView=item&&hasLiveTree(item.plan)&&(item.plan.kind==='tree'||!!objective||
    !!item.base&&(item.base.id===session.boardRef?.tree||!!item.materialDraft&&!!item.plan.materials?.[0]?.origin?.node));
  const embedded=treeView&&item?.plan.kind!=='tree';
  const [returning,receive]=useState(false);
  const source=item?.base&&treeView&&currentVersion(item,savedItems,owner,client)?item:undefined;
  const accepts=source?.base?.plan.materials?.some(m=>m.origin?.node&&m.pages.some(p=>p.columns?.length));
  const [node,setNode]=useState(session.node||'purpose');
  const connectionContext={objective:session.objective,node,history:discussionOnly(history)};
  const connection=item?.dirty?undefined:reviewedConnection(rows,owner,client,connectionContext,session.draft.connection);
  const boardChoices=useMemo(()=>{
    if(choice?.kind!=='whiteboard'||!choice.edit||choice.ids.length!==1||!owner||!customerKey(client))return;
    const trees=eligibleTrees(savedItems.filter(r=>r.owner_id===owner&&r.customer===customerKey(client)&&!r.plan.deletedOn));
    const options=savedBoardOptions(trees,choice.edit.request);
    if(!options?.boards.length||options.tree.id!==choice.ids[0]||
      options.tree.revision!==choice.edit.versions[options.tree.id]||
      session.objective&&(session.objective!==options.tree.id||node!==options.point.id))return;
    return options.boards;
  },[choice,savedItems,owner,client,session.objective,node]);
  const [thinking,wait]=useState(false);
  const point=(id:string)=>{session.node=id;setNode(id);};
  const assignPage=(draft:WorkspaceDraft,page:number,id:string)=>{
    const [material,...rest]=draft.plan.materials||[];
    if(!material?.origin||!draft.dirty||!draft.materialDraft||draft.partialRevision?.merged===false)return;
    const target=outline(draft.plan).find(n=>n.id===id);
    if(!target)return;
    const pages=material.origin.pages?.filter(link=>link.page!==page)||[];
    if(target.id!=='purpose')pages.push({page,node:target.id,subject:target.text});
    const revised={...material,origin:{...material.origin,pages}};
    const next={...draft,partialRevision:undefined,plan:{...draft.plan,materials:[revised,...rest]}};
    session.item=next;focus(next);
  };
  const selectBranch=(id:string)=>{point(id);selectEdition(undefined);selectFindings([]);};
  const branch=objective&&outline(objective.plan).find(n=>n.id===node);
  const edition=objective&&!objective.dirty?objective.plan.materials?.find(m=>(m.origin?.node??(embedded?undefined:'purpose'))===node):undefined;
  const ref=!item?.dirty&&item?.base&&session.boardRef;
  const material=ref&&item?.base&&ref.tree===item.base.id
    ?referencedBoard([item.base],ref)?.saved:item?.plan.materials?.[0];
  const partial=item?.partialRevision;
  const treePack=item?.base&&treeView&&!objective&&material?.origin?.node&&
    (item.dirty?item.materialDraft:material.origin.node!=='purpose'||material.origin.pages?.length)?material:undefined;
  const issuingBranch=treePack&&item&&outline(item.plan).find(n=>n.id===treePack.origin?.node&&n.id!=='purpose');
  const revisionChoice=(pack:Material)=><label className="wa-revise">
    <input type="checkbox" disabled={thinking||saving} checked={include===pack.id} onChange={e=>selectEdition(e.target.checked?pack.id:undefined)}/>
    Use the pages of “{pack.title}” for revisions
  </label>;
  const replace=(next?:WorkspaceDraft)=>{if(next?.base?.id!==session.objective||!next?.dirty)selectFindings([]);
    if(!next&&session.objective&&item?.dirty){
      // An explicit discard also replaces the device draft. If another tab
      // revised the tree, resume the currently authorised edition.
      const base=savedItems.find(s=>s.id===session.objective&&s.owner_id===owner&&s.customer===customerKey(client)&&
        s.plan.objective&&hasLiveTree(s.plan));
      if(base){
        next={owner,customer:base.customer,base,plan:base.plan,title:base.title,dirty:false};
        if(!outline(base.plan).some(n=>n.id===node))point('purpose');
      }
    }
    session.item=next;selectEdition(undefined);focus(next);};
  const boardTurn=(words:string)=>{
    if(boardReviewRequest(words)||boardFollowUp(words))return true;
    if(!session.boardRef||!applyBoardReview(words)&&!boardRethink(words))return false;
    const last=discussionOnly(history).slice(-2)[0]?.replace(/^You · /,'')||'';
    return boardReviewRequest(last)||boardRethink(last);
  };
  const run=async(words:string,signal:AbortSignal,preview:(message:string)=>void)=>{
    const expired=!connection&&!item?.dirty?session.draft.connection:undefined;
    setMenu(false);wait(true);session.draft.connection=undefined;
    try{
      const composeHere=()=>compose({verifySources:()=>workspaceUnchanged(owner,client,savedItems,signal),reference:session,board:session.draft,node,point,preview,objective:item?.fromObjective?session.objective:objective?.base?.id,edition:include,selected:objective?excerpts:[],owner,client,rows:savedItems,history:discussionOnly(history),choice,choose,current:item,replace,persist:async draft=>{
        lock(true);
        try{return await persist(draft);}finally{lock(false);}
      }},words,signal);
      // A board title is a selection, even if it reads like a request.
      if(choice?.kind==='whiteboard'||linkedTreeRequest(words)||boardTurn(words))return await composeHere()??'Choose a listed whiteboard or cancel.';
      const proposal:ReturnType<typeof treeJoin>=changedConnection(words,rows,owner,client,connectionContext,expired)||
        correctConnection(words,connection)||
        treeJoin(rows,owner,client,words,undefined,{...connectionContext,treePair:session.draft.treePair});
      if(proposal?.merge)return await composeHere();
      if(proposal){
        if(item?.dirty)return 'Save or discard the current draft before connecting trees.';
        if(proposal.retry&&connection){
          session.draft.connection=pendingConnection(rows,owner,client,connectionContext,connection.edge,proposal.retry);
        }
        if(proposal.edge){
          session.draft.connection=pendingConnection(rows,owner,client,connectionContext,proposal.edge);
          if(!session.draft.connection)return 'Refresh the two saved trees before connecting them.';
        }
        return proposal.message;
      }
      if(filingRequest(words)?.type==='evidence'&&!/\b(?:walk|dashboard|artifact|finding)\b/i.test(words)){
        const document=objective?edition:material;
        if(item?.dirty||partial||item?.revisionBlocked)return 'Review and save the draft first. Then ask me to file the saved document in Evidence.';
        if(!item?.base||!document||!currentVersion(item,savedItems,owner,client))
          return 'Open the saved document or select its branch so I know which edition to file.';
        if(words.trim().endsWith('?'))return 'I can file “'+document.title+'” as a private copy. Say “put that document in Evidence” to confirm.';
        lock(true);
        try{
          const {existing,finding}=await fileMaterial(owner,client,item.base,document,signal);
          return '“'+finding.name+'” '+(existing?'is already in Evidence.':'filed in Evidence as a private copy.')+' The original stays in Documents.';
        }catch{return 'I couldn’t verify that edition in Evidence. Check the saved copy before trying again.';}
        finally{lock(false);}
      }
      // Answer from the saved version. A side question must not move an open
      // draft, select an excerpt, or retarget the next edit.
      if(!item&&homeTreeReview(words)&&!reviewDesign(words))
        return 'I couldn’t find a Lever Tree here. What should the team achieve? I can draft the first conditions with you.';
      const query=objectiveQuestion(words);
      const reviewSource=objective??(query?.key&&query.kind==='return'?source:undefined);
      if(reviewSource?.base&&query&&(query.key||(!reviewSource.dirty&&node!=='purpose'))){
        if(!currentVersion(reviewSource,savedItems,owner,client))return 'Saved work changed. Refresh before checking this branch.';
        const saved=reviewSource.base;
        const target=outline(saved.plan).find(n=>query.key?n.key===query.key:n.id===node);
        if(!target)return 'I couldn’t find that branch in this tree. Check its number on the tree.';
        const linked=saved.plan.evidenceLinks?.[target.id];
        const findings=query.kind!=='handover'&&linked?.length?(await indexFor(owner,client,[])).findings:[];
        if(signal.aborted)return;
        const result=objectiveReview(saved,node,query,findings);
        if(result){
          if(reviewSource.dirty)return result.message+'\n\nYour draft is still open where you left it.';
          if(objective&&result.id!==node)selectBranch(result.id);
          return result.message;
        }
      }
      if(accepts&&source&&!source.dirty&&!excerpts.length&&
        !/\b(?:what|which|why|how|when|where|explain|analyse|analyze|compare|interpret|summari[sz]e|findings|results|recommend|review|next)\b/i.test(words)&&!/\b(?:do not|don't|never|not yet)\b/i.test(words)&&
        /\b(?:returned|filled (?:in|out)|handed (?:it )?back|completed (?:form|sheet|study|document)|sheet (?:is )?back)\b/i.test(words)&&
        /\b(?:photo|page|sheet|document|form|study|paper|this|it)\b/i.test(words)){
        receive(true);
        return 'Choose the full page. I’ll check the printed edition and show you the entries before filing.';
      }
      // A new draft has no saved record for compose to target yet.
      if(item?.dirty&&!item.base&&item.plan.kind==='tree'&&currentVersion(item,savedItems,owner,client)&&reviewDesign(words))return;
      return await composeHere();
    }catch(e){
      if(e instanceof LinkError)return e.message+' No changes applied.';
      return 'I couldn’t confirm that. Your current version is intact. Refresh before retrying a save.';
    }finally{wait(false);}
  };
  const [view,show]=useState<'Ask'|'Briefing'|'Design'>(initial);
  useEffect(()=>show(initial),[initial]);
  const [menu,setMenu]=useState(false);
  const [reading,setReading]=useState<ShiftBrief>();
  // A save changes rows and rechecks sources. Keep the composer, its
  // draft and reading position mounted during that same-scope refresh.
  const fileScope=JSON.stringify([owner,client,area]);
  const [checkedScope,setCheckedScope]=useState<string>();
  const [files,setFiles]=useState<Evidence[]|null>();
  const [feedback,tell]=useState('');
  const [draft]=useState(emptyPlan);
  const rail=useRef<HTMLElement>(null);
  const [design,setDesign]=useState(session.request||'');
  const remember=useCallback(()=>checkpoint(session),[checkpoint,session]);
  const previous=useRef({history,item,node});
  useLayoutEffect(()=>{
    const before=previous.current;
    previous.current={history,item,node};
    session.history=history;
    if(before.history!==history||before.item!==item||before.node!==node)remember();
  },[history,item,node,session,remember]);
  useEffect(()=>{rail.current?.focus();},[]);
  useLayoutEffect(()=>{
    let live=true;setFiles(undefined);setReading(undefined);
    const load=async()=>{try{
      const records=await customerFiles(client);
      const verified=await shiftBriefs(owner,client,records).catch(()=>[]);
      if(live){setFiles(records);setReading(verified[0]);}
    }catch{if(live)setFiles(null);}finally{if(live)setCheckedScope(fileScope);}};
    void load();
    return ()=>{live=false;};
  },[client,owner,area,rows,fileScope]);
  const review=useMemo(()=>reviewWorkspace(rows,owner,customerKey(client)),[rows,owner,client]);
  const findings=useReviewEvidence(client,owner,view==='Briefing');
  const updates=useMemo(()=>workSources(rows,owner,customerKey(client))
    .filter(row=>row.plan.finding?.trim())
    .map(row=>({row,...directorUpdate(row,rows.filter(s=>!s.plan.deletedOn),findings)})),[owner,client,rows,findings]);
  const meeting=updates.map(({summary,proof,missing,unlinked})=>({...summary,unlinked,evidenceLinks:proof.length+missing}));
  // Even when a question falls through to discussion, the objective
  // never needs the workstream's personal reminders or other records.
  const brief=session.objective?JSON.stringify(objective&&source?
    {objective:objective.title,focus:branch?.key,nodes:outline(objective.plan).map(({key,text})=>({at:key,text}))}:{}):
    JSON.stringify({area,capabilities,meeting,trees:review.trees,priorityExamples:review.summary,
    workspace:JSON.parse(dayContext(client,rows,files??null,[],reading))});
  const check=async(signal?:AbortSignal,question?:string)=>{
    if(!files&&files!==null)return false;
    const [sameVersion,latest]=await Promise.all([workspaceUnchanged(owner,client,savedItems,signal),files?customerFiles(client):null]);
    if(!sameVersion||signal?.aborted)return false;
    if(reading&&(!latest||!(await shiftBriefs(owner,client,latest)).some(r=>JSON.stringify(r)===JSON.stringify(reading))))return false;
    if((await activeClientNow()).client!==client||latest&&signature(latest)!==signature(files||[]))return false;
    // Check the original message again after the workspace read. Only now
    // may we clear the chat composer and checkpoint its private brief.
    const opening=session.opening;
    if(opening?.verify){
      // After Stop a different instruction must never claim the original handoff.
      if(question!==opening.text)return false;
      if(!signal||!await opening.verify(signal)||signal.aborted||opening!==session.opening)return false;
      session.opening=undefined;
      remember();
    }
    return true;
  };
  // Discuss the tree visible beside the chat, including proposed wording.
  // The preview identity is local to this read and never becomes a save target.
  const reviewDesign=(words:string)=>{
    const current=item&&treeView&&
      currentVersion(item,savedItems,owner,client)?item:undefined;
    const visible=current?{id:current.base?.id??'preview',revision:current.base?.revision??0,
      title:current.title,plan:current.plan,owner_id:owner,customer:customerKey(client)}:undefined;
    const others=session.objective?[]:rows.filter(row=>row.id!==visible?.id);
    const candidates=visible?[visible,...others]:others;
    return designReview(candidates,owner,customerKey(client),words,discussionOnly(history),
      objective&&node!=='purpose'?node:undefined,visible?.id);
  };
  const answer=(command:string,raw?:string)=>{
    if(choice?.kind==='whiteboard'||boardTurn(raw||command))return;
    if((objective||source)&&raw&&objectiveQuestion(raw))return;
    const scopedRows=session.objective?(source?.base?[source.base]:[]):rows;
    const impact=raw&&workspaceImpact(scopedRows,owner,client,raw,history);
    if(impact)return impact;
    if(objective||reviewDesign(raw||command))return;
    const checked=reviewAnswer(command,reading);
    if(checked)return checked;
    if(/^(?:my |daily |private )?briefing$|^(what should i focus on|what needs my attention|where are we today)/.test(command))return review.summary;
    if(/\b(?:review|improve|redesign|change)\b.*\b(?:ux|ui|interface|layout|navigation)\b/.test(command)){
      session.request=raw||command;session.proposal=undefined;session.view=undefined;setDesign(raw||command);show('Design');
      return 'I’ve put your request in Edit layout. Review it there before generating a proposal.';
    }
  };
  const desk=view==='Ask'&&objective?.base&&currentVersion(objective,savedItems,owner,client)?objective:undefined;
  // Follow the resolved record in the adjacent list. This is display only,
  // never a selection for editing or a change to the saved sort order.
  const visibleTree=useMemo(()=>{
    if(view!=='Ask'||choice||session.objective)return;
    const trees=eligibleTrees(rows.filter(r=>r.owner_id===owner&&r.customer===customerKey(client)&&!r.plan.deletedOn&&!r.plan.collection));
    const turns=discussionOnly(history);
    const pending=session.draft.pendingBoard;
    if(pending?.end===turns.length)return trees.find(t=>t.id===pending.target&&t.revision===pending.revision);
    const review=recentReview(trees,turns,undefined,source?.base?.id);
    if(review)return review.targets.length===1?review.targets[0]:undefined;
    return source?.base;
  },[view,choice,session,rows,owner,client,history,source]);
  useLayoutEffect(()=>{
    showTree(visibleTree?.id);
    return ()=>showTree(undefined);
  },[showTree,visibleTree]);
  return <aside className={'wa-panel mw-discuss'+(desk?' od-full':'')} tabIndex={-1} aria-label="Private workspace assistant" ref={rail}>
    <div className="wa-row wa-identity"><div><small>Private · {client}</small>{draftStatus}<h3>{view==='Ask'?desk?.title||visibleTree?.title||'Luna':view==='Briefing'?'Work summary':'Edit layout'}</h3></div>
      {!desk&&(view==='Ask'?<button type="button" aria-expanded={menu} onClick={()=>setMenu(!menu)}>Options</button>:
        <button type="button" onClick={()=>{show('Ask');tell('');}}>← Back to chat</button>)}
      {desk&&accepts&&<button type="button" disabled={desk.dirty||thinking||saving} onClick={()=>receive(true)}>Return a sheet</button>}
      <button onClick={close} aria-label="Close workspace assistant">×</button></div>
    {storageIssue&&<p role="alert">{storageIssue}</p>}
    {returning&&source?.base&&!source.dirty&&accepts&&<ReturnedSheet row={source.base} owner={owner} client={client} check={check} close={()=>receive(false)}
      link={async (finding,r)=>{
        const base=source.base;
        if(!base||source.dirty||base.id!==r.tree||!base.plan.materials?.some(m=>m.id===r.document&&m.origin?.node===r.node))throw Error();
        const p=base.plan;
        const previous=p.handoffs?.find(h=>h.document===r.document&&h.node===r.node);
        const links=p.evidenceLinks||{};
        const plan={...p,evidenceLinks:{...links,[r.node]:[...new Set([...links[r.node]||[],finding.key])]}};
        if(previous&&previous.status!=='Returned')plan.handoffs=[{...previous,status:'Returned',at:new Date().toISOString()},...p.handoffs||[]];
        lock(true);
        try{
          const saved=await persist({...source,plan,dirty:true,progress:'Completed sheet filed in Evidence'});
          if(!saved.plan.evidenceLinks?.[r.node]?.includes(finding.key))throw Error();
          if(objective)point(r.node);
          replace({...source,base:saved,plan:saved.plan});receive(false);
          const path=outline(saved.plan).find(n=>n.id===r.node)?.key;
          setHistory(h=>[...h,'Luna · Original and checked readings filed in Evidence and linked to '+(path==='root'?'the goal':'branch '+path)+'.']);
        }finally{lock(false);}
      }}/>}
    {!desk&&menu&&view==='Ask'&&<nav className="wa-menu" aria-label="Workspace options">
      <button type="button" disabled={thinking||saving} onClick={()=>{setMenu(false);show('Briefing');tell('');}}>Work summary</button>
      <button type="button" disabled={thinking||saving} onClick={()=>{setMenu(false);show('Design');tell('');}}>Edit layout</button>
      <button type="button" disabled={thinking||saving} aria-label="Refresh workspace context" onClick={()=>{setMenu(false);refresh();}}>Refresh</button>
    </nav>}
    {feedback&&<p role="status">{feedback}</p>}
    {view==='Ask'?<>
      {desk?.base?<ObjectiveDesk plan={desk.base.plan} title={desk.title} node={node} busy={thinking||saving||desk.dirty}
        select={selectBranch}
        edit={()=>desk.base&&open({row:desk.base,label:desk.title,detail:'',node,branch:true})}
        save={async hand=>{
          if(!desk.base||desk.dirty||saving||thinking||!await check())throw Error();
          lock(true);
          try{
            const saved=await persist({...desk,dirty:true,progress:'Handover updated',
              plan:{...desk.plan,handoffs:[hand,...desk.plan.handoffs||[]]}});
            if(saved.plan.handoffs?.[0]?.at!==hand.at)throw Error();
            replace({...desk,base:saved,plan:saved.plan});
          }finally{lock(false);}
        }}/>:files===null?<small role="status">Files unavailable. Refresh from Options to try again.</small>:null}
      {desk&&branch&&<div className="obj-context"><b>{branch.id==='purpose'?desk.title:branch.key+' · '+branch.text}</b>
        {edition&&revisionChoice(edition)}
      </div>}
      {checkedScope!==fileScope?<p role="status">Checking saved sources…</p>:<TreeTalk opening={session.opening} design={reviewDesign} scope={area} compose={run} saving={saving||files===undefined} card={(send,disabled)=>
        <>{connection&&!connection.retry&&<>
          <button type="button" className="mw-main" disabled={disabled} onClick={()=>{
            session.draft.connection=undefined;remember();reviewLink(connection.edge);
          }}>Review connection</button>
          <button type="button" disabled={disabled} onClick={()=>{
            session.draft.connection=undefined;
            setHistory(h=>[...h,'You · Cancel that connection','Luna · Connection cancelled. The map is unchanged.']);
          }}>Cancel connection</button>
        </>}
        {thinking&&desk&&!saving&&<p role="status">{desk.materialDraft?'Working with the draft':'Working on '+(branch&&branch.id!=='purpose'?'branch '+branch.key:desk.title)}…</p>}
        {item&&!currentVersion(item,savedItems,owner,client)&&<section className="wa-result">
          <b>Saved work has changed</b>
          <p>This earlier draft can’t overwrite the newer version. Copy anything you want to keep before discarding it.</p>
          {item.dirty&&<><p>{item.title}</p>{item.changes?.map((s,i)=><p key={i}>{s}</p>)}
            {item.materialDraft&&material&&<DraftPages material={material}/>}</>}
          <button type="button" disabled={disabled} onClick={()=>send('Discard draft')}>Discard earlier draft</button>
        </section>}
        {choice?.kind==='whiteboard'?<article className="wa-result" aria-label="Choose a whiteboard">
          {boardChoices?boardChoices.map(board=>{
            const label=boardLabel(board);
            return <button type="button" key={board.id} disabled={disabled} onClick={()=>send(label)}>{label}</button>;
          }):<p role="status">The saved boards have changed. Refresh the workspace and ask again.</p>}
          <button type="button" disabled={disabled} onClick={()=>send('Cancel')}>Cancel</button>
        </article>:choice?<article className="wa-result" aria-label="Choose saved work">
          {savedItems.filter(r=>choice.ids.includes(r.id)&&r.owner_id===owner&&r.customer===customerKey(client)&&!r.plan.deletedOn&&(!r.plan.collection||r.plan.collection.type==='studio'))
            .map(r=><button type="button" key={r.id} disabled={disabled} onClick={()=>send(choice.edit?r.title:'Open '+choice.kind+' called “'+r.title+'”')}>{r.title}</button>)}
        </article>:item&&currentVersion(item,savedItems,owner,client)?<article className="wa-result" aria-label="Work in this conversation">
          <small>{item.materialDraft?'Documents':treeView?'Lever Trees':locationOf(item.plan)} · {item.dirty?'Private draft':'Saved'}</small>
          {!desk&&<h3>{item.title}</h3>}
          {!desk&&item.base&&item.dirty&&treeView&&item.changes?.length?
            <details className="wa-diff"><summary>Review changes ({item.changes.length})</summary>
              {item.changes.map((line,i)=><div key={i}>{line}</div>)}</details>:
            item.changes?.map((line,i)=><div key={i}>{line}</div>)}
          {desk||item.plan.collection?null:treeView?<ChatTree item={item}/>:<>
            <div>{item.plan.status} · {item.plan.next||'No next step yet'}</div>
            {item.progress&&<div>{item.progress}</div>}
            {item.plan.actions.map(a=><div key={a.id}>{a.done?'✓ ':''}{[a.what,a.who,a.due].filter(Boolean).join(' · ')}</div>)}
          </>}
          {objective?.base&&<ObjectiveEvidence key={objective.base.id+':'+objective.base.revision} owner={owner} client={client} node={node} row={{...objective.base,plan:objective.plan}}
            selected={excerpts} choose={selectFindings} disabled={saving||thinking}/>}
          {!embedded&&<Connections plan={item.plan} rows={rows} client={client} owner={owner}/>}
          {material&&(!embedded||!!material.origin?.node)&&(!desk||item.materialDraft||material===edition)?<details key={material.id} className={treePack?'wa-pack':undefined} open={item.dirty&&(!!treePack||material.pages.some(p=>!!p.board))}>
            <summary>{material.title} · {item.dirty?'Review draft':treePack?'Print or revise':'Document, slides or video'}
              {item.dirty&&item.mapPages&&<small> · {material.origin?.pages?.length||0} of {material.pages.length} pages linked</small>}
            </summary>
            {issuingBranch&&<p>Branch {issuingBranch.key} · {issuingBranch.text}</p>}
            {item.dirty?<DraftPages material={material} branches={item.materialDraft&&item.mapPages?outline(item.plan):undefined}
              disabled={disabled||partial?.merged===false} assign={(page,id)=>assignPage(item,page,id)}/>:<>
              {treePack&&revisionChoice(treePack)}
              {treePack&&accepts&&<button type="button" disabled={disabled} onClick={()=>receive(true)}>Return a sheet</button>}
              <Materials items={[material]}/>
            </>}
          </details>:null}
          {partial&&<p role="status">
            {partial.merged?`All ${partial.previousCount} pages are still in the draft.`:
              `I couldn’t match the changes to the original pages. You’re looking at the earlier ${partial.previousCount}-page draft.`}
            {' '}<b>{partial.shorter.pages.length} revised {partial.shorter.pages.length===1?'page':'pages'}</b>
            {' · '}{partial.shorter.pages.map(p=>p.heading).join(' · ')}
          </p>}
          <div className="wa-row">
            {partial?.merged===false?
              <button type="button" disabled={disabled} onClick={()=>send('Keep earlier draft')}>Keep earlier draft</button>:
            item.revisionBlocked?<><span role="status">Earlier draft · latest edit failed</span>
              <button type="button" disabled={disabled} onClick={()=>replace({...item,revisionBlocked:false})}>Keep earlier draft</button></>:
              item.dirty?<button type="button" disabled={disabled} className="mw-main" onClick={()=>send(item.mergeMap?'Save to My work':'Save it')}>{item.mergeMap?'Save to My work':'Save it'}</button>:
              item.plan.collection||desk?null:<button type="button" disabled={disabled} onClick={()=>item.base&&open({row:item.base,label:item.title,detail:'',branch:!!embedded})}>Open editor</button>}
            {partial&&<button type="button" disabled={disabled} onClick={()=>send('Keep only the revised pages')}>Keep only the revised pages</button>}
            {!desk&&!item.dirty&&item.plan.kind==='tree'&&!!item.plan.conditions?.length&&item.plan.outcome?.trim()&&
              <button type="button" disabled={disabled} onClick={()=>send('Draft strategy brief')}>Draft strategy brief</button>}
            {(!desk||item.dirty)&&<button type="button" disabled={disabled} onClick={()=>send(item.dirty?'Discard draft':'Close draft')}>{item.dirty?'Discard draft':'Close draft'}</button>}
          </div>
        </article>:null}</>} draft={session.draft} remember={remember} plan={draft} title={area} brief={brief} selected=""
        history={history} modelHistory={discussionOnly(history)} setHistory={setHistory} checkSnapshot={check} refreshWorkspace={refresh} quickReview={answer}/>}
    </>:view==='Briefing'?<div className="wa-list">
      <p>Your private work summary. Open an item to see the original.</p>
      {updates.length>0&&<section aria-label="Meeting preparation">
        <small>What we found · for your review</small>
        {updates.map(({row,summary:s,proof,missing,unlinked})=><article key={row.id} className="wa-finding">
          <h3>{s.title}</h3>
          {s.need&&<small>{s.need}</small>}{s.progress&&<small>{s.progress}</small>}
          <p>{s.finding}</p>
          {unlinked&&<p>Business link unavailable</p>}
          {proof.map(({key,file})=><button key={key} onClick={e=>showProof(e.currentTarget.ownerDocument,[file])}>Inspect · {file.name}</button>)}
          {missing>0&&<small>{missing} evidence links to check</small>}
          {!missing&&!proof.length&&<small>No file linked. Check the source.</small>}
          <p><b>Next</b> {s.next||'Agree a check with the team.'}</p>
          <button onClick={()=>open({row,label:s.title,detail:s.finding})}>Open workstream</button>
        </article>)}
      </section>}
      {reading&&<ShiftReading entry={reading} go={go}/>}
      {config.tool!=='none'&&<Calculator tool={config.tool}/>}
      {config.cards.map(k=><Group key={k} section={k} items={review.buckets[k]} open={open}/>)}
      <p>Grades are assessments. An attached file or completed action alone cannot establish impact.</p>
    </div>:<WorkspaceStudio session={session} buckets={review.buckets} current={config} initial={design} client={client} create={create} area={area} areas={areas}
      apply={next=>{if(apply(next)){session.view=undefined;tell('Layout saved on this device.');show('Briefing');}else tell('Could not save on this device. Check browser storage.');}}/>}
  </aside>;
}

function DraftPages({material,branches,disabled,assign}:{
  material:Material;branches?:ReturnType<typeof outline>;disabled?:boolean;assign?:(page:number,id:string)=>void;
}){
  return <ol className="wa-pages" aria-label="Draft pages">{material.pages.map((p,i)=><li key={i}>
    <b>{p.heading}</b>
    {branches&&assign&&<label>Page {i+1} · Branch
      <select disabled={disabled} value={material.origin?.pages?.find(l=>l.page===i)?.node||'purpose'}
        onChange={e=>assign(i,e.target.value)}>
        {branches.map(n=><option value={n.id} key={n.id}>
          {n.id==='purpose'?'Choose a branch':n.key+' · '+n.text}
        </option>)}
      </select>
    </label>}
    <p>{p.body}</p><VisualKey page={p}/>{p.question} {p.answer}
  </li>)}</ol>;
}

// A move can renumber untouched siblings. Compare stable parent IDs, not paths.
function treeRows(plan:WorkspaceDraft['plan']){
  const parents=new Map(plan.steps?.map(step=>[step.id,step.parent||step.condition]));
  return outline(plan).slice(1).map(n=>({...n,parent:parents.get(n.id)}));
}

function ChatTree({item}:{item:WorkspaceDraft}){
  const {plan,base}=item;
  const dirty=item.dirty&&!item.materialDraft;
  const rows=useMemo(()=>treeRows(plan),[plan]);
  const saved=useMemo(()=>base&&new Map(treeRows(base.plan).map(n=>[n.id,n])),[base]);
  const previous=useRef(saved);
  const list=useRef<HTMLOListElement>(null);
  const details=useRef<HTMLDetailsElement>(null);
  useLayoutEffect(()=>{
    const before=previous.current;
    previous.current=new Map(rows.map(n=>[n.id,n]));
    if(!dirty||item.mergeMap||!list.current||!details.current)return;
    // Follow the latest edit inside the preview. Never move the chat or steal focus.
    const index=rows.findIndex(n=>{
      const old=before?.get(n.id);
      return !old||old.text!==n.text||old.parent!==n.parent;
    });
    if(index<0)return;
    details.current.open=true;
    const target=list.current.children[index] as HTMLElement;
    list.current.scrollTop=Math.max(0,target.offsetTop-list.current.clientHeight/4);
  },[rows,dirty,item.mergeMap]);
  const conditions=plan.conditions?.length??0,steps=plan.steps?.length??0;
  return <>
    {item.mergeMap?<MergedTree plan={plan}/>:<div>{plan.outcome}</div>}
    <details ref={details} open={dirty&&!item.mergeMap} className="wa-tree">
      <summary>{conditions} {conditions===1?'condition':'conditions'} · {steps} proposed {steps===1?'step':'steps'}</summary>
      <ol ref={list} className={dirty?'wa-proposal':undefined} tabIndex={0} aria-label={dirty?'Proposed tree':'Saved tree'}>
        {rows.map(n=>{
          const old=saved?.get(n.id);
          const change=!dirty||!saved?'':!old?'Added':[old.parent!==n.parent?'Moved':'',old.text!==n.text?'Reworded':''].filter(Boolean).join(' · ');
          const depth=n.key.split('.').length-1;
          return <li key={n.id} data-depth={Math.min(depth,3)}>
            <b>{n.key}</b> <span>{change&&<small>{change}</small>}{n.text}</span>
          </li>;
        })}
      </ol>
    </details>
  </>;
}

function Group({section,items,open}:{section:Section;items:Focus[];open:(item:Focus)=>void}){
  const [limit,more]=useState(3);
  return <section><h3>{sections[section]} · {items.length}</h3>
    {items.slice(0,limit).map((item,i)=><button key={i} onClick={()=>open(item)}>
      <b>{item.label}</b><small>{item.detail}{item.date?' · '+item.date:''}</small>
    </button>)}
    {items.length>limit&&<button onClick={()=>more(limit+10)}>Show more</button>}
  </section>;
}
