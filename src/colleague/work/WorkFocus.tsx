import {todayISO} from '../../lib/weeks';
import {branchLinks} from './dependencies';
import {outline} from './branches';
import {levelText,openBlocks} from './treeProgress';
import type {Stream,Task} from './tracker';

type Item={row:Stream;date:string;action?:Task;review?:boolean;what:string};
const day=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});

export function priorities(rows:Stream[],today=todayISO()){
  const items:Item[]=[];
  for(const row of rows){
    const p=row.plan;
    if(p.kind==='tree'||p.deletedOn||p.collection||p.status==='Complete')continue;
    const actions=p.actions.filter(a=>!a.done);
    for(const action of actions)items.push({row,date:action.due,action,what:action.what});
    if(p.review)items.push({row,date:p.review,review:true,what:p.next||'Review '+row.title});
    else if(p.next||p.status==='Waiting'&&!actions.length)
      items.push({row,date:'',what:p.next||'Follow up on '+row.title});
  }
  const rank=(i:Item)=>i.date&&i.date<=today?0:i.row.plan.status==='Waiting'?1:i.date?2:3;
  return items.sort((a,b)=>rank(a)-rank(b)||(a.date||'9999').localeCompare(b.date||'9999'));
}

type Props={personal:Stream[];trees:Stream[];edit:(row:Stream)=>void;open:(tree:Stream,node:string)=>void;
  show:(tree:Stream,blocked:boolean)=>void;busy:boolean;done:(s:Stream,a:Task)=>void};

export function WorkFocus({personal,trees,edit,open,show,busy,done}:Props){
  const today=todayISO();
  const queue=priorities(personal,today);
  const item=queue[0];
  const urgent=queue.filter(i=>i.date&&i.date<=today);
  const reviews=urgent.filter(i=>i.review).length;
  const actions=urgent.length-reviews;
  const due=[actions?actions+' action'+(actions===1?'':'s'):'',reviews?reviews+' review'+(reviews===1?'':'s'):''].filter(Boolean).join(' + ');
  const row=item?.row;
  const links=row?branchLinks(row,trees).filter(l=>!l.item.ref.task||l.item.ref.task===item.action?.id):[];
  const supported=row?.plan.supports&&trees.find(s=>s.id===row.plan.supports?.split('/')[0]);
  const point=supported&&outline(supported.plan).find(n=>n.id===row.plan.supports?.split('/')[1]);
  const related=supported&&point?{tree:supported,node:point}:links[0];
  const updates=trees.filter(s=>!s.plan.objective).map(tree=>({tree,count:openBlocks(tree.plan).length})).filter(t=>t.count||t.tree.plan.target)
    .sort((a,b)=>b.count-a.count);
  const when=item?.date?(item.date<today?'Past due · '+day(item.date):item.date===today?'Due today':'Next date · '+day(item.date)):'No date set';
  const showTree=({tree,count}:typeof updates[number])=><button type="button" key={tree.id} onClick={()=>show(tree,!!count)}>
    <b>{tree.title}</b><span>{[count?count+(count===1?' blocker':' blockers'):'',levelText(tree.plan)].filter(Boolean).join(' · ')} ›</span>
  </button>;
  if(!item&&!updates.length&&(!personal.length||trees.some(s=>s.plan.objective)))return null;
  return <div className="wf"  aria-label="Private priorities" role="region">
    <div className="wf-first">
      <small>{due?due+' due':item?'Next up':'Your next step'} · {day(today)}</small>
      {item?<><h4>{item.what}</h4>
        <p>{[row.title,item.review?'Review':item.action?.who,row.plan.status==='Waiting'?'Waiting':'',when].filter(Boolean).join(' · ')}</p>
        <div>{item.action&&<button type="button" disabled={busy} onClick={()=>{if(item.action)done(row,item.action);}}>Mark done</button>}
          <button type="button" onClick={()=>edit(row)}>Open workstream</button>
          {related&&<button type="button" onClick={()=>open(related.tree,related.node.id)}>View branch · {related.node.text}</button>}
        </div></>:<>
        <h4>{updates[0]?.count?'Review what’s in the way':personal.length?'No open actions or reviews.':'Review the next level'}</h4>
        <p>{updates[0]?.count?'Open a blocked tree below to see the affected branches. No personal action has been assigned.':personal.length?'Add your next step to a workstream below.':'Choose a tree below to review its progress.'}</p>
      </>}
    </div>
    {!!updates.length&&<aside><b>On the Lever Trees</b>
      {updates.slice(0,2).map(showTree)}
      {updates.length>2&&<details><summary>{updates.length-2} more trees</summary>{updates.slice(2).map(showTree)}</details>}
    </aside>}
  </div>;
}
