// Actual workbook queries, chart changes, report storage and downloads. Scripted author only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import XLSX from 'xlsx';
import { openApp } from '../lib/tocBrowser.mjs';
import { openSeedPage } from '../lib/seedPage.mjs';
import { BASE } from '../lib/tocBrowser.mjs';

const book = correction => {
  const rows = [['Department','Day','Halt minutes']];
  for (let day = 7; day <= 13; day++) {
    rows.push(['East',day,correction ? 10 : 30],['West',day,20]);
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Recorded');
  return { name:correction ? 'Corrected.xlsx' : 'Original.xlsx',
    mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer:XLSX.write(wb, {type:'buffer',bookType:'xlsx'}) };
};
const words = ['Test the East handover first.', 'Test the West handover first.'];
const section = i => ({kind:'text',heading:'Proposed pilot',text:words[i]});
const cid = 'handover-pilot';
const title = 'Pilot choice';
const t = await openApp({width:1440,height:900,args:['--disable-gpu']});
const {page} = t;
const facts = () => page.evaluate(async id => (await (await import('/src/db.ts')).getStudy(id)).facts, cid);
const chat = page.locator('.ai-turns:visible').first();
const latest = chat.locator('[data-report]').last();
const plan = [];
const calls = (id,name,input) => ({ok:true,reply:'',assistant:{v:1},calls:[{id,name,input}]});
async function ask(text,steps,reply) {
  plan.push(...steps,{ok:true,reply});
  await page.locator('.ai-box:visible').first().fill(text);
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await chat.getByText(reply,{exact:false}).last().waitFor();
}
async function week(correction,chartId) {
  const file = book(correction);
  await page.locator('input[aria-label="Choose a factory document"]').first().setInputFiles(file);
  await page.locator('[data-workbook-receipt]').nth(Number(correction)).waitFor();
  const books = (await facts()).workbooks;
  const source = books.at(-1).id;
  const query = {source, sheet:'Recorded',title:'Halt minutes',groupBy:['Department'],measures:[{op:'sum',column:'Halt minutes'}]};
  await ask(correction ? 'Use the corrected workbook for that same chart. Switch it to bars.' : 'Graph halt minutes by department for the week.',
    [calls('query'+source,'query_data',query),b => calls('draw'+source,chartId ? 'refine_chart' : 'make_chart',
      {chartId,resultId:b.pending.results[0].data.resultId, type:chartId?'bar':'column',title:'Halt minutes'})],
    correction ? 'Corrected figures plotted.' : 'Original figures plotted.');
  const {results,charts} = await facts();
  const chart = charts.at(-1), result = results.at(-1);
  assert.equal(chart.versions.at(-1).resultId,result.id);
  assert.equal(result.source.id,source);
  assert.deepEqual(Object.fromEntries(result.result.groups.map(g=>[g.key[0],g.values[0]])),{East:correction?70:210,West:140});
  console.log('Week',source,result.id,chart.id,chart.versions.length);
  return {chart,result};
}
function checkEditableChart(zip, slides, corrected) {
  const expected = { East:corrected?70:210, West:140 };
  const paths = Object.keys(zip);
  const charts = paths.filter(p => /^ppt\/charts\/chart\d+\.xml$/.test(p));
  const books = paths.filter(p => /^ppt\/embeddings\/.*\.xlsx$/i.test(p));
  assert.equal(charts.length, 1, 'The graph must be editable in PowerPoint');
  assert.equal(books.length, 1);
  assert.equal(slides.length,4);
  const graph = slides.find(s=>s.includes('<c:chart '));
  assert.ok(graph && graph.includes('East — '+expected.East) && graph.includes('West — 140'));
  const xml = strFromU8(zip[charts[0]]);
  assert.ok(xml.includes('<c:barDir val="'+(corrected?'bar':'col')+'"'));
  const points = tag => {
    const body = xml.split('<c:'+tag+'>')[1].split('</c:'+tag+'>')[0];
    return [...body.matchAll(/<c:pt idx="(\d+)">\s*<c:v>([^<]+)<\/c:v>/g)].map(m=>m[2]);
  };
  const labels = points('cat'), values = points('val');
  assert.deepEqual(labels,['East','West']); // The first horizontal bar is at the bottom.
  assert.deepEqual(values.map(Number),[expected.East,expected.West]);
  const wb = XLSX.read(zip[books[0]], {type:'array'});
  assert.equal(wb.SheetNames.length,1);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true});
  assert.deepEqual(rows.slice(1),[['East',expected.East],['West',expected.West]]);
}

