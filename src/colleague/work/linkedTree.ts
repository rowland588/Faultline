import {customerKey} from '../../lib/customers';
import {privateBoundary} from './commercial';
import {branchRows} from './branches';
import {activeTrees} from './strategyMap';
import {emptyPlan,type Stream,type Step,type Plan} from './tracker';

const clean=(words:string)=>words.replace(/[\u200b\u2060\ufeff]/g,'').replace(/\s+/g,' ').trim().toLowerCase();

// Read the requested outcome even when it follows a review or background.
export function linkedTreeRequest(words:string){
  const text=clean(words);
  if(!/\b(?:lever\s*)?trees?\b/.test(text)||!/\b(?:linked|connected|supporting|primary|master|subtrees|three trees)\b/.test(text))return false;
  return /\b(?:integrate|merge|combine|consolidate|unify|join|bring|pull|fold)\b[^.!?]*\b(?:one|single|unified|together|into)\b/.test(text)||
    /\b(?:build|make|create|show|draw|produce|draft)\b[^.!?]*\b(?:unified|combined|consolidated|single)\b[^.!?]*\btree\b/.test(text);
}

export function strategyRecord(rows:Stream[],owner:string,client:string){
  const maps=rows.filter(r=>r.owner_id===owner&&r.customer===customerKey(client)&&!r.plan.deletedOn&&r.plan.collection?.type==='strategy');
  if(maps.length===1&&Number.isSafeInteger(maps[0].revision)&&maps[0].revision>0)return maps[0];
}

const key=(s:string)=>clean(s).replace(/[^a-z0-9]+/g,' ').trim().replace(/ lever tree$/,'').replace(/^getting /,'get ');
const named=(text:string,row:Stream)=>!!key(row.title)&&(' '+text+' ').includes(' '+key(row.title)+' ');
const unclear='Which tree should be at the top? Open that objective and check the two supporting links on its map. I haven’t changed anything.';

export function combineLinked(rows:Stream[],owner:string,client:string,words:string,map:Stream|undefined,objective?:string){
  const text=clean(words);
  if(privateBoundary(text)||/\b(?:do not|don['’]t|never|without|except|exclude|ignore|only|instead of|private|send|publish|delete|archive|approve|other customer|other client)\b/.test(text)||
    /\bnot (?:yet )?(?:to )?(?:combine|merge|consolidate|integrate|join|unify)\b/.test(text))
    return 'I’ve left the trees separate. Which branches should appear in the draft?';
  if(!map||!strategyRecord([map],owner,client))return unclear;
  const config=map.plan.collection?.strategy;
  if(!Array.isArray(config?.links)||!config.links.length)return unclear;
  const trees=activeTrees(rows,owner,client);
  const normalized=key(text);
  const matches=trees.filter(t=>named(normalized,t));
  const parents=matches.filter(t=>config.links.some(e=>e.parent===t.id));
  const rootId=objective??(parents.length===1?parents[0].id:config.master);
  const links=config.links.filter(e=>e.parent===rootId);
  const ids=[rootId,...links.map(e=>e.child)];
  if(!rootId||links.length!==2||new Set(ids).size!==3||matches.some(t=>!ids.includes(t.id)))return unclear;
  const sources=ids.map(id=>trees.filter(t=>t.id===id));
  if(sources.some(s=>s.length!==1||!Number.isSafeInteger(s[0].revision)||s[0].revision<1||
    !s[0].plan.outcome?.trim()||!s[0].plan.conditions?.length))return unclear;
  const originals=sources.map(s=>s[0]);
  const [root,...children]=originals;
  if(!objective&&parents.length>1)return unclear;
  if(new Set(originals.map(t=>key(t.title))).size!==3)return unclear;
  for(const phrase of text.matchAll(/["“]([^"”]+)["”]/g)){
    if(originals.filter(t=>key(t.title)===key(phrase[1])).length!==1)return unclear;
  }

  // Clone the design alone. Local IDs can repeat across trees. Rebuild every
  // parent reference and never copy a task, note, mark, document or approval.
  const conditions:NonNullable<Plan['conditions']>=[],steps:Step[]=[];
  const anchors=new Map<string,{condition:string;parent?:string}>();
  const add=(condition:string,what:string,parent?:string)=>{
    const id=crypto.randomUUID();
    steps.push({id,condition,what,...(parent?{parent}:{})});
    return id;
  };
  const copy=(source:Stream,under?:{condition:string;parent?:string})=>{
    const plan=source.plan;
    const ids=new Map<string,string>();
    const nodes=[...plan.conditions??[],...plan.steps??[]];
    if(new Set(nodes.map(n=>n.id)).size!==nodes.length)return false;
    for(const c of plan.conditions??[]){
      if(!c.text.trim()||!c.id||c.id==='purpose'||ids.has(c.id))return false;
      const condition=under?.condition??crypto.randomUUID();
      const parent=under?add(condition,c.text,under.parent):undefined;
      if(!under){
        conditions.push({id:condition,text:c.text});
        anchors.set(c.id,{condition});
      }
      ids.set(c.id,parent??condition);
      for(const {node} of branchRows(plan.steps??[],c.id)){
        if(!node.what.trim()||!node.id||node.id==='purpose'||ids.has(node.id))return false;
        const id=add(condition,node.what,node.parent?ids.get(node.parent):parent);
        ids.set(node.id,id);
        if(!under)anchors.set(node.id,{condition,parent:id});
      }
    }
    return ids.size===(plan.conditions?.length??0)+(plan.steps?.length??0);
  };
  if(!copy(root))return unclear;
  const changes:string[]=[];
  for(const [i,child] of children.entries()){
    const {branch,focus}=links[i];
    if(focus!=='purpose')return 'A link points to part of a supporting tree. Should the draft include that branch alone or the complete tree?';
    const anchor=anchors.get(branch);
    const label=child.title+' · '+child.plan.outcome;
    if(anchor){
      const parent=add(anchor.condition,label,anchor.parent);
      if(!copy(child,{condition:anchor.condition,parent}))return unclear;
      const point=steps.find(s=>s.id===anchor.parent)?.what??conditions.find(c=>c.id===anchor.condition)?.text;
      changes.push(child.title+' → '+point);
    }else if(branch==='purpose'){
      const condition=crypto.randomUUID();
      conditions.push({id:condition,text:label});
      if(!copy(child,{condition}))return unclear;
      changes.push(child.title+' → '+root.title);
    }else return unclear;
  }
  const review=links[0].branch===links[1].branch
    ? 'Both trees feed the same point. I kept them side by side so you can see which team owns each decision.'
    : 'The two trees support different decisions. I kept each one under its own branch of “'+root.title+'”.';
  const editions=originals.map(t=>t.title+' (v'+t.revision+')').join(', ');
  const plan:Plan={...emptyPlan(),kind:'tree',outcome:root.plan.outcome,conditions,steps};
  const edition=({id,revision}:Stream)=>({id,revision});
  return {review,progress:'Combined '+editions,plan,title:'Unified · '+root.title.slice(0,110),changes,mergeSources:originals.map(edition),mergeMap:edition(map)};
}
