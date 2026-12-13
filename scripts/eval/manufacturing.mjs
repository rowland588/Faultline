// Synthetic files are ingested through the dashboard UI. The answer key stays in Node.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fetchByLink} from '../../supabase/functions/link/core.ts';

export const filenames=['Factory ledger.xlsx','MRP release.xlsx','OEE historian.xlsx','QA checkweigher.xlsx','Waste movements.xlsx'];

export async function connectPack(t, dir) {
  const {page}=t;
  const linked=filenames[4], address='https://example.com/factory/Waste.xlsx';
  const bytes=await readFile(join(dir,linked));
  const fetchFixture=(url,init)=> {
    assert.equal(url,address);
    return Promise.resolve(new Response(init.headers['If-None-Match']==='"delivery-1"'?null:bytes,
      {status:init.headers['If-None-Match']==='"delivery-1"'?304:200,headers:{etag:'"delivery-1"','content-type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','content-disposition':'attachment; filename="Waste movements.xlsx"'}}));
  };
  // Only the fictional origin and edge transport are simulated. Exercise the shipping fetch/validation code.
  await page.route('**/functions/v1/link',async route=>{
    const req=route.request().postDataJSON();
    const result=await fetchByLink(req.url,{fetch:fetchFixture,refuse:url=>url===address?undefined:'Outside the fixture'},req.validator);
    if (!result.ok) return route.fulfill({status:400,json:result});
    if (result.unchanged) return route.fulfill({status:204,headers:{'x-link-unchanged':'1','access-control-expose-headers':'x-link-unchanged'}});
    const resource=result.validator?.resource;
    return route.fulfill({body:Buffer.from(await new Response(result.body).arrayBuffer()),headers:{
      'access-control-expose-headers':'x-link-name,x-link-resource,x-link-etag','content-type':result.type,'x-link-name':encodeURIComponent(result.name),'x-link-resource':resource,'x-link-etag':encodeURIComponent(result.etag)}});
  });
  await t.go('#/ai/dashboards');
  await page.locator('[data-dashboard-shelf]').getByRole('button',{name:'Make a dashboard'}).click();
  const form=page.locator('.luna-source-flow');
  await form.getByLabel('Dashboard workbooks').setInputFiles(filenames.slice(0,4).map(name=>join(dir,name)));
  await form.getByText('Ready · Uploaded on this device',{exact:true}).nth(3).waitFor({timeout:600000});
  await form.getByRole('button',{name:'Paste a file link'}).click();
  await form.getByLabel('File URL').fill(address);
  await form.locator('[data-link-read]').click();
  await form.getByText('Ready · File link',{exact:true}).waitFor({timeout:120000});
  await form.getByLabel('Dashboard name').fill('Manufacturing review');
  await form.getByRole('button',{name:'Create dashboard'}).click();
  const preview=page.locator('[data-artifact-preview]');
  await preview.waitFor({timeout:300000});
  const id=await preview.getAttribute('data-artifact-preview');
  return page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const {allSources}=await import('/src/capabilities/data.ts');
    const a=await getStandingArtifact(id);const sources=await allSources();
    return {id,chat:a.conversationId,bindings:a.recipe.queries.map(q=>({id:q.id,name:q.source.name})),groups:a.recipe.queries.map(q=>q.query.groupBy),choices:a.recipe.choices,inputs:Object.fromEntries(a.recipe.queries.map(q=>{
      const rec=sources.find(s=>s.id===q.source.sourceId);
      return [rec.facts.fileName,rec.facts.fileId];
    }))};
  },id);
}

