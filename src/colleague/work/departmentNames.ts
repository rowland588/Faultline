import {listWorkspaces} from '../../db';
import {listDepartments} from '../../db/departments';
import {productionLines} from '../../lib/lines';
import {customerKey} from '../../lib/customers';
import {distinct} from './treeDraft';

export async function departmentNames(client:string){
  const [departments,lines]=await Promise.all([listDepartments(),listWorkspaces()]);
  const same=(name?:string)=>!!client&&!!name&&customerKey(name)===customerKey(client);
  const label=(area?:string,site?:string)=>area?.trim()?[site?.trim(),area.trim()].filter(Boolean).join(' / '):'';
  return distinct([...departments.filter(d=>same(d.facts.client)).map(d=>label(d.facts.area,d.facts.site)),
    ...productionLines(lines).filter(w=>same(w.clientName)&&!w.archived&&!('deletedAt' in w&&w.deletedAt)).map(w=>label(w.areaName,w.siteName))]);
}
