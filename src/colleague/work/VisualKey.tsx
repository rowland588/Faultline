import {pageVisual} from './pageVisual';
import type {Material} from './workAdvice';
import './Whiteboard.css';

const followUp=['Issue','Action','Owner','Check time'];

// The same preview also sits inside the client-copy checkbox label, so
// keep its markup phrasing-only. Empty cells are for writing on the sheet.
function Whiteboard({lines,kpis}:{lines:string[];kpis:string[]}) {
  return <span className="wa-visual-key wa-whiteboard" role="region" aria-label="Whiteboard" tabIndex={0}
    onKeyDown={e=>{
      // The presentation uses these keys to advance slides.
      if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&e.currentTarget.scrollWidth>e.currentTarget.clientWidth)e.stopPropagation();
    }}>
    <span className="wa-board-sheet" style={{minWidth:Math.max(26,(kpis.length+1)*7)+'em'}}>
      <span role="table" aria-label="Measures by line">
        <span role="row">
          <span role="columnheader">Line</span>
          {kpis.map(kpi=><span role="columnheader" key={kpi}>{kpi}</span>)}
        </span>
        {lines.map(line=><span role="row" key={line}>
          <span role="rowheader">{line}</span>
          {kpis.map(kpi=><span role="cell" key={kpi}/>)}
        </span>)}
      </span>
      <span role="table" aria-label="Follow-up" className="wa-board-actions">
        <span role="row">{followUp.map(field=><span role="columnheader" key={field}>{field}</span>)}</span>
        <span role="row">{followUp.map(field=><span role="cell" key={field}/>)}</span>
      </span>
    </span>
  </span>;
}

export function VisualKey({page}:{page:Material['pages'][number]}) {
  const {board,steps,columns}=pageVisual(page);
  if(board)return <Whiteboard lines={board.lines} kpis={board.kpis}/>;
  if(!steps&&!columns)return null;
  return <span className="wa-visual-key">
    <strong>{steps?'Sequence':'Recording sheet'}</strong>
    {(steps??columns)?.map((label,i)=><span key={i}>{i+1} · {label}</span>)}
  </span>;
}
