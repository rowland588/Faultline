import { useMemo, useState } from 'react';
import { useAccess, useCanStartProjects } from '../cloud/access';
import { myOrgRole } from '../org/orgRole';
import { useClientScope } from '../lib/activeClient';
import { useLineRecords } from '../lib/useLineRecords';
import { labelFor, labelMachines, labelRoute, type LabelChoice } from '../lib/labelMachines';
import { qrModules } from '../lib/qr';
import { machineRecordFor } from '../db/lineRecords';
import type { Asset } from '../lib/testing';
import { nav, useRoute } from '../state/useRoute';
import { MachineFiles } from '../ui/MachineFiles';
import {SaveEvidence} from '../colleague/work/SaveEvidence';
import { labelPdf, printLabelSheet } from '../ui/printLabels';
import { Icon } from '../ui/Icon';

function Label({asset,place,client}:{asset:Asset;place:LabelChoice;client?:string}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const link = location.origin + location.pathname + '#' + labelFor(asset.id);
  const code = useMemo(()=>qrModules(link),[link]);
  const print = async () => {
    setBusy(true);
    try {
      const job=place.location;
      setMessage(await printLabelSheet(job,[{machine:place.name,job,link,oem:asset.oem}],true));
    } catch { setMessage('Could not prepare the PDF. Please try again.'); }
    finally {setBusy(false);}
  };
  return <section className="ml-label" aria-label="Machine QR code">
    <svg role="img" aria-label={'QR code for '+place.name} viewBox={[-4,-4,code.length+8,code.length+8].join(' ')} shapeRendering="crispEdges">
      <rect x="-4" y="-4" width={code.length+8} height={code.length+8} fill="white"/>
      <path fill="black" d={code.map((row,y)=>row.map((on,x)=>on?'M'+x+' '+y+'h1v1h-1z':'').join('')).join('')}/>
    </svg>
    <div>
      <button type="button" className="btn" disabled={busy} onClick={()=>void print()}>
        <Icon name="printer"/> {busy?'Preparing…':'Print QR label'}
      </button>
      {client&&<SaveEvidence client={client} title={place.name+' QR label'} makeFile={async()=>{
        const job=place.location;
        const pdf=await labelPdf(job,[{machine:place.name,job,link,oem:asset.oem}],true);
        if(!pdf)throw Error('Could not prepare the label.');
        return new File([pdf.doc.output('blob')],pdf.name,{type:'application/pdf'});
      }}/>}
      <p>The same code opens this machine’s latest files after sign-in.</p>
      {message && <p role="status">{message}</p>}
    </div>
  </section>;
}

function ProjectFiles({asset}:{asset:Asset}) {
  const access=useAccess(asset.projectId);
  return <MachineFiles asset={asset} edit={access.edit}/>;
}

export default function MachineLabelsScreen(){
  const {query}=useRoute();
  const records=useLineRecords();
  const scope=useClientScope();
  const canStart=useCanStartProjects() && myOrgRole()!=='viewer';
  const [filter,setFilter]=useState(query.get('name')??'');
  const [working,setWorking]=useState(false);
  const [message,setMessage]=useState('');
  const choices=useMemo(()=>labelMachines(records,scope),[records,scope]);
  const id=query.get('machine');
  const chosen=id && choices.find(m=>m.asset?.id===id);
  const asset=chosen && chosen.asset;
  const href=chosen && asset && (asset.projectId
    ? '/project/'+encodeURIComponent(asset.projectId)+'/machine/'+encodeURIComponent(asset.id)
    : '/lines/'+encodeURIComponent(chosen.lineId??'')+'/machine/'+encodeURIComponent(chosen.name));
  const line=query.get('line');
  const visible=choices.filter(m=>(!line || m.lineId===line) && (m.asset || canStart)
    && (m.name+' '+m.location+' '+(m.asset?.serial??'')).toLowerCase().includes(filter.trim().toLowerCase()));
  async function select(m:LabelChoice){
    if (m.asset) {nav(labelFor(m.asset.id));return;}
    if (!canStart || !m.lineId || working) return;
    setWorking(true);
    try {
      const record=await machineRecordFor(m.lineId,m.name);
      nav(labelFor(record.id));
    } catch {setMessage('Could not prepare the machine record. Try again.');}
    finally {setWorking(false);}
  }
  return <main className="wrap ml-screen">
    <a className="ml-back" href={id || line ? '#'+labelRoute : '#/tools'}>‹ {id || line?'Machine labels':'Tools'}</a>
    {!scope.ready || records.loading ? <p role="status">Loading machines…</p> : id ? (
      chosen && asset ? <>
        <h1>{chosen.name}</h1><p>{chosen.location}</p>
        {href && <a className="ml-back" href={'#'+href}>Open machine record ›</a>}
        {asset.projectId ? <ProjectFiles key={asset.id} asset={asset}/> : <MachineFiles key={asset.id} asset={asset} edit={canStart}/>}
        <Label key={'label-'+asset.id} place={chosen} asset={asset} client={scope.client&&scope.whose(asset)===scope.client?scope.client:undefined}/>
      </> : <p role="status">This machine isn’t available here. Check the customer workspace, your access and sync.</p>
    ) : <>
      <h1>Machine labels</h1>
      <p>Choose a machine to attach files or print its QR code.</p>
      <input className="text-input" type="search" aria-label="Find a machine" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Machine, line, project or serial number"/>
      {message && <p role="alert">{message}</p>}
      {!visible.length && <p>{filter?'No matching machines.':'No available machines here. Add one on a line or in a project first.'}</p>}
      {visible.map(m=><button type="button" className="ml-choice" key={m.asset?.id??JSON.stringify([m.lineId,m.name])}
        disabled={working} onClick={()=>void select(m)}>
        <span><strong>{m.name}</strong><small>{[m.location,m.asset?.serial].filter(Boolean).join(' · ')}</small></span>
        <span>{m.asset?'Open ›':'Create record ›'}</span>
      </button>)}
    </>}
  </main>;
}
