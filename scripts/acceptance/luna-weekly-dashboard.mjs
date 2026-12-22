// A touch session with physical Excel files. Seed the analysis tool calls only;
// all editions, figures, interactions and conversation revisions use the app.
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import {openApp} from '../lib/tocBrowser.mjs';

const fixtures = (name, table) => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(table), 'Daily');
  return { name, mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(book,{type:'buffer',bookType:'xlsx'}) };
};
const day = n=>new Date(Date.UTC(2026,5,n,12));
const production = (n,qty,target)=>fixtures('Production '+n+'.xlsx',[['Day','Line','Good units','Planned units'],[day(n),'P1',qty,target]]);
const stops = (n,minutes)=>fixtures('Downtime '+n+'.xlsx',[['Day','Line','Reason','Minutes'],...minutes.map(([reason,m])=>[day(n),'P1',reason,m])]);
const first = [production(1,90,100),stops(1,[['Feed',10],['Film',20]])];
const t = await openApp({width:390,height:844,mobile:true,args:['--disable-gpu','--disable-webgl']});
const {page} = t;
const returns=process.env.LUNA_DENSE_REWORK==='returns';
const balanced=process.env.LUNA_DENSE_REWORK==='balanced';
const signed=balanced||returns||process.env.LUNA_DENSE_REWORK==='signed';
const coverageExpected=balanced?'Partial · 12,000 of 72,000 excluded':returns?'Partial · 16,384 of 65,536 excluded':'Partial · 12,000 of 60,000 excluded';
const dense=signed || process.env.LUNA_DENSE_REWORK==='1';
const wasteExpected=balanced?'0':returns?'36,?864':signed?'21,?000':dense?'6,?000':'18';
page.setDefaultTimeout(dense?55000:18000);
try {
  await t.seed();
  const cid = 'fixture-weekly-operations';
  await page.evaluate(async ({cid,files})=>{
    const {putStudy,patchStudy} = await import('/src/db.ts');
    const {newConversation} = await import('/src/colleague/conversation.ts');
    const {workbooks} = await import('/src/lib/workbook/client.ts');
    const {registerFile} = await import('/src/capabilities/data.ts');
    const {runCall} = await import('/src/capabilities/registry.ts');
    await putStudy(newConversation({id:cid,at:Date.now(),name:'Monday review'}));
    const ctx = {conversationId:cid,now:Date.now()}, used=[];
    for(const [i,item] of files.entries()){
      const file = new File([Uint8Array.from(atob(item.bytes),c=>c.charCodeAt(0))],item.name);
      const fileId='wb-meeting-'+i;
      const profile=await workbooks().read(fileId,file.name,file);
      const src=await registerFile(ctx,{fileId,fileName:file.name,kind:'workbook',bytes:file.size,status:'ready',sheets:profile.sheets.map(s=>({name:s.name,rows:s.rows,columns:s.columns.map(c=>({name:c.name,type:c.type}))}))});
      const call=async (name,input)=>{
        const result=await runCall(ctx,{id:name+i,name,input},{confirmed:true});
        if(!result.ok || !result.refs?.length) throw new Error(JSON.stringify(result));
        used.push({callId:name+i,name,status:'done',kind:'read',at:ctx.now,title:input.title,says:result.says,refs:result.refs});
        return result;
      };
      const q=i ? {groupBy:['Reason'],measures:[{op:'sum',column:'Minutes'}]} : {groupBy:['Line'],time:{column:'Day',by:'day'},measures:[{op:'sum',column:'Good units'},{op:'sum',column:'Planned units'},{op:'count'},{op:'count',column:'Planned units'}],derive:[{as:'Attainment',op:'ratio',a:0,b:1,format:'percent'}]};
      const result=await call('query_data',{source:src.id,sheet:'Daily',title:i?'Downtime by reason':'Production attainment',...q});
      if(i) await call('make_chart',{title:'Downtime by reason',resultId:result.data.resultId,type:'bar',unit:'min'});
    }
    await patchStudy(cid,s=>({facts:{...s.facts,turns:[{id:'ask',who:'Fixture',kind:'typed',at:ctx.now,text:'Review production and downtime'},{id:'compiled',who:'Luna',kind:'reply',at:ctx.now+1,text:'Here are the production and downtime figures.',used}]}}));
  },{cid,files:first.map(f=>({name:f.name,bytes:f.buffer.toString('base64')}))});
  await page.evaluate(() => {
    class Recognition {
      start() { window.fixtureEar = this; }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    }
    window.SpeechRecognition = window.webkitSpeechRecognition = Recognition;
  });
  let modelRequest, followupSource, followupAnswer;
  await page.route('**/functions/v1/assist',route=>{
    const body=route.request().postDataJSON();
    if(body?.task==='colleague' && !modelRequest) {
      modelRequest=body;
      if(followupSource) return route.fulfill({json:{ok:true,calls:[{id:'meeting-followup',name:'query_data',input:{source:followupSource,title:'Stops in the selected view',measures:[{op:'sum',column:'Minutes'}]}}]}});
    } else if(body?.task==='colleague') followupAnswer=body;
    return route.fulfill({json:{ok:true,reply:'The filtered figures show the size of the shortfall. The reason needs more evidence.'}});
  });
  await t.go('#/ai?c='+cid);
  const ask=async words=>{await page.locator('.ai-box').fill(words);await page.getByRole('button',{name:'Send',exact:true}).click();};
  await ask(dense?'Turn these visuals into an HTML dashboard':'Turn these results into an HTML dashboard');
  assert.equal(modelRequest,undefined,'A direct conversion should use the existing results');
  const preview=page.locator('[data-artifact-preview]');
  if(!await preview.isVisible({timeout:1200})) {
    const receipt=page.locator('.luna-file-receipt').last();
    await receipt.waitFor(); await receipt.tap();
  }
  const frame=page.frameLocator('[data-artifact-preview]');
  const card=label=>frame.locator('.metric-drill').filter({has:frame.locator('summary span').getByText(label,{exact:true})});
  const value=async (label,v)=>{ await card(label).locator('summary strong').filter({hasText:new RegExp('^'+v+'$')}).waitFor({timeout:12000});};
  await value('Good units','90'); await value('Minutes','30');
  const views=frame.getByRole('group',{name:'Dashboard view'});
  assert.equal(await card('rows').isVisible(),false);
  assert.equal(await card('count of Planned units').isVisible(),false);
  await views.getByLabel('Full analysis',{exact:true}).check();
  await value('rows','1');
  await value('count of Planned units','1');
  await views.getByLabel('Overview',{exact:true}).check();
  await card('Minutes').locator('summary').tap();
  await card('Minutes').getByRole('cell',{name:'Film',exact:true}).waitFor();
  assert.match(await card('Minutes').innerText(),/Daily!/);
  await card('Minutes').locator('summary').tap();
  console.log('PASS touch drill-through to both reasons and source cells, then return in place');
  const update=page.locator('.luna-update-files');
  await update.locator('summary').tap();
  const addFiles=async(files,mode,expected=/Dashboard updated|Already up to date/)=>{
    for(let i=0;i<files.length;i++){
      const field=update.locator('fieldset').filter({has:page.locator('legend').getByText(i?'Downtime':'Production',{exact:false})});
      await field.locator('input').setInputFiles(files[i]);
      await field.locator('select').selectOption(mode);
    }
    await update.getByRole('button',{name:'Update dashboard'}).tap();
    await update.getByRole('status').filter({hasText:expected}).waitFor({timeout:20000}).catch(async e=>{throw new Error(await update.innerText(),{cause:e});});
  };
  await addFiles(first.map(f=>({...f,name:'Initial copy '+f.name})),'append');
  assert.match(await update.innerText(),/Already up to date/);
  const week2=[production(8,10,20),stops(8,[['Feed',5]])];
  await addFiles(week2,'append');
  await value('Good units','100');await value('Minutes','35'); await value('Attainment','83.3.*%');
  console.log('PASS separate weekly workbooks appended and ratio recalculated from raw rows');
  await addFiles(week2.map(f=>({...f,name:'Copy '+f.name})),'append');
  assert.match(await update.innerText(),/Already up to date/);
  // A file can pass date checks yet fail when the dashboard reads its measures.
  const dashboardId = await preview.getAttribute('data-artifact-preview');
  const savedBatch = () => page.evaluate(async ({cid,dashboardId})=>{
    const {getStudy}=await import('/src/db.ts');
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const board=await getStandingArtifact(dashboardId);
    const {workbooks,ownerSource}=(await getStudy(cid)).facts;
    return {workbooks:workbooks??[],ownerSource,manual:board.recipe.manual,metrics:board.metrics,html:board.html};
  },{cid,dashboardId});
  const previous=await savedBatch();
  const wrongColumn=fixtures('Downtime 8.xlsx',[['Day','Line','Reason','Duration'],[day(8),'P1','Feed',7]]);
  const corrected=[production(8,16,20),stops(8,[['Feed',2],['Feed',{t:'n',f:'1+2',v:3}],['Feed',0]])];
  await addFiles([corrected[0],wrongColumn],'correct',/missing|Minutes|column/i);
  await value('Good units','100');await value('Minutes','35');
  assert.deepEqual(await savedBatch(),previous,'Rejected correction changed the conversation or dashboard');

  // The dates still match but this report tracks shipments, not production.
  const dispatch=fixtures('Production 8.xlsx',[['Dispatch date','Line','Good units','Planned units'],[day(8),'P1',16,20]]);
  await addFiles([dispatch,corrected[1]],'correct',/Dispatch date.*Day.*unchanged/i);
  assert.deepEqual(await savedBatch(),previous,'Changed date definition published a partial correction');
  await value('Good units','100');await value('Minutes','35');
  for(const [value,expected] of [
    [{v:0.08,t:'n',z:'0.00%'},/percentage.*Good units.*unchanged/i],
    ['awaiting tally',/text.*Good units.*unchanged/i],
  ]){
    const mixed=fixtures('Production 8.xlsx',[
      ['Day','Line','Good units','Planned units'],[day(8),'P1',8,10],[day(8),'P2',value,10],
    ]);
    await addFiles([mixed,corrected[1]],'correct',expected);
    assert.deepEqual(await savedBatch(),previous,'Changed units published a partial correction');
  }
  // A complete first workbook must wait for a usable second one.
  for(const [cell,expected] of [
    [null,/blank.*Minutes.*unchanged/i],
    [{t:'e',v:7},/Excel errors.*Minutes.*unchanged/i],
    [{t:'n',f:'1+2'},/formulas without saved results.*Minutes.*unchanged/i],
  ]){
    const broken=stops(8,[['Feed',2],['Feed',cell]]);
    await addFiles([corrected[0],broken],'correct',expected);
    await value('Good units','100');await value('Minutes','35');
    assert.deepEqual(await savedBatch(),previous,'Broken downtime published a partial correction');
  }
  await addFiles(corrected,'correct');
  await value('Good units','106');await value('Minutes','35');
  const batch=await savedBatch();
  assert.equal(batch.workbooks.length,previous.workbooks.length+2);
  for(const family of Object.values(batch.manual)){
    assert.equal(family.active.length,2);
    assert.equal(family.retired.length,1);
  }
  await addFiles(corrected,'correct',/Already up to date/);
  assert.deepEqual(await savedBatch(),batch);
  console.log('PASS two-file correction rejected without changing chat or dashboard, repaired and retried once');
  console.log('PASS renamed duplicate ignored and corrected week appears once');
  await update.locator('summary').tap();
  const filters=page.locator('.luna-filter-menu');await filters.locator('summary').tap();
  await filters.getByLabel('Period',{exact:true}).selectOption('2026-06-08');
  await value('Good units','16');await value('Minutes','5');
  await card('Minutes').locator('summary').tap();
  followupSource='dashboard:'+await preview.getAttribute('data-artifact-preview')+':'+await card('Minutes').getAttribute('data-result');
  await page.getByRole('button',{name:'Talk about this dashboard'}).tap();
  await page.waitForFunction(()=>!!window.fixtureEar?.onresult);
  await page.evaluate(()=>window.fixtureEar.onresult({resultIndex:0,results:[{0:{transcript:'Investigate the shortfall using the active dashboard and explain what the records establish.'},isFinal:true,length:1}]}));
  for(let wait=0;!modelRequest && wait<60;wait++) await page.waitForTimeout(250);
  assert.ok(modelRequest,'A spoken dashboard question reached the colleague gateway');
  const payload=JSON.stringify(modelRequest);
  assert.match(payload,/2026-06-08/); assert.match(payload,/Downtime 8/); assert.match(payload,/dashboard open/);
  for(let wait=0;!followupAnswer && wait<60;wait++) await page.waitForTimeout(250);
  assert.ok(followupAnswer,'Luna received the scoped query result');
  const savedAnswer=await page.evaluate(async cid=>{
    const {getStudy}=await import('/src/db.ts');
    const {outputsOfConversation}=await import('/src/capabilities/data.ts');
    return outputsOfConversation(await getStudy(cid)).results.find(r=>r.title==='Stops in the selected view');
  },cid);
  assert.deepEqual(savedAnswer?.result.totals,[5]);
  assert.equal(await preview.isVisible(),true);
  console.log('PASS simulated speech reached the gateway with the displayed scope while the dashboard remained open');
  await page.getByRole('button',{name:'End voice conversation'}).tap();
  await filters.getByLabel('Period',{exact:true}).selectOption('');await value('Minutes','35');
  await filters.locator('summary').tap();
  assert.equal(await page.getByRole('button',{name:'Talk about this dashboard'}).isVisible(),true);
  console.log('PASS a shared date selection filters production and event totals, full view restores');
  const id=await preview.getAttribute('data-artifact-preview');
  await page.setViewportSize({width:1440,height:900});
  await ask('Change the downtime bar chart to a pie chart and move it to the top');
  await page.getByText('I updated this dashboard and kept your view.',{exact:true}).first().waitFor();
  await ask('Show the date ranges on the dashboard');
  await page.getByText(/Recorded periods · 2026-06-01 – 2026-06-08/).waitFor();
  const check=async()=>page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const {openDashboardContext}=await import('/src/colleague/openDashboardContext.ts');
    const a=await getStandingArtifact(id), section=a.recipe.report.sections[0];
    return {type:a.recipe.charts.find(c=>c.id===section.chartId)?.versions.at(-1).type,context:openDashboardContext(a),id:a.id};
  },id);
  await frame.locator('.dashboard-grid > section:first-child path[data-chart-point]').first().waitFor({state:'visible'});
  let published=await check();
  assert.equal(published.type,'pie');assert.match(published.context,/106/);assert.match(published.context,/Production 8/);
  const inspections=fixtures('Rework checks.xlsx',balanced?[
    ['Day','Job reference','Waste kg','Posting','Cell'],
    ...Array.from({length:72000},(_,i)=>[day(1+Math.floor(i/6)%14),'C-'+i,[3.25,-3.25,null,0,1.5,-1.5][i%6],
      ['Post','Cancelled','Awaiting check','Measured zero','Post','Cancelled'][i%6],i%3?'Blanking':'Stamping']),
  ]:returns?[
    ['Zone','Day','Entry type','Ticket','Waste kg'],
    ...Array.from({length:65536},(_,i)=>[i%3?'Folding':'Trim',day(1+i%14),['Post','Checked zero','Held','Reversal','Post','Checked zero','Reversal','Held'][i%8],
      'R-'+i,[2.5,0,null,-1.25,3.75,0,-0.5,null][i%8]]),
  ]:signed?[
    ['Ticket','Entry type','Waste kg','Zone','Day'],
    ...Array.from({length:60000},(_,i)=>['T-'+i,['Post','Post','Reversal','Zero checked','Awaiting scale'][i%5],
      [1.25,0.75,-0.25,0,null][i%5],i%2?'Saw':'Polish',day(1+i%14)]),
  ]:dense?[
    ['Day','Inspection area','Waste kg','Batch reference','Comment'],
    ...Array.from({length:48000},(_,i)=>[day(i%2?8:9),i%2?'Trimming':'Blanking',i%4===0?0.5:0,'B-'+i,i%71?'':'Recheck label']),
  ]:[
    ['Day','Inspection area','Waste kg'],[day(8),'Sealing',7],[day(9),'Checking',11],
  ]);
  await page.getByRole('button',{name:'Add data',exact:true}).click();
  const form=page.locator('.luna-source-flow');
  const older={...week2[0],name:'Review export.xlsx'};
  await form.getByLabel('Dashboard workbooks').setInputFiles(older);
  await form.getByText('Ready · Uploaded on this device',{exact:true}).waitFor();
  await form.getByRole('button',{name:'Add to dashboard'}).click();
  await form.getByRole('alert').filter({hasText:'superseded'}).waitFor();
  await form.getByRole('button',{name:'Remove Review export.xlsx'}).click();
  await form.getByLabel('Dashboard workbooks').setInputFiles(inspections);
  await form.getByText('Ready · Uploaded on this device',{exact:true}).waitFor();
  await form.getByRole('button',{name:'Add to dashboard'}).click();
  await views.getByLabel('Waste',{exact:true}).check();
  await value('Waste kg',wasteExpected);
  // Returns have 8,192 blocks at 4.5 kg, two checked zeroes and two missing weights each.
  // Original signed case has 12,000 blocks at 1.75 kg. Each includes a measured zero and one pending scale ticket.
  async function checkCoverage(){
    const warning=card('Waste kg').locator('summary [data-coverage-warning]');
    if (!signed) { assert.equal(await warning.count(),0); return; }
    assert.equal(await warning.count(),1,'Missing weights must be visible before opening the card');
    const partial=coverageExpected;
    assert.equal(await warning.innerText(),partial);
    assert.ok((await check()).context.includes(partial));
    assert.equal(await card('Good units').locator('[data-coverage-warning]').count(),0);
  }
  await checkCoverage();
  await ask('Filter Line to P1');
  await page.getByText(/Rework checks.xlsx.*no column matching “Line”/).first().waitFor();
  await views.getByLabel('Full analysis',{exact:true}).check();
  await value('Good units','106');
  await value('Planned units','120');
  await value('Minutes','35');
  await value('rows','2');
  await value('count of Planned units','2');
  await value('Waste kg',wasteExpected);
  const ledger=await page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const a=await getStandingArtifact(id);
    return {id:a.id,bindings:a.recipe.queries.length,filters:a.recipe.columnFilters ?? [],
      production:Object.values(a.recipe.manual).find(f=>f.active.some(e=>e.name.startsWith('Production')))};
  },id);
  assert.equal(ledger.id,id);
  assert.equal(ledger.bindings,3);
  assert.deepEqual(ledger.filters,[]);
  assert.equal(ledger.production.active.length,2);
  assert.equal(ledger.production.retired.length,1);
  console.log('PASS corrected production weeks, an unrelated inspection subject, filter refusal and full supporting counts on the original dashboard');
  // A cumulative export can have both endpoints and still lose a saved shift.
  const rollup = middle => fixtures('Production history.xlsx', [
    ['Day','Line','Good units','Planned units','Shift Code'],
    [day(1),'P1',90,100,'D'], ...middle, [day(15),'P1',30,40,'D'],
  ]);
  const replace = async (file, mode = 'replace') => {
    const field = update.locator('fieldset').filter({has:page.locator('legend').getByText('Production',{exact:false})});
    await field.locator('input').waitFor({state:'visible'});
    await field.locator('input').setInputFiles(file);
    await field.locator('select').selectOption(mode);
    await update.getByRole('button',{name:'Update dashboard'}).tap();
    const status = update.getByRole('status');
    await status.filter({hasText:/updated|missing|does not cover/i}).waitFor({timeout:20000});
    return status.innerText();
  };
  // Adding a subject rebuilds the toolbar. Wait for the new summary and
  // its three bindings before interacting with the actual upload controls.
  const sources=update.locator('summary').filter({hasText:'Data sources (3)'});
  await sources.waitFor({state:'visible'});
  // The chart was rearranged at desktop width. Open and close it there
  // with the mouse, then switch back to a phone to upload by touch.
  const uploadForm=update.locator('form');
  // Simulate the backup warning appearing during a mouse press, without
  // touching sync state. It used to push the toolbar past a stationary mouse.
  await sources.evaluate(summary=>{
    summary.addEventListener('pointerdown',()=>{
      const row=document.createElement('div');
      row.className='cloud-row cloud-signedin';
      row.dataset.fixture='backup-warning';
      row.textContent='Backup paused';
      row.style.minHeight='61px';
      summary.closest('.nv-main').prepend(row);
    },{once:true});
  });
  await sources.click({delay:100});
  const warning=page.locator('[data-fixture="backup-warning"]');
  await warning.waitFor({state:'visible'});
  await uploadForm.waitFor({state:'visible'});
  await sources.press('Enter');
  await uploadForm.waitFor({state:'hidden'});
  await sources.press('Space');
  await uploadForm.waitFor({state:'visible'});
  await sources.evaluate(summary=>summary.addEventListener('pointerdown',()=>{
    document.querySelector('[data-fixture="backup-warning"]').remove();
  },{once:true}));
  await sources.click({delay:100});
  await uploadForm.waitFor({state:'hidden'});
  await page.setViewportSize({width:390,height:844});
  await page.locator('.luna-art-tools > [aria-busy="false"]').waitFor();
  await sources.scrollIntoViewIfNeeded();
  await sources.tap();
  await uploadForm.waitFor({state:'visible'});
  const before = await check();
  const rejected = await replace(rollup([]));
  assert.match(rejected,/2026-06-08/, 'Missing the middle week must leave the corrected dashboard intact. Received '+rejected);
  assert.deepEqual(await check(),before);
  await value('Good units','106');
  await value('Minutes','35');
  const accepted = await replace(rollup([[day(8),'P1',2,3,'D'],[day(8),'P1',4,5,'N'],[day(8),'P2',10,12,'N']]));
  assert.match(accepted,/Dashboard updated/);
  await value('Good units','136');
  await value('Planned units','160');
  await value('Attainment','85.*%');
  await value('Minutes','35');
  await value('Waste kg',wasteExpected);
  await checkCoverage();
  const complete = await check();
  const fullBatch=await savedBatch();
  // Every day, line, code, value and row count survives but P1 loses the night shift.
  const lostNight=rollup([[day(8),'P1',2,3,'D'],[day(8),'P1',4,5,'D'],[day(8),'P2',10,12,'N']]);
  assert.match(await replace(lostNight,'correct'),/missing.*P1.*shift code N.*2026-06-08/i);
  assert.deepEqual(await savedBatch(),fullBatch);
  await value('Good units','136');
  assert.match(await replace(rollup([]),'correct'),/2026-06-08/);
  assert.deepEqual(await check(),complete);
  await value('Good units','136');
  // A corrected download from a filtered view can omit a line even when every day remains.
  const singleLine = rollup([[day(8),'P1',2,3,'D'],[day(8),'P1',14,17,'N']]);
  const lostLine = await replace(singleLine,'correct');
  assert.match(lostLine,/missing.*P2.*2026-06-08/i,'Same totals, but one line has disappeared. Received '+lostLine);
  assert.deepEqual(await check(),complete);
  await value('Good units','136');
  console.log('PASS same dates and totals cannot conceal the loss of P2 on 8 June');
  const history=await page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const a=await getStandingArtifact(id);
    return Object.values(a.recipe.manual).find(f=>f.active.some(e=>e.name==='Production history.xlsx'));
  },id);
  assert.equal(history.active.length,1);
  assert.equal(history.retired.length,3);
  // East still has both shift codes and both IDs. Only the N / 2 pair disappears.
  const paired = (nightId, east=1, literal=false) => fixtures('Production history.xlsx',[
    ['Day','Line','Good units','Planned units','Shift Code','Shift ID'],
    [day(1),'P1',90,100,'D',1], [day(15),'P1',30,40,'D',1],
    [day(8),'P1',2,3,'D',1], [day(8),'P1',4,5,'N',2],
    [day(8),'P2',7-east,8,'N',2],
    [day(8),'East',1,1,'D',1], [day(8),'East',1,1,'D',2],
    [day(8),'East',1,1,'N',1], [day(8),'East',east,1,'N',nightId],
  ].map((row,i)=>literal?[...row,i?row[4]:'Shift']:row));
  assert.match(await replace(paired(2),'correct'),/Dashboard updated/);
  const pairedBatch=await savedBatch();
  assert.match(await replace(paired(1,0),'correct'),/missing.*East.*shift code N.*shift id 2.*2026-06-08.*unchanged/i);
  assert.deepEqual(await savedBatch(),pairedBatch);
  await value('Good units','136');
  assert.match(await replace(paired(2,0),'correct'),/Dashboard updated/);
  await value('Good units','136');await value('Planned units','160');
  const repaired=await savedBatch();
  assert.equal(repaired.workbooks.length,pairedBatch.workbooks.length+1);
  console.log('PASS East N / 2 restored with an explicit zero and the same weekly totals');
  // Adding Shift must not turn off checks on the original roster fields.
  assert.match(await replace(paired(2,1,true),'correct'),/Dashboard updated/);
  const roster=await savedBatch();
  assert.match(await replace(paired(1,0,true),'correct'),/missing.*East.*shift code N.*shift id 2.*shift N.*2026-06-08.*unchanged/i);
  assert.deepEqual(await savedBatch(),roster);
  assert.match(await replace(paired(2,0,true),'correct'),/Dashboard updated/);
  await value('Good units','136');await value('Planned units','160');
  const correctedRoster=await savedBatch();
  assert.equal(correctedRoster.workbooks.length,roster.workbooks.length+1);
  console.log('PASS missing middle delivery refused, split shift accepted, 136 of 160 and 35 min with '+(balanced?'0':returns?'36864':signed?'21000':dense?'6000':'18')+' kg on the original dashboard',id);
  await page.reload();published=await check();assert.equal(published.type,'pie');assert.equal(published.id,id);
  assert.deepEqual((await savedBatch()).manual,correctedRoster.manual);
  if(signed) assert.ok(published.context.includes(coverageExpected));
  console.log('PASS natural-language pie revision persists on the original dashboard with current source context');
} finally { await t.browser.close(); }
