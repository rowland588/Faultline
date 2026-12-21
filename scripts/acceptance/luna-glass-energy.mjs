import {BASE,openApp} from '../lib/tocBrowser.mjs';
import XLSX from 'xlsx';
import assert from 'node:assert/strict';
const t=await openApp({width:1440,height:900});
const {page}=t;
page.on('console',m=>{if(m.type()==='warning'&&/could not ask|failed.*query|Failed to load module|workbook/i.test(m.text()))console.log(m.text().slice(0,280))});page.on('pageerror',e=>console.log(e.message.slice(0,170)));
page.setDefaultTimeout(85000);
page.setDefaultNavigationTimeout(170000);
// 3,200 independent groups, 5 Cedar rows each. M is adjusted, P has no reading, Q has zero.
const cid='glass-energy';
try{
await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());await page.route('**/api/luna-speak*',r=>r.abort());await t.seed();
await page.evaluate(async id=>(await import('/src/db.ts')).putStudy((await import('/src/colleague/conversation.ts')).newConversation({id,at:Date.now(),name:'Tuesday kiln review'})),cid);
const facts=()=>page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts,cid);
function fileOf(name,rows){
 const book=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),'Register');
 return {name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(book,{type:'buffer',bookType:'xlsx'})};
}
const day=n=>new Date(Date.UTC(2026,11,n,12));
const cols=['Day','Furnace','Batch code','Gas kWh'];
const stops=[cols];
for(let b=1;b<=3200;b++)stops.push([day(1),'Cedar','M'+b,36.5],[day(1),'Cedar','M'+b,3.5],[day(1),'Oak','M'+b,300],[day(1),'Cedar','P'+b,null],[day(2),'Cedar','M'+b,-10],[day(2),'Cedar','Q'+b,0]);
const ledger=fileOf('Firing.xlsx',stops);
const cases=fileOf('Reinspections.xlsx',[['Batch code','Stage'],['A1','New'],['A1','Closed'],['C1','New'],['B1','New'],['B1','Closed']]);
const orion={column:'Furnace',op:'eq',value:'Cedar'};
let source,other,asks=0,opening=0;
await page.route('**/functions/v1/assist',async r=>{
 const body=r.request().postDataJSON();
 if(body.task==='colleague'&&!source){opening++;return r.fulfill({json:{ok:true,reply:'I can check the gas ledger and the customer register together.'}})}
 if(body.task!=='colleague'||!source)return r.fulfill({json:{ok:false,why:'fixture'}});
 asks++;
 console.log('round',asks,JSON.stringify(body.pending?.results?.map(v=>[v.id,v.ok,v.says?.slice(0,150)])));
 const calls=[
 {id:'stops',name:'query_data',input:{title:'Cedar net gas',source,sheet:'Register',filters:[orion],measures:[{op:'sum',column:'Gas kWh'},{op:'count',column:'Gas kWh'},{op:'distinct',column:'Batch code'}]}},
 {id:'claims',name:'query_data',input:{title:'Site-wide reinspections',source:other,sheet:'Register',measures:[{op:'distinct',column:'Batch code'}]}}];
 return r.fulfill({headers:{'access-control-allow-origin':'*'},json:asks===1?{ok:true,reply:'',calls,assistant:{v:1}}:{ok:true,reply:'Review the two results together.'}});
});
await t.go('#/ai?c='+cid);