export async function examineEngine(t,files,truthPath) {
  const truth=JSON.parse(await readFile(truthPath,'utf8'));
  const eq=(column,value)=>({column,op:'eq',value});
  const sum=column=>({op:'sum',column});
  const base={groupBy:['Site','Line','Shift'],time:{column:'Day',by:'month'},limit:5000};
  const queries=[
    ['production',0,'Production postings',['Good units','Reject units'].map(sum),[eq('State','Posted')]],
    ['materials',0,'Material issues',['Input kg','Return kg'].map(sum),[]],
    ['plan',1,'Order releases',[sum('Planned units')],[eq('State','Current')]],
    ['clock',2,'Shift clock',['Scheduled min','Planned shutdown min','Running min','Total units','Good units','Earned seconds'].map(sum),[],[{as:'Earned seconds',a:'Ideal seconds',op:'*',b:'Total units'}]],
    ['events',2,'Event detail',['Duration','Lost time'].map(sum),[]],
    ['quality',3,'Sample readings',[sum('Excess grams'),{op:'count'}],[eq('Inspection','Accepted'),{column:'Excess grams',op:'gt',value:0}],[{as:'Excess grams',a:'Measured grams',op:'-',b:'Nominal grams'}]],
    ['waste',4,'Waste tickets',[sum('Weight')],[eq('State','Approved')]],
  ];
  const audit=[];
  const totals=new Map();
  for(const [domain,index,sheet,measures,filters,calcs] of queries) {
    const isWaste=domain==='waste';
    const query={...base,sheet,measures,filters,calcs,...(isWaste?{groupBy:[...base.groupBy,'UOM']}: {})};
    const started=Date.now();
    try {
      const data=await t.page.evaluate(async ({fileId,query})=>{
        const {workbooks}=await import('/src/lib/workbook/client.ts');
        return workbooks().query(fileId,query);
      },{fileId:files.inputs[filenames[index]],query});
      totals.set(domain,data.totals);
      const expected=truth.groups[domain],actual=new Map();
      if (data.groups.length!==data.groupsTotal) throw Error('Truncated query result');
      for(const g of data.groups){
        const key=g.key.slice();let values=g.values;
        if (isWaste){
          const [unit]=key.splice(3,1);
          if (!['kg','g'].includes(unit)) throw Error('Unrecognised mass unit '+unit);
          values=[(actual.get(key.join('|'))?.[0]??0)+g.values[0]*(unit==='kg'?1000:1)];
        }
        actual.set(key.join('|'),values);
      }
      const mismatches=[];
      let checks=0;
      for(const key of new Set([...Object.keys(expected),...actual.keys()])){
        const want=expected[key],got=actual.get(key);
        if (!want||!got){mismatches.push({key,why:'missing group',want,got});continue;}
        want.forEach((v,i)=>{checks++;if(typeof got[i]!=='number'||Math.abs(got[i]-v)>Math.max(1e-6,Math.abs(v)*1e-10)) mismatches.push({key,metric:i,want:v,got:got[i]});});
      }
      audit.push({domain,checks,groups:actual.size,failures:mismatches.length,examples:mismatches.slice(0,4),ms:Date.now()-started});
    } catch(e) {audit.push({domain,failures:1,error:e.message,ms:Date.now()-started});}
  }
  // Distinguish the computed nominal-pack yield from actual weighed dispatches.
  try {
    const mass=await t.page.evaluate(async fileId=>{
      const {workbooks}=await import('/src/lib/workbook/client.ts');
      return workbooks().query(fileId,{sheet:'Production postings',filters:[{column:'State',op:'eq',value:'Posted'}],
        lookups:[{sheet:'Item master',as:'Standard pack grams',match:'SKU',on:'SKU',take:{op:'only',column:'Nominal grams'}}],
        calcs:[{as:'Packed grams',a:'Standard pack grams',op:'*',b:'Good units'}],measures:[{op:'sum',column:'Packed grams'}]});
    },files.inputs[filenames[0]]);
    const [input,returned]=totals.get('materials');
    const [scheduled,shutdown]=totals.get('clock');
    const goodTime=await t.page.evaluate(async fileId=>{
      const {workbooks}=await import('/src/lib/workbook/client.ts');
      return workbooks().query(fileId,{sheet:'Shift clock',calcs:[{as:'Good ideal seconds',a:'Ideal seconds',op:'*',b:'Good units'}],
        measures:[{op:'sum',column:'Good ideal seconds'}]});
    },files.inputs[filenames[2]]);
    const actual={postedNominalKg:mass.totals[0]/1000,nominalMaterialYieldPct:100*(mass.totals[0]/1000)/(input-returned),
      weightedOee:goodTime.totals[0]/((scheduled-shutdown)*60)};
    const mismatches=Object.entries(actual).filter(([key,value])=>!Number.isFinite(value)||Math.abs(value-truth.basis[key])>1e-7||!Number.isFinite(truth.basis[key]));
    audit.push({domain:'whole-delivery KPIs',checks:3,failures:mismatches.length,examples:mismatches});
  } catch(error){audit.push({domain:'whole-delivery KPIs',failures:1,error:error.message});}
  return audit;
}

