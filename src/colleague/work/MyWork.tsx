import {keepWording,settleWording} from './TreeWording';
import {MapWindow,type Destination as MapTarget} from './StrategyMap';
import {WorkspaceOutputs} from './WorkspaceOutputs';
import {boardReviewRequest,boardFollowUp} from './boardRequest';
import {referencedBoard,whichBoard} from './boardReference';
import type {DesignDoor,DesignRequest} from './homeDesign';
import {discussionOnly} from './impactReview';
import {saveDraft} from './workspaceDraft';
import {FieldWriter} from '../../ui/FieldWriter';
import {nextStage,checkPredecessor,levelText,openBlocks} from './treeProgress';
import {hasLiveTree,loadWork,newerTree,renamedTree,WorkRevisionConflict} from './tracker';
import {Objectives} from './Objectives';
import {WorkFocus} from './WorkFocus';
import {TreeWriter} from './TreeWriter';
import {populate} from './treeDraft';
import type {Resume} from './returnPoint';
import {useHandoff,DraftStatus} from './Handoff';
import {WorkspaceLuna,newSession,type WorkspaceSession} from './WorkspaceLuna';
import {setting,readLayout} from './WorkspaceStudio';
import {reviewWorkspace,sections,type Layout} from './workspaceReview';
import {AttachedWork,ConnectWork,SupportingWork} from './DependencyPanel';
import type {BranchSave} from './BranchWork';
import {addDependency,branchLinks,reviewBranchWork,supportingWork,reviewDependencies,validLinks,workSources} from './dependencies';
import {customerKey} from '../../lib/customers';
import {DeleteButton,DeletedActions,deleteTask,moveStream,moveTree} from './WorkBin';
import {PrintWork,workPaper,selectionPaper,treePaper} from './PrintWork';
import {DirectorReview} from './DirectorReview';
import {TreeEvidence} from './EvidenceFiles';
import {Icon} from '../../ui/Icon';
import {gradeFor,gradeLabel} from './grade';
import {outline} from './branches';
import {Planner} from './Planner';
import {evidence,findCollection,keyOf,type Finding} from './collection';
import {loadCollections} from './tracker';
import {ReviewChoices,showProof,useReviewEvidence} from './reviewFiles';
import {Findings} from './Findings';
import type {Destination} from './briefing';
import {TreeTalk} from './TreeTalk';
import {Materials} from './Materials';
import {useCallback,useMemo,useImperativeHandle,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {onActiveClient,activeClientNow,PERSONAL,setActiveClient} from '../../lib/activeClient';
import {nav,useHash} from '../../state/useRoute';
import {supabase} from '../../cloud/client';
import {rememberTreeSource,takeTreeReturn,type TreeOrigin} from './treeOrigin';
type WorkspaceTarget=Destination & {returning?:TreeOrigin};
import {addCustomer} from '../../lib/customers';
import {dashboardsInHand} from '../../capabilities/data';
import {dashboardWorkHref} from '../dashboardNavigation';
import {attention,changeAgreement,emptyPlan,workspaceRows,newTask,record,saveWork,states,type Plan,type Stream,type Task} from './tracker';
import {approved,present,supportText} from './review';
import {Sheet,pageFor} from './Sheet';
import {CustomerFiles,belongsTo,customerFiles} from './CustomerFiles';
import {LeverPlan} from './LeverPlan';
import './work.css';
import {VisualTree} from './VisualTree';

const areas=[
  ['work','My work','list','My objectives and private work'],
  ['plans','Lever Trees','route','Conditions, steps and grades'],
  ['files','Data & analysis','chart','Workbooks and dashboards'],
  ['walks','Line walks','camera','Start a walk or resume one'],
  ['chats','Conversations','wave','Talk to Luna or return to a chat'],
  ['site','Projects & tools','case','Production lines, projects and studies'],
  ['documents','Documents','document','Design a form or open a report'],
  ['artifacts','Artifacts','board','Created pages and tools'],
  ['evidence','Evidence','photo','Findings, videos and presentations']
] as const;
type Link={id:string;title:string;href:string};
const date=(value:string)=>value?new Date(value+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const message=(e:unknown)=>e instanceof Error?e.message:'Could not complete this request.';
function PaperPreview({children}:{children:React.ReactNode}){
  const [visible,show]=useState(false);
  return <details className="mw-paper-copy" onToggle={e=>show(e.currentTarget.open)}>
    <summary>View A3 layout</summary>
    {visible&&children}
  </details>;
}

export function MyWork({fromChat,onReturn,designRef,workspaceRequest,owner,client,onAsk,onWalk,onFile,launch}:{fromChat?:DesignRequest;onReturn?:()=>void;designRef?:React.Ref<DesignDoor>;workspaceRequest?:{current:boolean};onWalk:()=>void;onFile:()=>void;launch?:React.Ref<(target:Destination)=>void>;onAsk:(prompt:string)=>void;owner:string;client:string}){
  const dialog=useRef<HTMLDialogElement>(null);
  const review=useRef<Window|undefined>(undefined);
  const [bin,setBin]=useState<Stream[]>([]);
  const [studio,setStudio]=useState<Stream[]>([]);
  const [rows,setRows]=useState<Stream[]>([]);
  const [links,setLinks]=useState<Link[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState<{stream:string;text:string}>();
  const [request,startWriting]=useState('');
  const writeTree=(brief='')=>{
    startWriting(brief);setAssistant(undefined);setTab('plans');setPage('write');setError('');
  };
  const [page,setPage]=useState<'write'|'list'|'edit'|'select'|'preview'|'director'>('list');
  const [current,setCurrent]=useState<Stream>();
  const [plan,setPlan]=useState(emptyPlan);
  const [title,setTitle]=useState('');
  const [tab,setTab]=useState<(typeof areas)[number][0]|'presentations'|'home'>('home');
  const [besideLuna,showTree]=useState<string>();
  const [assistant,setAssistant]=useState<'Ask'|'Briefing'>();
  // A cold start offers one private return point after the customer records
  // have loaded. An explicit destination always wins over a previous chat.
  const handoff=useHandoff(owner,client);
  const {journal}=handoff;
  const [continuation,offer]=useState<Resume>();
  const [storageIssue,warn]=useState('');
  const checkpoint=useCallback((thread:WorkspaceSession)=>{
    if(thread.opening?.verify)return;
    void journal.write(thread).then(()=>warn(''),()=>warn('Couldn’t keep this draft on this device. Check other tabs and storage before leaving.'));
  },[journal]);
  const [session,setActiveThread]=useState(newSession);
  const [threads,setThreads]=useState(()=>new Map<string,WorkspaceSession>());
  const resetSession=useCallback(()=>{offer(undefined);warn('');setThreads(new Map());setActiveThread(newSession());},[]);
  const switchThread=(next:WorkspaceSession)=>{
    setThreads(prev=>new Map(prev).set(session.objective||'',session));
    setActiveThread(next);
  };
  const [workDraft,resetDraft]=useState({input:''});
  const [compact,setCompact]=useState(()=>window.matchMedia('(max-width:1049px)').matches);
  const layoutKey=setting(owner,customerKey(client));
  const [config,configure]=useState(()=>readLayout(layoutKey));
  const launchLuna=useRef<HTMLButtonElement>(null);
  const closeAssistant=()=>{
    if(session.objective)switchThread(threads.get('')||newSession());
    setAssistant(undefined);requestAnimationFrame(()=>launchLuna.current?.focus());
  };
  useEffect(()=>{
    const media=window.matchMedia('(max-width:1049px)');
    const sync=()=>setCompact(media.matches);
    media.addEventListener('change',sync);
    return ()=>media.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{configure(readLayout(layoutKey));setAssistant(undefined);resetSession();},[layoutKey,resetSession]);
  const applyLayout=(l:Layout)=>{
    try{localStorage.setItem(layoutKey,JSON.stringify(l));configure(l);return true;}
    catch{return false;}
  };
  const returnTo=useRef('');
  const [initialNode,focusBranch]=useState('');
  const [returnNode,returnToEvidence]=useState('');
  const [visual,setVisual]=useState(false);
  const [tree,setTree]=useState(false);
  const [discuss,setDiscuss]=useState(false);
  const [keep,setKeep]=useState(false);
  const [history,setHistory]=useState<string[]>([]);
  const [before,remember]=useState<{plan:Plan;title:string;entry:string;after:Plan;name:string;progress:string}>();
  const [entry,setEntry]=useState('');
  const [planning,setPlanning]=useState(false);
  const [view,setView]=useState<'Workstreams'|'Calendar'|'Gantt'>('Workstreams');
  const [actionDraft,setActionDraft]=useState<{stream:string;what:string;who:string;due:string}>();
  const [filter,setFilter]=useState('Open');
  const [reviewId,setReviewId]=useState('');
  const [picked,setPicked]=useState(new Set<string>());
  const [ready,setReady]=useState(false);
  const generation=useRef(0);
  const reload=(target?:WorkspaceTarget,opening=false,design?:DesignRequest)=>{
    const n=++generation.current;
    setError('');setNotice(undefined);setReady(false);
    if(!client || !owner) return;
    void workspaceRows(owner,client).then(async all=>{
      if(opening){
        const saved=await journal.read(all).catch(()=>undefined);
        if(design&&((await activeClientNow()).client!==client||!dialog.current?.open))return;
        if(n===generation.current&&design?.valid&&!design.valid()){dialog.current?.close();return;}
        if(n!==generation.current)return;
        if(!saved)warn('Can’t read drafts on this device. Saved work is still available.');
        else{
          const inProgress=(s:WorkspaceSession)=>s.item?.dirty||s.draft.input.trim()||s.choice?.edit?.board||
            s.draft.connection?.end===discussionOnly(s.history).length||s.draft.pendingBoard?.end===discussionOnly(s.history).length;
          const pending=saved.map(point=>point.session).filter(inProgress);
          setThreads(new Map(saved.map(p=>p.session).filter(s=>s.objective).map(s=>[s.objective||'',s])));
          setActiveThread(pending.find(s=>!s.objective)||newSession());
          if(design){
            const unfinished=saved.find(({session:s})=>!s.objective&&inProgress(s));
            const follow=boardReviewRequest(design.text)||boardFollowUp(design.text);
            // A matching workspace alone is insufficient. Do not replace the
            // return point if another chat asks about an unspecified board.
            const general=saved.find(p=>!p.session.objective);
            const pointers=general?[...(general.stale?[]:[general.session]),...general.previousBoards||[]]:[];
            const matches=pointers.filter(p=>p.boardRef&&p.boardChat?.id===design.boardChat?.id&&
              p.boardChat?.turn===design.boardChat?.turn);
            const ref=follow&&matches.length===1?matches[0].boardRef:undefined;
            const prior=ref&&referencedBoard(all.filter(t=>t.owner_id===owner&&t.customer===customerKey(client)),ref);
            if(follow&&!prior){
              warn(whichBoard);
            }else if(unfinished||journal.choices().length){
              offer(unfinished);
              warn('There’s unfinished work here. Your new request is still in your chat.');
            }else{
              // Reopening, changing customers or refreshing cannot replay Send.
              let claimed=false;
              const here=()=>n===generation.current&&!!dialog.current?.open;
              setActiveThread({...newSession(),boardChat:design.boardChat,
                ...(prior?{boardRef:ref,item:{base:prior.tree,owner,customer:prior.tree.customer,
                  title:prior.tree.title,plan:prior.tree.plan,dirty:false}}:{}),
                history:design.brief?['You · '+design.brief]:[],draft:{input:design.text},
                opening:{...design,accept:()=>{
                  if(claimed||!here())return false;
                  claimed=true;
                  return design.verify?true:design.accept();
                },verify:design.verify&&asyncVerify}});
              async function asyncVerify(signal:AbortSignal){
                const current=await design?.verify?.(signal).catch(()=>false);
                if(signal.aborted||!here())return false;
                if(current&&design?.accept())return true;
                dialog.current?.close();
                return false;
              }
              setAssistant('Ask');
            }
          }else if(!target)offer(saved.find(p=>!p.stale||p.session.item||p.session.history.length||p.session.draft.input));
        }
      }
      if(n!==generation.current)return;
      const list=all.filter(r=>!r.plan.deletedOn&&!r.plan.collection);
      setStudio(all.filter(r=>!r.plan.deletedOn&&r.plan.collection?.type==='studio'));
      setBin(all.filter(r=>r.plan.deletedOn&&!r.plan.collection));setRows(list);setReady(true);
      if(!target)return;
      if(target.kind==='new'){edit(undefined,false,true);return;}
      const row=list.find(r=>r.id===target.id);
      if(target.returning){
        const {node,key}=target.returning;
        const [items,collections]=await Promise.all([customerFiles(client,false,true),loadCollections(owner,client)]);
        const filed=findCollection(collections,evidence)?.plan.collection?.entries.some(f=>f.key===key);
        const available=items.some(i=>i.href&&keyOf(i)===key);
        const active=(await activeClientNow()).client===client&&(await supabase?.auth.getSession())?.data.session?.user.id===owner;
        if(n!==generation.current||!dialog.current?.open)return;
        if(!active||!row||!hasLiveTree(row.plan)||!outline(row.plan).some(b=>b.id===node)||
          !filed||!available||!row.plan.evidenceLinks?.[node]?.includes(key)){
          setError('This branch or its source is no longer available here. Check Lever Trees.');
          return;
        }
        if(target.returning.fromWork&&row.plan.objective)setTab('work');
        edit(row,true);returnToEvidence(node);setVisual(true);
        return;
      }
      if(!row||(row.plan.kind==='tree')!==(target.kind!=='work')){setError('This item has changed. Reopen your briefing.');return;}
      if(target.kind==='preview'){
        setPicked(new Set([row.id,row.id+'-tree',...(row.plan.conditions||[]).map(c=>row.id+'-branch-'+c.id)]));
        setPage(!row.plan.conditions?.length||row.plan.situation||row.plan.evidenceLinks||row.plan.grades||row.plan.dependencies?.length?'select':'preview');
      }else if(target.kind==='plans'){
        setRows([row,...list.filter(s=>s.id!==row.id)]);
        requestAnimationFrame(()=>{if(n===generation.current){const details=dialog.current?.querySelector<HTMLDetailsElement>('.mw-plan-page .mw-agreements');if(details){details.open=true;details.scrollIntoView({block:'center'});}}});
      }else{
        edit(row,target.kind==='tree');setVisual(target.kind==='tree');
      }
    }).catch(e=>{if(n===generation.current)setError(message(e));});
  };
  useEffect(()=>{
    const end=()=>{if(review.current && !review.current.closed)review.current.close();};
    const close=()=>{visit(undefined);setAssistant(undefined);resetSession();generation.current++;setDiscuss(false);setVisual(false);setPage('list');setReady(false);setRows([]);setBin([]);setPicked(new Set());dialog.current?.close();end();};
    const off=onActiveClient(close);
    window.addEventListener('pagehide',end);
    return ()=>{off();close();window.removeEventListener('pagehide',end);};
  },[resetSession]);
  useEffect(()=>{
    const el=dialog.current;
    if(!el?.open)return;
    el.scrollTo(0,0);
    if(page==='list'&&tab==='home'&&returnTo.current){
      const browse=el.querySelector<HTMLDetailsElement>('.wa-browse');
      if(browse)browse.open=true;
      el.querySelector<HTMLButtonElement>('[data-area="'+returnTo.current+'"]')?.focus();
      returnTo.current='';
    }
  },[page,tab]);
  const back=()=>{
    if(busy)return;
    if(page==='list'&&assistant){closeAssistant();return;}
    setError('');
    if(page==='select'&&reviewId){
      const row=rows.find(r=>r.id===reviewId);
      setReviewId('');setPicked(new Set());
      if(row){edit(row,true);return;}
    }
    if(page!=='list'){setPage(page==='preview'?'select':'list');return;}
    if(tab==='home'||!client||!owner){dialog.current?.close();if(owner&&!fromChat)setActiveClient(PERSONAL);return;}
    returnTo.current=tab==='presentations'?'evidence':tab;
    setTab('home');
    setPicked(new Set());
    setNotice(undefined);
  };
  const open=(target?:WorkspaceTarget,design?:DesignRequest)=>{
    setAssistant(undefined);resetSession();setActionDraft(undefined);setReviewId('');returnTo.current='';setPlanning(false);setView('Workstreams');setTab(!target?'home':target.kind==='work'||target?.kind==='new'?'work':'plans');setPage('list');setFilter('Open');setPicked(new Set());setLinks([]);
    dialog.current?.showModal();reload(target,true,design);
    const n=generation.current;
    if(client) void dashboardsInHand().then(shelf=>{
      if(n===generation.current)setLinks(shelf.items.filter(({artifact:a})=>belongsTo(client,a.client,a.recipe?.client))
        .map(({artifact:a})=>({id:a.id,title:a.title,href:dashboardWorkHref(a)})));
    }).catch(()=>{ /* A dashboard is optional. */ });
  };
  useImperativeHandle(launch,()=>open);
  const openDesign=useRef(open);
  openDesign.current=open;
  const pageHash=useHash();
  useEffect(()=>{
    if(!owner||!client||fromChat||!launch)return;
    const timer=window.setTimeout(()=>{
      const origin=takeTreeReturn(owner,client);
      if(origin&&!dialog.current?.open&&!workspaceRequest?.current)
        openDesign.current({kind:'tree',id:origin.id,returning:origin});
    },0);
    return ()=>clearTimeout(timer);
  },[pageHash,owner,client,fromChat,launch,workspaceRequest]);
  useEffect(()=>{
    if(!fromChat)return;
    const timer=window.setTimeout(()=>openDesign.current(undefined,fromChat),0);
    return ()=>window.clearTimeout(timer);
  },[fromChat]);
  useImperativeHandle(designRef,()=>({client,start:(request:DesignRequest)=>{
    if(owner&&client&&dialog.current&&!dialog.current.open)openDesign.current(undefined,request);
  }}),[owner,client]);
  const [customers,setCustomers]=useState<string[]>();
  const [addingClient,setAddingClient]=useState(false);
  const [clientName,setClientName]=useState('');
  const [clientSite,setClientSite]=useState('');
  const chooseClients=()=>{
    if(workspaceRequest)workspaceRequest.current=true;
    setActiveClient(PERSONAL);
  };
  const createClient=async()=>{
    if(busy||!clientName.trim())return;
    setBusy(true);setError('');
    try{
      const result=await addCustomer(clientName,clientSite);
      if(!result.ok)throw Error(result.why);
      // The registry selects the newly created client asynchronously. Request the
      // workspace only after that succeeds, so the old chooser cannot consume it.
      if(workspaceRequest)workspaceRequest.current=true;
      setActiveClient(result.name);
    }catch(e){if(workspaceRequest)workspaceRequest.current=false;setError(message(e));}
    finally{setBusy(false);}
  };
  useEffect(()=>{
    if(!workspaceRequest?.current)return;
    const timer=window.setTimeout(()=>{
      if(!workspaceRequest.current)return;
      workspaceRequest.current=false;
      open();
    },0);
    return ()=>window.clearTimeout(timer);
  });
  useEffect(()=>{
    if(client || !owner)return;
    let current=true;
    void activeClientNow().then(s=>{if(current)setCustomers(s.clients);}).catch(()=>{if(current)setError('Could not load customers. Try again.');});
    return ()=>{current=false;};
  },[client,owner]);
  const [wordingKept,markKept]=useState(false);
  const reviewedWording=useRef(false);
  const visualOrigin=useRef<'form'|MapTarget|undefined>(undefined);
  const edit=(s?:Stream,asTree=false,talk=false)=>{
    markKept(false);
    reviewedWording.current=false;
    visualOrigin.current=undefined;
    setAssistant(undefined);resetDraft({input:''});focusBranch('');returnToEvidence('');setDiscuss(talk);setKeep(!!s?.plan.discussion);setHistory(s?.plan.discussion||[]);remember(undefined);
    setVisual(false);setError('');setTree(asTree);setCurrent(s);setTitle(s?.title||'');setPlan(s?.plan||{...emptyPlan(),kind:asTree?'tree':'work'});setEntry('');setPage('edit');
  };
  const chooseObjective=async(row:Stream,chosen:boolean)=>{
    if(busy||!hasLiveTree(row.plan)||row.owner_id!==owner||row.customer!==customerKey(client))throw Error('Check the active tree.');
    const n=generation.current;
    setBusy(true);setError('');
    try{
      const saved=await saveWork(owner,client,row.title,{...row.plan,objective:chosen||undefined},row);
      if(n!==generation.current)return;
      if(saved.id!==row.id||saved.owner_id!==owner||saved.customer!==row.customer||saved.plan.kind!==row.plan.kind||!hasLiveTree(saved.plan)||!!saved.plan.objective!==chosen)throw Error('Reopen the workspace to verify the objective.');
      setRows(all=>[saved,...all.filter(s=>s.id!==saved.id)]);
      if(chosen){setPlanning(false);setTab('work');setView('Workstreams');setFilter('Open');}
    }catch(e){if(n===generation.current)setError(message(e));throw e;}
    finally{if(n===generation.current)setBusy(false);}
  };
  const objectiveThread=(row:Stream):WorkspaceSession=>{
    const previous=session.objective===row.id?session:threads.get(row.id);
    const base=previous?.item?.base;
    const separateDraft=previous?.item?.fromObjective;
    if(previous&&(base?.id===row.id&&base.owner_id===owner&&base.customer===customerKey(client)&&
      (base.revision===row.revision||previous.item?.dirty)||
      separateDraft?.id===row.id&&previous.item?.owner===owner&&previous.item.customer===row.customer&&previous.item.dirty))return previous;
    return {...newSession(),objective:row.id,draft:{input:previous?.draft.input||''},
      item:{base:row,owner,customer:customerKey(client),title:row.title,plan:row.plan,dirty:false}};
  };
  const writeObjective=(row:Stream,input:string)=>{
    const thread=objectiveThread(row);
    const next={...thread,opening:undefined,draft:{...thread.draft,input}};
    setThreads(all=>new Map(all).set(row.id,next));
    checkpoint(next);
  };
  const discussObjective=(row:Stream,send=false)=>{
    offer(undefined);
    const current=objectiveThread(row);
    // Only an explicit Send can submit a card draft. Restoring the thread,
    // switching objectives and tapping Work with Luna never replay it.
    const next={...current,opening:undefined} as WorkspaceSession;
    const text=next.draft.input;
    if(send&&text.trim()&&handoff.delivery!=='conflict'){
      next.opening={text,spoken:false,accept:()=>{
        if(!next.opening||next.draft.input!==text)return false;
        next.opening=undefined;
        return true;
      }};
    }
    switchThread(next);
    setAssistant('Ask');
  };
  const patch=(changes:Partial<Plan>)=>setPlan(p=>({...p,...changes}));
  const task=(id:string,changes:Partial<Task>)=>patch({actions:plan.actions.map(a=>a.id===id?{...a,...changes}:a)});
  const prepareTree=(row:Stream)=>{
    setReviewId(row.id);
    setPicked(new Set([row.id,row.id+'-tree',...(row.plan.conditions||[]).map(c=>row.id+'-branch-'+c.id)]));
    setVisual(false);setPage('select');
  };
  const save=async(forReview=false)=>{
    if(busy) return;
    setError('');setBusy(true);
    const n=generation.current;
    try{
      if(plan.steps?.some(a=>!a.what.trim()))throw Error('Describe each step or remove empty steps.');
      if(plan.kind==='tree' && !plan.outcome?.trim())throw Error('Enter the purpose of this plan.');
      if(plan.conditions?.some(c=>!c.text.trim())) throw Error('Name each condition in the Lever Tree or remove the empty branch.');
      if(plan.actions.some(a=>a.start&&a.due&&a.start>a.due))throw Error('A start date cannot be after its due date.');
      if(plan.actions.some(a=>!a.what.trim())) throw Error('Describe the action or remove the empty row.');
      if(plan.status==='Complete' && plan.actions.some(a=>!a.done)) throw Error('Finish outstanding actions before completing this workstream.');
      if(!current&&plan.predecessor)checkPredecessor(plan,await loadWork(owner,client));
      const links=validLinks(plan);
      const saved=await saveWork(owner,client,title,record({...plan,history:visual&&current?current.plan.history:plan.history,dependencies:links.length?links:undefined,discussion:keep?history.slice(-8).map(s=>s.slice(0,2000)):undefined},entry.trim() || (current?'Plan updated':'Workstream created')),current);
      if(n!==generation.current) return;
      setRows([saved,...rows.filter(r=>r.id!==saved.id)]);
      if(current&&reviewedWording.current)settleWording(saved);
      if(forReview){prepareTree(saved);return;}
      setVisual(false);setTab(saved.plan.kind==='tree'&&!saved.plan.objective?'plans':'work');if(saved.plan.objective)setView('Workstreams');setPage('list');
      setFilter(saved.plan.status==='Complete'?'Complete':'Open');
    }catch(e){
      if(n!==generation.current)return;
      if(e instanceof WorkRevisionConflict && visual && current){
        const fresh=await loadWork(owner,client).catch(()=>[]);
        if(n!==generation.current)return;
        const renamed=renamedTree(current,title,fresh);
        if(renamed){
          setCurrent(renamed);
          setTitle(renamed.title);
          setRows(all=>all.map(row=>row.id===renamed.id?renamed:row));
          setError('Renamed elsewhere to “'+renamed.title+'”. Your edits are still here. Review them, then choose Save tree.');
          return;
        }
        const latest=newerTree(current,fresh);
        // Refresh the list, never the revision behind the open draft. A second
        // Save must not overwrite a branch moved during a file transfer.
        if(latest)setRows(all=>all.map(row=>row.id===latest.id&&row.revision<latest.revision?latest:row));
        const kept=keepWording(current,title,plan,fresh);
        markKept(!!kept);
        const linksChanged=JSON.stringify(plan.evidenceLinks??{})!==JSON.stringify(current.plan.evidenceLinks??{});
        if(latest&&linksChanged){
          const advice=kept?' Use Review my wording for your text.':' Copy any other unsaved edits first.';
          setError('Tree changed elsewhere. Your link changes were not saved. Files stay in Evidence.'+advice+
            ' Reopen the tree and check the branch. Choose Link existing evidence to attach a file again.');
          return;
        }
        if(kept){
          setError('Tree changed elsewhere. Only your edited wording is kept in this tab. Reopen the tree and choose Review my wording.');
          return;
        }
        setError('Tree changed elsewhere. Your edits are still here, unsaved. Copy them before reopening My work.');
        return;
      }
      setError(message(e));
    }
    finally{if(n===generation.current)setBusy(false);}
  };
  const connect=async(source:Stream,target:Stream,node:string,task?:string)=>{
    if(busy)return false;
    const n=generation.current;
    setBusy(true);setError('');setNotice(undefined);
    try{
      const next=addDependency(target,source,node,task);
      const saved=await saveWork(owner,client,target.title,record(next,'Linked work to branch'),target);
      if(n!==generation.current)return false;
      setRows(all=>all.map(s=>s.id===saved.id?saved:s));
      setNotice({stream:source.id,text:'Dependency saved.'});
      return true;
    }catch(e){if(n===generation.current)setError(message(e));return false;}
    finally{setBusy(false);}
  };
  const move=async(row:Stream,remove:boolean,asTree=false)=>{
    if(busy)return;
    const n=generation.current;
    setBusy(true);setError('');
    try{
      const saved=await (asTree?moveTree:moveStream)(owner,client,row,remove);
      if(n!==generation.current)return;
      if(asTree&&saved.plan.kind!=='tree')setRows(all=>all.map(r=>r.id===saved.id?saved:r));
      else{
        setRows(remove?rows.filter(s=>s.id!==row.id):[saved,...rows]);
        setBin(remove?[saved,...bin]:bin.filter(s=>s.id!==row.id));
      }
      setPicked(new Set());setReviewId('');setNotice(undefined);
      if(asTree){setVisual(false);setTab('plans');}
      setFilter(!remove&&saved.plan.status==='Complete'?'Complete':'Open');
      setView('Workstreams');setCurrent(undefined);setPage('list');
    }catch(e){if(n===generation.current)setError(message(e));}
    finally{setBusy(false);}
  };
  const agreement=async(stream:Stream,id:string,done:boolean)=>{
    if(busy)return;
    const n=generation.current;
    setBusy(true);setError('');setNotice({stream:stream.id,text:'Saving…'});
    try{
      const updated=changeAgreement(stream.plan,id,done);
      const saved=await saveWork(owner,client,stream.title,updated,stream);
      if(n!==generation.current)return;
      if(saved.id!==stream.id || saved.revision!==stream.revision+1 ||
          !saved.plan.actions.some(a=>a.id===id && a.done===done))
        throw Error('Save not confirmed. Reload the workspace to check.');
      setRows(list=>list.map(row=>row.id===saved.id?saved:row));
      setNotice({stream:stream.id,text:done?'Action completed.':'Action reopened.'});
    }catch(e){
      if(n===generation.current){setNotice(undefined);setError(message(e));}
    }finally{setBusy(false);}
  };
  const choice=(id:string,text:string)=><label className="mw-check" key={id}><input type="checkbox" checked={picked.has(id)} onChange={()=>{
    const next=new Set(picked);if(next.has(id))next.delete(id);else next.add(id);setPicked(next);
  }}/>{text}</label>;
  const openPrivateSource=useCallback((href:string)=>{dialog.current?.close();nav(href);},[]);
  const [destination,visit]=useState<MapTarget>();
  const [recent,setRecent]=useState<{key:string;id:string;focus:string}>();
  const last=recent?.key===layoutKey&&rows.find(r=>r.id===recent.id&&hasLiveTree(r.plan));
  const resume=last&&outline(last.plan).find(n=>n.id===recent?.focus&&n.text.trim());
  const openBranch=(row:Stream,node:string)=>visit({id:row.id,focus:node,evidence:tab==='evidence'});
  useEffect(()=>{
    visit(undefined);setRecent(undefined);
    try{
      const [id,focus]=JSON.parse(sessionStorage.getItem(layoutKey+'.place')||'[]');
      if(id&&focus)setRecent({key:layoutKey,id,focus});
    }catch{ /* Private browsing can disable session storage. */ }
  },[layoutKey]);
  const resumeButton=last&&resume&&<button type="button" className="mw-resume" onClick={()=>openBranch(last,resume.id)}>Resume · {last.title} / {resume.text}</button>;
  const privateFiles=useReviewEvidence(client,owner,page==='list'&&(tab==='plans'||tab==='home'||!!destination)&&rows.some(s=>s.plan.evidenceLinks),openPrivateSource);
  const attachFinding=async(row:Stream,node:string,item:Finding)=>{
    if(busy||!plans.includes(row)||row.plan.deletedOn||row.plan.removedTree||!outline(row.plan).some(n=>n.id===node&&n.text.trim()))
      throw Error('Reopen this workspace to check the branch.');
    const n=generation.current;
    setBusy(true);
    try{
      const folder=findCollection(await loadCollections(owner,client),evidence);
      const match=folder?.plan.collection?.entries.find(f=>f.key===item.key);
      if(n!==generation.current||!match||match.file?.id!==item.file?.id||match.at!==item.at||match.name!==item.name||match.excerpt!==item.excerpt)
        throw Error('This finding changed. Reopen Evidence and check it.');
      const existing=row.plan.evidenceLinks?.[node]||[];
      if(existing.includes(item.key))return;
      const next={...row.plan,evidenceLinks:{...row.plan.evidenceLinks,[node]:[...existing,item.key]}};
      const saved=await saveWork(owner,client,row.title,record(next,'Linked evidence'),row);
      if(n===generation.current)setRows(all=>all.map(s=>s.id===row.id?saved:s));
    }finally{setBusy(false);}
  };
  const reviewLinks=useReviewEvidence(client,owner,(page==='select'||page==='preview')&&rows.some(s=>s.plan.evidenceLinks));
  const startBrief=()=>{
    setAssistant(undefined);setReviewId('');setPicked(new Set());setPage('director');reload();
  };
  const items=approved(rows,picked,reviewLinks);
  const emptyTree=items.some(i=>i.outcome&&!i.branches.length);
  const titleOnly=items.some(i=>!i.outcome&&!i.actions.length&&!i.next&&!i.supports);
  const readyTree=!!plan.outcome?.trim()&&!!plan.conditions?.length;
  const cleanTree=current&&current.plan===plan&&current.title===title&&!entry.trim()&&keep===!!plan.discussion&&(!keep||history===plan.discussion);
  const reviewTree=readyTree?<><PrintWork label="Print A3" paper={()=>treePaper(client,pageFor(title,plan))}/><button type="button" disabled={busy} onClick={()=>{
    if(current&&cleanTree)prepareTree(current);else void save(true);
  }}>{cleanTree?'Present this tree':'Save and present this tree'}</button></>:null;
  const link=links.find(l=>l.id===plan.dashboard);
  const draftStatus=<DraftStatus {...handoff} resolved={()=>{
    setAssistant(undefined);reload(undefined,true);
  }} retry={()=>{if(!assistant)reload(undefined,true);else void journal.flush();}}/>;
  const personal=workSources(rows,owner,customerKey(client));
  const plans=rows.filter(s=>hasLiveTree(s.plan));
  const beside=assistant&&besideLuna&&plans.find(row=>row.id===besideLuna);
  const displayedPlans=beside?[beside,...plans.filter(row=>row!==beside)]:plans;
  const removedTrees=[...bin.filter(s=>s.plan.kind==='tree'),...personal.filter(s=>s.plan.removedTree)];
  const removedWork=bin.filter(s=>s.plan.kind!=='tree');
  const deleteTree=(s:Stream,visualEditor=false)=><DeleteButton key={s.id+'-'+s.revision} label="Lever Tree"
    detail={'Move “'+s.title+'” to Deleted Lever Trees? '+(s.plan.kind==='tree'?
      'Its '+s.plan.actions.length+' meeting actions move with it. ':'The workstream and its actions stay in My work. ')+
      'You can restore the tree and its links. Evidence files stay in place.'+(visualEditor?'':' Unsaved edits will be lost.')}
    remove={()=>void move(s,true,true)}/>;
  const openSource=(id:string)=>{
    const row=personal.find(r=>r.id===id);
    if(row)edit(row);
  };
  const options=plans.flatMap(s=>[...s.plan.steps||[],...(s.plan.conditions||[]).map(c=>({id:c.id,what:c.text}))].map(a=>({key:s.id+'/'+a.id,label:[s.title,a.what,gradeLabel(gradeFor(s.plan,a.id))].filter(Boolean).join(' · ')})));
  const active=personal.filter(s=>s.plan.status!=='Complete');
  const reviewNow=useMemo(()=>reviewWorkspace(rows,owner,customerKey(client)),[rows,owner,client]);
  const strategyHome=tab==='home'&&plans.length>0;
  const phoneHome=compact&&strategyHome;
  const firstAreas=[...areas].sort((a,b)=>Number(b[0]===config.first)-Number(a[0]===config.first));
  const isWork=tab==='work'||(tab==='home'&&!strategyHome);
  const focusedWork=tab==='work'&&plans.some(s=>s.plan.objective);
  const navigation=<nav className={tab==='home'&&!phoneHome?'mw-home mw-nav mw-work-nav':'mw-tabs mw-nav mw-work-nav'} aria-label="Customer workspace">
          {firstAreas.map(([key,label,icon])=><button key={key} data-area={key} aria-label={label}
            aria-pressed={key==='work'?isWork:key==='plans'&&strategyHome||tab===key||(key==='evidence'&&tab==='presentations')} onClick={()=>setTab(key)}>
            <Icon name={icon} size={17}/><span>{label}</span>
          </button>)}
        </nav>;
  const openActions=active.reduce((count,row)=>count+row.plan.actions.filter(a=>!a.done).length,0);
  const dueCount=active.filter(r=>attention(r.plan)).length;
  const togglePrivateAction=async(row:Stream,id:string,done:boolean)=>{
    if(busy||row.plan.kind==='tree')return;
    const n=generation.current;
    setBusy(true);setError('');setNotice({stream:row.id,text:'Saving…'});
    try{
      const action=row.plan.actions.find(a=>a.id===id);
      if(!action)throw Error('Reopen the workstream to check this action.');
      const updated=record({...row.plan,status:!done&&row.plan.status==='Complete'?'Active':row.plan.status,actions:row.plan.actions.map(a=>a.id===id?{...a,done}:a)},(done?'Completed':'Reopened')+' action · '+action.what);
      const saved=await saveWork(owner,client,row.title,updated,row);
      if(n===generation.current){setRows(all=>all.map(r=>r.id===saved.id?saved:r));setNotice({stream:row.id,text:done?'Action completed.':'Action reopened.'});}
    }catch(e){if(n===generation.current){setNotice(undefined);setError(message(e));}}
    finally{setBusy(false);}
  };
  const saveBranch:BranchSave=async change=>{
    if(busy||!current||current.plan!==plan||title!==current.title||!outline(plan).slice(1).some(n=>n.id===change.node))
      throw Error('Save the tree first, then reopen this branch.');
    if(!change.title.trim()||!change.what.trim())throw Error('Give the workstream and the action a name.');
    if(change.start&&change.due&&change.start>change.due)throw Error('Check the start and due dates.');
    const supports=current.id+'/'+change.node;
    const n=generation.current;
    setBusy(true);
    try{
      const fresh=await workspaceRows(owner,client);
      if(n!==generation.current||!fresh.some(t=>t.id===current.id&&t.revision===current.revision&&!t.plan.deletedOn))
        throw Error('The tree has changed. Reopen it to check the branch.');
      const candidates=workSources(fresh,owner,customerKey(client)).filter(s=>s.id!==current.id&&s.plan.supports===supports);
      const row=candidates.find(s=>s.id===change.stream);
      if(change.stream&&(!row||row.revision!==change.revision))throw Error('The workstream changed. Reopen to check it.');
      const base=row?.plan??{...emptyPlan(),supports};
      const prior=base.actions.find(a=>a.id===change.task);
      if(change.task&&!prior)throw Error('Reopen to check the action.');
      if(!row&&candidates.some(r=>r.title.toLowerCase()===change.title.toLowerCase()))throw Error('Use the existing workstream above.');
      const updated={...(prior||newTask()),what:change.what,who:change.who,start:change.start,due:change.due,done:change.done};
      const actions=prior?base.actions.map(a=>a.id===prior.id?updated:a):[...base.actions,updated];
      const status=base.status==='Complete'&&!updated.done?'Active':base.status;
      const saved=await saveWork(owner,client,change.title,record({...base,status,actions},(prior?'Updated':'Added')+' action · '+updated.what),row);
      if(n===generation.current)setRows(all=>[saved,...all.filter(s=>s.id!==saved.id)]);
    }finally{setBusy(false);}
  };
  const visible=personal.filter(s=>filter==='Open'?s.plan.status!=='Complete':filter==='Due'?!!attention(s.plan):s.plan.status===filter);
  const addInlineAction=async(row:Stream)=>{
    const draft=actionDraft;
    if(busy||!draft||draft.stream!==row.id||!draft.what.trim()||row.plan.kind==='tree')return;
    const n=generation.current;
    setBusy(true);setError('');setNotice({stream:row.id,text:'Saving…'});
    try{
      const action={...newTask(),what:draft.what.trim(),who:draft.who.trim(),due:draft.due};
      const updated=record({...row.plan,status:row.plan.status==='Complete'?'Active':row.plan.status,actions:[...row.plan.actions,action]},'Added action · '+action.what);
      const saved=await saveWork(owner,client,row.title,updated,row);
      if(n===generation.current){setRows(all=>all.map(r=>r.id===saved.id?saved:r));setActionDraft(undefined);setNotice({stream:row.id,text:'Action added.'});if(row.plan.status==='Complete')setFilter('Open');}
    }catch(e){if(n===generation.current){setNotice(undefined);setError(message(e));}}
    finally{setBusy(false);}
  };

  return <>
    {createPortal(<dialog className="mw mw-space" aria-label="Client workspace" onClose={onReturn} ref={dialog} onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();if(page!=='edit')back();}}>
      {visual && page==='edit'?<VisualTree base={current} wordingKept={wordingKept} reviewed={()=>{reviewedWording.current=true;}} saveBranch={current&&current.plan===plan&&title===current.title?saveBranch:undefined} initialNode={initialNode} sources={personal} self={current?.id} reviewTree={reviewTree}
        returnNode={returnNode} openSource={(href,node,key)=>{
          if(current&&cleanTree&&launch)rememberTreeSource({owner,client,id:current.id,node,key,fromWork:tab==='work'},href);
          openPrivateSource(href);
        }} saved={!!cleanTree} removal={current&&cleanTree&&plans.some(s=>s.id===current.id)?deleteTree(current,true):undefined}
        owner={owner} history={history} setHistory={setHistory} keep={keep} setKeep={setKeep} privateWork={async(id,text)=>{
        if(!current?.plan.steps?.some(s=>s.id===id))throw Error('Save the tree before linking this step.');
        const supports=current.id+'/'+id;
        if(rows.some(r=>r.plan.supports===supports&&r.plan.actions.some(a=>a.what===text&&!a.done)))throw Error('Already in My work.');
        const n=generation.current;
        setBusy(true);
        try{
          const saved=await saveWork(owner,client,text.slice(0,120),{...emptyPlan(),supports,actions:[{...newTask(),what:text}]});
          if(n===generation.current)setRows(r=>[saved,...r]);
        }finally{setBusy(false);}
      }} client={client} title={title} setTitle={setTitle} plan={plan} patch={patch} busy={busy} save={()=>void save()} fromForm={visualOrigin.current==='form'} back={()=>{
        setVisual(false);
        const origin=visualOrigin.current;
        if(origin==='form')return;
        back();
        if(origin)visit(origin);
      }} error={error}/>:<>
      <header ref={el=>{if(el)el.inert=!!assistant&&compact&&ready&&page==='list';}}><div><small>{page==='preview'?'CLIENT PREVIEW':'CLIENT WORKSPACE · PRIVATE'}</small><h2>{client||'Clients'}</h2></div>
      {client&&owner&&page==='list'&&<button ref={launchLuna} type="button" disabled={!ready||busy} className={focusedWork?"wa-launch mw-general":"wa-launch"} title={focusedWork?"General workspace chat":undefined} aria-label="Luna" aria-expanded={!!assistant} onClick={()=>assistant?closeAssistant():(offer(undefined),setAssistant('Ask'))}>{focusedWork&&compact?null:compact?(session.history.length||session.draft.input?'Continue with Luna':'Work with Luna'):'Luna'}</button>}
      {client&&page==='list'&&<button type="button" aria-label="Switch client" className="mw-switch" disabled={busy} onClick={chooseClients}>{compact?'Switch':'Switch client'}</button>}
      <button disabled={busy} onClick={back} aria-label={compact&&page==='list'&&client&&tab==='home'?'Exit workspace':undefined}>{compact&&page==='list'&&client&&tab==='home'?'Exit':page==='list'?(tab==='home'||!client||!owner?'Exit workspace':'Close'):page==='edit'?'Cancel':'Back'}</button></header>
      {!owner?<p>Sign in to manage your work.</p>:!client?<section className="mw-choose">
        <div className="mw-client-heading"><h3>Your clients</h3><button className="mw-main" type="button" onClick={()=>{setAddingClient(!addingClient);setError('');}}>{addingClient?'Cancel':'+ Add client'}</button></div>
        {addingClient&&<form className="mw-new-client" onSubmit={e=>{e.preventDefault();void createClient();}}>
          <label>Client name<input autoFocus required value={clientName} onChange={e=>setClientName(e.target.value)} placeholder="Company name"/></label>
          <label>Site or location (optional)<input value={clientSite} onChange={e=>setClientSite(e.target.value)} placeholder="Site name or location"/></label>
          <button className="mw-main" type="submit" disabled={busy||!clientName.trim()}>{busy?'Creating…':'Create client workspace'}</button>
        </form>}
        {error&&<p role="alert">{error}</p>}
        {!customers?<p>Loading customers…</p>:customers.length?customers.map(c=><button type="button" key={c} onClick={()=>{
            if(workspaceRequest)workspaceRequest.current=true;
            setActiveClient(c);
          }}>{c}<Icon name="chevron" size={18}/></button>):!addingClient&&<p>Add a client to get started.</p>}
      </section>:page==='list'?<>
        {ready&&destination&&<MapWindow key={layoutKey} destination={destination} remember={(id,focus)=>{
            setRecent({key:layoutKey,id,focus});
            try{sessionStorage.setItem(layoutKey+'.place',JSON.stringify([id,focus]));}catch{ /* Keep it for this session. */ }
          }} owner={owner} client={client}
          rows={rows} files={privateFiles} close={()=>visit(undefined)}
          successor={s=>{
            const draft=nextStage(s);
            setTab('plans');edit(undefined,true);setTitle(s.title.slice(0,96)+' · Next stage');setPlan(draft);setVisual(true);
          }}
          created={fresh=>setRows(old=>[fresh,...old.filter(s=>s.id!==fresh.id)])}
          edit={s=>{
            edit(s,true);
            visualOrigin.current={id:s.id,focus:last&&last.id===s.id&&resume?resume.id:'purpose',evidence:destination.evidence};
            setVisual(true);
          }}/>}
        {ready&&assistant&&<WorkspaceLuna reviewLink={edge=>visit({id:edge.parent,focus:edge.branch,join:edge})} showTree={showTree} draftStatus={draftStatus} checkpoint={checkpoint} storageIssue={storageIssue} studio={studio} persist={async draft=>{
          if(busy)throw Error('Save in progress.');
          const n=generation.current;
          setBusy(true);
          try{
            const saved=await saveDraft(owner,client,draft);
            if(n===generation.current){
              const update=saved.plan.collection?setStudio:setRows;
              update(all=>[saved,...all.filter(s=>s.id!==saved.id)]);
            }
            return saved;
          }finally{if(n===generation.current)setBusy(false);}
        }} key={JSON.stringify([layoutKey,session.objective])} initial={assistant} go={href=>{setAssistant(undefined);dialog.current?.close();nav(href);}} session={session} areas={areas} rows={rows} client={client} owner={owner} area={areas.find(a=>a[0]===tab)?.[1]||(tab==='presentations'?'Presentations':'Overview')}
          config={config} apply={applyLayout} close={closeAssistant} refresh={()=>reload()} create={text=>{setAssistant(undefined);dialog.current?.close();onAsk(text);}}
          open={({row,node,branch})=>{edit(row,branch||row.plan.kind==='tree');if(branch||row.plan.kind==='tree'){focusBranch(node||'');setVisual(true);}}}/>}
        <div ref={el=>{if(el)el.inert=busy||!!assistant&&(compact||!!session.objective)&&ready;}}>
        {ready&&!assistant&&(handoff.delivery==='conflict'||(continuation&&handoff.delivery==='local'))&&draftStatus}
        {!assistant&&storageIssue&&<p role="alert">{storageIssue}</p>}
        {ready&&!assistant&&continuation&&(tab==='home'||tab==='work'&&!continuation.session.objective)&&<button type="button" className="mw-resume"
          onClick={()=>{
            const thread=continuation.session;
            if(thread.objective){setTab('work');switchThread(thread);}
            else setActiveThread(thread);
            offer(undefined);setAssistant('Ask');
          }}>
          Continue with Luna · {continuation.session.item?.title||'Workspace chat'} · {new Date(continuation.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}
        </button>}
        {tab==='home'&&ready&&!strategyHome&&<div className="wa-pulse"><small>Private briefing</small>
          {config.cards.slice(0,3).map(k=><button key={k} onClick={()=>setAssistant('Briefing')}><b>{reviewNow.buckets[k].length}</b>{sections[k]}</button>)}
          <button onClick={()=>setAssistant('Briefing')}>Open briefing →</button>
        </div>}
        {phoneHome&&<section className="wa-recent">
          <h3>Recent Lever Trees</h3>
          {resumeButton}
          {plans.slice(0,3).map(row=><article key={row.id}>
            <div><button type="button" disabled={!row.plan.outcome?.trim()} onClick={()=>openBranch(row,'purpose')}>{row.title}</button>
            <small>{row.plan.outcome||'Tree in progress'}</small></div>
            <button type="button" aria-label="Edit tree" title={'Edit tree · '+row.title} onClick={()=>{edit(row,true);setVisual(true);}}><Icon name="route" size={20}/></button>
          </article>)}
          {plans.length>3&&<button type="button" onClick={()=>setTab('plans')}>See all {plans.length} trees</button>}
        </section>}
        {phoneHome?<details className="wa-browse mw-home"><summary>Browse workspace</summary>{navigation}</details>:navigation}
        {ready&&(tab==='documents'||tab==='artifacts'||tab==='presentations')&&
          <WorkspaceOutputs key={JSON.stringify([owner,client,tab])} rows={[...studio,...rows]} owner={owner} client={client}
            saved={tab==='documents'?row=>setStudio(all=>[row,...all.filter(s=>s.id!==row.id)]):undefined}/>}
        {tab==='evidence'||tab==='presentations'?<><div className="mw-tools">
          <button aria-pressed={tab==='evidence'} onClick={()=>setTab('evidence')}>Findings</button>
          <button aria-pressed={tab==='presentations'} onClick={()=>setTab('presentations')}>Presentations</button>
        </div><Findings plans={plans} attach={attachFinding} openTree={openBranch} key={tab} owner={owner} client={client}
          presentations={tab==='presentations'} go={href=>{dialog.current?.close();nav(href);}}/></>:tab!=='plans' && !strategyHome && !isWork?<CustomerFiles key={tab} tab={tab as Exclude<typeof tab,'home'|'work'|'plans'|'presentations'>} owner={owner} client={client}
          onWalk={()=>{dialog.current?.close();onWalk();}} onFile={()=>{dialog.current?.close();onFile();}} ask={prompt=>{dialog.current?.close();onAsk(prompt);}} go={href=>{dialog.current?.close();nav(href);}}/>:!ready?(error?<button onClick={()=>reload()}>Retry</button>:<p>Loading workspace…</p>):phoneHome?<div className="mw-launch"><details className="mw-options"><summary>Present or prepare a client pack</summary>
          <div className="mw-tools">
            <button type="button" onClick={()=>visit({present:true})}>Present</button>
            <button onClick={startBrief}>Client pack</button>
            <button onClick={()=>{setPicked(new Set());setPage('select');}}>Client review</button>
          </div></details></div>:tab==='plans'||strategyHome?<>
          <div className="mw-launch">
            {plans.length>0&&<>
              <button type="button" className="mw-main" onClick={()=>visit({all:true})}>All trees</button>
              <button type="button" onClick={()=>visit({present:true})}>Present</button>
            </>}
            {!plans.length&&<button className="mw-main" onClick={()=>writeTree()}>Create with Luna</button>}
            <button onClick={()=>edit(undefined,true)}>+ New Lever Tree</button>
            {plans.length>0&&<details className="mw-options"><summary>More</summary><div className="mw-tools">
              <button type="button" onClick={()=>visit({})}>Strategy map</button>
              <button onClick={()=>writeTree()}>Create with Luna</button>
              <button onClick={()=>setAssistant('Briefing')}>Open briefing →</button>
              <button onClick={startBrief}>Client pack</button>
              <button onClick={()=>{setPicked(new Set());setPage('select');}}>Client review</button>
            </div></details>}
          </div>
          {resumeButton}
          {!plans.length && <p>Build a plan from a business purpose, the conditions for success and tangible steps. Your private actions stay in My work.</p>}
          {!!removedTrees.length&&<details className="dep-trash"><summary>Deleted Lever Trees ({removedTrees.length})</summary>
            {removedTrees.map(row=><p key={row.id} role="group" aria-label={row.title}>{row.title}
              <button type="button" disabled={busy} onClick={()=>void move(row,false,true)}>Restore Lever Tree</button></p>)}
          </details>}
          {displayedPlans.map(s=><section className="mw-plan-page" key={s.id} tabIndex={-1}>
            <div className="mw-tree-heading">
              <div><small>Lever Tree</small><h3><button type="button" disabled={!s.plan.outcome?.trim()} onClick={()=>openBranch(s,'purpose')}>{s.title}</button></h3><p>{s.plan.outcome||'Tree in progress'}</p>
                {s.plan.target&&<button type="button" onClick={()=>visit({id:s.id,maturity:true})}>{levelText(s.plan)}</button>}
                {!!openBlocks(s.plan).length&&<button className="tp-alert" type="button" onClick={()=>visit({id:s.id,blocked:true})}>Show blockers · {openBlocks(s.plan).length}</button>}</div>
              <div className="mw-tools">
                <button className="mw-main" onClick={()=>{edit(s,true);setVisual(true);}}>Edit tree</button>
                {s.plan.outcome&&!!s.plan.conditions?.length&&<PrintWork label="Print A3" paper={()=>treePaper(client,pageFor(s.title,s.plan))}/>}
                <details className="mw-options"><summary>Tree options</summary><div className="mw-tools">
                  <button onClick={()=>edit(s,true)}>Tree details</button>
                  <button type="button" onClick={()=>visit({id:s.id,maturity:true})}>Maturity goal</button>
                  <button type="button" onClick={()=>visit({id:s.id,blocked:true})}>Manage blockers</button>
                  <button disabled={!s.plan.outcome} onClick={()=>{
                    setPicked(new Set([s.id,s.id+'-tree',...(s.plan.conditions||[]).map(c=>s.id+'-branch-'+c.id)]));
                    setPage(!s.plan.conditions?.length||s.plan.situation||s.plan.evidenceLinks||s.plan.grades||s.plan.dependencies?.length||supportingWork(s.plan,personal,s.id).length?'select':'preview');
                  }}>Preview for client</button>
                  <button type="button" disabled={busy} onClick={()=>void chooseObjective(s,!s.plan.objective).catch(()=>{})}>{s.plan.objective?'Unpin from My objectives':'Add to My objectives'}</button>
                  {deleteTree(s)}
                </div></details>
              </div>
            </div>
            {compact?<div className="mw-read-tree" role="group" aria-label={s.title}>
              {outline(s.plan).filter(n=>n.text.trim()).map(n=>{
                const linked=(s.plan.evidenceLinks?.[n.id]||[]).flatMap(key=>privateFiles.get(key)??[]);
                return <div key={n.id} className={n.key.includes('.')?'mw-subpoint':''}>
                  <button type="button" onClick={()=>openBranch(s,n.id)}>
                    <span>{n.id==='purpose'?'Goal':n.key}</span><strong>{n.id==='purpose'?'Review purpose':n.text}{!!openBlocks(s.plan,n.id).length&&<small className="tp-alert"> · Blocked</small>}</strong><span aria-hidden="true">›</span>
                  </button>
                  {!!linked.length&&<button className="mw-proof" type="button" aria-label={'Evidence for '+n.text} onClick={()=>showProof(document,linked)}>
                    {linked.length} {linked.length===1?'finding':'findings'}</button>}
                </div>;
              })}
              {s.plan.outcome&&!!s.plan.conditions?.length&&<PaperPreview>
                <Sheet client={client} page={pageFor(s.title,s.plan,privateFiles)}/>
              </PaperPreview>}
            </div>:s.plan.outcome&&!!s.plan.conditions?.length&&<Sheet client={client} page={pageFor(s.title,s.plan,privateFiles)}/>}
            {s.plan.situation&&<details className="dep-support"><summary>Context and review notes</summary><p className="dep-notes">{s.plan.situation}</p></details>}
            <AttachedWork row={s} sources={personal} open={openSource}/>
            <SupportingWork plan={s.plan} sources={personal} self={s.id} open={openSource}/>
            {s.plan.kind==='tree' && s.plan.actions.length>0 && <details className="mw-agreements">
              <summary>Meeting actions · {s.plan.actions.filter(a=>!a.done).length} open of {s.plan.actions.length}</summary>
              {s.plan.actions.map(a=>{
                const condition=s.plan.conditions?.find(c=>c.id===a.condition);
                return <label className="mw-check" key={a.id}>
                  <input type="checkbox" checked={a.done} disabled={busy}
                    onChange={e=>void agreement(s,a.id,e.target.checked)}/>
                  <span>{a.what}<small>{[a.done?'Complete':'Open',a.who,a.due&&date(a.due),condition?.text].filter(Boolean).join(' · ')}</small></span>
                </label>;
              })}
              {notice?.stream===s.id && <p role="status">{notice.text}</p>}
            </details>}
          </section>)}
        </>:<>
          <h3 className="mw-work-title">My work</h3>
          {isWork&&(!planning||view==='Workstreams')&&<Objectives key={layoutKey} client={client}
            edit={(row,node)=>{edit(row,true);if(node)returnToEvidence(node);setVisual(true);}}
            trees={plans} busy={busy||!!assistant} open={openBranch} set={chooseObjective} discuss={discussObjective} focus={row=>{
              const node=threads.get(row.id)?.node;
              if(!node||node==='purpose')return '';
              const branch=outline(row.plan).find(n=>n.id===node);
              return branch?branch.key+' · '+branch.text:'Previous branch unavailable';
            }} input={id=>threads.get(id)?.draft.input||''} write={writeObjective} conflict={handoff.delivery==='conflict'}
            paused={id=>{
              const thread=threads.get(id);
              return !!(thread?.item?.dirty||thread?.draft.input.trim());
            }}
            draft={proposal=>{
              edit(undefined,true);setTitle(proposal.title);
              setPlan(populate({...emptyPlan(),kind:'tree',objective:true},proposal));setVisual(true);
            }}/>}
          {isWork&&!planning&&resumeButton}
          <details className="mw-planning" open={planning} onToggle={e=>setPlanning(e.currentTarget.open)}>
            <summary>Workstreams and dates <span>{active.length} active · {openActions} open action{openActions===1?'':'s'}</span></summary>
          {view==='Workstreams'&&filter==='Open'&&<WorkFocus personal={personal} trees={plans} edit={s=>edit(s)}
            busy={busy} done={(s,a)=>void togglePrivateAction(s,a.id,true)} open={openBranch}
            show={(tree,blocked)=>visit({id:tree.id,blocked,maturity:!blocked})}/>}
          <div className="mw-delivery-heading">
            <div className="mw-delivery-controls"><button className="mw-main" onClick={()=>edit()}>+ New workstream</button><button onClick={()=>edit(undefined,false,true)}>Start with Luna</button><button onClick={startBrief}>Client pack</button></div>
          </div>
          <div className="mw-delivery-bar">
            <div role="group" aria-label="My work view" className="mw-views">
              {(['Workstreams','Calendar','Gantt'] as const).map(v=><button key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}
            </div>
            {view==='Workstreams'&&<div className="mw-delivery-controls"><label className="mw-status-filter">Status<select aria-label="Workstream status" value={filter} onChange={e=>setFilter(e.target.value)}>{['Open','Due','Waiting','Complete'].map(f=><option key={f} value={f}>{f} ({f==='Open'?active.length:f==='Due'?dueCount:personal.filter(r=>r.plan.status===f).length})</option>)}</select></label>
            <details className="mw-options"><summary>More</summary>
            {visible.length>0&&<PrintWork label="Print workstreams" paper={()=>workPaper(client,'My work · '+filter,visible)}/>}
            {!!personal.length&&<button onClick={()=>{setPicked(new Set());setPage('select');}}>Client review</button>}</details></div>}
          </div>
          {view!=='Workstreams'?<Planner rows={personal} view={view} owner={owner} client={client}
            saved={row=>setRows(all=>all.map(s=>s.id===row.id?row:s))} edit={edit}/>:<>
          {!!removedWork.length&&<details><summary>Deleted workstreams ({removedWork.length})</summary>
            {removedWork.map(row=><p key={row.id}>{row.title} · {row.plan.actions.length} actions{' '}
              <button type="button" onClick={()=>void move(row,false)}>Restore workstream</button></p>)}
          </details>}
          {!personal.length&&!plans.length&&<div className="mw-strategy-strip"><Icon name="route" size={20}/><div><b>Business priorities</b><span>Define your purpose and conditions for success</span></div><button onClick={()=>{setTab('plans');edit(undefined,true);}}>Create a Lever Tree</button></div>}
          {!personal.length?null:!visible.length?<p>No matching workstreams.</p>:
          <div className="mw-list">{visible.map(s=><article className="mw-work-card" key={s.id}>
            <button className="mw-row" onClick={()=>edit(s)}>
              <span><small>{s.plan.status} <strong>{attention(s.plan)}</strong></small><b>{s.title}</b></span>
              <span>{s.plan.next}{s.plan.supports && <small>{options.find(o=>o.key===s.plan.supports)?.label}</small>}</span>
              <span>{s.plan.review?'Review '+date(s.plan.review):''}<small>{!s.plan.actions.length?'No actions':<>{s.plan.actions.length} {s.plan.actions.length===1?'action':'actions'} · {s.plan.actions.filter(a=>!a.done).length} open · {s.plan.actions.filter(a=>a.done).length} done</>}</small></span>
            </button>
            <div className="mw-work-actions">
              {s.plan.actions.map(a=><label className="mw-check" key={a.id}><input type="checkbox" checked={a.done} disabled={busy} onChange={e=>void togglePrivateAction(s,a.id,e.target.checked)}/><span>{a.what}<small>{[a.who,a.due&&date(a.due)].filter(Boolean).join(' · ')}</small></span></label>)}
              <button type="button" onClick={()=>setActionDraft(actionDraft?.stream===s.id?undefined:{stream:s.id,what:"",who:"",due:""})}>{actionDraft?.stream===s.id?"Cancel action":"+ Add action"}</button>
              {notice?.stream===s.id&&<small role="status">{notice.text}</small>}
            </div>
            {actionDraft?.stream===s.id&&<form className="mw-inline-action" onSubmit={e=>{e.preventDefault();void addInlineAction(s);}}>
              <label>Action<input autoFocus required value={actionDraft.what} onChange={e=>setActionDraft({...actionDraft,what:e.target.value})} placeholder="What needs doing?"/></label>
              <FieldWriter label="Action" value={actionDraft.what} apply={what=>setActionDraft({...actionDraft,what})} key={actionDraft.stream}/>
              <label>Owner<input value={actionDraft.who} onChange={e=>setActionDraft({...actionDraft,who:e.target.value})} placeholder="Who is responsible?"/></label>
              <label>Due date<input type="date" value={actionDraft.due} onChange={e=>setActionDraft({...actionDraft,due:e.target.value})}/></label>
              <button type="submit" className="mw-main" disabled={busy||!actionDraft.what.trim()}>Save action</button>
            </form>}
            <ConnectWork source={s} trees={plans} busy={busy}
              save={(target,node,task)=>connect(s,target,node,task)}
              open={(target,node)=>{edit(target,true);focusBranch(node);setVisual(true);}}/>
            {s.plan.supports&&plans.some(p=>p.id===s.plan.supports?.split('/')[0])&&<button type="button" className="mw-linked-tree" onClick={()=>{const linked=plans.find(p=>p.id===s.plan.supports?.split('/')[0]);if(linked){edit(linked,true);focusBranch(s.plan.supports?.split('/')[1]||'');setVisual(true);}}}>Open linked Lever Tree</button>}
          </article>)}</div>}
          </>}
          </details>
        </>}
        </div>
        {error && ready && (tab==='plans'||isWork) && <button disabled={busy} onClick={()=>reload()}>Reload workspace</button>}
      </>:page==='write'?<TreeWriter client={client} request={request} apply={draft=>{
        edit(undefined,true);setTitle(draft.title);setPlan(populate({...emptyPlan(),kind:'tree'},draft));setVisual(true);
      }}/>:page==='director'?ready?<DirectorReview key={JSON.stringify([owner,client])} owner={owner} client={client} rows={rows}
        tree={s=>{setTab(s.plan.kind==='tree'?'plans':'work');prepareTree(s);}}
        edit={s=>{setTab('work');edit(s);}}
        show={view=>{if(review.current&&!review.current.closed)review.current.close();review.current=view;}}/>:
        error?<button onClick={()=>reload()}>Retry</button>:<p>Loading workspace…</p>:page==='edit'?<form onSubmit={e=>{e.preventDefault();void save();}}>
        <fieldset disabled={busy}>
        {plan.kind==='tree'&&!current&&!title&&!plan.situation&&!plan.outcome&&!plan.conditions?.length&&<button type="button" onClick={()=>writeTree()}>Create with Luna</button>}
        <label>{plan.kind==='tree'?'Plan name':'Workstream name'}<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Dough weights"/></label>
        {plan.kind!=='tree' && <div className="mw-tabs">
          <button type="button" aria-pressed={!tree} onClick={()=>setTree(false)}>My actions</button>
          {!plan.removedTree&&<button type="button" aria-pressed={tree} onClick={()=>setTree(true)}>Lever Tree</button>}
        </div>}
        {tree&&plan.kind!=='tree'&&!plan.conditions?.length&&!plan.outcome&&<p>This builds a new tree for this workstream. To use an existing one, save your work and choose Link to Lever Tree on the workstream.</p>}
        {tree?<><button type="button" className="mw-main" onClick={()=>{visualOrigin.current="form";setVisual(true);}}>Edit tree</button>{reviewTree}{readyTree?<Sheet client={client} page={pageFor(title,plan)}/>:<p>Add the purpose and a condition to see your tree here.</p>}<LeverPlan owner={owner} client={client} plan={plan} patch={patch}/>{current&&plans.some(s=>s.id===current.id)&&deleteTree(current)}</>:<>
        <button type="button" className="mw-main" onClick={()=>setDiscuss(!discuss)}>{discuss?'Hide Luna':'Ask Luna'}</button>
        <PrintWork label="Print workstream" paper={()=>workPaper(client,'My work',[{title,plan}])}/>
        {discuss&&<div className="mw-discuss"><TreeTalk draft={workDraft} book={{client,patch,keep,setKeep}} selected="" plan={plan} title={title} history={history} setHistory={setHistory}
          work={{entry,apply:(after,name,progress)=>{
            remember({plan,title,entry,after,name,progress});setPlan(after);setTitle(name);setEntry(progress);
          }}}
          undo={before&&before.after===plan&&before.name===title&&before.progress===entry?()=>{
            setTitle(before.title);setPlan(before.plan);setEntry(before.entry);remember(undefined);
          }:undefined}/></div>}
        {current&&branchLinks({...current,plan},plans).map(({tree,node,item})=>
          <p className="dep-context" key={JSON.stringify([tree.id,node.id,item.ref.task])}>
            <b>{tree.title} › {node.key} · {node.text}</b><br/>{item.ref.task?item.title:'Whole workstream'} · {item.state}
          </p>)}
        <Materials items={plan.materials||[]}/>
        <label>My next step<input value={plan.next} onChange={e=>patch({next:e.target.value})}/></label>
        <FieldWriter label="Next step" value={plan.next} apply={next=>patch({next})}/>
        <div className="mw-pair"><label>Status<select value={plan.status} onChange={e=>patch({status:e.target.value as Plan['status']})}>{states.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Review date<input type="date" value={plan.review} onChange={e=>patch({review:e.target.value})}/></label></div>
        {(!!options.length || plan.supports) && <label>Business step this work supports (private link)<select value={plan.supports||''} onChange={e=>patch({supports:e.target.value})}>
          <option value="">Independent work</option>
          {plan.supports && !options.some(o=>o.key===plan.supports) && <option value={plan.supports}>Step unavailable</option>}
          {options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
        </select></label>}
        <h3>Actions</h3>
        {!plan.actions.length&&<p>No actions added.{plan.review?' The review on '+date(plan.review)+' is a calendar reminder.':''}</p>}
        {plan.actions.map(a=><section key={a.id}>
          {!!plan.conditions?.length && <label>What needs to be true<select value={a.condition||''} onChange={e=>task(a.id,{condition:e.target.value})}><option value="">Independent action</option>{plan.conditions.map(c=><option value={c.id} key={c.id}>{c.text}</option>)}</select></label>}
          <label>Action<input required value={a.what} onChange={e=>task(a.id,{what:e.target.value})}/></label>
          <FieldWriter label="Action" value={a.what} apply={what=>task(a.id,{what})}/>
          <label>Owner<input value={a.who} placeholder="Me or a name" onChange={e=>task(a.id,{who:e.target.value})}/></label>
          <div className="mw-pair"><label>Start date<input type="date" value={a.start||''} onChange={e=>task(a.id,{start:e.target.value})}/></label>
          <label>Due date<input type="date" value={a.due} onChange={e=>task(a.id,{due:e.target.value})}/></label></div>
          <label className="mw-check"><input type="checkbox" checked={a.done} onChange={e=>task(a.id,{done:e.target.checked})}/>Done</label>
          {current?.plan.actions.some(t=>t.id===a.id)?<DeleteButton label="action"
            detail={'Remove “'+a.what+'” from the tracker and schedule? Save the workstream to apply. You can restore the action later.'}
            remove={()=>setPlan(deleteTask(plan,a.id))}/>:<button type="button" onClick={()=>patch({actions:plan.actions.filter(t=>t.id!==a.id)})}>Remove draft</button>}
        </section>)}
        <button type="button" onClick={()=>patch({actions:[...plan.actions,newTask()]})}>+ Add action</button>
        <DeletedActions plan={plan} restore={setPlan}/>
        <p>Owners are recorded here. Nobody is notified.</p>
        <label>Finding<textarea value={plan.finding||''} placeholder="What did you establish?" onChange={e=>patch({finding:e.target.value})}/></label>
        <FieldWriter label="Finding" value={plan.finding||''} apply={finding=>patch({finding})}/>
        <TreeEvidence owner={owner} client={client} plan={plan} patch={patch} node="work"/>
        <label>Progress update<textarea value={entry} onChange={e=>setEntry(e.target.value)} placeholder="What happened today?"/></label>
        <FieldWriter label="Progress update" value={entry} apply={setEntry}/>
        <label>Private notes<textarea value={plan.note} onChange={e=>patch({note:e.target.value})}/></label>
        <label>Linked dashboard<select value={plan.dashboard} onChange={e=>patch({dashboard:e.target.value})}>
        <option value="">No dashboard</option>{plan.dashboard && !link && <option value={plan.dashboard}>Dashboard unavailable</option>}{links.map(l=><option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        {link && <button type="button" onClick={()=>{if(!current || title!==current.title || entry || plan!==current.plan){setError('Save changes before opening the dashboard.');return;}dialog.current?.close();nav(link.href);}}>Open dashboard</button>}
        {current&&<DeleteButton key={current.id} label="workstream"
          detail={'Move “'+current.title+'” and its '+current.plan.actions.length+' actions to Deleted workstreams? Unsaved edits will be lost. Its own tree moves with it. Separate trees and evidence stay in place.'}
          remove={()=>void move(current,true)}/>}</>}
        <button type="submit" className="mw-main">{busy?'Saving…':plan.kind==='tree'?'Save Lever Tree':'Save workstream'}</button>
        {!!plan.history.length && <><h3>Activity</h3>{plan.history.map((h,i)=><p key={i}><small>{new Date(h.at).toLocaleString('en-GB')}</small>{h.text}</p>)}</>}
        </fieldset>
      </form>:page==='select'?<>
        {reviewId?<p>Choose the evidence, grades, actions and dependencies to show on this tree. The preview stays private until you approve it.</p>:<p>Select the plans to show. Each selected condition includes its tangible steps. Review the preview before presenting. Select current context, grades, evidence and your own actions separately. Notes and history stay private.</p>}
        {(reviewId?rows.filter(r=>r.id===reviewId):tab==='plans'||strategyHome?plans:personal.concat(plans.filter(p=>!personal.includes(p)))).map(s=><section key={s.id}>{reviewId?<h3>{s.title}</h3>:choice(s.id,s.title+' · '+s.plan.status)}
          {picked.has(s.id) && <>{!!s.plan.outcome && (reviewId?<p>{s.plan.outcome}</p>:choice(s.id+'-tree','Lever Tree · '+s.plan.outcome))}
          {s.plan.outcome && picked.has(s.id+'-tree') && <div>
            {s.plan.situation && choice(s.id+'-now','Now · '+s.plan.situation)}
            {s.plan.conditions?.map(c=>choice(s.id+'-branch-'+c.id,c.text+' · '+(s.plan.steps||[]).filter(a=>a.condition===c.id).length+' steps'))}
            {s.plan.grades&&outline(s.plan).map(node=>{
              const parent=s.plan.steps?.find(a=>a.id===node.id)?.condition||node.id;
              const grade=gradeFor(s.plan,node.id);
              if(!grade||!picked.has(s.id+'-branch-'+parent))return null;
              return choice(s.id+'-grade-'+node.id,'Show grade '+node.key+' · '+gradeLabel(grade)+' · '+grade.day);
            })}
            {reviewId&&<><h3>Linked evidence</h3>
              {!Object.values(s.plan.evidenceLinks||{}).some(keys=>keys.length)&&<p>No evidence linked yet. Go back and open Evidence on a condition or step to link a file.</p>}
            </>}
            {reviewBranchWork(s,rows,picked).map(w=>choice(w.key,'Show work · '+w.label))}
            {reviewDependencies(s,rows,picked).map(dep=>choice(dep.key,'Show dependency · '+dep.label))}
            <ReviewChoices row={s} links={reviewLinks} picked={picked} choice={choice}/>
          </div>}{supportText(rows,s)&&choice(s.id+'-supports','Supports · '+supportText(rows,s))}{s.plan.next && choice(s.id+'-next','Next step · '+s.plan.next)}{s.plan.actions.map(a=>choice(s.id+'-'+a.id,[a.what,a.who,a.start&&'From '+a.start,a.due,a.done?'Complete':'Open'].filter(Boolean).join(' · ')))}</>}
        </section>)}
        {emptyTree&&<p role="status">Choose a condition to include its steps and linked evidence.</p>}
        {titleOnly&&<p role="status">Choose the Lever Tree, a next step, a business need or an action to show for each workstream.</p>}
        <button className="mw-main" disabled={!items.length||emptyTree||titleOnly} onClick={()=>setPage('preview')}>Preview selection</button>
      </>:<>
        <PrintWork label="Print selection" paper={()=>selectionPaper(client,items)}/>
        {items.map(item=><section key={item.title}><small>{item.status}</small><h3>{item.title}</h3>{item.outcome && <Sheet client={client} page={item}/>}
          {item.situation&&<p>Where we are now · {item.situation}</p>}
          {item.supports&&<p>Supports · {item.supports}</p>}{item.next && <p>Next step · {item.next}</p>}{!!item.branchWork?.length&&<div className="dep-approved"><h4>Work by branch</h4>{item.branchWork.map((a,i)=><p key={i}>{a}</p>)}</div>}{!!item.dependencies?.length&&<div className="dep-approved"><h4>Dependencies</h4>{item.dependencies.map((a,i)=><p key={i}>{a}</p>)}</div>}{item.actions.map((a,i)=><p key={i}>{a}</p>)}</section>)}
        <button className="mw-main" onClick={()=>{
          if(review.current && !review.current.closed)review.current.close();
          const meetingRows=new Map(rows.filter(s=>picked.has(s.id)).map(s=>[s.title,s]));
          const generationAtOpen=generation.current;
          review.current=present(client,items,async(name,text,who,due,branch)=>{
            const source=meetingRows.get(name);
            if(!source || generation.current!==generationAtOpen || source.plan.status==='Complete') throw Error('Reopen first.');
            const condition=source.plan.conditions?.filter(c=>picked.has(source.id+'-branch-'+c.id))[branch]?.id;
            const action=who?{...newTask(),what:text,who,due,condition}:undefined;
            const updated=action?{...source.plan,actions:[...source.plan.actions,action]}:source.plan;
            const saved=await saveWork(owner,client,name,record(updated,who?'Meeting action for '+who+' — '+text:'Meeting update — '+text),source);
            meetingRows.set(name,saved);
            if(generation.current===generationAtOpen){
              setRows(list=>list.map(row=>row.id===saved.id?saved:row));
              if(action)setPicked(before=>new Set([...before,saved.id+'-'+action.id]));
            }
          });
          if(!review.current)setError('Allow pop-ups to open the client review.');
        }}>Approve and present</button>
      </>}
      {error && !(page==='list' && (tab==='files'||tab==='site')) && <p role="alert">{error}</p>}
    </>}</dialog>,document.body)}
  </>;
}
