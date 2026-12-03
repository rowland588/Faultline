/* Authored Line Talk / line-walk reports retain their complete native paper in every combined export.
 * Fictional records only. Two different photos both called P1 must remain different in the area's single PDF. */
import { BASE, openApp } from '../lib/tocBrowser.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const t = await openApp(); const {page:p,ok}=t;
await t.go('#/room');
const fixture=await p.evaluate(async()=>{
  const db=await import('/src/db.ts');
  const core=await import('/src/db/core.ts');
  await (await core.getDB()).put('meta','11111111-1111-1111-1111-111111111111','org.mine');
  const w=await db.createWorkspace('Packaging alpha');
  await db.patchWorkspaceRecord(w.id,{assets:['Whole line','Washer'],siteName:'Test site',areaName:'Packing'});
  const at=Date.now();
  await db.addObservation({id:'timed-stop',workspaceId:w.id,category:'Unplanned stop',asset:'Washer',startedAt:at-600000,endedAt:at-180000,durationMs:420000,timing:'typed',count:1,media:[],createdAt:at,updatedAt:at});
  const walkId='acc00001-0000-4000-8000-000000000001';
  for(const [id,color,kind,body] of [['walk','#e73924','line-walk','Inspect the transfer guide after the next controlled stop.'],['engineering','#274ce2','engineering','Check the drive temperature before changing the speed.']]){
    const cv=document.createElement('canvas');cv.width=80;cv.height=60;const g=cv.getContext('2d');g.fillStyle=color;g.fillRect(0,0,80,60);
    const blob=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg'));await db.putBlob(`picture-${id}`,blob);
    await db.putStudy({id:id==='walk' ? walkId : 'acc00002-0000-4000-8000-000000000002',tool:'talk',workspaceId:w.id,name:`Conversation ${id}`,uses:[],agreed:{},startedAt:at,createdAt:at,updatedAt:at,facts:{turns:[
      {id:`photo-${id}`,kind:'photo',at,media:{blobKey:`picture-${id}`,mime:'image/jpeg',capturedAt:at}},
      {id:`reply-${id}`,kind:'reply',at:at+1,text:'The saved authored output follows.',pdfs:id==='walk' ? [{id:'legacy-copy',key:'legacy-pdf',name:'Earlier-line-walk.pdf',at}] : [],doc:{title:`Authored ${id} report`,kind,status:{state:'watch',line:'A controlled check is required.'},sections:[{heading:`Detailed ${id} findings`,text:body,points:[{text:`Action from ${id}`,basis:'observed',owner:id==='walk'?'Alex':'Sam',due:'2026-12-02',state:'action'}],photos:[{photo:'P1',caption:`Distinct ${id} photograph`}]}]}}
    ]}});
  }
  const walk=await db.getStudy(walkId);
  await db.patchStudy(walkId,{facts:{...walk.facts,turns:[{id:'superseded-walk',kind:'reply',at:at-1000,doc:{title:'Superseded walk draft',kind:'line-walk',sections:[{heading:'Old findings',text:'OBSOLETE_DRAFT_MUST_NOT_ENTER_CURRENT_PACKAGE',points:[],photos:[]}]}},...walk.facts.turns,{id:'reply-follow-up',kind:'reply',at:at+2,doc:{title:'Follow-up summary',kind:'summary',sections:[{heading:'Follow-up',text:'A separate note from the same conversation.',points:[],photos:[]}]}}]}});
  await db.putStudy({id:'talk-spoken',tool:'talk',workspaceId:w.id,name:'Recorded observation',uses:[],agreed:{},startedAt:at,createdAt:at,updatedAt:at,facts:{turns:[{id:'spoken',kind:'said',at,heard:'The guide moves when the product crosses the transfer.'}]}});
  const {jsPDF}=await (await import('/src/lib/savePdf.ts')).loadPdfLib();const old=new jsPDF();old.text('Earlier saved line walk',20,20);await db.putBlob('legacy-pdf',old.output('blob'));
  const empty=await db.createWorkspace('No tool uses yet');await db.patchWorkspaceRecord(empty.id,{assets:['Whole line','Wrapper']});
  return {line:w.id,empty:empty.id,walk:walkId};
});
const dir=mkdtempSync(join(tmpdir(),'talk-report-'));
const readDownloaded=async(dl,name)=>{
  const path=join(dir,`${name}.pdf`);await dl.saveAs(path);
  const raw=execFileSync('pdftotext',['-raw',path,'-'],{encoding:'utf8'});return {path,text:raw.replace(/\s+/g,' ')};
};
const download=async(name,press)=>{const [dl]=await Promise.all([p.waitForEvent('download',{timeout:60000}),press()]);return readDownloaded(dl,name);};
const facts=['Inspect the transfer guide after the next controlled stop.','Check the drive temperature before changing the speed.','Action from walk','Action from engineering','Alex','Sam','Distinct walk photograph','Distinct engineering photograph'];
const complete=(pdf,label)=>ok(facts.every(f=>pdf.text.includes(f)),`${label}: authored bodies, actions, owners and photo captions retained`);
const counts=await p.evaluate(async id=>{
  const db=await import('/src/db.ts');const lines=await db.listWorkspaces(),studies=await db.listAllStudies();
  const records={lines,studies,machines:[],programs:[],jobLines:[],snags:[],standards:[],projectsOn:()=>[]};
  const {itemsOn}=await import('/src/line/report/lineBundle.ts');const {areaBundle}=await import('/src/line/report/areaBundle.ts');
  return {uses:itemsOn({id},records).length,area:areaBundle({site:'Test site',area:'Packing'},records).facts[0].toolsLately};
},fixture.line);
ok(counts.uses===3 && counts.area===3,'two documents from one conversation do not inflate the line or area tool-use counts');
await t.go(`#/lines/${fixture.line}?view=reports`);
await p.locator('[data-line-reports]').waitFor();
ok(await p.getByRole('button',{name:'Choose contents',exact:true}).isVisible(),'the line report starts with choosing its contents');
ok(await p.locator('[data-current-talk-reports]').getByText('Authored walk report',{exact:true}).isVisible() && await p.locator('[data-current-talk-reports]').getByText('Superseded walk draft',{exact:true}).count()===0,'the line lists current documents directly and keeps superseded reports out');
await p.getByText('Earlier-line-walk.pdf',{exact:true}).waitFor();
ok(await p.locator('[data-saved-report-list] [data-kept="legacy-copy"]').count()===1,'an older Line Talk PDF is visible directly in Saved reports');
const old=await download('legacy',()=>p.locator('[data-kept-down="legacy-copy"]').click());
ok(old.text.includes('Earlier saved line walk'),'the old saved report downloads its original bytes');
await p.getByRole('button',{name:'Choose contents',exact:true}).click();
const walk=p.getByRole('checkbox',{name:/^Line-walk report — Authored walk report/});
const engineering=p.getByRole('checkbox',{name:/^Engineering report — Authored engineering report/});
await walk.waitFor();
ok(await walk.isChecked() && await engineering.isChecked(),'each authored output is independently selected by default');
ok(await p.getByRole('checkbox',{name:/Superseded walk draft/}).count()===0,'an earlier report version cannot be included accidentally');
ok(await p.getByRole('checkbox',{name:'Problems report',exact:true}).count()===0 && await p.getByRole('checkbox',{name:'Programs report',exact:true}).count()===0 && await p.getByRole('checkbox',{name:'Test cards',exact:true}).count()===0,'empty sections have no switches that would do nothing');
ok(await p.locator('.lr-part .sg-tiles').count()===0 && await p.locator('[data-fold="line-package-order"] .fold-b').count()===0,'content selection comes first, with the detailed contents preview closed');
// Pause delivery of the real IndexedDB result to the report in the already-loaded browser.
await t.go('#/room');
await p.evaluate(id=>{
  const native=IDBIndex.prototype.getAll;
  const waiting=[];
  globalThis.__releaseReportReads=()=>{
    IDBIndex.prototype.getAll=native;
    while(waiting.length) waiting.shift()();
  };
  IDBIndex.prototype.getAll=function(...args){
    const request=native.apply(this,args);
    if(this.objectStore.name==='observations' && this.name==='by_workspace' && args[0]===id){
      request.addEventListener('success',event=>{
        event.stopImmediatePropagation();
        globalThis.__reportWaitSeen=true;
        waiting.push(()=>request.dispatchEvent(new Event('success')));
      },{capture:true,once:true});
    }
    return request;
  };
},fixture.line);
let early=0;const countDownload=()=>early++;p.on('download',countDownload);
await p.evaluate(id=>{location.hash=`#/lines/${id}/report?full=1&save=1`;},fixture.line);
const button=p.getByRole('button',{name:'Download the full package',exact:true});
await p.waitForFunction(()=>globalThis.__reportWaitSeen,undefined,{timeout:60000});
await button.waitFor();
ok(early===0 && await button.isDisabled(),'automatic export waits for the saved stop/finding reads');
const pending=p.waitForEvent('download',{timeout:60000});
await p.evaluate(()=>globalThis.__releaseReportReads());
const full=await readDownloaded(await pending,'full');p.off('download',countDownload);
complete(full,'Full line package');
ok(!full.text.includes('OBSOLETE_DRAFT_MUST_NOT_ENTER_CURRENT_PACKAGE'),'the overall report includes current content and excludes the superseded draft');
const hasStop=/STOPS TIMED\s+7 min\s+lost in 1 stop/i.test(full.text);
ok(hasStop,`the first export includes all seven minutes of its saved timed stop instead of a premature zero${hasStop ? '' : ` — ${/STOPS TIMED.{0,110}/i.exec(full.text)?.[0] ?? 'tile missing'}`}`);
ok(full.text.includes('A separate note from the same conversation.'),'a second document in the same conversation is retained too');
ok(full.text.includes('The guide moves when the product crosses the transfer.'),'a conversation without an authored document retains its spoken transcript');
const preview=p.locator('[data-fold="line-package-order"]');
ok(await preview.count()===1,'the detailed package order remains available as an explicit preview');
if(await preview.count() && !await preview.locator('.fold-b').count())await preview.locator('.fold-toggle').click();
ok(await p.locator('[data-package] [data-group="Line Talk documents"]').count()===1,'authored documents stay together under one contents heading');
ok(await p.locator('.pdfr .sub').innerText()==='Download started.','the actual download receipt gives no obsolete Report-menu instruction');
ok(await p.locator('.pdfr a,.pdfr button').evaluateAll(xs=>xs.every(e=>{const r=e.getBoundingClientRect();return r.height>=44 && r.width>=44;})),'download Open/Send/Close controls meet the phone touch target');
await engineering.uncheck();
const selective=await download('selective',()=>p.getByRole('button',{name:'Download the full package',exact:true}).click());
ok(selective.text.includes(facts[0]) && !selective.text.includes(facts[1]),'unticking one document excludes its paper while retaining the other');
await t.go('#/area/report?site=Test+site&area=Packing');
const area=await download('area',()=>p.getByRole('button',{name:'Download',exact:true}).click());
complete(area,'Area report');
const images=execFileSync('pdfimages',['-list',area.path],{encoding:'utf8'}).split('\n').filter(l=>/^\s*\d+\s+\d+\s+image/.test(l)).map(l=>l.trim().split(/\s+/).slice(10,12).join(':'));
ok(new Set(images).size>=2,'two different conversations retain different P1 photo objects in one PDF');
await t.go(`#/talk/${fixture.walk}?doc=reply-walk`);
await p.locator('[data-doc="reply-walk"]').waitFor();
const single=await download('single-walk',()=>p.getByRole('button',{name:'Download PDF',exact:true}).click());
ok(single.text.includes(facts[0]) && single.text.includes('Alex'),'the individual report retains the same authored body and action');
const saved=await p.evaluate(async id=>{
  const all=await (await import('/src/lib/keptPdfs.ts')).listKept();
  return all.find(k=>k.studyId===id);
},fixture.walk);
ok(saved?.workspaceId===fixture.line && saved?.kind==='talk','a new individual export is catalogued for its actual line and Library');
await t.go(`#/lines/${fixture.line}?view=reports`);
ok(saved && await p.locator('[data-saved-report-list] .sc-n').filter({hasText:saved.name}).count()===1,'the same export is shown once when catalogued and kept in its conversation');
// Updating the working report must supersede the content, without relying on a new PDF snapshot.
await t.go(`#/talk/${fixture.walk}?doc=reply-walk`);
await p.getByRole('button',{name:'Edit report',exact:true}).click();
await p.getByLabel('Title',{exact:true}).fill('Updated walk report');
await p.getByLabel('Section words',{exact:true}).first().fill('CURRENT_UPDATED_TRANSFER_GUIDE_INSTRUCTION');
await p.getByRole('button',{name:'Done editing',exact:true}).click();
await p.waitForFunction(async id=>{const s=await (await import('/src/db.ts')).getStudy(id);const t=s.facts.turns.find(t=>t.id==='reply-walk');return t.doc.title==='Updated walk report' && t.docUpdatedAt>t.at;},fixture.walk);
await t.go(`#/lines/${fixture.line}?view=reports`);
await p.locator('[data-current-talk-reports]').getByText('Updated walk report',{exact:true}).waitFor();
ok(true,'an update appears directly as the current line report before making another PDF');
await p.getByRole('button',{name:'Choose contents',exact:true}).click();
const updated=await download('updated-package',()=>p.getByRole('button',{name:'Download the full package',exact:true}).click());
ok(updated.text.includes('Updated walk report') && updated.text.includes('CURRENT_UPDATED_TRANSFER_GUIDE_INSTRUCTION') && !updated.text.includes(facts[0]),'the overall package uses the edited current content rather than its older saved PDF');
await t.go(`#/talk/${fixture.walk}?doc=superseded-walk`);
await p.locator('[data-report-version="earlier"]').waitFor();
const historic=await download('old-exported-again',()=>p.getByRole('button',{name:'Download PDF',exact:true}).click());
ok(historic.text.includes('OBSOLETE_DRAFT_MUST_NOT_ENTER_CURRENT_PACKAGE'),'the old version remains available explicitly as history');
await t.go(`#/lines/${fixture.line}/report?full=1`);
const afterOld=await download('after-old-export',()=>p.getByRole('button',{name:'Download the full package',exact:true}).click());
ok(afterOld.text.includes('CURRENT_UPDATED_TRANSFER_GUIDE_INSTRUCTION') && !afterOld.text.includes('OBSOLETE_DRAFT_MUST_NOT_ENTER_CURRENT_PACKAGE'),'downloading an old report again cannot make it current in the overall package');
// A write from another context is committed before this chooser receives its notification.
const overwriteWalk = mode => p.evaluate(async ([id, mode]) => {
  const raw = await (await import('/src/db/core.ts')).getDB();
  const study = await raw.get('studies', id);
  const turns = study.facts.turns;
  const latest = turns.find(turn => turn.id === 'reply-walk');
  const at = Date.now() + 10000;
  const changed = mode === 'withdraw' ? turns.map(turn => turn.doc?.kind === 'line-walk' ? {...turn,struck:true} : turn)
    : [...turns,{...latest, id:'newest-committed', at, docUpdatedAt:at,
      doc:{...latest.doc,title:'Newest committed walk',sections:[{heading:'Final check',text:'LATEST_COMMITTED_WALK_FINDING',points:[],photos:[]}]}}];
  await raw.put('studies', {...study, updatedAt:at, facts:{...study.facts,turns:changed}});
}, [fixture.walk, mode]);
await overwriteWalk('revise');
const concurrent = await download('concurrent-revision',()=>button.click());
ok(concurrent.text.includes('LATEST_COMMITTED_WALK_FINDING') && !concurrent.text.includes('CURRENT_UPDATED_TRANSFER_GUIDE_INSTRUCTION'),'a committed replacement reaches the PDF even before the chooser refreshes');
await t.go(`#/lines/${fixture.line}/report?full=1`);
await p.getByRole('checkbox',{name:/Newest committed walk/}).waitFor();
await overwriteWalk('withdraw');
let unavailableDownloads = 0;
const counted = () => { unavailableDownloads++; };
p.on('download',counted);
await button.click();
const alert = p.getByRole('alert').filter({hasText:'Newest committed walk'});
await alert.waitFor();
ok(unavailableDownloads===0,'the chooser names a withdrawn selected paper and stops before downloading a partial package');
p.off('download',counted);
await p.getByRole('button',{name:'Tick none',exact:true}).click();
const intentional = await download('intentionally-empty-records',()=>button.click());
ok(!intentional.text.includes('LATEST_COMMITTED_WALK_FINDING') && !intentional.text.includes('Distinct engineering photograph'),'explicitly unchecking all saved records survives the fresh export read');
await t.go(`#/lines/${fixture.empty}/report?full=1`);
await p.getByRole('button',{name:'Download the full package',exact:true}).waitFor();
const bare=await download('bare-line',()=>p.getByRole('button',{name:'Download the full package',exact:true}).click());
ok(bare.text.includes('Wrapper'),'a line with no saved tool use still exports its machines');
const shots=process.env.UI_REVIEW_SHOTS;if(shots)mkdirSync(shots,{recursive:true});
for(const width of [360,820,1440]){
  await p.setViewportSize({width,height:900});await t.go(`#/lines/${fixture.line}?view=reports`);
  ok(await t.wide()<=1,`line reports fit ${width}px`);
  if(shots){
    if(await p.locator('.pdfr-x').count())await p.locator('.pdfr-x').click();
    await p.screenshot({path:join(shots,`reports-${width}.png`),fullPage:true});
    await p.getByRole('button',{name:'Choose contents',exact:true}).click();await p.locator('[data-package]').waitFor();
    const opened=p.locator('[data-fold="line-package-order"].is-open .fold-toggle');if(await opened.count())await opened.click();
    await p.screenshot({path:join(shots,`report-contents-${width}.png`),fullPage:true});
  }
}
await t.finish('Line Talk reports, independent selection, original saved copies and photos survive combined exports.');
