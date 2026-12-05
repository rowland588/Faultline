/* Luna's charts and on-screen slide deck: no category disappears when the drawing has more than one screen of data.
 * Run against Vite with a signed-in fixture: CHROMIUM=/usr/bin/chromium SMOKE_BASE=... SMOKE_SUPABASE_REF=... node scripts/acceptance/luna-graphics.mjs */
import { openApp } from '../lib/tocBrowser.mjs';
import { openLunaSection } from '../lib/lunaContext.mjs';
import { unzipSync, strFromU8 } from 'fflate';

const t = await openApp({ width: 1440, height: 900, serviceWorkers: 'allow', args: ['--disable-gpu', '--disable-webgl'] });
const { page, ok } = t;
await t.seed();
const errors = []; page.on('pageerror', e => errors.push(e.message));

await t.go('#/', 1200);
await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const { newConversation } = await import('/src/colleague/conversation.ts');
  const at = Date.now();
  const chat = newConversation({ id: 'graphics-chat', at, name: 'Graphics test' });
  const labels = Array.from({ length: 18 }, (_v, i) => i === 17 ? 'The final long named machine that must still be readable' : `Machine ${i + 1}`);
  chat.facts.results = [{ id: 'R-graphics', title: 'Downtime by machine', source: { kind: 'dataset', id: 'D-graphics', name: 'Production register' }, query: {}, at,
    result: { sheet: 'Production log', skipped: [], groupBy: ['Machine'], measures: ['Downtime'], groups: labels.map((label, i) => ({ key: [label], values: [i === 17 ? 18.125 : i + 1], rows: 1, refs: [] })), groupsTotal: 18, totals: [171.125], rowsMatched: 18, rowsScanned: 18, notes: [] },
  }];
  chat.facts.charts = [{ id: 'C-graphics', versions: [{ resultId: 'R-graphics', type: 'bar', measure: 0, title: 'Downtime by every machine', unit: 'min' }], at }];
  chat.facts.reports = [{ id: 'P-graphics', title: 'Production picture', form: 'presentation', at, updated: at, version: 1, sections: [
    { id: 's1', kind: 'summary', heading: 'What changed', text: 'A clear summary with its source named.' },
    { id: 's2', kind: 'chart', heading: 'Every machine', chartId: 'C-graphics', evidence: ['R-graphics'] },
  ] }];
  await db.putStudy(chat);
  const { runCall } = await import('/src/capabilities/registry.ts');
  const process = await runCall({ now: at, conversationId: chat.id, isSuper: true }, { id: 'media', name: 'build_report', input: {
    reportId: 'P-graphics', op: 'add', section: { kind: 'process', heading: 'Packing sequence', text: 'Receive cartons\nInspect the seal\nPack cartons\nInspect the seal\nDispatch cartons' },
  } }, { confirmed: true });
  if (!process.ok) throw new Error(process.why);

});