const ask=async words=>{await page.locator('.ai-box:visible').first().fill(words);await page.getByRole('button',{name:'Send',exact:true}).click()};
await ask('What would you look for before deciding why gas use is rising?');
await page.getByText('I can check the gas ledger and the customer register together.',{exact:false}).last().waitFor();
assert.equal(opening,1);
const picker=page.locator('input[aria-label="Choose a factory document"]').first();
for(const excel of [ledger,cases]){
 await picker.setInputFiles(excel);
 await page.locator('[data-workbook-receipt]').filter({hasText:excel.name}).last().waitFor();
}
const both=(await facts()).workbooks;
console.log('workbooks',both.map(f=>[f.name,f.id,f.status]));
const file=both.find(f=>f.name===ledger.name),second=both.find(f=>f.name===cases.name);
assert.ok(file&&second&&file.id!==second.id);
source=file.sourceId||file.fileId||file.id;other=second.sourceId||second.fileId||second.id;
await ask('For Cedar alone, net the signed meter entries in kWh, including negative adjustments. How many readings and distinct batches are in that figure? Separately count unique reinspections site wide.');
for(let i=0;i<240&&asks<2;i++)await page.waitForTimeout(500);
const rows=(await facts()).results||[];
console.log('Stored',asks,JSON.stringify(rows.map(r=>[r.source.sheet,r.result.totals])));
assert.equal(rows.length,2);
const loss=rows.find(r=>r.source.id===file.id);
const claims=rows.find(r=>r.source.id===second.id);
assert.deepEqual(loss.result.totals,[96000,12800,9600]);
assert.equal(loss.result.rowsScanned,19200);
assert.equal(loss.result.rowsMatched,16000);
assert.equal(loss.result.skipped.find(v=>v.measure==='sum of Gas kWh')?.count,3200);
assert.deepEqual(claims.result.totals,[3]);
assert.equal(claims.result.rowsMatched,5);
console.log('PASS 19200 rows, 16000 Cedar, 3200 blanks. Result IDs',loss.id,claims.id);
await page.getByText('Review the two results together.',{exact:false}).last().waitFor();
await ask('Turn these results into an HTML dashboard');
const preview=page.locator('[data-artifact-preview]');
await preview.waitFor({timeout:80000});
const frame=page.frameLocator('[data-artifact-preview]');
await frame.locator('.metric-drill').first().waitFor();
const read=async()=>(await frame.locator('.metric-drill:visible summary strong').allTextContents()).map(x=>x.replaceAll(',',''));
assert.match(await frame.locator('.metric-drill:visible summary [data-coverage-warning]').first().innerText(),/3,?200 of 16,?000 excluded/);
console.log('Overview',await read());assert.deepEqual((await read()).sort(),['3','96000']);
await frame.getByLabel('Full analysis',{exact:true}).check();
console.log('All',await read());assert.deepEqual((await read()).sort(),['12800','3','9600','96000']);
assert.equal(asks,2,'No extra AI call');const artifact=await preview.getAttribute('data-artifact-preview');
const saved=(await facts()).turns.filter(t=>t.artifactId===artifact);
assert.ok(artifact&&saved.length===1);
await page.reload();
const recorded=await page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts,artifact);
assert.equal(recorded.conversationId,cid);
assert.equal(recorded.htmlArtifacts.length,1);
const board=recorded.htmlArtifacts[0];
assert.equal(board.id,artifact);
assert.deepEqual(board.recipe.queries.map(q=>q.id).sort(),rows.map(row=>row.id).sort());
assert.deepEqual(board.recipe.queries.map(q=>q.source.id).sort(),[file.id,second.id].sort());
assert.deepEqual(board.recipe.queries.map(q=>q.source.sheet).sort(),['Register','Register']);
const filters=sheet=>board.recipe.queries.find(q=>q.source.id===sheet).query.filters||[];
assert.equal(filters(second.id).length,0);
assert.deepEqual(filters(file.id).map(({column,op,value})=>({column,op,value})),[orion]);
assert.equal((board.html.match(/<details class="metric-drill"/g)||[]).length,4);
assert.deepEqual((await facts()).results.map(r=>r.result.totals),rows.map(r=>r.result.totals));
console.log('PASS reloaded artifact has two source queries, four metrics and one original conversation');
await page.locator('.luna-file-receipt').last().click();
await preview.waitFor();
assert.equal(await preview.getAttribute('data-artifact-preview'),artifact);
await frame.locator('.metric-drill').first().waitFor();
await frame.getByRole('group',{name:'Dashboard view'}).getByLabel('Overview',{exact:true}).check();
assert.deepEqual((await read()).sort(),['3','96000']);
console.log('PASS reopened dashboard from chat receipt',artifact);
const update=page.locator('.luna-update-files');await update.locator('summary').click({timeout:13000});
const field=update.locator('fieldset').filter({hasText:/Firing/});
const revise=async(mode,n,total)=>{
 await field.locator('input').setInputFiles(fileOf('Firing 8.xlsx',[cols,[day(8),'Cedar','S1',n],[day(8),'Cedar','S1',-2],[day(8),'Oak','S1',200]]));
 await field.locator('select').selectOption(mode);await update.getByRole('button',{name:'Update dashboard'}).click();
 await update.getByRole('status').filter({hasText:/Dashboard updated/}).waitFor({timeout:30000}).catch(async()=>{throw Error(await update.innerText())});
 await frame.locator('.metric-drill:visible summary strong').filter({hasText:new RegExp('^96,?'+String(total).slice(2)+'$')}).first().waitFor({timeout:40000});
 console.log(mode,'overview',await read());assert.deepEqual((await read()).sort(),['3',String(total)]);
 await frame.getByLabel('Full analysis',{exact:true}).check();
 const list=(await read()).sort();console.log(mode,'details',list);
 assert.deepEqual(list,['12802','3','9601',String(total)]);
 const saved=(await page.evaluate(async id=>(await (await import('/src/db.ts')).getStudy(id)).facts,artifact)).htmlArtifacts[0];
 assert.equal(saved.id,artifact);assert.equal(saved.recipe.queries.length,2);assert.ok(saved.html.replaceAll(',','').includes(String(total)));
 await frame.getByRole('group',{name:'Dashboard view'}).getByLabel('Overview',{exact:true}).check();
};
await revise('append',45,96043);await revise('correct',22,96020);
console.log('PASS stored correction',artifact,asks);
}catch(e){console.log((await page.locator('body').innerText()).slice(-770));throw e}finally{await t.browser.close()}
