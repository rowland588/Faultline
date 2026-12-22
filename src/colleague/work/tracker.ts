import {requestDay} from './briefing';
import {supabase} from '../../cloud/client';
import {activeClientNow} from '../../lib/activeClient';
import {customerKey} from '../../lib/customers';
import {todayISO} from '../../lib/weeks';

export const states=['Active','Waiting','Complete'] as const;
export type Condition={id:string;text:string};
export type Task={start?:string;condition?:string;id:string;what:string;who:string;due:string;done:boolean};
export type Step={parent?:string;id:string;condition:string;what:string};
type RemovedTree=import('./treeProgress').Progress & Pick<Plan,'outcome'|'conditions'|'steps'|'layout'|'grades'|'situation'|'dependencies'|'evidenceLinks'|'readings'> & {at:string};
export type Plan=import('./treeProgress').Progress & {objective?:boolean;handoffs?:{document:string;node:string;who:string;due:string;status:string;at:string}[];readings?:import('./branchResults').Reading[];sourceRefs?:import('./workspaceLinks').SourceRef[];removedTree?:RemovedTree;dependencies?:import('./dependencies').WorkLink[];deletedOn?:string;deletedActions?:Task[];finding?:string;grades?:Record<string,import("./grade").Grade>;evidenceLinks?:Record<string,string[]>;collection?:import('./collection').Collection;pins?:import('./continuity').Pin[];discussion?:string[];materials?:import('./workAdvice').Material[];supports?:string;kind?:'tree'|'work';layout?:import('./Sheet').Layout;steps?:Step[];situation?:string;outcome?:string;conditions?:Condition[];status:typeof states[number];next:string;review:string;note:string;dashboard:string;actions:Task[];history:{at:string;text:string}[]};
export type Stream={id:string;owner_id:string;customer:string;title:string;revision:number;plan:Plan};
// A workstream can own a Lever Tree without becoming a standalone tree.
// Its actions stay private even when the tree is one of My objectives.
export function hasLiveTree(plan:Plan):boolean{
  return !plan.deletedOn&&!plan.removedTree&&!plan.collection&&
    (plan.kind==='tree'||!!plan.outcome?.trim()||!!plan.conditions?.length);
}
export const emptyPlan=():Plan=>({kind:'work',steps:[],status:'Active',next:'',review:'',note:'',dashboard:'',actions:[],history:[]});
export const record=(plan:Plan,text:string):Plan=>({...plan,history:[{at:new Date().toISOString(),text},...plan.history]});
export const newTask=():Task=>({id:crypto.randomUUID(),what:'',who:'',due:'',done:false});
const table='consultant_workstreams';
const changed='The customer changed. Reopen My Work to continue.';
async function guard(owner:string,client:string) {
  if(!owner || !supabase) throw Error('Sign in to use My Work.');
  if(!client || (await activeClientNow()).client!==client) throw Error(changed);
  return supabase;
}
// Original drafts used task rows for unassigned branch text. Preserve explicit commitments.
export function separate(plan:Plan):Plan {
  if(plan.steps) return plan;
  const steps:Step[]=[];
  const actions=plan.actions.filter(a=>{
    if(!a.condition || a.who || a.due || a.done || !plan.conditions?.some(c=>c.id===a.condition))return true;
    steps.push({id:a.id,condition:a.condition,what:a.what});return false;
  });
  return {...plan,steps,actions};
}
// A proposal is never a task. Only an agreement already on this plan
// can be closed or reopened. Retain its original ID, owner and condition.
export function changeAgreement(plan:Plan,id:string,done:boolean):Plan {
  const found=plan.actions.filter(a=>a.id===id);
  if(plan.kind!=='tree' || found.length!==1)throw Error('Reopen the plan to check this action.');
  const action=found[0];
  if(action.done===done)return plan;
  const actions=plan.actions.map(a=>a===action?{...a,done}:a);
  return record({...plan,actions},(done?'Completed':'Reopened')+' meeting action · '+action.what+' · '+action.who);
}
// Keep private evidence and draft presentations outside tasks, trees, briefings and model context.
export async function loadWork(owner:string,client:string) {
  return (await workWithBin(owner,client)).filter(s=>!s.plan.deletedOn);
}
export function workWithBin(owner:string,client:string){
  return readStreams(owner,client,false);
}
export async function loadCollections(owner:string,client:string) {
  return readStreams(owner,client,true);
}
export function workspaceRows(owner:string,client:string){
  return readStreams(owner,client,'workspace');
}
// Sending a question only needs to know whether the workspace still has
// the same live plans. Don't download the plans, materials or private notes.
type Version=Pick<Stream,'id'|'revision'|'owner_id'|'customer'>;
type Summary=Version & {removed:string|null;collection_type:string|null};
export async function workspaceUnchanged(owner:string,client:string,expected:Stream[],signal?:AbortSignal){
  const db=await guard(owner,client);
  const customer=customerKey(client);
  const query=db.from(table)
    .select('id,owner_id,customer,revision,removed:plan->>deletedOn,collection_type:plan->collection->>type')
    .eq('owner_id',owner).eq('customer',customer).order('updated_at',{ascending:false});
  if(signal)query.abortSignal(signal);
  const {data,error}=await query;
  if(error||!data||signal?.aborted)return false;
  const pending=new Map(expected.map(s=>[s.id,s.revision]));
  if(pending.size!==expected.length||expected.some(s=>s.owner_id!==owner||s.customer!==customer))return false;
  for(const row of data as (Summary|Stream)[]){
    if(row.owner_id!==owner||row.customer!==customer)return false;
    if(!('plan' in row)&&(row.removed===undefined||row.collection_type===undefined))return false;
    const removed='plan' in row ? row.plan.deletedOn : row.removed;
    const type='plan' in row ? row.plan.collection?.type??null : row.collection_type;
    if(removed||type!==null&&type!=='studio')continue;
    if(!pending.has(row.id)||pending.get(row.id)!==row.revision)return false;
    pending.delete(row.id);
  }
  return pending.size===0;
}
async function readStreams(owner:string,client:string,collections:boolean|'workspace'):Promise<Stream[]> {
  const db=await guard(owner,client);
  const {data,error}=await db.from(table).select('*').eq('owner_id',owner).eq('customer',customerKey(client)).order('updated_at',{ascending:false});
  if(error || !data) throw Error('Could not load My Work. Check your connection and retry.');
  return (data as Stream[]).filter(s=>s.owner_id===owner && s.customer===customerKey(client) && (collections==='workspace'?(!s.plan.collection||s.plan.collection.type==='studio'):!!s.plan.collection===collections)).map(s=>({...s,plan:separate(s.plan)}));
}
// A conflict may refresh the list even when there is no wording to recover.
export function newerTree(base:Stream,rows:Stream[]):Stream|undefined {
  const matches=rows.filter(s=>s.id===base.id);
  const latest=matches[0];
  if(matches.length!==1 || latest.owner_id!==base.owner_id || latest.customer!==base.customer ||
    !(latest.revision>base.revision) || !hasLiveTree(base.plan) || !hasLiveTree(latest.plan))return;
  return latest;
}