await t.go('#/ai/present?c=graphics-chat&reportId=P-graphics', 1800);
await page.locator('[data-slide="0"]').waitFor({ timeout: 10000 });
ok((await page.locator('[data-present-slides]').innerText()).includes('Read report'), '1 a presentation opens as a slide deck');
await page.getByRole('button', { name: 'Next' }).click();
ok((await page.locator('[data-slide="1"] [data-doc-section="s1"]').count()) === 1, '2 the first section has its own slide');
await page.getByRole('button', { name: 'Next' }).click();
await page.locator('[data-slide="2"] [data-chart="C-graphics"]').waitFor({ state: 'attached', timeout: 8000 });
ok((await page.locator('[data-slide="2"] [data-chart-values]').count()) === 1, '3 the chart slide has an exact values table');
ok(await page.locator('.lm-finding').isVisible(), '3 the measured finding leads the customer slide');
ok(!(await page.locator('.ai-chart-img').isVisible()), '3 chart details start collapsed');
await page.screenshot({ path: '/tmp/luna-media-chart.png', animations: 'disabled' });
await page.getByText('Explore the full chart (18)').click();
const animated = await page.locator('[data-slide="2"] .ai-chart-img').getAttribute('src');
ok(decodeURIComponent(animated || '').includes('chart-grow'), '3 chart bars animate in the on-screen presentation');
await page.locator('[data-chart-values] summary').click();
ok((await page.locator('[data-chart-values]').innerText()).includes('The final long named machine that must still be readable'), '3 the last category and its full label remain available');
ok((await page.locator('[data-chart-values]').innerText()).includes('18.125 min'), '3 the exact decimal value remains available');
await page.getByRole('button', { name: 'Explore chart' }).click();
const scrub = page.getByRole('slider', { name: /Point 1 of 18/ });
await scrub.fill('17');
ok((await page.locator('.ai-chart-explore-readout').innerText()).includes('18.125 min'), '3 scrubbing the chart reveals the selected exact value');
ok((await page.locator('.ai-chart-explore-body label').innerText()).includes('The final long named machine that must still be readable'), '3 the selected point keeps its full category name');
ok(decodeURIComponent(await page.locator('[data-slide="2"] .ai-chart-img').getAttribute('src') || '').includes('data-chart-point="17"'), '3 the plotted graphic marks the selected point');
await page.getByRole('button', { name: 'Play points' }).click();
ok(await page.getByRole('button', { name: 'Pause' }).count() === 1, '3 chart can play through its points');
await page.getByRole('button', { name: 'Pause' }).click();
await page.getByRole('button', { name: 'Explore chart' }).click();
await page.screenshot({ path: '/tmp/luna-graphics-desk.png' });
await page.keyboard.press('ArrowLeft');
ok((await page.locator('[data-slide="1"]').count()) === 1, '4 keyboard navigation goes to the previous slide');