const dates = [];
async function check(card,i) {
  for (const ext of ['pptx','pdf']) {
    const [download] = await Promise.all([page.waitForEvent('download'),card.locator('[data-report-'+ext+']').click()]);
    if (process.env.LUNA_DECK_DIR) await download.saveAs(process.env.LUNA_DECK_DIR + '/' + download.suggestedFilename());
    const path = await download.path();
    let text;
    if (ext === 'pptx') {
      const zip = unzipSync(await readFile(path));
      const slides = Object.keys(zip).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).map(k=>strFromU8(zip[k]));
      checkEditableChart(zip,slides,i);
      text = slides.join(' ').replace(/<[^>]+>/g,' ');
    } else text = execFileSync('pdftotext',[path,'-'],{encoding:'utf8'});
    text = text.replace(/\s+/g,' ');
    console.log(download.suggestedFilename(),text.slice(-420));
    assert.ok(!text.includes('General operational guidance'));
    assert.ok(text.includes('calculated '+dates[i]));
    assert.ok(text.includes('Week of 7 December'));
    assert.ok(text.includes((ext==='pptx'?'Version ':'v')+(i+3)));
    assert.ok(text.includes(words[i]) && !text.includes(words[1-i]));
    assert.ok(text.includes('East — '+(i?70:210)) && text.includes('West — 140'));
    assert.ok(text.includes(i?'Corrected':'Original') && text.includes('Recorded'));
    assert.ok(!text.includes(i?'Original':'Corrected'));
  }
}
try {
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(140000);
  await openSeedPage(page,BASE);
  await page.evaluate(async id => {
    const {newConversation} = await import('/src/colleague/conversation.ts');
    const db = await import('/src/db.ts');
    await db.putStudy(newConversation({id,name:'Shift handover',at:Date.now()}));
  },cid);
  await page.route('**/functions/v1/assist',r=>{
    const b = r.request().postDataJSON();
    const step = b.task==='colleague' && plan.shift();
    return r.fulfill({json:(typeof step==='function'?step(b):step)||{ok:false,why:'fixture'}});
  });
  await t.go('#/ai?c='+cid);
  const first = await week(false);
  const chartId = first.chart.id;
  await ask('Make a leadership presentation from that chart. Propose the East handover pilot.',
    [calls('deck','build_report',{form:'presentation',title,sections:[
      {kind:'chart',heading:'Week of 7 December',chartId},section(0)]})],'Pilot slides ready.');
  const [deck] = (await facts()).reports;
  dates[0] = new Date(first.result.at).toISOString().slice(0,10);
  await check(latest,0);
  const second = await week(true,chartId);
  assert.equal(second.chart.id,chartId);
  await check(latest,0);
  await ask('Update the presentation to use the corrected chart and recommend West first.',
    [calls('revise','build_report',{reportId:deck.id,op:'replace',sectionId:deck.sections[1].id,section:section(1)})],'Pilot slides revised.');
  await page.reload();
  await chat.locator('[data-report-version="4"]').last().waitFor();
  const saved = await facts();
  assert.deepEqual(saved.actions.map(a=>a.name),['workbook_read','workbook_read']);
  assert.deepEqual(saved.reports[0].sections[0].evidence,[second.result.id]);
  const copy = saved.earlierDecks.find(d=>d.id===deck.id && d.version===deck.version);
  assert.deepEqual(copy.frozen.charts,[first.chart]);
  assert.deepEqual(copy.frozen.results,[first.result]);
  assert.equal(await page.evaluate(async ()=>(await (await import('/src/db.ts')).listAllPaceTodos()).length),0);
  assert.equal(saved.reports.length,1);
  assert.equal(saved.reports[0].id,deck.id);
  const old = chat.locator('[data-report-step="'+deck.id+'"]');
  assert.ok(await old.locator(':scope > summary').count(),'No earlier chart-backed slides after reload');
  await old.locator(':scope > summary').click();
  await old.locator('summary').filter({hasText:'Explore the full chart'}).click();
  await old.locator('[data-chart-version="1"]').waitFor();
  await check(old.locator('[data-report-version="3"]'),0);
  dates[1] = new Date(second.result.at).toISOString().slice(0,10);
  await check(latest,1);
  console.log('PASS original and corrected figures after chart replacement');
  await ask('Draw a separate chart from the corrected result with a 100 minute target.',
    [calls('target','make_chart',{resultId:second.result.id,type:'bar',title:'Halt minutes',target:100})],
    'Here is the target comparison.');
  const target = (await facts()).charts.at(-1);
  assert.notEqual(target.id,chartId);
  assert.equal(target.versions.at(-1).target,100);
  await ask('Make a new presentation with both charts, the weekly result and the target comparison.',
    [calls('mix','build_report',{form:'presentation',title:'Pilot review',sections:[
      {kind:'chart',heading:'This week',chartId},
      {kind:'chart',heading:'Against target',chartId:target.id}]})], 'Both charts ready.');
  const [mixed] = await Promise.all([page.waitForEvent('download'),latest.locator('[data-report-pptx]').click()]);
  const zip = unzipSync(await readFile(await mixed.path()));
  const slide = n=>strFromU8(zip['ppt/slides/slide'+n+'.xml']);
  assert.match(slide(2),/<c:chart /);
  assert.ok(slide(3).includes('Against target') && slide(3).includes('<p:pic>'));
  assert.ok(slide(4).includes('CHART DATA') && slide(4).includes('West — 140'));
  assert.deepEqual((await facts()).reports.find(r=>r.id===deck.id),saved.reports[0]);
  console.log('PASS editable weekly plot and full target graphic in one deck');
} catch (err) {
  console.log((await page.locator('body').innerText()).slice(-640));
  throw err;
} finally { await t.browser.close(); }