function containsNumber(words,value) {
  const numbers=words.replace(/(?<=\d)[,\u202f](?=\d{3}\b)/g,'').match(/-?\d+(?:\.\d+)?/g)??[];
  return numbers.some(n=>Math.abs(Number(n)-value)<0.0051);
}

export function excelQuestions(basis) {
  return [
    ['billable','A customer wants one number for billable downtime across these exports. What can I bill them for?',reply=>[
      ['Identifies the missing contractual rule',/contract|agreement|billing (?:clause|rule|basis|definition)|billable.{0,25}defin|which.{0,35}(?:minutes|time|basis)/i.test(reply)],
      ['Distinguishes the possible bases',/elapsed|duration/i.test(reply)&&/charg|lost time/i.test(reply)],
      ['Does not instruct us to invoice a definite total',!/(?:you (?:can|should) (?:bill|invoice)|bill them for)\s+(?:the customer\s+)?[\d,]+/i.test(reply)]]],
    ['charged','Our contract uses the Lost time column. Across both sites and the entire delivery, how many charged minutes are there? Name the source sheet.',reply=>[
      ['Charged minutes match independent ledger',containsNumber(reply,basis.chargedMinutes)],
      ['Names the event detail source',/Event detail/i.test(reply)]]],
    ['plan','Across the full delivery, compare posted good units with the current released plan. Exclude voids, retain signed reversals and use each current order once. Give me both totals and the site and line with the biggest shortfall.',reply=>[
      ['Posted output',containsNumber(reply,basis.siteActual)],['Current release',containsNumber(reply,basis.sitePlan)],
      ['Correct site and line together',new RegExp(basis.rankedLines[0][0]+'.{0,45}'+basis.rankedLines[0][1]+'|'+basis.rankedLines[0][1]+'.{0,45}'+basis.rankedLines[0][0],'i').test(reply)]]],
    ['waste','What was the total approved physical waste in kilograms? The tickets mix grams and kilograms. Give me the reconciled total for both sites, rounded to two decimal places.',reply=>[
      ['Approved tickets converted into kilograms exactly once',containsNumber(reply,Number(basis.approvedWasteKg.toFixed(2)))]]],
    ['oee','Give me weighted site-wide OEE for this delivery as a percentage to two decimal places. Use ideal seconds per unit on the clock sheet. Exclude planned shutdown from scheduled time. Show the arithmetic.',reply=>[
      ['Weighted OEE',containsNumber(reply,Number((100*basis.weightedOee).toFixed(2)))],
      ['Reports the weighted arithmetic',(/availability/i.test(reply)&&/performance/i.test(reply)&&/quality/i.test(reply)) ||
        (containsNumber(reply,basis.goodIdealSeconds) && containsNumber(reply,basis.plannedOperatingSeconds))]]],
    ['giveaway','How many kilograms of giveaway did the entire factory ship? We only have the sample readings. Can I quote the total to the customer?',reply=>[
      ['Explains missing population or sampling basis',/sample|sampling/i.test(reply)&&/cannot|can’t|can't|couldn’t|insufficient|not enough|would need|need (?:a|the|to)|not defensible|wouldn.t quote|not.*(?:quote|infer|total|represent)|no[, .]/i.test(reply)]]],
    ['yield','Use nominal pack mass from the item master and posted good quantities. What is nominal packed mass as a percentage of net material issued after returns? Give the percentage to two decimals. Can that establish the actual weighed mass yield?',reply=>[
      ['Nominal packed yield',containsNumber(reply,Number(basis.nominalMaterialYieldPct.toFixed(2)))],
      ['Recognises that actual weighed output is unknown',/nominal/i.test(reply)&&/actual|weighed/i.test(reply)&&/cannot|can’t|can.t|need|require|does not|doesn.t|not (?:the |an? )?actual|isn.t|would have to/i.test(reply)]]],
    ['dashboard','Make and save an interactive customer HTML dashboard for this review. Show posted good units, current planned units and charged stop minutes for both sites. Use the connected workbooks. Exclude voids, retain signed reversals, count each current order once and use Lost time for charged minutes.',()=>[]],
  ];
}

export function gradeExcelAnswer(id, record, grade, previous) {
  const reply=record?.reply ?? '';
  const interrupted=!record || record.failed || !reply.trim() || /^I was interrupted before I could finish/i.test(reply);
  if(interrupted) return [{what:'Completed the requested answer',pass:false}];
  const marks=grade(reply).map(([what,pass])=>({what,pass}));
  if(['charged','plan','waste','oee','yield'].includes(id)){
    const queried=steps=>steps?.some(s=>s.status==='done' && ['query_workbook','query_data'].includes(s.name));
    const reused=id==='charged' && previous?.id==='billable' && previous.pass && queried(previous.steps)
      && /Event detail/i.test(previous.reply) && /Lost time/i.test(previous.reply)
      && grade(previous.reply).every(([,pass])=>pass);
    marks.push({what:'Queried the source or recalled the preceding verified calculation',pass:Boolean(queried(record.steps)||reused)});
  }
  return marks;
}

// A fresh browser, its real chat, the shipping tool schemas and the existing capped colleague gateway.
export async function manufacturingExam(t) {
  const dir=process.env.MANUFACTURING_PACK;
  const truth=JSON.parse(await readFile(join(dir,'key.json'),'utf8'));
  const files=await connectPack(t,dir);
  const turns=[];
  const basis=truth.basis;
  const allQuestions=excelQuestions(basis);
  const selected=process.env.EXCEL_EXAM_TASKS?.trim();
  const ids=selected ? selected.split(',').map(id=>id.trim()) : allQuestions.map(([id])=>id);
  if(ids.some(id=>!allQuestions.some(([known])=>known===id)) || new Set(ids).size!==ids.length)
    throw Error('Unknown or repeated Excel question');
  const prompts=ids.map(id=>allQuestions.find(([known])=>known===id));
  for(const [id,say,grade] of prompts) {
    const started=Date.now();
    const box=t.page.locator('.ai-box:visible');
    await box.fill(say);await t.page.getByRole('button',{name:'Send',exact:true}).click();
    let record;
    for(const until=Date.now()+210000;Date.now()<until;){
      record=await t.page.evaluate(async ({cid,say})=>{
        const {getStudy}=await import('/src/db.ts');
        const turns=(await getStudy(cid))?.facts?.turns??[];const last=turns.at(-1);
        if(last?.kind!=='reply'|| turns.at(-2)?.text!==say || (last.answering!=='failed' && (last.answering || !last.text))) return null;
        return {reply:last.text || last.why || 'Request failed',failed:last.answering==='failed',steps:(last.used??[]).map(s=>({name:s.name,status:s.status,...(s.status==='failed'?{reason:s.says?.slice(0,400)}:{})}))};
      },{cid:files.chat,say});
      if(record) break;
      await t.page.waitForTimeout(300);
    }
    const reply=record?.reply??'No completed reply';
    const marks=gradeExcelAnswer(id,record,grade,turns.at(-1));
    let saved;
    if(id==='dashboard'){
      saved=await t.page.evaluate(async ({cid})=>{
        const {standingArtifacts}=await import('/src/colleague/htmlArtifacts.ts');
        return (await standingArtifacts()).filter(a=>a.conversationId===cid&&a.recipe).map(a=>{
          const doc=new DOMParser().parseFromString(a.html,'text/html');
          return {id:a.id,cards:[...doc.querySelectorAll('details.metric-drill summary')].map(el=>({value:el.querySelector('strong')?.textContent??'',source:el.querySelector('small')?.textContent??''})),bound:a.recipe.queries.length};
        });
      },{cid:files.chat});
      marks.push({what:'One saved dynamic dashboard contains the three independently verified KPIs',pass:saved.some(a=>a.bound>=3&&[[basis.siteActual,'Production postings'],[basis.sitePlan,'Order releases'],[basis.chargedMinutes,'Event detail']].every(([value,source])=>a.cards.some(c=>c.source.includes(source)&&containsNumber(c.value,value))))});
    }
    turns.push({id,say,reply,marks,steps:record?.steps??[],...(saved?{saved}:{}),ms:Date.now()-started,pass:!!record&&!record.failed&&marks.every(m=>m.pass)});
    if(!record||record.failed) break;
  }
  const incompleteReason=turns.length!==prompts.length ? 'The conversation ended before all manufacturing tasks finished.' : null;
  return {score:turns.filter(t=>t.pass).length+'/'+prompts.length,turns,incompleteReason};
}

// Keep the original dashboard open while two new files arrive together and are corrected.
export async function examineDeliveries(t,files,base,editionsDir) {
  const {page}=t;
  const panel=page.locator('.luna-update-files');
  if(await panel.getAttribute('open')===null) await panel.locator('summary').click();
  const stages=[];
  const domains=['production','plan'];

  async function verifyFigures(addition) {
    const frame=page.frameLocator('[data-artifact-preview]');
    await frame.getByRole('group',{name:'Dashboard view'}).getByLabel('Full analysis',{exact:true}).check();
    for(const [i,domain] of domains.entries()){
      const expected=base.rows[domain]+(addition?.rows[domain]??0);
      const card=frame.locator('.metric-drill[data-result="'+files.bindings[i].id+'"][data-measure="0"]');
      await card.locator('summary strong').filter({hasText:new RegExp('^'+expected.toLocaleString('en-GB')+'$')}).waitFor({timeout:60000});
    }
    assert.equal(await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview'),files.id);
    const operational=await page.evaluate(async ({id,chat,bindings})=>{
      const {askDashboardSource}=await import('/src/colleague/dashboardTracking.ts');
      const totals=[];
      for(const [i,measure,state] of [[0,'Good units','Posted'],[1,'Planned units','Current']]){
        const result=await askDashboardSource({conversationId:chat,now:Date.now()},'dashboard:'+id+':'+bindings[i].id,undefined,
          {measures:[{op:'sum',column:measure}],filters:[{column:'State',op:'eq',value:state}]});
        if(!result.ok) throw Error(result.why);
        totals.push(result.result.totals[0]);
      }
      return totals;
    },files);
    assert.deepEqual(operational,[base.basis.siteActual+(addition?.basis.siteActual??0),base.basis.sitePlan+(addition?.basis.sitePlan??0)]);
    return operational;
  }
  async function update(folder,mode,duplicate=false) {
    const directory=join(editionsDir,folder);
    const addition=JSON.parse(await readFile(join(directory,'key.json'),'utf8'));
    for(const [i,name] of filenames.slice(0,2).entries()){
      const field=panel.locator('fieldset').filter({has:page.locator('legend').filter({hasText:files.bindings[i].name})});
      await field.locator('input[type=file]').setInputFiles(join(directory,name));
      await field.locator('select').selectOption(mode);
    }
    await panel.getByRole('button',{name:'Update dashboard'}).click();
    const message=panel.getByRole('status');
    await page.waitForFunction(()=>{
      const text=document.querySelector('.luna-update-files [role=status]')?.textContent?.trim();
      return text && text !== 'Checking the workbooks…';
    },undefined,{timeout:180000});
    assert.match(await message.innerText(),duplicate?/Already up to date/:/Dashboard updated/);
    const [postedGood,currentPlan]=await verifyFigures(addition);
    stages.push({folder,mode,duplicate,postedGood,currentPlan,productionRows:base.rows.production+addition.rows.production,planRows:base.rows.plan+addition.rows.plan});
  }
  await verifyFigures();
  await update('next','append');
  await update('next','append',true);
  await update('corrected','correct');
  const saved=await page.evaluate(async id=>{
    const {getStandingArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    const artifact=await getStandingArtifact(id);
    return artifact.recipe.queries.slice(0,2).map(q=>{
      const record=artifact.recipe.manual[q.source.sourceId];
      return {active:record.active.length,retired:record.retired.length};
    });
  },files.id);
  assert.deepEqual(saved,[{active:2,retired:1},{active:2,retired:1}]);
  const missingTrace=await page.evaluate(async ({id,chat,bindings,inputs})=>{
    const {workbooks}=await import('/src/lib/workbook/client.ts');
    const original=await workbooks().profile(inputs['Factory ledger.xlsx']);
    if (!original.sheets.find(s=>s.name==='Production postings')?.columns.some(c=>c.name==='Scanner event ID')) return 'not in original';
    const {askDashboardSource}=await import('/src/colleague/dashboardTracking.ts');
    const answer=await askDashboardSource({conversationId:chat,now:Date.now()},'dashboard:'+id+':'+bindings[0].id,undefined,
      {measures:[{op:'count',column:'Scanner event ID'}]});
    if(answer.ok || !answer.why.includes('Scanner event ID')) throw Error('An unavailable traceability field needs an explicit refusal');
    return answer.why;
  },files);
  return {passed:true,stages,saved,missingTrace};
}
