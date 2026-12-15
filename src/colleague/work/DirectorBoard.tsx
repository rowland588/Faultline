import {createRoot} from 'react-dom/client';
import {showProof,type Proof} from './reviewFiles';
import styles from './directorBoard.css?inline';

export type Update={
  title:string;status:string;need:string;progress:string;finding:string;next:string;review:string;
  actions:string[];proof:Proof[];steps?:{label:string;progress:string}[];
};

const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):s;
export const fields=(item:Omit<Update,'actions'|'proof'>)=>[
  ['Business need',item.need],['Progress',item.progress],['What we found',item.finding],['Next step',item.next],['Review date',day(item.review)]
];

function Progress({value}:{value:string}){
  if(!value)return null;
  const match=/^(\d{1,3})%/.exec(value);
  return <div className="dr-grade">
    {match&&<progress max={100} value={Number(match[1])} aria-label="Assessed completion"/>}
    <span>{value}</span>
  </div>;
}

// Preview and presentation both consume only the selected fields.
export function DirectorBoard({client,updates,end}:{client:string;updates:Update[];end?:()=>void}){
  return <div className="dr-board">
    <style>{styles}</style>
    <div className="dr-mast">
      <div><div className="dr-kicker">Progress review · {new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</div>
        <h1>{client}</h1></div>
      {end&&<div><button type="button" onClick={e=>e.currentTarget.ownerDocument.defaultView?.print()}>Print review</button> <button type="button" onClick={end}>End review</button></div>}
    </div>
    {updates.map((u,i)=><article key={i}>
      <div className="dr-heading"><div className="dr-number">{String(i+1).padStart(2,'0')}</div>
        <div><div className="dr-kicker">{u.status}</div><h2>{u.title}</h2></div>
        <Progress value={u.progress}/>
      </div>
      {u.need&&<p className="dr-need">{u.need}</p>}
      <div className="dr-flow">
        {u.finding&&<div><div className="dr-kicker">What we found</div><p>{u.finding}</p></div>}
        {u.steps?.map((s,j)=><div key={j}><div className="dr-kicker">Proposed step</div><p>{s.label}</p><Progress value={s.progress}/></div>)}
        {!!u.actions.length&&<div><div className="dr-kicker">Actions</div>{u.actions.map((a,j)=><p key={j}>{a}</p>)}</div>}
        {(u.next||u.review)&&<div className="dr-next"><div className="dr-kicker">Next check</div>{u.next&&<p>{u.next}</p>}{u.review&&<p>Review on {day(u.review)}</p>}</div>}
      </div>
      {!!u.proof.length&&<div className="dr-proof"><div className="dr-kicker">Evidence</div>
        {u.proof.map((f,j)=><button key={j} type="button" onClick={e=>showProof(e.currentTarget.ownerDocument,[f])}>{f.name}</button>)}
      </div>}
    </article>)}
  </div>;
}

export function display(client:string,updates:Update[]){
  const view=window.open('','_blank');
  if(!view)return;
  view.opener=null;
  const d=view.document;
  d.title=client+' · Progress review';
  const meta=d.createElement('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';d.head.append(meta);
  d.body.style.cssText='margin:0;background:#edf3f6';
  const root=createRoot(d.body.appendChild(d.createElement('main')));
  const end=()=>{d.querySelectorAll('dialog').forEach(el=>el.close());d.body.replaceChildren();view.close();};
  root.render(<DirectorBoard client={client} updates={updates} end={end}/>);
  return view;
}