// A name change alone can be reviewed without replacing the branch draft.
// Do not infer that two versions are equivalent from their visible nodes.
export function renamedTree(base:Stream, title:string, rows:Stream[]):Stream|undefined {
  const latest=newerTree(base,rows);
  if(!latest || title!==base.title || latest.title===base.title)return;
  const content=(plan:Plan)=>JSON.stringify({...plan,history:undefined});
  return content(base.plan)===content(latest.plan)?latest:undefined;
}

export class WorkRevisionConflict extends Error {}
export async function saveWork(owner:string,client:string,title:string,plan:Plan,previous?:Stream) {
  const db=await guard(owner,client);
  const customer=customerKey(client);
  if(previous && (previous.owner_id!==owner || previous.customer!==customer)) throw Error(changed);
  title=title.trim().replace(/\s+/g,' ');
  if(!title || title.length>120) throw Error('Give the workstream a name of up to 120 characters.');
  const query=previous?db.from(table).update({title,plan,revision:previous.revision+1,updated_at:new Date().toISOString()})
    .eq('id',previous.id).eq('revision',previous.revision).eq('owner_id',owner).eq('customer',customer)
    :db.from(table).insert({owner_id:owner,customer,title,plan});
  const {data,error}=await query.select().maybeSingle();
  if(error?.code==='23505') throw Error('That workstream already exists. Choose another name.');
  if(error) throw Error('Save not confirmed. Check My Work before trying again.');
  if(!data && previous) throw new WorkRevisionConflict('This workstream changed elsewhere. Reopen My Work before editing.');
  if(!data || data.customer!==customer || data.owner_id!==owner) throw Error(changed);
  return data as Stream;
}
export type Command={kind:'create'|'update'|'assign'|'next';title:string;text:string;who?:string};
const clean=(s:string)=>s.trim().replace(/[.?!]+$/,'').trim();
export function parseWork(words:string):Command|undefined {
  const s=clean(words).replace(/^luna[, ]+/i,'').replace(/\s+/g,' ');
  const add=/^(?:start|create|open a new) (?:a |my |the )?(?:new )?(?:workstream|work stream|tracker) (?:called |named |for )?(.+)$/i.exec(s);
  if(add) return {kind:'create',title:add[1],text:''};
  const update=/^(?:update|change) (?:my |the )?(?:(?:tracker|work ?stream) )?(.+?)(?: (?:tracker|work ?stream))?(?: to | with |[,:] )(.+)$/i.exec(s);
  if(update && /\b(?:tracker|work ?stream)\b/i.test(s.slice(0,-update[2].length))) return {kind:'update',title:update[1],text:update[2]};
  const next=/^set (?:the |my )?next step (?:on|for) (?:the )?(.+?) (?:tracker |work ?stream )?to (.+)$/i.exec(s);
  if(next) return {kind:'next',title:next[1],text:next[2]};
  const assign=/^(?:on|in|for) (?:the )?(.+?) (?:tracker|work ?stream)[,.:]? (?:put (?:an? |the )?action on|ask|assign (?:an? |the )?action to) (.+?) to (.+)$/i.exec(s);
  if(assign) return {kind:'assign',title:assign[1],who:assign[2],text:assign[3]};
}
export async function runWork(words:string,owner:string):Promise<string|undefined>{
  const day=requestDay(words);if(day)return day;
  const cmd=parseWork(words);
  if(!cmd) return;
  try{
    const {client}=await activeClientNow();
    if(!client) return 'Choose one customer first. Nothing saved.';
    if(cmd.kind==='create'){
      await saveWork(owner,client,cmd.title,record(emptyPlan(),'Workstream created'));
      return 'Workstream created in My Work.';
    }
    const matches=(await loadWork(owner,client)).filter(row=>row.plan.kind!=='tree'&&customerKey(row.title)===customerKey(cmd.title));
    if(matches.length!==1) return 'I couldn’t match that name. Check My Work for the exact title. Nothing saved.';
    const row=matches[0];
    if(row.plan.status==='Complete') return 'Reopen this workstream in My Work first. Nothing saved.';
    let plan=row.plan;
    let entry=cmd.text;
    if(cmd.kind==='assign'){
      const task={...newTask(),what:cmd.text,who:cmd.who||''};
      if(plan.actions.some(a=>!a.done && customerKey(a.what)===customerKey(task.what) && customerKey(a.who)===customerKey(task.who))) return 'That action is already open.';
      plan={...plan,actions:[...plan.actions,task]};
      entry='Action for '+task.who+' — '+task.what;
    }
    if(cmd.kind==='next'){plan={...plan,next:cmd.text};entry='Next step — '+cmd.text;}
    await saveWork(owner,client,row.title,record(plan,entry),row);
    return cmd.kind==='assign'?'Action recorded in My Work. No message sent.':'Saved in My Work.';
  }catch(e){return e instanceof Error?e.message:'Could not confirm the change. Check My Work.';}
}
export function attention(plan:Plan,day=todayISO()){
  if(plan.status==='Complete') return '';
  const dates=[plan.review,...plan.actions.filter(t=>!t.done).map(t=>t.due)].filter(Boolean).sort();
  return !dates.length?'':dates[0]<day?'Overdue':dates[0]===day?'Today':'';
}
