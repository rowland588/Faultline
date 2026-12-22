import {openApp} from '../lib/tocBrowser.mjs';
import XLSX from 'xlsx';
import assert from 'node:assert/strict';
const t=await openApp({width:1440,height:900,args:['--disable-gpu','--disable-webgl']}),{page}=t;
const near=!!process.env.NEAR;
const label=near?'Burnishing':'Annealing',cid=label+'-review',heading='Shift';
const facts=(key=cid)=>page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts,key);
const book=(stops,kind='original')=>{
 const wb=XLSX.utils.book_new(),old=kind==='original';
 const rows=[['Line','Production date',heading,near?'Shift Number':'Shift ID',stops?'Halt minutes':'Accepted pieces']];
 for(let d=21;d<=27;d++)for(let n=0;n<320;n++){
  const day=new Date(Date.UTC(2026,8,d,12));
  const wrong=stops&&kind==='gap'&&d===23;
  rows.push(['East',day,'D',1,stops?(old?2:1):(old?13:15)],['East',day,'N',wrong?1:2,stops?(near?0:5):7],['West',day,'D',1,stops?3:(near?10:8)],['West',day,'N',2,stops?1:5]);
 }
 rows.forEach((row,i)=>row.push(i===0?'Dispatch date':new Date(Date.UTC(2026,9,1+Math.floor(i/3400),12))));
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Posting');
 return {name:label+'.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(wb,{type:'buffer',bookType:'xlsx'})};
};
try{
 page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(180000);await t.seed();await page.evaluate(async id=>(await import('/src/db.ts')).putStudy((await import('/src/colleague/conversation.ts')).newConversation({id,at:Date.now(),name:'Posting review'})),cid);
 let asks=0;const ids=[];
 await page.route('**/functions/v1/assist',async r=>{
  const b=r.request().postDataJSON();
  if(b.task!=='colleague'||ids.length!==2)return r.fulfill({json:{ok:false,why:'fixture'}});
  asks++;
  const calls=[{id:'units',name:'query_data',input:{title:'Weekly output',source:ids[0],sheet:'Posting',measures:[{op:'sum',column:'Accepted pieces'}]}},
   {id:'minutes',name:'query_data',input:{title:'Recorded stops',source:ids[1],sheet:'Posting',measures:[{op:'sum',column:'Halt minutes'}]}}];
  return r.fulfill({headers:{'access-control-allow-origin':'*'},json:asks===1?{ok:true,reply:'',calls,assistant:{v:1}}:{ok:true,reply:'Review these results together.'}});
 });
 await t.go('#/ai?c='+cid);
 for(const other of [false,true]){
  await page.locator('input[aria-label="Choose a factory document"]').first().setInputFiles(book(other));
  await page.locator('[data-workbook-receipt]').nth(ids.length).waitFor();
  ids.push((await facts()).workbooks.find(x=>!ids.includes(x.id)).id);
 }
 assert.equal(new Set(ids).size,2);
 const ask=async words=>{await page.locator('.ai-box:visible').first().fill(words);await page.getByRole('button',{name:'Send',exact:true}).click()};
 await ask('Use both '+label+' workbooks. How many pieces were accepted and how many minutes did we stop this week? Use Production date for reporting. Every shift and roster ID pairing must be present each day on both lines.');
 await page.getByText('Review these results together.',{exact:false}).last().waitFor();
 const rows=(await facts()).results;
 console.log('Saved',rows.map(r=>[r.id,r.source.id,r.result.totals]));
 assert.deepEqual(rows.map(r=>r.result.totals[0]).sort((a,b)=>a-b),near?[13440,78400]:[24640,73920]);
 await ask('Turn these results into an HTML dashboard');
 const preview=page.locator('[data-artifact-preview]');await preview.waitFor();
 const frame=page.frameLocator('[data-artifact-preview]');
 const read=async()=>{await frame.locator('.metric-drill').first().waitFor();return (await frame.locator('.metric-drill:visible summary strong').allTextContents()).map(x=>x.replaceAll(',','')).sort()};
 console.log('Overview',await read());assert.deepEqual(await read(),near?['13440','78400']:['24640','73920']);
 const artifact=await preview.getAttribute('data-artifact-preview');
 const board=async()=>(await facts(artifact)).htmlArtifacts[0];
 for(let i=0;i<120&&!(await board()).recalculatedAt;i++)await page.waitForTimeout(500);
 const original=await board();const savedBooks=(await facts()).workbooks;
 console.log('Saved dashboard',artifact);
 assert.equal(original.id,artifact);
 assert.deepEqual(original.recipe.queries.map(q=>q.id).sort(),rows.map(r=>r.id).sort());
 const update=page.locator('.luna-update-files');
 await update.locator('summary').click();
 const submit=async(kind)=>{
  for(const other of [false,true]){
   const f=update.locator('fieldset').filter({hasText:other?'Recorded stops':'Weekly output'});
   await f.locator('input').setInputFiles(book(other,kind));await f.getByLabel(/These files/).selectOption(near?'correct':'replace');
  }
  await update.getByRole('button',{name:'Update dashboard'}).click();
  const status=update.getByRole('status');
  await status.filter({hasText:/reporting date|dates|updated|missing|overlap|superseded|unchanged|up to date|could not|select|already|must|history/i}).waitFor({timeout:125000});
  console.log('Status',kind,await status.innerText());return await status.innerText()
 };
 assert.match(await submit('gap'),/choose the reporting date.*unchanged/i);
 for(const title of ['Weekly output','Recorded stops']){
   assert.deepEqual(await board(),original);
   const choice=update.locator('fieldset').filter({hasText:title}).getByLabel(/Reporting date/);
   assert.equal(await choice.inputValue(),'');
   await choice.selectOption('Production date');
 }
 assert.match(await submit('gap'),/East.*shift N.*shift (id|number) 2.*2026-09-23.*unchanged/i);
 assert.deepEqual(await board(),original);assert.deepEqual((await facts()).workbooks,savedBooks);
 assert.match(await submit('full'),/Dashboard updated/i);
 await page.reload();await page.locator('.luna-file-receipt').last().click();await preview.waitFor();
 assert.equal(await preview.getAttribute('data-artifact-preview'),artifact);
 console.log('Reopened',await read());assert.deepEqual(await read(),near?['11200','82880']:['22400','78400']);
 assert.equal(await frame.locator('[data-coverage-warning]').count(),0);
 const next=await board();
 assert.notEqual(next.html,original.html);assert.equal(next.id,artifact);
 const manual=Object.values(next.recipe.manual);assert.equal(manual.length,2);
 for(const m of manual){assert.deepEqual(m.reporting,[{sheet:'Posting',heading:'Production date'}]);assert.equal(m.active[0].from,'2026-09-21');assert.equal(m.active[0].to,'2026-09-27');assert.equal(m.active.length,1);assert.equal(m.retired.length,1)}
 const afterBooks=(await facts()).workbooks;
 assert.equal(afterBooks.length,savedBooks.length+2);
 for(const q of original.recipe.queries){
  const binding=q.source.sourceId??q.source.id, family=next.recipe.manual[binding];
  assert.equal(family.retired[0].sourceId,binding);
  assert.equal(rows.find(r=>r.id===q.id).source.id,ids[q.title==='Weekly output'?0:1]);
  assert.ok(afterBooks.some(b=>b.id===family.active[0].sourceId));
  assert.ok(afterBooks.some(b=>b.id===q.source.id));
  assert.notEqual(family.retired[0].hash,family.active[0].hash);
 }
 assert.equal(new Set(manual.map(m=>m.active[0].sourceId)).size,2);
 assert.deepEqual((await facts()).results.map(r=>r.result.totals),rows.map(r=>r.result.totals));assert.equal(asks,2);
 console.log('PASS paired correction, all shifts and both originals preserved');
}finally{await t.browser.close()}
