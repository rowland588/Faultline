// Create and export operational guidance in an empty conversation. All records are synthetic.
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { openApp } from '../lib/tocBrowser.mjs';

const phone = process.env.LUNA_DOCUMENT_PHONE === '1';
const viewport = { width: phone ? 390 : 1440, height: phone ? 844 : 900 };
const t = await openApp({ ...viewport, args: ['--disable-gpu', '--disable-webgl'], serviceWorkers: 'allow' });
let page = t.page;
const cid = 'knowledge-documents-fixture';
try {
  await t.seed();
  await page.evaluate(async id => {
    const { putStudy } = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    await putStudy(newConversation({ id, at: Date.now(), name: 'Training materials' }));
  }, cid);
  const sourceId = await page.evaluate(async id => {
    const {putStudy,patchStudy} = await import('/src/db.ts');
    const {newConversation,appendAction} = await import('/src/colleague/conversation.ts');
    const {takeDocument} = await import('/src/capabilities/factoryBuild.ts');
    await putStudy(newConversation({id,at:Date.now(),name:'Named source fixture'}));
    const name='Bench-Layout.pdf', words='Fixture observation: the component tray is in the amber cabinet.';
    const source=await takeDocument({now:Date.now(),conversationId:id},{client:'Training fixture',file:{name,mime:'application/pdf',blob:new Blob([words])},text:words,readBy:'code',items:[]});
    if(!source.ok) throw new Error(source.why);
    await appendAction(patchStudy,id,{callId:'fixture-src',name:'factory_source',title:'Read a factory document',status:'done',says:'Document attached',refs:[{kind:'study',id:source.sourceId,label:name+' — factory source',href:''}],at:Date.now()});
    return source.sourceId;
  },cid+'-source');
  await page.evaluate(async () => {
    const { libraryDocument, writingRequest } = await import('/src/colleague/knowledgeDocuments.ts');
    const { methodRecords } = await import('/src/catalogue/methodIndex.ts');
    const { buildReport } = await import('/src/capabilities/data.ts');
    for (const method of methodRecords()) {
      const request = writingRequest('Build a training guide on ' + method.name);
      const draft = request && libraryDocument(request);
      if (!draft || !buildReport.validate(draft).ok) throw new Error('Cannot save the full catalogue topic: ' + method.name);
    }
  });
  const origin = process.env.LUNA_DOCUMENT_ORIGIN;
  if (origin) {
    const state = await t.ctx.storageState({ indexedDB: true });
    for (const site of state.origins) {
      site.origin = origin;
      for (const entry of site.localStorage) {
        if (entry.name === 'sb-testproj-auth-token') entry.name = 'sb-eqdigvzbljofxznqtfia-auth-token';
      }
    }
    const ctx = await t.browser.newContext({ storageState: state, viewport, serviceWorkers: 'block', ignoreHTTPSErrors: true });
    await ctx.route('**://*.supabase.co/**', route => route.abort());
    page = await ctx.newPage();
    page.on('pageerror', e => t.errors.push(e.message));
  }
  page.setDefaultTimeout(20000);
  const calls = [];
  let scripted = [];
  await page.route('**/functions/v1/assist', route => {
    calls.push(route.request().postDataJSON());
    return scripted.length ? route.fulfill({ json: scripted.shift() }) : route.abort();
  });
  if (origin) await page.goto(origin + '/#/ai?c=' + cid);
  else await t.go('#/ai?c=' + cid);

  const ask = async words => {
    await page.locator('.ai-box:visible').fill(words);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
  };
  const receipt = title => page.locator('.luna-file-receipt').filter({ hasText: title }).last();
  const frame = page.frameLocator('[data-artifact-preview]');
  await ask('Build me a 5s trainining document');
  await page.getByText('I’ve written “5S training guide”.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Make this an SOP', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Slides', exact: true }).waitFor();
  await page.getByRole('button', { name: 'HTML', exact: true }).waitFor();
  assert.equal(await page.locator('.ai-box:visible').count(), 1);
  const card = page.locator('.ai-turn.is-colleague [data-report]:visible').first();
  await card.locator('[data-guide-chat]').getByRole('heading', { name: /Why organise the work/ }).waitFor();
  await card.locator('[data-guide-figure="learning-map"]').waitFor();
  assert.match(await card.locator('[data-guide-chat] .ai-doc-p').first().innerText(), /organising the workplace/);
  await card.getByText('Sort — decide what the job needs', { exact: true }).click();
  await card.locator('.ai-guide-lesson[open]').getByText(/point of use/).waitFor();
  await card.locator('.ai-guide-lesson[open] summary').first().click();
  await card.getByText('Further reading', { exact: true }).waitFor();
  await card.getByText('Workshop — practise on a shared workflow', { exact: true }).click();
  assert.doesNotMatch(await card.locator('.ai-guide-lesson[open]').innerText(), /Hirano|Osada/);
  await card.locator('.ai-guide-lesson[open] summary').first().click();
  await card.getByText('Further reading', { exact: true }).click();
  await card.locator('.ai-guide-lesson[open]').getByText(/Hiroyuki Hirano/).waitFor();
  await card.locator('.ai-guide-lesson[open]').getByText(/Takashi Osada/).waitFor();
  assert.equal(await card.locator('.ai-guide-lesson[open] .lg-reading').count(), 0);
  console.log('PASS the opening lesson and map are on the chat card; later lessons open there; the books sit under Further reading.');
  if (!phone) {
    const doc = page.locator('[data-report-doc]:visible').first();
    await doc.getByRole('heading',{name:/Why organise the work/}).waitFor();
    assert.equal(await doc.locator('[data-guide-figure="inspection"], [data-guide-figure="bench"]').count(),0);
    await doc.locator('[data-guide-figure="learning-map"] svg').waitFor();
    assert.equal(await doc.locator('.ai-sec-k').count(),0);
    await doc.locator('.ai-report-download summary').click();
    const download = async button => {
      const pending = page.waitForEvent('download');
      await doc.locator(button).click();
      return readFile(await (await pending).path());
    };
    const pdf = await download('[data-report-pdf]');
    assert.doesNotMatch(pdf.toString('latin1'),/\/Width 1040\s+\/Height 532|\/Width 608\s+\/Height 467/);
    const deck=unzipSync(new Uint8Array(await download('[data-report-pptx]')));
    assert.equal(Object.keys(deck).filter(path=>/^ppt\/media\/.+\.jpe?g$/i.test(path)).length,0);
    const slides=Object.entries(deck).filter(([path])=>/^ppt\/slides\/slide\d+\.xml$/i.test(path)).map(([,bytes])=>new TextDecoder().decode(bytes));
    const mapSlide=slides.find(xml=>xml.includes('Where is the task losing time') && /a:blip/.test(xml));
    assert.ok(mapSlide && mapSlide.includes('Sort, then put it at point of use'), 'the slide map keeps the same observation-to-check paths');
    const extents=[...mapSlide.matchAll(/<a:ext cx="(\d+)" cy="(\d+)"/g)].map(m=>({cx:Number(m[1]),cy:Number(m[2])}));
    assert.ok(extents.some(e => e.cx > 6.5 * 914400 && e.cx > 2 * e.cy), 'the landscape map uses the slide width, not a shrunken portrait drawing');
    console.log('PASS generic guide starts with its learning purpose on screen and carries the same paths at slide width.');
  }
  await ask('Turn that document into a html');
  await receipt('5S training guide').waitFor();
  if (phone) await receipt('5S training guide').click();
  await frame.getByRole('heading', { name: '5S training guide', exact: true }).waitFor();
  assert.equal(await frame.locator('section h2').count(), 9);
  assert.equal(await frame.locator('main > figure').count(),0);
  assert.match(await frame.locator('section h2').first().innerText(),/Why organise the work/);
  const barWidths=()=>page.locator('[data-artifact-preview]').evaluate(iframe=>[...iframe.contentDocument.querySelectorAll('.lg-track i')].map(el=>Math.round(parseFloat(el.style.width))));
  assert.deepEqual(await barWidths(),[100,39]);
  assert.equal(await frame.locator('[data-guide-figure="bench"],[data-guide-figure="inspection"]').count(),0);
  assert.match(await frame.locator('body').innerText(), /General guidance from Luna/);
  const first=frame.locator('#s1');
  assert.match(await first.locator('.slide-body > p').first().innerText(),/organising the workplace/);
  assert.equal(await first.locator('.lg-map-wide:visible,.lg-map-small:visible').count(),1);
  if (phone) {
    const routes=first.locator('.lg-map-small .lg-branch');
    await routes.nth(1).locator('summary').click();
    await routes.nth(1).getByText(/Clean to inspect/).waitFor();
  }
  await first.getByText('What do you do with the result?').click();
  await first.getByText(/If the change works/).waitFor();
  const sort=frame.locator('#s2'); await sort.getByText('Detail and examples').click();
  assert.match(await sort.innerText(),/red-tag/i);
  await frame.locator('#s7').getByText('Detail and examples').click();
  assert.match(await frame.locator('#s7').innerText(), /55 seconds less/);
  assert.match(await frame.locator('#s7').innerText(), /saleable output/);
  assert.doesNotMatch(await frame.locator('#s8').innerText(), /Hirano|Osada|Further reading/);
  const books = frame.locator('#s9');
  assert.match(await books.locator('h2').innerText(), /Further reading/);
  assert.match(await books.innerText(), /Hiroyuki Hirano/);
  assert.match(await books.innerText(), /Takashi Osada/);
  assert.equal(await books.locator('.lg-reading').count(), 0);
  assert.equal(await frame.locator('.intro,script,.dashboard-grid').count(), 0);
  assert.equal(await page.locator('[data-artifact-preview]').evaluate(el=>el.contentDocument.documentElement.scrollWidth-el.contentDocument.documentElement.clientWidth),0);
  const id = await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview');
  assert.equal(await page.getByRole('button', { name: 'Yes, track changes' }).count(), 0);
  assert.equal(calls.length, 0);
  console.log('PASS 5S guide with practice and answers, saved to Artifacts without files or an AI call.');
  if (!phone) {
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download HTML', exact: true }).click();
    const file = await downloading;
    const html = await readFile(await file.path(), 'utf8');
    assert.match(html, /<body class="document">/);
    assert.match(html, /Facilitator check/);
    assert.match(html,/data-guide-figure="learning-map"/);
    if (process.env.LUNA_SAMPLE_HTML) await file.saveAs(process.env.LUNA_SAMPLE_HTML);
    if (!origin) {
      assert.ok(id, 'the saved HTML is an Artifacts record of its own');
      const older = await page.evaluate(async ({ cid, artifactId }) => {
        const {getStudy} = await import('/src/db.ts');
        const {illustratedArtifact} = await import('/src/colleague/htmlArtifacts.ts');
        const record = await getStudy(artifactId);
        const saved = record?.facts.htmlArtifacts?.[0];
        if (!saved) throw new Error('the HTML lives in Artifacts, not on the chat');
        const original = '<!doctype html><html><head><style></style></head><body class="document"><main class="wrap" data-guide-layout="3"><header>Original edition</header><figure data-guide-figure="inspection">Former lead</figure><nav class="contents"></nav></main></body></html>';
        const legacy = {...saved,html:original};
        const upgraded = await illustratedArtifact(legacy,cid);
        const differentEdition = await illustratedArtifact({...legacy,reportVersion:0},cid);
        return {purposeFirst:!upgraded.html.includes('Former lead'),sameId:saved.id===upgraded.id,words:upgraded.html.includes('Original edition'),historical:differentEdition.html===original};
      }, { cid, artifactId: id });
      assert.deepEqual(older,{purposeFirst:true,sameId:true,words:true,historical:true});
    }
    const offline = await page.context().newPage();
    await offline.route(/^https?:/, route => route.abort());
    await offline.setViewportSize({width:980,height:920});
    await offline.setContent(html);
    await offline.getByRole('heading',{name:'Why organise the work?'}).waitFor();
    assert.equal(await offline.locator('.lg-inspection,.lg-bench').count(),0);
    await offline.close();
    await ask('Write an illustrated 5S exercise and turn it into HTML');
    await frame.getByRole('heading',{name:'5S illustrated exercise',exact:true}).waitFor();
    const exercise=frame.locator('[data-guide-figure="inspection"]');
    await exercise.getByText('Check your decision').click();
    await exercise.getByText('Hold the kit',{exact:false}).waitFor();
    assert.match(await frame.locator('body').innerText(),/fictional exercise/);
    console.log('PASS kit appears in the explicitly requested illustrated exercise, labelled as a fictional scenario.');
    await ask('Build a training guide on SMED and turn it into HTML');
    await frame.getByRole('heading', { name: 'SMED training guide', exact: true }).waitFor();
    await frame.locator('[data-guide-figure="changeover"]').getByText('Change between good packs').waitFor();
    assert.notEqual(await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview'), id);
    await ask('Save the 5S training guide as HTML');
    await frame.getByRole('heading', { name: '5S training guide', exact: true }).waitFor();
    assert.equal(await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview'), id);
    const receiptCount=await page.locator('.luna-file-receipt').count();
    await ask('Make it more visual');
    await page.waitForFunction(count => document.querySelectorAll('.luna-file-receipt').length > count,receiptCount);
    assert.equal(await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview'),id);
    assert.equal(calls.length, 0);
    console.log('PASS one-step SMED document, named re-export, stable file identity and standalone download.');
    const title = 'Mixed-product shift handover';
    const sections = [
      {kind:'text', heading:'Prepare the incoming lead', text:'Walk the packing line with the relief lead and identify the current product and its approved label.'},
      {kind:'text', heading:'Check the handover', text:'| Check | Owner |\n| --- | --- |\n| Approved label | Relief lead |\n| Line clearance | Outgoing lead |'},
    ];
    scripted = [
      {ok:true, calls:[{id:'authored', name:'build_report', input:{title,sections}}],assistant:{v:1,rounds:['authored']}},
      {ok:true,reply:'The handover briefing is ready.'},
    ];
    await ask('Write an HTML briefing for shift leads about handing over a mixed-product packaging line during a staffing change');
    await frame.getByRole('heading', { name: title, exact: true }).waitFor();
    assert.match(await frame.locator('body').innerText(), /relief lead/);
    await frame.getByRole('rowheader',{name:'Line clearance'}).waitFor();
    assert.ok(calls.some(c => JSON.stringify(c).includes('written operational document')));
    const inspectBrief = () => page.evaluate(async id => {
      const { getStudy } = await import('/src/db.ts');
      const { outputsOfConversation } = await import('/src/capabilities/data.ts');
      return outputsOfConversation(await getStudy(id)).reports;
    }, cid);
    const originals = await inspectBrief();
    const handover = originals.find(report => report.title === title);
    const previewId = await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview');
    const revised = 'Ask the incoming lead to read back the product code and sign the handover.';
    const priorCalls = calls.length;
    scripted = [
      {ok:true, calls:[{id:'edit-existing',name:'build_report',input:{op:'replace',sectionId:handover.sections[0].id,
        section:{...sections[0],text:revised}}}],assistant:{v:1,rounds:['edit-existing']}},
      {ok:true,reply:'The opening section has been updated.'},
    ];
    await ask('Rewrite the opening paragraph in this document for the incoming lead.');
    await frame.getByText(revised,{exact:false}).first().waitFor();
    const saved = await inspectBrief();
    const changed = saved.find(report => report.id === handover.id);
    assert.equal(saved.length,originals.length);
    assert.equal(changed.sections[0].text,revised);
    assert.deepEqual(changed.sections[1],handover.sections[1]);
    assert.ok(changed.version > handover.version);
    assert.equal(await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview'),previewId);
    assert.ok(JSON.stringify(calls.slice(priorCalls)).includes(sections[0].text));
    console.log('PASS open document content reached the request and the edit refreshed the same HTML artifact.');
    const control='Allergen label at handover';
    scripted=[{ok:true,calls:[{id:'brief',name:'build_report',input:{title:control,sections:[
      {kind:'text',heading:'Read the approved master',text:'Start with the approved label before releasing packs. Compare it with the case in front of you.\n\nAsk the learner to point to the revision and to explain who resolves a mismatch.'},
      {kind:'text',heading:'Label release',text:'| Normal condition | Signal | Response |\n| --- | --- | --- |\n| Label matches the approved master | Code differs | Line lead holds the pack and asks quality to verify |'},
      {kind:'text',heading:'Which label needs attention?',text:'| Observation | Change to try | Check |\n| --- | --- | --- |\n| Code differs | Hold for quality | Verify against the master |\n| Artwork unclear | Obtain the approved copy | Confirm the revision |'},
      {kind:'text',heading:'Example elapsed time',text:'| Condition | Check time (seconds) |\n| --- | --- |\n| Baseline example | 40 |\n| Trial example | 20 |'},
    ]}}],assistant:{v:1,rounds:['brief']}},{ok:true,reply:'The illustrative briefing is ready.'}];
    await ask('Write an HTML training course for shift leads on allergen label checks using a hypothetical example');
    await frame.getByRole('heading',{name:control,exact:true}).waitFor();
    const sourceLesson=frame.locator('#s1');
    await sourceLesson.getByRole('heading',{name:'Read the approved master'}).waitFor();
    await sourceLesson.locator('.lg-reading summary').click();
    await sourceLesson.getByText(/Ask the learner to point/).waitFor();
    await frame.locator('.lg-controls').getByText('Code differs',{exact:true}).waitFor();
    assert.equal(await frame.locator('[data-guide-figure="learning-map"] svg:visible').count(),1);
    assert.match(await frame.locator('[data-guide-figure="learning-map"] svg:visible').getAttribute('aria-label'),/Obtain the approved copy/);
    await frame.locator('.lg-control-state').getByText(/asks quality to verify/).waitFor();
    assert.deepEqual(await barWidths(),[100,50]);
    console.log('PASS standard, abnormal signal, owner response and comparable measures rendered from an unrelated authored example.');
    console.log('PASS custom simulated response fixture goes through the app’s authoring tool and preserves its specific instructions in HTML.');
    scripted = [{ok:true,reply:'# Label-change briefing\n\n## Before the switch\nCompare the approved artwork with the next product.\n\n## At handover\nAsk the incoming operator to identify the correct label and record the handover.'}];
    await ask('I need an HTML briefing about artwork checks before a label change');
    await frame.getByRole('heading', { name:'Label-change briefing', exact:true }).waitFor();
    assert.equal(await frame.locator('section h2').count(), 2);
    scripted = [{ok:true,reply:'Which approved procedure should the local briefing refer to?'}];
    await ask('Draft an HTML briefing using our actual local procedure for label release');
    await page.getByText(/What should I use for the procedure/).waitFor();
    const count = await page.locator('.luna-file-receipt').count();
    await ask('Turn that document into HTML');
    await page.getByText('Which document would you like to create? Give me a topic and an audience.',{exact:true}).waitFor();
    assert.equal(await page.locator('.luna-file-receipt').count(), count);
    console.log('PASS structured prose exports intact; an unanswered request cannot export an unrelated earlier document.');
    scripted=[];
    const nCalls=calls.length;
    await ask('Build me a 5S training guide for this workbench in HTML');
    await page.getByText(/What should I use for the workbench/).last().waitFor();
    assert.equal(calls.length,nCalls);
    assert.equal(await page.locator('.luna-file-receipt').count(),count);
    await ask('Use a general example');
    await frame.getByRole('heading',{name:'5S training guide',exact:true}).waitFor();
    assert.equal(calls.length,nCalls);
    assert.match(await frame.locator('body').innerText(), /General guidance from Luna/);
    await ask('Write an HTML briefing about our packing station');
    await page.getByText(/What should I use for the station/).last().waitFor();
    const custom = 'Handover at the described station';
    scripted=[
      {ok:true,calls:[{id:'unrelated',name:'read_record',input:{studyId:'another-customers-study'}}],assistant:{v:1,rounds:['unrelated']}},
      {ok:true,calls:[{id:'grounded',name:'build_report',input:{title:custom,sections:[
        {kind:'text',heading:'Current condition',text:'The team describes yellow rolls beside the printer.'},
        {kind:'text',heading:'Trial at handover',text:'Ask the relief operator to identify the approved roll and record the outcome.'},
      ]}}],assistant:{v:1,rounds:['grounded']}},
      {ok:true,reply:'The draft uses your description of the station.'},
    ];
    await ask('Our station has yellow rolls beside the printer.');
    await frame.getByRole('heading',{name:custom,exact:true}).waitFor();
    assert.match(await frame.locator('body').innerText(),/Based on your description in this conversation/);
    assert.ok(calls.slice(nCalls).some(c=>JSON.stringify(c).includes('only its selected sources')));
    console.log('PASS missing workplace evidence asks once; general and described-site routes stay distinct and unrelated records cannot enter the brief.');
    if (origin) await page.goto(origin+'/#/ai?c='+cid+'-source');
    else await t.go('#/ai?c='+cid+'-source');
    const beforeFile=calls.length;
    await ask('Write a guide about this workbench using Bench-Layout.pdf and Missing-Floor.pdf');
    await page.getByText(/What should I use for the workbench/).last().waitFor();
    assert.equal(calls.length,beforeFile);
    scripted=[
      {ok:true,calls:[{id:'source',name:'read_record',input:{studyId:sourceId}}],assistant:{v:1,rounds:['source']}},
      {ok:true,calls:[{id:'document',name:'build_report',input:{title:'Component tray handover',sections:[{kind:'text',heading:'Where to look',text:'The supplied layout places the component tray in the amber cabinet.'}]}}],assistant:{v:1,rounds:['document']}},
      {ok:true,reply:'The briefing uses the supplied layout.'},
    ];
    await ask('Write an HTML briefing about this workbench using Bench-Layout.pdf');
    await frame.getByRole('heading',{name:'Component tray handover',exact:true}).waitFor();
    assert.match(await frame.locator('body').innerText(), /Based on “Bench-Layout.pdf”, read for this guide/);
    assert.ok(!JSON.stringify(calls[beforeFile]).includes('amber cabinet'));
    assert.ok(calls.slice(beforeFile+1).some(c=>JSON.stringify(c).includes('amber cabinet')));
    console.log('PASS an unavailable file cannot stand in for an available one; an actual content read grounds the named-file briefing.');
  }
  const procCid = cid + '-sop';
  await page.evaluate(async id => {
    const { putStudy, patchStudy } = await import('/src/db.ts');
    const { newConversation, appendAction } = await import('/src/colleague/conversation.ts');
    const { takeDocument } = await import('/src/capabilities/factoryBuild.ts');
    await putStudy(newConversation({ id, at: Date.now(), name: 'Chat SOP' }));
    const name = 'Reel-change.pdf';
    const words = '5 Changing the film reel\nWARNING — Keep hands clear of the splice knife.\n1. Press STOP when the splice mark reaches the splice table.\n2. Load the new reel so that it unwinds from the top.\n3. Press START and check the first ten bags.';
    const source = await takeDocument({ now: Date.now(), conversationId: id }, { client: 'Training fixture', file: { name, mime: 'application/pdf', blob: new Blob([words]) }, text: words, readBy: 'code', items: [] });
    if (!source.ok) throw new Error(source.why);
    await appendAction(patchStudy, id, { callId: 'reel-src', name: 'factory_source', title: 'Read a factory document', status: 'done', says: 'Document attached', refs: [{ kind: 'study', id: source.sourceId, label: name + ' — factory source', href: '' }], at: Date.now() });
  }, procCid);
  if (origin) await page.goto(origin + '/#/ai?c=' + procCid);
  else await t.go('#/ai?c=' + procCid);
  const beforeSop = calls.length;
  await ask('turn this into a document');
  await page.getByText('Do you want it as an SOP or a work instruction?', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Make this an SOP', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Work instruction', exact: true }).waitFor();
  assert.equal(calls.length, beforeSop);
  await ask('the document I just uploaded — turn it into an SOP');
  await page.getByText(/as a SOP from “Reel-change/).filter({ visible: true }).first().waitFor();
  if (phone) {
    const chapter = page.locator('.ai-turn.is-colleague').last().locator('details:not([open]) > summary').filter({hasText: 'Changing the film reel'});
    if (await chapter.count()) await chapter.first().click();
  }
  await page.getByText(/Press STOP when the splice mark reaches the splice table\.? \(p\./).filter({ visible: true }).first().waitFor();
  await page.getByText(/draft in this chat, not on a machine/).filter({ visible: true }).first().waitFor();
  assert.equal(await page.locator('.ai-turn.is-colleague [data-report]:visible').count() > 0, true);
  assert.equal(calls.length, beforeSop);
  console.log('PASS a chat-uploaded file becomes an SOP in the conversation, steps from the file with their pages, no machine and no AI.');
  const emptyCid = cid + '-empty';
  await page.evaluate(async id => {
    const { putStudy } = await import('/src/db.ts');
    const { newConversation } = await import('/src/colleague/conversation.ts');
    await putStudy(newConversation({ id, at: Date.now(), name: 'Empty chat' }));
  }, emptyCid);
  if (origin) await page.goto(origin + '/#/ai?c=' + emptyCid);
  else await t.go('#/ai?c=' + emptyCid);
  await ask('the document I just uploaded — turn it into an SOP');
  await page.getByText(/Attach the file you want turned into that/).first().waitFor();
  assert.equal(calls.length, beforeSop);
  scripted = [{ ok: true, reply: '# Lockout-tagout training\n\n## Purpose\nGeneral operational guidance on isolating energy. This is not a site procedure.\n\n## Practice\nName the isolation point and the person who holds the key.' }];
  await ask('Make me a training document for lockout tagout');
  await page.getByText('This is not a site procedure.').first().waitFor();
  assert.ok(calls.length > beforeSop);
  assert.equal(await page.getByText('Morning, Rowland. What are we on?').count(), 0);
  console.log('PASS missing upload asks once; training for a topic not in the library still runs, not swallowed as hello.');
  const beforeWorksheet = calls.length;
  await ask('Make me a blank shift handover worksheet and then save it as HTML');
  await receipt('Shift handover worksheet').waitFor();
  assert.equal(calls.length, beforeWorksheet);
  console.log('PASS a blank shift handover worksheet is saved as HTML without an API request.');
  if(!origin){
    // A bespoke shift lesson must survive a change of medium in the same chat.
    const session='paired-tubs-lesson';
    await page.evaluate(async id=>{
      const db=await import('/src/db.ts');
      const {newConversation}=await import('/src/colleague/conversation.ts');
      const chat=newConversation({id,name:'Night shift training',at:Date.now()});
      chat.facts.turns=[
        {id:'spoken',at:Date.now()-4000,kind:'said',heard:'For the night shift we agreed to pair each blue tub with a batch ticket. Use the red tray for unmatched tickets.'},
        {id:'correction',at:Date.now()-2000,kind:'typed',text:'Correction. Use the amber tray instead of red. The lead checks the ticket at handover.'},
      ];
      await db.putStudy(chat);
    },session);
    await page.goto('about:blank');await t.go('#/ai?c='+session);
    const lessonTitle='Keep the batch identity at handover';
    const lessonSections=[
      {kind:'text',heading:'Why pair them?',text:'Every blue tub needs a matching batch ticket so the incoming shift knows which batch it belongs to.'},
      {kind:'text',heading:'Check at handover',text:'The shift lead compares the batch ticket with the blue tub. Put unmatched tickets in the amber tray.'},
      {kind:'text',heading:'Practise',text:'A ticket is left over at handover. Where does it go and who checks the pairing?'},
      {kind:'text',heading:'Check the answer',text:'The learner should identify the amber tray and ask the shift lead to check the pairing.'},
    ];
    const start=calls.length;
    scripted=[
      {ok:true,calls:[{id:'outdated',name:'build_report',input:{title:lessonTitle,sections:lessonSections.map(s=>({...s,text:s.text.replaceAll('amber tray','red tray')}))}}],assistant:{v:1,rounds:['outdated']}},
      {ok:true,calls:[{id:'night',name:'build_report',input:{title:lessonTitle,sections:lessonSections}}],assistant:{v:1,rounds:['night']}},
      {ok:true,reply:'I have drafted the handover lesson.'},
    ];
    await ask("Turn what we agreed into training for tonight's shift.");
    await page.locator('.ai-turn.is-colleague [data-report]:visible').filter({hasText:lessonTitle}).first().waitFor({timeout:20000});
    const payload=JSON.stringify(calls.slice(start));
    assert.match(payload,/amber tray/);assert.match(payload,/blue tub/);
    const readReport=()=>page.evaluate(async id=>{
      const db=await import('/src/db.ts');
      const {outputsOfConversation}=await import('/src/capabilities/data.ts');
      return outputsOfConversation(await db.getStudy(id)).reports;
    },session);
    const original=await readReport();
    assert.equal(original.length,1);
    assert.equal(original[0].purpose,'training');
    assert.match(original[0].sourceNote,/based on this conversation/);
    assert.match(payload,/latest corrected agreement/);
    assert.doesNotMatch(JSON.stringify(original[0].sections),/red tray/);
    assert.match(JSON.stringify(original[0].sections),/amber tray/);
    assert.match(payload,/superseded instruction/i);
    assert.match(payload,/lean manufacturing and visual management/);
    if (!phone) {
      const doc=page.locator('[data-report-doc]:visible').first();
      await doc.locator('.ai-report-download summary').click();
      for(const format of ['docx','pptx','pdf']){
        await doc.locator('[data-report-'+format+']').waitFor();
        const pending=page.waitForEvent('download',{timeout:45000});
        await doc.locator('[data-report-'+format+']').click();
        const bytes=await readFile(await (await pending).path());
        if(format==='pdf') assert.equal(bytes.subarray(0,4).toString(),'%PDF');
        else {
          const archive=unzipSync(new Uint8Array(bytes));
          const content=Object.entries(archive).filter(([name])=>name==='word/document.xml'||/^ppt[/]slides[/]slide[0-9]+.xml$/.test(name)).map(([,data])=>new TextDecoder().decode(data)).join(' ');
          assert.match(content,/amber tray/);
          assert.doesNotMatch(content,/red tray/);
          assert.match(content,/A ticket is left over/);
        }
      }
    }
    const downloadNotice=page.locator('.pdfr .pdfr-x:visible').first();
    if(await downloadNotice.isVisible())await downloadNotice.click();
    const back=page.locator('.ai-work.is-open .ai-work-back:visible');
    if(await back.isVisible()) await back.click();
    const writtenCalls=calls.length;
    scripted=[{ok:true,reply:'I will make a film.'}];
    await ask('Turn this training document into a video.');
    await receipt('Training film').waitFor({timeout:15000});
    if (!await page.locator('[data-artifact-preview]').isVisible()) await receipt('Training film').click();
    const player=page.frameLocator('[data-artifact-preview]');
    await player.locator('#play').waitFor({timeout:14000});
    assert.equal(calls.length,writtenCalls);
    const file=await page.locator('[data-artifact-preview]').getAttribute('data-artifact-preview');
    const savedFilm=await page.evaluate(async id=>{
      await import('/src/db.ts');
      return (await import('/src/colleague/htmlArtifacts.ts')).getStandingArtifact(id);
    },file);
    assert.equal(savedFilm.format,'lesson-film');
    assert.equal(savedFilm.conversationId,session);
    assert.match(savedFilm.html,/amber tray/);
    assert.doesNotMatch(savedFilm.html,/red tray|amber cabinet|example shift/i);
    assert.deepEqual(await readReport(),original);
    await page.locator('[data-artifact-preview]').evaluate(async frame=>{
      for(let node=frame;node;node=node.parentElement)
        await Promise.allSettled(node.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished));
    });
    const captionOnly=player.locator('#voice');
    if(await captionOnly.isChecked())await captionOnly.uncheck();
    await player.locator('#play').click();
    await player.locator('#play').getByText('Pause').waitFor({timeout:5000});
    await player.locator('#play').click();
    await player.locator('#play').getByText('Play',{exact:true}).waitFor();
    await player.locator('#next').click();
    await player.locator('.scene:visible').getByText(/amber tray/).first().waitFor();
    console.log('PASS corrected spoken brief to editable training and playable film. Saved scene content, ownership, pause, next and unchanged source checked. Simulated model.');
  }
  if(!origin&&!phone){
    // One request, two investigations. A fill-in record is not a list of tasks.
    {
      const cid='press-line-assignments';
      await page.evaluate(async id=>{
        const db=await import('/src/db.ts');
        const {newConversation}=await import('/src/colleague/conversation.ts');
        await db.putStudy(newConversation({id,name:'Shift evidence',at:Date.now()}));
      },cid);
      await page.goto('about:blank');await t.go('#/ai?c='+cid);
      const section=(heading,text)=>({kind:'text',heading,text});
      const title='Press shop   /   Two checks before the next review';
      const work=[
        section('Investigation pack','Find where parts are lost and where a change of tool holds up the next order. Bring the evidence to the shift review.'),
        section('Blanking   /   Quantify split edges','| Step | What to do | How to check |\n| --- | --- | --- |\n| Follow the part | Trace one batch from the blanking press to the check station. | Match the batch and material on both records. |\n| Separate the defects | Count parts with split edges separately from surface marks. | Count each part once at first detection. |\n| Check the pattern | Compare the same gauge and die across shifts. | Show the inspected count as well as the defects. |\n| Test the explanation | Compare incoming edge condition and die history on matched batches. | Flag any batch with no incoming check. |'),
        section('Shift review   /   Which batch should we trace first?','Bring the batch with the largest verified loss and the gaps in coverage. Agree who checks the first suspected cause.'),
        section('Record counts for one batch per row. Keep unchecked parts separate.','| Batch and shift | Die | Inspected (parts) | Split edges (parts) |\n| --- | --- | --- | --- |\n| ___ | ___ | ___ | ___ |'),
        section('Forming   /   Locate the wait at changeover','| Step | What to do | How to check |\n| --- | --- | --- |\n| Set the boundary | Use the last conforming part and the first approved part on the next order. | Confirm that both timestamps use the same clock. |\n| Follow the wait | Record the start and finish of each wait. | Keep work done in parallel out of the total. |\n| Compare similar runs | Match the tool family and change type before comparing elapsed time. | Keep planned trials separate. |\n| Challenge the cause | Compare tool availability with approval timestamps. | Establish which constraint was active while the press waited. |'),
        section('Shift review   /   Where is the avoidable delay?','Bring one timed sequence and one comparable run. Choose a follow-up check before changing the standard.'),
        section('Use one line per wait. Mark gaps in the timing record.','| Order | Wait began | Wait ended | Delay (min) | Evidence |\n| --- | --- | --- | --- | --- |\n| ___ | ___ | ___ | ___ | ___ |'),
      ];
      scripted=[
        {ok:true,calls:[{id:'plan',name:'build_report',input:{title,sections:work}}],assistant:{v:1,rounds:['plan']}},
        {ok:true,reply:'The draft is ready to review.'},
      ];
      const at=calls.length;
      await ask('Make me an A3 investigation pack for the press shop. Investigate split edges at blanking and changeover delays at forming. Include a recording grid and 3C review for each.');
      const doc=page.locator('[data-report-doc]:visible').first();
      await doc.waitFor();
      assert.match(JSON.stringify(calls.slice(at)),/A3 landscape PDF/);
      await doc.locator('.ai-report-download summary').click();
      const [download]=await Promise.all([page.waitForEvent('download',{timeout:45000}),doc.locator('[data-report-pdf]').click()]);
      const file=await download.path();
      const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
      const pdf=await getDocument({data:new Uint8Array(await readFile(file)),useSystemFonts:true}).promise;
      const pages=[];
      try{
        for(let i=1;i<=pdf.numPages;i++){
          const sheet=await pdf.getPage(i);
          const {width,height}=sheet.getViewport({scale:1});
          assert.ok(Math.abs(width-1191)<2&&Math.abs(height-842)<2,'A3 landscape');
          pages.push((await sheet.getTextContent()).items.map(item=>item.str).join(' ').replace(/\s+/g,' '));
        }
      }finally{await pdf.destroy();}
      assert.equal(pages.length,6);
      for(const n of [0,3]){
        assert.match(pages[n],/Shift review/);
        assert.match(pages[n+1],/OBSERVATION RECORD/);
        assert.match(pages[n+2],/Concern\s+Cause\s+Countermeasure/);
        assert.match(pages[n+2],/First priority\s+Owner\s+Due/);
      }
      assert.match(pages[1],/Split edges \(parts\)/);
      assert.match(pages[4],/Delay \(min\)/);
      assert.doesNotMatch(pages[4],/Split edges \(parts\)/);
      const saved=await page.evaluate(async id=>{
        const db=await import('/src/db.ts');
        const {outputsOfConversation}=await import('/src/capabilities/data.ts');
        return outputsOfConversation(await db.getStudy(id)).reports;
      },cid);
      assert.equal(saved.length,1);
      assert.deepEqual(saved[0].sections.map(s=>s.text),work.map((s,i)=>{
        if(i!==3&&i!==6)return s.text;
        const [labels,rule,blank]=s.text.split('\n');
        return [labels,rule,...Array(10).fill(blank)].join('\n');
      }));
      console.log('PASS two A3 investigations with distinct records, checks, units and blank 3C sheets. Simulated writer.');
    }
  }
  assert.deepEqual(t.errors, []);
} catch (e) {
  console.error((await page.locator('body').innerText().catch(() => '')).slice(-1700));
  throw e;
} finally {
  await t.browser.close();
}
