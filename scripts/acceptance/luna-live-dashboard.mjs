// Successive versions of a real synthetic Excel workbook. No model, network account or factory records.
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp } from '../lib/tocBrowser.mjs';

const dir = await mkdtemp(join(tmpdir(), 'luna-live-'));
const t = await openApp({width:1440,height:900,serviceWorkers:'allow',args:['--disable-gpu','--disable-webgl']});
const {page,ok} = t;
page.setDefaultNavigationTimeout(120_000);
page.on('pageerror',e=>console.error(e.stack));
try {
  await t.seed();
  const cid = 'live-excel-fixture';
  await page.evaluate(async id => {
    const {putStudy} = await import('/src/db.ts');
    const {newConversation} = await import('/src/colleague/conversation.ts');
    const {newLunaFolder} = await import('/src/colleague/lunaFolder.ts');
    await putStudy(newLunaFolder({id:'kpi-project',at:Date.now(),name:'Packing KPI'}));
    await putStudy(newConversation({id,at:Date.now(),name:'Daily packing',folderId:'kpi-project'}));
  },cid);
  let remoteBytes;
  let offline = false;
  let linkReads = 0, unchangedReads = 0, remoteVersion;
  let heldRequest;
  await page.route('**/functions/v1/link',async r=>{
    linkReads++;
    if(offline)return r.abort('internetdisconnected');
    if (heldRequest) await heldRequest;
    const resource = 'a'.repeat(64), etag = '"' + remoteVersion + '"';
    const validator = r.request().postDataJSON()?.validator;
    if (validator?.resource === resource && validator.etag === etag) {
      unchangedReads++;
      return r.fulfill({ status:204, headers:{'x-link-unchanged':'1','access-control-expose-headers':'x-link-unchanged'} });
    }
    return r.fulfill({headers:{'content-type':'application/octet-stream','x-link-name':'Packing.xlsx','x-link-resource':resource,'x-link-etag':encodeURIComponent(etag),'access-control-expose-headers':'x-link-name,x-link-resource,x-link-etag'},body:remoteBytes});
  });
  const register = async (version, sameClient = true) => {
    const path = join(dir,version+'.xlsx');
    execFileSync('node',['scripts/workbook/make-marked-workbook.mjs',path,...(version==='first'?[]:['--later'])]);
    const content = await readFile(path);
    if (version === 'first' || version === 'remote') { remoteBytes = content; remoteVersion = version; }
    const expected = JSON.parse(await readFile(path+'.expected.json','utf8')).byShift.Nights;
    if(version==='remote')return {expected};
    const bytes = content.toString('base64');
    const result = await page.evaluate(async ({cid,version,sameClient,bytes})=>{
      const {workbooks} = await import('/src/lib/workbook/client.ts');
      const {registerFile} = await import('/src/capabilities/data.ts');
      const {activeClientNow} = await import('/src/lib/activeClient.ts');
      const file = new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],'Packing.xlsx');
      const fileId = 'wb-tracking-'+version;
      await workbooks().read(fileId,file.name,file);
      const {fingerprint}=await import('/src/lib/fileLink/link.ts');
      const now=Date.now();
      const client=sameClient ? (await activeClientNow()).client : 'Separate fixture business';
      const source=await registerFile({conversationId:cid,now},{fileId,fileName:file.name,kind:'workbook',bytes:file.size,status:'ready',client,
        origin:version==='first' ? undefined : {kind:'link',url:'https://example.invalid/tracking/Packing.xlsx',service:'web',said:'Packing',host:'example.invalid',path:'/tracking/Packing.xlsx',hash:await fingerprint(file),modifiedAt:now,checkedAt:now}});
      return source.id;
    },{cid,version,sameClient,bytes});
    return {id:result,expected};
  };
  const first=await register('first');
  await page.evaluate(async ({cid,source})=>{
    const {patchStudy}=await import('/src/db.ts');
    const {runCall}=await import('/src/capabilities/registry.ts');
    const ctx={conversationId:cid,now:Date.now()};
    const result=await runCall(ctx,{id:'get',name:'query_data',input:{title:'Packing variance by shift',source,sheet:'Shift report',groupBy:['Shift'],measures:[{op:'sum',column:'Variance £'}]}},{confirmed:true});
    if(!result.ok)throw new Error(result.why);
    const chart=await runCall(ctx,{id:'draw',name:'make_chart',input:{title:'Packing variance by shift',resultId:result.data.resultId,type:'bar',unit:'GBP'}},{confirmed:true});
    if(!chart.ok)throw new Error(chart.why);
    await patchStudy(cid,s=>({facts:{...s.facts,turns:[
      {id:'ask',who:'Fixture',kind:'typed',at:ctx.now,text:'Show variance by shift as a chart'},
      {id:'graph',who:'Luna',kind:'reply',at:ctx.now+1,text:'Here is shift variance.',used:[{callId:'get',name:'query_data',status:'done',kind:'read',at:ctx.now,title:'Read shift variance',says:result.says,refs:result.refs},{callId:'draw',name:'make_chart',status:'done',kind:'local',at:ctx.now,title:'Draw the chart',says:chart.says,refs:chart.refs}]}
    ]}}));
  },{cid,source:first.id});
  let requests=0;
  await page.route('**/functions/v1/assist',r=>{requests++;return r.abort();});
  await t.go('#/ai?c='+cid);
  const ask=async words=>{await page.locator('.ai-box').fill(words);await page.getByRole('button',{name:'Send',exact:true}).click();};
  await ask('Turn that graph into an HTML dashboard');
  const offer=page.getByRole('button',{name:'Yes, track changes'});
  await offer.waitFor();
  ok(await page.getByText(/Do you want this dashboard to track changes/).count()===1,'Luna asks before tracking the workbook');
  const preview=page.locator('[data-artifact-preview]');
  const frame=page.frameLocator('[data-artifact-preview]');
  const value=async()=>Number((await frame.locator('.values tr').filter({has:frame.getByText('Nights',{exact:true})}).locator('td').last().textContent()).replace(/[^0-9.-]/g,''));
  const awaitValue=async n=>{await frame.getByText('Nights',{exact:true}).last().waitFor({state:'attached'});for(let i=0;i<45;i++){try{if(Math.abs(await value()-n)<0.001)return true;}catch{}await page.waitForTimeout(300);}return false;};
  ok(await awaitValue(first.expected),'The original dashboard matches the first workbook');
  await ask('Yes');
  await page.getByText(/Paste a link to the original Excel workbook/).waitFor();
  ok(!await page.getByRole('button',{name:'Download live HTML'}).count(),'A one-time upload asks for the original file link before enabling live tracking');
  await ask('https://example.invalid/tracking/Packing.xlsx');
  await page.getByRole('button',{name:'Download live HTML'}).waitFor();
  ok(!await offer.count(),'A conversational Yes enables tracking and clears the choice');
  const artifactId = await preview.getAttribute('data-artifact-preview');
  const baseline = await page.evaluate(async ({cid, artifactId}) => {
    const {runCall} = await import('/src/capabilities/registry.ts');
    const ctx = {now:Date.now(),conversationId:cid};
    const saved = await runCall(ctx,{id:'track',name:'track_project_dashboard',input:{artifactId}},{confirmed:true});
    if (!saved.ok) throw Error(saved.why);
    const r = await runCall(ctx,{id:'baseline',name:'project_kpi',input:{}},{confirmed:false});
    if (!r.ok) throw Error(r.why);
    return r.data.readings[0].metrics[0].baseline;
  }, {cid,artifactId});
  const freshness = () => page.evaluate(async id => {
    const { getStandingArtifact } = await import('/src/colleague/htmlArtifacts.ts');
    const { checkedAt, recalculatedAt } = await getStandingArtifact(id);
    return { checkedAt, recalculatedAt };
  }, artifactId);
  const initialTimes = await freshness(), beforeUnchanged = unchangedReads;
  await register('foreign',false);
  await page.getByRole('button',{name:'Refresh now'}).click();
  await page.getByText(/Live · Checked/).waitFor();
  ok(await awaitValue(first.expected),'A newer copy at the same URL belonging to another customer is excluded');
  await page.waitForFunction(async ({id, at}) => {
    const {getStandingArtifact} = await import('/src/colleague/htmlArtifacts.ts');
    return (await getStandingArtifact(id)).checkedAt > at;
  }, {id:artifactId, at:initialTimes.checkedAt});
  const sameTimes = await freshness();
  ok(unchangedReads > beforeUnchanged && sameTimes.recalculatedAt === initialTimes.recalculatedAt, 'An unchanged workbook advances Checked without downloading or recalculating it');
  ok(await page.getByRole('status').filter({hasText:/Checked .*Recalculated /}).count() > 0, 'The live tracker shows both times');
  // An in-flight download must not follow its source into a different customer.
  // Correct the first Nights variance, then keep the later weekly update below
  // independent so that focus-driven refresh still has a new file to discover.
  const corrected=XLSX.read(remoteBytes,{type:'buffer'});
  const shift=corrected.Sheets['Shift report'];
  assert.equal(shift.B5.v,'Nights');
  assert.equal(shift.F1.v,'Variance £');
  shift.F5.v+=125;
  remoteBytes=XLSX.write(corrected,{type:'buffer',bookType:'xlsx'});
  remoteVersion='corrected';
  const snapshot=()=>page.evaluate(async id=>{
    const {allSources}=await import('/src/capabilities/data.ts');
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const {checkedAt,recalculatedAt,metrics}=await getStandingArtifact(id);
    const sources=(await allSources()).filter(s=>s.facts.fileName==='Packing.xlsx')
      .map(s=>({id:s.id,fileId:s.facts.fileId,client:s.facts.client,origin:s.facts.origin}))
      .sort((a,b)=>a.id.localeCompare(b.id));
    return {sources,checkedAt,recalculatedAt,metrics};
  },artifactId);
  const original=await snapshot();
  const linked=original.sources.filter(s=>s.origin?.kind==='link' && !s.client);
  assert.equal(linked.length,1);
  const move=client=>page.evaluate(async ({id,client})=>{
    const {patchStudy}=await import('/src/db.ts');
    await patchStudy(id,s=>({facts:{...s.facts,source:{...s.facts.source,client}}}));
  },{id:linked[0].id,client});
  const refresh=page.getByRole('button',{name:'Refresh now'});
  let resume;
  heldRequest=new Promise(resolve=>{resume=resolve;});
  const checking=page.waitForRequest('**/functions/v1/link');
  try {
    await refresh.click();
    await checking;
    await move('Third business');
  } finally {
    heldRequest=undefined;
    resume();
  }
  await page.getByText(/Showing the last saved data/).waitFor();
  assert.ok(await awaitValue(first.expected));
  const moved=await snapshot();
  const expected=structuredClone(original);
  expected.sources.find(s=>s.id===linked[0].id).client='Third business';
  assert.deepEqual(moved,expected,'The reassignment alone persists, without another edition or changed dashboard metrics or times');
  await move(linked[0].client);
  await refresh.click();
  await page.getByText(/Live · Checked/).waitFor();
  assert.ok(await awaitValue(first.expected+125),'The same correction can be retried after the original assignment is restored');
  const retried=await snapshot();
  assert.equal(retried.sources.length,original.sources.length+1);
  assert.ok(retried.recalculatedAt>original.recalculatedAt);
  const added=retried.sources.filter(s=>!original.sources.some(old=>old.id===s.id));
  ok(added.length===1 && added[0].client===linked[0].client && added[0].origin?.kind==='link',
    'Reassignment during refresh preserves the last verified figures and the correction is saved once under the restored assignment');

  const later=await register('remote');
  const beforeReads=linkReads;
  await page.evaluate(()=>{
    const now=Date.now.bind(Date);
    Date.now=()=>now()+360000;
    window.dispatchEvent(new Event('focus'));
  });
  ok(await awaitValue(later.expected) && first.expected!==later.expected && linkReads>beforeReads,`A changed Excel file at the original URL updates Nights from ${first.expected} to ${later.expected}`);
  const changedTimes = await freshness();
  ok(changedTimes.recalculatedAt > retried.recalculatedAt, 'A changed workbook advances Recalculated');
  await ask('Turn that graph into an HTML dashboard');
  await page.getByText(/already tracking its source in Artifacts/).waitFor();
  ok(await awaitValue(later.expected),'Requesting the dashboard again opens the live figures without quoting the old graph');
  const latest = await page.evaluate(async cid => {
    const {runCall} = await import('/src/capabilities/registry.ts');
    const r = await runCall({now:Date.now(),conversationId:cid},{id:'latest',name:'project_kpi',input:{}},{confirmed:false});
    if (!r.ok) throw Error(r.why);
    return r.data.readings[0].metrics[0];
  },cid);
  ok(latest.baseline === baseline && latest.latest !== baseline, 'Project KPI keeps its original baseline when the linked workbook changes');
  let release;
  heldRequest = new Promise(resolve=>{release=resolve;});
  const started = page.waitForRequest('**/functions/v1/link');
  await page.getByRole('button',{name:'Refresh now'}).click();
  await started;
  offline=true;
  await page.getByRole('button',{name:'Refresh now'}).click();
  heldRequest=undefined;
  release();
  await page.getByText(/Showing the last saved data/).waitFor();
  ok(await awaitValue(later.expected),'When the source is unavailable, the last checked result stays visible');
  const staleStatus = await page.locator('.luna-art-tools > [role=status]').innerText();
  ok(!/^Live\b/.test(staleStatus) && /last saved data/.test(staleStatus), 'An unavailable source is labelled as saved data even while tracking is enabled');
  offline=false;
  await page.getByRole('button',{name:'Refresh now'}).click();
  await page.getByText(/Live · Checked/).waitFor();
  const id=await preview.getAttribute('data-artifact-preview');
  const dl=page.waitForEvent('download'); await page.getByRole('button',{name:'Download live HTML'}).click();
  const file=await dl; const html=await readFile(await file.path(),'utf8');
  ok(html.includes(encodeURIComponent('artifact:'+id)) && html.includes('http-equiv="refresh"') && !html.includes('access_token'),'Downloaded live HTML opens the same authenticated dashboard');
  await ask('Stop tracking this dashboard');
  await page.getByText('I’ll keep this version as a snapshot in Artifacts.').waitFor();
  await page.getByRole('button',{name:'Download HTML',exact:true}).waitFor();
  ok(await awaitValue(later.expected) && requests===0,'Stopping tracking keeps the latest verified values without an AI call');
} finally { await rm(dir,{recursive:true,force:true}); }
await t.finish('Luna follows the connected source from the saved HTML dashboard.');
