import { allSources, artifactsInHand, registerFile, resolveId } from '../capabilities/data';
import type { CapCtx } from '../capabilities/types';
import { activeClientNow } from '../lib/activeClient';
import { uid } from '../lib/ids';
import { originKey, type FileOrigin } from '../lib/data/sources';
import { workbooks, type Progress } from '../lib/workbook/client';
import { profileHere } from '../lib/workbook/carry';
import { fromBlob } from '../lib/workbook/zip';
import { workbookDigest } from '../lib/workbook/contentDigest';
import type { WorkbookProfile } from '../lib/workbook/read';
import { LIMIT_MAX } from '../lib/workbook/groups';
import type { Measure, Query } from '../lib/workbook/query';
import { lineAxis, productionPair, siteAxis } from '../lib/data/operationsReview';
import type { Chart } from '../lib/data/outputs';
import { getStudy } from '../db';
import { dashboardWithSources, type DashboardRecipe } from './dashboardTracking';
import type { HtmlArtifact } from './htmlArtifacts';

export interface DashboardInput {
  file: File;
  fileId: string;
  origin?: FileOrigin;
  profile: WorkbookProfile;
  sheet: string;
  column: string;
  planColumn?: string;
  operation: 'sum' | 'avg' | 'count';
}

export async function readDashboardInput(file: File, fileId:string, origin?: FileOrigin, progress?:(value:Progress)=>void): Promise<DashboardInput> {
  if (!/\.(xlsx|xlsm)$/i.test(file.name)) throw new Error('Choose an Excel workbook (.xlsx or .xlsm).');
  const profile = await workbooks().read(fileId,file.name,file,progress);
  const sheet = profile.sheets.filter(s => s.read && s.rows > 0).sort((a,b) => b.rows-a.rows)[0];
  if (profile.status !== 'ready' || !sheet) throw new Error('The workbook could not be read completely. Check the file and try again.');
  return {file,fileId,origin,profile,...defaultFigure(sheet)};
}

export async function releaseDashboardDraft(fileId:string) {
  if (!fileId.startsWith('wb-dashboard-')) return;
  if (!(await allSources()).some(s=>s.facts.fileId===fileId)) await workbooks().forget?.(fileId);
}

export function defaultFigure(sheet: WorkbookProfile['sheets'][number]): Pick<DashboardInput,'sheet'|'operation'|'column'|'planColumn'> {
  const pair = productionPair(sheet.columns.filter(c=>c.type==='number').map(c=>c.name));
  if (pair) return {sheet:sheet.name,column:pair.actual,planColumn:pair.plan,operation:'sum'};
  // A weighed waste total can arrive as “Waste kg”. A pack's nominal kg or a rate is a different measure.
  const additive = (name:string) => /\b(minutes|hours|units|quantity|qty|kilograms|tonnes|packs)\b/i.test(name)
    || /^(?:(?:approved|total|net)\s+)?(?:waste|scrap)(?:\s+(?:weight|mass))?\s*[([]?\s*(?:kg|g)\s*[)\]]?$/i.test(name.trim());
  const quantities = sheet.columns.filter(c => c.type === 'number' && additive(c.name)
    && !/\b(rate|per|id|average|avg|percent|target|planned)\b|[%/]/i.test(c.name));
  return quantities.length === 1 ? {sheet:sheet.name,operation:'sum',column:quantities[0].name} : {sheet:sheet.name,operation:'count',column:''};
}

