import { useState } from 'react';
import type { CapCtx } from '../capabilities/types';
import { validDashboardTarget, type DashboardTarget } from '../lib/data/dashboardTargets';
import type { HtmlArtifact } from './htmlArtifacts';
import { setDashboardTarget } from './dashboardTracking';

export function DashboardTargets({artifact, cid, context}: {artifact:HtmlArtifact; cid:string; context:()=>CapCtx}) {
  const choices=(artifact.metrics ?? []).filter((m):m is typeof m & {key:string}=>!!m.key);
  const [choice,setChoice]=useState('');
  const selected=choices.find(m=>m.key===choice) ?? choices[0];
  if(!selected) return null;
  const rule=artifact.recipe?.targets?.[selected.key];
  return <details className="luna-target-menu"><summary>KPI targets</summary>
    <div className="luna-art-filters">
      <label>KPI<select value={selected.key} onChange={event=>setChoice(event.target.value)}>{choices.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select></label>
      <TargetEditor key={artifact.id+'/'+selected.key+'/'+(rule?.direction ?? '')+'/'+(rule?.value ?? '')+'/'+(rule?.warning ?? '')+'/'+(rule?.upper ?? '')} rule={rule}
        save={target=>setDashboardTarget(context(),cid,artifact.id,selected.key,target)} />
    </div></details>;
}

function TargetEditor({rule,save}: {rule?:DashboardTarget;save:(target?:DashboardTarget)=>Promise<unknown>}) {
  const [direction,setDirection]=useState<DashboardTarget['direction']>(rule?.direction ?? 'at-least');
  const [value,setValue]=useState(rule ? String(rule.value) : '');
  const [upper,setUpper]=useState(rule?.upper===undefined ? '' : String(rule.upper));
  const [warning,setWarning]=useState(rule?.warning===undefined ? '' : String(rule.warning));
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  async function apply(target?:DashboardTarget) {
    if (target && !validDashboardTarget(target)) {setError(direction==='between'?'Set the upper limit above the lower limit and use a positive warning margin.':direction==='at-least'?'Set the warning below the minimum.':'Set the warning above the maximum.');return;}
    setPending(true);setError('');
    try {await save(target);}
    catch(err){setError(err instanceof Error ? err.message : 'The target could not be saved.');}
    finally{setPending(false);}
  }
  return <form className="luna-kpi-target-form" onSubmit={event=>{event.preventDefault();if(value.trim() && Number.isFinite(Number(value)))void apply({direction,value:Number(value),...(direction==='between' ? {upper:Number(upper)} : {}),...(warning.trim()?{warning:Number(warning)}:{})});}}>
    <label>On target when<select value={direction} onChange={e=>setDirection(e.target.value as DashboardTarget['direction'])}><option value="at-least">At least</option><option value="at-most">At most</option><option value="between">Within range</option></select></label>
    <label>{direction==='between' ? 'Lower limit' : 'Target in displayed units'}<input type="number" step="any" required value={value} onChange={e=>setValue(e.target.value)} /></label>
    {direction==='between' && <label>Upper limit<input type="number" step="any" required value={upper} onChange={e=>setUpper(e.target.value)} /></label>}
    <details><summary>Amber warning (optional)</summary><label>{direction==='between'?'Margin outside either limit':direction==='at-least'?'Lower edge of warning range':'Upper edge of warning range'}<input type="number" step="any" value={warning} onChange={e=>setWarning(e.target.value)} /></label></details>
    <small>This limit applies to each filtered view.</small>
    <button type="submit" className="btn btn-sm" disabled={pending}>{pending?'Saving…':'Save target'}</button>
    {rule && <button type="button" className="linkish" disabled={pending} onClick={()=>void apply()}>Remove manual target</button>}
    {error && <span role="alert">{error}</span>}
  </form>;
}