await page.setViewportSize({ width: 390, height: 844 });
await page.keyboard.press('ArrowRight');
await page.getByText('Explore the full chart (18)').click();
ok(await page.locator('.ai-chart-phone-item').count() === 18, '5 phone bars show every category with its value');
ok((await page.locator('.ai-chart-phone-item').last().innerText()).includes('The final long named machine that must still be readable'), '5 long labels remain legible on the phone');
ok((await page.locator('.ai-chart-phone-item').last().innerText()).includes('18.125 min'), '5 the phone shows the exact decimal');
ok(await page.locator('.ai-chart-phone-bars').isVisible(), '5 phone graphic is immediately readable');
ok((await t.wide()) <= 0, '5 the phone page itself has no horizontal overflow');
ok((await page.locator('.lr-slide-controls .btn').first().evaluate(el => el.getBoundingClientRect().height)) >= 44, '5 slide controls are touch sized');
await page.screenshot({ path: '/tmp/luna-graphics-phone.png' });
await page.getByRole('button', { name: 'Next' }).click();
ok(await page.locator('.lm-process li').count() === 5, '5 illustrated process includes repeated inspections in the recorded order');
ok(await page.locator('.lm-process li svg').count() === 5 && await t.wide() <= 0, '5 every process station has an illustration and fits on phone');
await page.getByRole('checkbox', { name: 'Play process sequence' }).check();
ok(await page.locator('.lm-process li').first().evaluate(el => getComputedStyle(el).animationName) === 'lm-handoff', '5 playing the sequence animates each handoff');
await page.emulateMedia({ reducedMotion: 'reduce' });
ok(await page.locator('.lm-station').first().evaluate(el => getComputedStyle(el).animationName) === 'none', '5 reduced motion keeps the entire sequence still');
await page.screenshot({ path: '/tmp/luna-media-process-phone.png' });
await page.setViewportSize({ width: 1440, height: 900, args: ['--disable-gpu', '--disable-webgl'] });
await page.screenshot({ path: '/tmp/luna-media-process-desk.png' });
const exported = await page.evaluate(async () => {
  const { getStudy } = await import('/src/db.ts');
  const { outputsOfConversation } = await import('/src/capabilities/data.ts');
  const { reportPdf, reportDeck } = await import('/src/lib/data/reportFiles.ts');
  const study = await getStudy('graphics-chat');
  const outs = outputsOfConversation(study);
  const input = { report: outs.reports[0], results: new Map(outs.results.map(r => [r.id, r])), charts: new Map(outs.charts.map(c => [c.id, c])), printed: '24 November 2026' };
  const { reportHtml } = await import('/src/lib/data/reportHtml.ts');
  const html = await reportHtml(input).text();
  const pdf = await reportPdf(input);
  const deck = await reportDeck(input);
  const asBase64 = async blob => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let start = 0; start < bytes.length; start += 16000) binary += String.fromCharCode(...bytes.slice(start, start + 16000));
    return btoa(binary);
  };
  return { html, pdfBytes: pdf.size, deckBytes: deck.size, pdfBase64: await asBase64(pdf), deckBase64: await asBase64(deck) };
});
const offline = await t.ctx.newPage();
await offline.route(/^https?:/, route => route.abort());
await offline.route('https://example.test/packing.html', route => route.fulfill({ contentType: 'text/html', body: exported.html }));
await offline.goto('https://example.test/packing.html');
ok(await offline.locator('#s1').isVisible() && !(await offline.locator('#s2').isVisible()), '6 share opens directly on one scene');
await offline.getByRole('link', { name: 'Next scene' }).click();
const scene = offline.locator('.lm-details');
ok(await offline.locator('.lm-finding').isVisible() && await offline.locator('.lm-process li').count() === 5, '6 the offline HTML includes the chart scene and all five illustrated process steps');
await scene.locator('summary').first().click();
ok(await scene.getByText('18.125 min', { exact: true }).isVisible(), '6 all exact values are available in the offline presentation');
await offline.getByRole('link', { name: 'Next scene' }).click();
await offline.getByRole('checkbox', { name: 'Play process sequence' }).check();
ok(await offline.locator('#s3').isVisible() && await offline.locator('.lm-process li').first().evaluate(el => getComputedStyle(el).animationName) === 'lm-handoff', '6 travelling to the next scene plays the process offline');
await offline.getByRole('link', { name: 'View sources' }).click();
ok(await offline.locator('#sources').isVisible(), '6 the final scene opens its evidence');
await offline.getByRole('link', { name: 'Replay' }).click();
ok(await offline.locator('#s1').isVisible(), '6 the story replays without a connection');
await offline.close();
const slides = Object.entries(unzipSync(Buffer.from(exported.deckBase64, 'base64'))).filter(([path]) => /^ppt\/slides\/slide\d+\.xml$/.test(path)).map(([_path, bytes]) => strFromU8(bytes));
ok(exported.pdfBytes > 5000 && exported.deckBytes > 5000, '6 PDF and PowerPoint exports are generated');
ok(slides.length >= 5 && slides.some(xml => xml.includes('The final long named machine that must still be readable')), '6 PowerPoint includes every plotted category on value slides');
ok(slides.some(xml => xml.includes('Dispatch cartons') && xml.includes('<p:pic>')), '6 PowerPoint includes illustrations and the fifth step on a continuation slide');
ok(slides.some(xml => xml.includes('18.125 min')), '6 PowerPoint keeps exact decimal values');
const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
const pdf = await getDocument({ data: new Uint8Array(Buffer.from(exported.pdfBase64, 'base64')), useSystemFonts: true }).promise;
let paper = '';
for (let number = 1; number <= pdf.numPages; number++) paper += (await (await pdf.getPage(number)).getTextContent()).items.map(item => item.str ?? '').join(' ');
ok(paper.includes('The final long named machine') && paper.includes('readable'), '6 PDF includes the later chart values in readable text');
ok(paper.includes('Receive cartons') && paper.includes('Dispatch cartons'), '6 the paper keeps the whole sequence');
ok(paper.includes('18.125 min'), '6 PDF keeps exact decimal values');
await page.evaluate(async () => {
  const { patchStudy } = await import('/src/db.ts');
  await patchStudy('graphics-chat', s => ({ facts: { ...s.facts, charts: s.facts.charts.map(c => c.id === 'C-graphics' ? { ...c, versions: [{ ...c.versions[0], type: 'pie' }] } : c) } }));
});
await t.go('#/ai', 500);
await t.go('#/ai/present?c=graphics-chat&reportId=P-graphics', 1200);
await page.getByRole('button', { name: 'Next' }).click();
await page.getByRole('button', { name: 'Next' }).click();
await page.setViewportSize({ width: 390, height: 844 });
await page.getByText('Explore the full chart (18)').click();
await page.locator('[data-slide="2"] .ai-chart-phone-values').waitFor({ timeout: 8000 });
ok(await page.locator('[data-slide="2"] .ai-chart-phone-values').isVisible(), '7 phone pie shows full labels and exact values below the scrollable graphic');
ok((await page.locator('[data-slide="2"] .ai-chart-phone-values').innerText()).includes('The final long named machine that must still be readable') && (await page.locator('[data-slide="2"] .ai-chart-phone-values').innerText()).includes('18.125 min'), '7 phone pie keeps the final long label and exact decimal');
// Reopen an older cost-variance answer which computed four splits and saved only one chart.
await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const { newConversation } = await import('/src/colleague/conversation.ts');
  const at = Date.now();
  const chat = newConversation({ id: 'variance-chat', at, name: 'Cost variance' });
  const cases = [
    ['shift', 'SHIFT', [['A', -88536], ['B', -41363], ['C', 212819]]],
    ['line', 'LINE', [['Line 10', -139454], ['Line 7', 89247], ['Line 8', 107750]]],
    ['high', 'PRODUCT', [['Maris Piper', 44497], ['All Rounder', 43472], ['Tesco 2kg', 42895]]],
    ['low', 'PRODUCT', [['Sweet potatoes 1kg', -159621.253888], ['All Rounder MU', -73967], ['Finest Baby', -67405]]],
  ];
  const ref = (kind, id) => ({ kind, id, label: id, href: '' });
  const used = cases.map(([id]) => ({ callId: 'q-'+id, name:'query_data', title:'Calculate variance', at, kind:'read', status:'done', says:'Calculated', refs:[ref('result',id)] }));
  used.push({ callId:'c1', name:'make_chart', title:'Make chart', at, kind:'local', status:'done', says:'Chart ready', refs:[ref('chart','C-low@1')] });
  chat.facts.results = cases.map(([id, dim, rows]) => ({ id, at, title:'Actual direct variance by '+dim, source:{kind:'workbook',id:'book',name:'testing data.xlsx',sheet:'RAW data'},
    query: { groupBy:[dim], order:id==='low'?{by:0,desc:false}:{by:0} },
    result:{sheet:'RAW data',groups:rows.map(([key,v]) => ({key:[key],values:[v],rows:1,refs:[]})),groupsTotal:dim==='PRODUCT'?170:3,groupBy:[dim],measures:['ACTUAL DIRECT VARIANCE'],skipped:[],notes:[],totals:[0],rowsScanned:3,rowsMatched:3} }));
  chat.facts.charts = [{id:'C-low',at,versions:[{resultId:'low',type:'bar',measure:0,title:'Lowest product variance',unit:'GBP'}]}];
  chat.facts.turns = [{id:'request',kind:'typed',at,text:'Use the cost variance make me graphs'}, {id:'answer',kind:'reply',at:at+1,who:'Luna',text:'Here are the graphs.',used}];
  await db.putStudy(chat);
});
await t.go('#/ai?c=variance-chat');
const gallery=page.locator('[data-turn="answer"] [data-reply-graphs]');
await gallery.waitFor();
ok(await gallery.getAttribute('data-reply-graphs') === '4', 'An existing answer recovers shift, line and both product rankings from four saved results');
const nav=gallery.getByRole('navigation');
ok((await nav.getByRole('button').evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-label')||b.textContent))).join('|') === 'Shift|Line|Product · highest|Product · lowest|Play graphs','Every distinct split has a named view');
ok(await gallery.locator('.lm-rank b').allTextContents().then(values=>values.join('|')==='-88,536|-41,363|212,819'),'The speaker view displays the actual signed shift values');
ok(await nav.locator('.lm-overview-card').count() === 4 && (await nav.locator('.lm-overview-card').nth(1).innerText()).includes('Line 10'), 'Every split has an overview showing a real source category');
ok(!(await page.locator('[data-turn="answer"] [data-create-action]').isVisible()),'Project commands stay folded on a data answer');
await nav.getByRole('button',{name:'Product · lowest'}).click();
await gallery.getByText(/Explore the full chart/).click();
ok(await gallery.locator('.ai-chart-phone-track').first().evaluate(el => {
  const rect = el.querySelector('rect'), zero = Number(el.querySelector('line').getAttribute('x1'));
  return !!rect && Number(rect.getAttribute('x')) < zero && Math.abs(Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) - zero) < 0.001;
}), 'On the phone a negative variance extends left and ends at zero');
await gallery.locator('[data-chart-values] summary').click();
ok((await gallery.locator('table').innerText()).includes('-159,621.253888'),'The full chart retains exact source precision on a phone');
ok(await t.wide()<=0,'The graph collection fits a phone');
await page.setViewportSize({width:1440,height:900});
await nav.getByRole('button',{name:'Shift',exact:true}).click();
await page.emulateMedia({reducedMotion:'no-preference'});
ok(await gallery.locator('.lm-bar').first().evaluate(e=>getComputedStyle(e).animationName)==='lm-fill','Chat bars animate without starting a presentation');
await nav.getByRole('button',{name:'Play graphs'}).click();
await page.waitForFunction(()=>document.querySelector('.lm-graph-nav button[aria-pressed="true"]')?.getAttribute('aria-label')==='Line',null,{timeout:9000});
await nav.getByRole('button',{name:'Pause'}).click();
await page.emulateMedia({reducedMotion:'reduce'});
ok(await gallery.locator('.lm-bar').first().evaluate(e=>getComputedStyle(e).animationName)==='none','Reduced-motion preferences suppress the bar animation');
const counts=await page.evaluate(async()=>{
  const {getStudy}=await import('/src/db.ts');
  const {drawWhatWasAsked}=await import('/src/colleague/turnRules.ts');
  const id='variance-chat'; const st=await getStudy(id); const turn=st.facts.turns[1];
  const steps=new Map(turn.used.map(u=>[u.callId,u])); const ctx={now:Date.now(),conversationId:id,isSuper:true};
  const first=await drawWhatWasAsked(ctx,id,turn.id,steps,st.facts.turns[0].text);
  const retry=await drawWhatWasAsked(ctx,id,turn.id,steps,st.facts.turns[0].text);
  return [first.drawn.length,retry.drawn.length,(await getStudy(id)).facts.charts.length];
});
ok(counts.join(',')==='3,0,4','New answers save every missing chart once, with no duplicate of the existing chart and no duplicate on retry');
// The same saved conversation a person reopens can become a dashboard without another model call.
const askChat = async words => {
  await page.locator('.ai-box').fill(words);
  await page.getByRole('button', {name:'Send',exact:true}).click();
};
let modelCalls = 0;
let scripted = [];
await page.route('**/functions/v1/assist', route => {
  modelCalls++;
  return route.fulfill({json:scripted.shift() ?? {ok:true, reply:'Here are the two views.'}});
});
await askChat('Luna, turn those graphs into an HTML dashboard.');
const preview = page.locator('[data-artifact-preview]');
await preview.waitFor({timeout:20000});
const file = page.frameLocator('[data-artifact-preview]');
await file.locator('.dashboard-grid .slide').first().waitFor();
ok(await file.locator('.dashboard-grid .slide').count() === 4 && modelCalls === 0, 'One request turns all four graphs into a real HTML dashboard on the desk, without an AI request');
ok(await file.getByText('-159,621.253888',{exact:false}).count() > 0, 'The exported dashboard retains exact signed values behind the chart');
await file.locator('.contents a').last().click();
await file.locator('#sources:target').waitFor();
ok(await file.locator('.dashboard-grid .slide').count() === 4, 'Section links navigate within the preview and keep the dashboard open');
const savedId = await preview.getAttribute('data-artifact-preview');
ok(await page.locator('.luna-file-receipt').count() === 1 && await page.locator('[data-html-artifact="'+savedId+'"]').count() === 1, 'The chat receipt and the Artifacts drawer point to the same saved file');
await page.getByRole('button',{name:'Close the work'}).click();
await openLunaSection(page, 'artifacts');
await page.locator('[data-html-artifact="'+savedId+'"] .ai-conv').click();
await preview.waitFor();
await page.getByRole('button',{name:'Close the work'}).click();
await page.setViewportSize({width:390,height:844});
await askChat('Make an HTML dashboard from these graphs');
await page.waitForFunction(()=>document.querySelectorAll('.luna-file-receipt').length===2);
ok(!await preview.isVisible() && await t.wide() <= 0 && modelCalls===0, 'Phone keeps the conversation visible and shows a saved-file receipt');
await page.locator('.luna-file-receipt').last().click();
await preview.waitFor();
ok(await preview.getAttribute('data-artifact-preview')===savedId, 'Repeating a dashboard request updates one artifact; its receipt reopens it on a phone');
await page.getByRole('button',{name:'Back to the conversation'}).click();
await page.setViewportSize({width:1440,height:900});
await askChat('Present this to the shift leaders');
await preview.waitFor();
await file.locator('body.presentation').waitFor();
ok(await file.locator('.slide figure.chart').count() === 4 && modelCalls === 0, 'The spoken briefing command reuses all four charts without an authoring request');
await page.getByRole('button',{name:'Close the work'}).click();
scripted = [{ok:true,reply:'',calls:[{id:'s1',name:'make_chart',input:{resultId:'shift',type:'bar'}},{id:'s2',name:'make_chart',input:{resultId:'line',type:'bar'}}],assistant:{v:1,rounds:['s1','s2']}},{ok:true,reply:'Both graphs are ready.'}];
await askChat('Show me graphs of shifts and lines');
const together = page.locator('[data-work-kind="visuals"].is-open');
await together.waitFor({timeout:45000});
ok(await together.locator('[data-reply-graphs]').getAttribute('data-reply-graphs')==='2','A new multi-graph answer opens all its graphs together in the side panel');
await together.getByRole('button',{name:'Line',exact:true}).click();
await together.getByRole('button',{name:'Make HTML dashboard'}).click();
await preview.waitFor();
ok(await file.locator('.dashboard-grid .slide').count()===2 && await preview.getAttribute('data-artifact-preview') !== savedId, 'Converting a newer answer uses its own two graphs, separate from the older dashboard');
const demoBriefing = await page.evaluate(async () => {
  const { startDemo, demoAnswer } = await import('/src/colleague/roomDemo.ts');
  const reply = await demoAnswer(startDemo(), 'Present this to the shift leaders');
  return reply?.artifact?.includes('<body class="presentation">');
});
ok(demoBriefing, 'Room demonstration creates the real slide briefing from the fixture stop log');
// Keep a process report and an editable study together without replacing either with an image.
await page.getByRole('button',{name:'Close the work'}).click();
await t.go('#/ai?c=graphics-chat');
const studyForm = await page.evaluate(async () => {
  const { listAllStudies } = await import('/src/db.ts');
  const record = (await listAllStudies()).find(s => s.tool === 'capability' && !s.deletedAt);
  const { studyTitle } = await import('/src/lib/studyLinks.ts');
  return { id: record.id, name: record.name, label: studyTitle(record) };
});
scripted = [{ok:true, calls:[
  {id:'diagram',name:'build_report',input:{reportId:'P-graphics',op:'add',section:{kind:'process',heading:'Quality handoff',text:'Check the weight\nRecord the reading\nRelease the batch'}}},
  {id:'form',name:'show_work',input:{studyId:studyForm.id}}
],assistant:{v:1,rounds:['diagram','form']}},{ok:true,reply:'Here are the process diagrams and the recorded form.'}];
await askChat('Show the two process diagrams and the inspection form');
await together.waitFor();
await together.getByRole('button',{name:studyForm.label,exact:true}).click();
const recordFrame = together.frameLocator('iframe');
await recordFrame.getByText(studyForm.name,{exact:false}).first().waitFor({timeout:60000});
ok(await together.locator('iframe').getAttribute('title') === studyForm.label,'A mixed answer opens the actual study form inside the visual workspace');
await together.getByRole('button',{name:'Production picture',exact:true}).click();
ok(await together.locator('.lm-process').count() === 2,'Both process diagrams are available together in the same report');
await together.getByRole('button',{name:'Make HTML dashboard'}).click();
await preview.waitFor();
ok(await file.locator('.lm-process').count() === 2, 'The saved dashboard keeps both illustrated processes');
await page.getByRole('button',{name:'Close the work'}).click();
scripted = [{ok:true, reply:'There are no results for that comparison.'}];
await askChat('Make me an HTML dashboard comparing two unrecorded parameters');
await page.getByText('There were no chart or report results to save as an HTML dashboard.').waitFor();
ok(!await preview.isVisible(),'A fresh analysis with no results never silently exports a different answer');
const filesBefore = await page.locator('.luna-file-receipt').count();
await askChat('Present this to the shift leaders');
await page.getByText('Which results would you like to present?', {exact:true}).waitFor();
ok(!await preview.isVisible() && await page.locator('.luna-file-receipt').count() === filesBefore, 'A follow-up after an empty answer cannot present graphs from an earlier question');
const receiptViews = await page.evaluate(async artifactId => {
  const db = await import('/src/db.ts');
  const {appendTurn} = await import('/src/colleague/conversation.ts');
  const {dashboardFromChat} = await import('/src/colleague/visualWork.ts');
  await appendTurn(db.patchStudy, 'variance-chat', {id:'reopened-receipt', kind:'reply', at:Date.now(), byCode:true, artifactId});
  return (await dashboardFromChat('variance-chat', undefined, true))?.names;
}, savedId);
ok(receiptViews?.length === 4, 'Presenting the earlier dashboard receipt selects its four graphs even after another two-graph answer');
const previouslyUnplotted = await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const {appendTurn} = await import('/src/colleague/conversation.ts');
  const {dashboardFromChat} = await import('/src/colleague/visualWork.ts');
  await appendTurn(db.patchStudy, 'variance-chat', {id:'single-result',kind:'reply',at:Date.now(),used:[
    {callId:'one',name:'query_data',kind:'read',title:'Compare lines',status:'done',refs:[{kind:'result',id:'line',label:'Line variance',href:''}]}
  ]});
  return (await dashboardFromChat('variance-chat', undefined, true))?.names;
});
ok(previouslyUnplotted?.join() === 'Line', 'A grouped result originally answered in words can be presented on request');
await page.evaluate(async () => {
  const db = await import('/src/db.ts');
  const {appendTurn} = await import('/src/colleague/conversation.ts');
  await db.patchStudy('graphics-chat', s => ({facts: {...s.facts, results: []}}));
  await appendTurn(db.patchStudy, 'graphics-chat', {id:'missing-evidence',kind:'reply',at:Date.now(),text:'The saved comparison.',used:[
    {callId:'missing-source-chart',name:'make_chart',kind:'local',status:'done',at:Date.now(),title:'Chart',says:'Saved chart',refs:[{kind:'chart',id:'C-graphics@1',label:'Comparison',href:''}]}
  ]});
});
await askChat('Present this to the shift leaders');
await page.getByText(/chart depends on a saved result that is no longer available/).waitFor();
ok(!await preview.isVisible(), 'A briefing with missing chart evidence explains why it cannot be saved');
ok(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
await t.finish('Luna charts keep all values; presentations reveal one section at a time on desktop and phone.');