export async function buildFromDashboardInputs(ctx:CapCtx, inputs:DashboardInput[], title:string, reportId:string, artifact?:HtmlArtifact) {
  const cid = ctx.conversationId;
  if (!cid || !inputs.length || !title.trim()) throw new Error('Give the dashboard a name and add a workbook.');
  const birth = await getStudy(cid);
  if (!birth || birth.deletedAt || ctx.level === 'client') throw new Error('Open a conversation you can edit.');
  const client = (await activeClientNow()).client;
  if (artifact && (artifact.recipe?.client !== client || !(await artifactsInHand(ctx)).some(a => a.id === artifact.id))) throw new Error('Open the dashboard in its original workspace.');
  const known = await allSources();
  const bound = new Map(artifact?.recipe?.queries.filter(q=>q.source.kind==='workbook').map(q=>[q.source.sourceId ?? q.source.id,q.source.name]));
  const hashes = new Set<string>();
  const supersededHashes = new Set<string>();
  const remote = new Set<string>();
  for (const id of bound.keys()) {
    const source = await resolveId(id,ctx);
    if ('why' in source || source.kind !== 'workbook') throw new Error('An existing dashboard source is unavailable.');
    if (source.source?.facts.origin) remote.add(originKey(source.source.facts.origin));
    const history = artifact?.recipe?.manual?.[id];
    if (history) {
      for (const edition of history.active) if (edition.hash) hashes.add(edition.hash);
      for (const edition of history.retired ?? []) if (edition.hash) supersededHashes.add(edition.hash);
    } else {
      const hash = (await profileHere(source.fileId,source.name)).contentDigest;
      if (hash) hashes.add(hash);
    }
  }
  for (const input of inputs) {
    const hash = input.profile.contentDigest ?? await workbookDigest(fromBlob(input.file));
    if (hashes.has(hash) || (input.origin && remote.has(originKey(input.origin)))) throw new Error(input.file.name + ' is already included. Open Data sources and use Update files for a new week or correction.');
    if (supersededHashes.has(hash)) throw new Error(input.file.name + ' is a superseded edition. The dashboard already uses its replacement.');
    hashes.add(hash);
    if (input.origin) remote.add(originKey(input.origin));
    if (bound.size && !input.origin && [...bound].some(([id,name])=>[name,known.find(s=>s.id===id)?.facts.fileName].includes(input.file.name))) throw new Error('This filename already belongs to a dashboard source. Open Data sources and use Update files for another edition.');
  }

  const queries:DashboardRecipe['queries'] = [];
  const sections:DashboardRecipe['report']['sections'] = [];
  const charts:Chart[] = [];
  const methods:NonNullable<DashboardRecipe['delivery']> = {};
  for (const input of inputs) {
    const {file,fileId,profile,origin,column,operation,planColumn} = input;
    const sheet = profile.sheets.find(s=>s.name===input.sheet && s.read);
    if (!sheet || (operation !== 'count' && !sheet.columns.some(c=>c.name===column && c.type==='number'))) throw new Error('Choose a figure that exists on this sheet.');
    const pair = productionPair(sheet.columns.filter(c=>c.type==='number').map(c=>c.name));
    if (planColumn && (!pair || pair.actual!==column || pair.plan!==planColumn || operation!=='sum')) throw new Error('Check the actual and planned quantities for this sheet.');
    const source = await registerFile(ctx,{fileId,fileName:file.name,bytes:file.size,status:'ready',kind:'workbook',client,origin,
      sheets:profile.sheets.filter(s=>s.read).map(s=>({name:s.name,rows:s.rows,columns:s.columns.map(c=>({name:c.name,type:c.type}))}))});
    if (!source) throw new Error('The workbook could not be registered.');
    const permission = await resolveId(source.id,ctx);
    if ('why' in permission) throw new Error(permission.why);
    const id = uid();
    const chartId = uid();
    const dates = sheet.columns.filter(c=>c.type==='date');
    const line = sheet.columns.find(c=>lineAxis.test(c.name));
    const sites = sheet.columns.filter(c=>siteAxis.test(c.name));
    const groupBy = line ? [...(sites.length === 1 ? [sites[0].name] : []), line.name] : [];
    const date = dates.length===1 ? dates[0] : undefined;
    let time:Query['time'];
    if (date) {
      const days = date.min!==undefined && date.max!==undefined ? (date.max-date.min)/86_400_000 : 0;
      time = {column:date.name,by:days>90 ? 'month' : days>31 ? 'week' : 'day'};
    }
    const measure:Measure = operation === 'count' ? {op:'count'} : {op:operation,column};
    const label = (operation === 'count' ? 'Records' : (operation === 'avg' ? 'Average ' : 'Total ') + column) + ' · ' + file.name.replace(/\.[^.]+$/,'');
    queries.push({id,title:label,source:{kind:'workbook',id:fileId,sourceId:source.id,name:file.name,sheet:sheet.name},query:{sheet:sheet.name,measures:planColumn ? [measure,{op:'sum',column:planColumn}] : [measure],...(time ? {time} : {}),...(groupBy.length ? {groupBy} : {}),...((time || groupBy.length) ? {limit:LIMIT_MAX} : {})}});
    if (dates.length===1 || line) {
      charts.push({id:chartId,at:ctx.now,versions:[{type:dates.length===1 ? 'line':'bar',measure:0,resultId:id,title:label}]});
      sections.push({id:uid(),kind:'chart',chartId,heading:label,evidence:[id]});
    } else sections.push({id:uid(),kind:'table',heading:label,resultId:id,evidence:[id]});
    methods[source.id] = origin ? origin.kind === 'link' ? 'link' : 'microsoft' : 'upload';
  }
  return dashboardWithSources(ctx,client,{id:reportId,title:title.trim(),sections,charts,queries,methods},artifact);
}
