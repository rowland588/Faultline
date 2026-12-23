// Normal project chat and file exports. Only the colleague replies are scripted.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import {openApp} from '../lib/tocBrowser.mjs';
import {startLunaChat} from '../lib/lunaContext.mjs';

const tier=process.env.LUNA_PROGRAMME_TIER==='1';
const panel=process.env.LUNA_PROGRAMME_TRIAL==='1';
const sequence=!panel && process.env.LUNA_PROGRAMME_SEQUENCE==='1';
const {title,purpose,diagnosis,modules,sections,first,revise}=tier?bladeCase():panel?panelCase():sequence?glassCase():cabinetCase();

function bladeCase(){
  const title='Aster Turbine Parts';
  const purpose='Keep every blade traceable from machining to release.';
  const diagnosis='Could a hidden route card delay a tray even when its heat number is correct?';
  const conditions=['Clear identity','Visible release','Trusted handover','Timely challenge','Repeatable checks'];
  const modules=[
    ['Machining',conditions[0],'Make the heat number easy to find.','I can point to the tray before I sign the card.',
      'Start at the point where the tray receives its identity.','Follow a blade from its drawing to the tray.',
      'Choose a tray and trace its heat number.','Bring the card and a trace record.',
      'Test whether the next operator can identify the blade.','Ask a colleague to repeat the check at handover.'],
    ['Inspection',conditions[1],'Check identity before release.','I can invite the next shift to question a match.',
      'Use the tray and card from Machining.','Rehearse the route card check with both shifts.',
      'Try the agreed card position on a supervised run.','Bring matched tray references and check times.',
      'Compare the results and choose whether to repeat or adapt the check.',
      'Raise unresolved obstacles from the daily huddle at the weekly tier meeting.'],
    ['Stores',conditions[2],'Match cleared trays to the release list.','I can query a missing tray without blame.',
      'Confirm the release with Inspection.','Reconcile a sample tray and its clearance entry.',
      'Ask a volunteer to check the list against the next tray.','Bring a sample entry and the matching tray identity.',
      'Check for a missed release and choose a response.','Review a handover at the next daily huddle.'],
  ];
  const sections=[['Purpose',purpose],['Question',diagnosis],['Conditions',...conditions],...modules]
    .map(([heading,...lines])=>({kind:'text',heading,text:lines.join('\n')}));
  const first='Draft a transformation programme for Aster Turbine Parts. Help one consultant work through Machining, Inspection and Stores in two-week modules to protect blade traceability.';
  return {title,purpose,diagnosis,modules,sections,first};
}

function cabinetCase(){
  const title='Cedar Works • Fewer return visits';
  const purpose='Deliver cabinet kits that fit first time without sending fitters back to site.';
  const diagnosis='Could late drawing changes explain poor fit as well as cutting variation?';
  const conditions=['Clear drawing changes','Reliable cuts','Fit before dispatch','Safe to raise doubts','Learning across shifts'];
  const modules=[
   ['Planning',conditions[0],
    'Give the saw team a current drawing before it starts a job.',
    'I could ask the saw lead to point out what changed before release.',
    'Start here so Cutting can distinguish a stale drawing from a bad cut.',
    'Trace a changed order with a saw operator and sketch a release card.',
    'Let planners choose a changed job and a volunteer to try the card.',
    'Bring the marked card and the drawing the saw team actually used.',
    'Compare revisions at the saw. Keep or change the card with the operator.',
    'At daily planning, check a live card and invite doubts about the drawing.'],
   ['Cutting',conditions[1],
    'Catch a mismatch before a whole cabinet kit reaches Assembly.',
    'I could flag a doubtful dimension and invite a second reading.',
    'Use the current drawing and ask Assembly which joint is hardest to fit.',
    'Lay out a sample joint and co-design a first-piece check at the bench.',
    'Let operators pick a joint and a pair to trial the check on a live job.',
    'Bring a check sketch with drawing revision and actual dimensions.',
    'Compare like joints against the drawing. Adapt the check with the pair.',
    'At shift handover, ask the next operator to show how the check works.'],
   ['Assembly',conditions[2],
    'Find poor fit before packing and feed the cause back to the right team.',
    'I could show a difficult fit before reworking it and ask what I missed.',
    'Match fit to the cut check and drawing before attributing a cause.',
    'Dry-fit a sample cabinet and map where the joint starts to bind.',
    'Let fitters choose a kit and a trial lead to test a fit record.',
    'Bring the fit record linked to the cut sketch and release card.',
    'Compare matched kits. Ask the team what to keep, adapt or try next.',
    'Take repeat issues from daily fit checks to the weekly site tier review.']
  ];
  const sections=[['Purpose',purpose],['Question',diagnosis],['Conditions',...conditions],...modules]
   .map(([heading,...lines])=>({kind:'text',heading,text:lines.join('\n')}));
  const first='Draft a transformation programme with an editable roadmap for Cedar Works. Explore why cabinet kits fail to fit. One consultant, Planning then Cutting then Assembly. Use two-week modules. Keep my doubts about Violet Orchid private.';
  const revise='Revise the transformation programme to use three-week modules. Keep the department order and workshops unchanged.';
  return {title,purpose,diagnosis,modules,sections,first,revise};
}

function panelCase(){
  const title='Brindle Steel Panels';
  const purpose='Protect the finish on folded panels through to dispatch.';
  const diagnosis='Are the marks present at the booth or first noticed in Packing?';
  const conditions=['Clear handover','Shared finish standard','Freedom to challenge','Quick response','Cross-shift learning'];
  const modules=[
    ['Forming',conditions[0],'Identify folded edges at risk.','Invite the next operator to query the tag.',
      'Give Coating the rack and edge reference.','Trace an edge to the folding record.',
      'Let operators choose a rack to tag.','Bring a tag and a matching rack card.',
      'Compare the record with the tag and adjust the wording.','Check the next handover at the daily meeting.'],
    ['Coating',conditions[1],'Agree how to assess a borderline finish.','Ask the next shift to challenge my judgement.',
      'Use the rack tag from Forming to match a sample.','Compare sample panels under the bench lamp.',
      'Let each shift select an example for comparison.','Bring each shift’s assessment and the rack tags.',
      'Compare the assessments and decide whether to repeat the test.','Revisit the example at the daily meeting.'],
    ['Packing',conditions[2],'Raise disputed calls before wrapping.','Thank a colleague for challenging my call.',
      'Challenge the assessment supplied by Coating.','Discuss a disputed panel with the booth lead.',
      'Ask packers to nominate a disputed finish.','Bring the panel reference and a photograph.',
      'Check the two accounts and agree whether to adapt the handover.','Raise unresolved differences at the weekly tier meeting.'],
  ];
  const sections=[['Purpose',purpose],['Question',diagnosis],['Conditions',...conditions],...modules]
    .map(([heading,...lines])=>({kind:'text',heading,text:lines.join('\n')}));
  const first='Draft a transformation programme for Brindle Steel Panels. Help Forming, Coating then Packing protect the finish on folded panels. One consultant, two-week modules.';
  const revise='Revise only the Coating experiment in our transformation programme. Have each shift choose the same tagged panel under the bench lamp, review both calls before deciding whether to continue and check the handover at the next shift meeting.';
  return {title,purpose,diagnosis,modules,sections,first,revise};
}

function glassCase(){
  const title='Alder Glass · Protect the bottle finish';
  const purpose='Deliver bottles that seal reliably without passing damaged rims to the filler.';
  const diagnosis='Are rim chips present at mould exit or introduced during packing?';
  const conditions=['Traceable mould samples','Consistent defect calls','Safe transfer to cases','Confidence to report damage','Learning across shifts'];
  const modules=[
    ['Forming', conditions[0],
      'Make the origin of each suspect bottle traceable.',
      'I could invite a colleague to challenge my mould identification.',
      'Give both downstream teams a shared batch and mould reference.',
      'Trace a sample bottle from the mould record to its inspection ticket.',
      'Let operators choose a batch and volunteer to test a sample tag.',
      'Bring the tag and matching mould record.',
      'Compare the records and decide whether to simplify the tag.',
      'Check a live tag together at the daily start meeting.'],
    ['Inspection', conditions[1],
      'Help inspectors reach a consistent decision about rim damage.',
      'I could ask for an independent opinion before sharing my own call.',
      'Inspect the samples from Forming before the Packing workshop.',
      'Sort reference photographs independently and discuss disagreements.',
      'Let inspectors choose a disputed defect and try a shared visual standard.',
      'Bring the independent calls and the proposed reference photograph.',
      'Compare disagreements and choose whether to keep or adapt the standard.',
      'Review a disputed call at shift handover and escalate repeat issues.'],
    ['Packing',conditions[2],
      'Identify where fresh rim damage appears during transfer.',
      'I could thank the person who flags a suspect case and ask what they saw.',
      'Use the standard from Inspection to classify the paired samples.',
      'Map the transfer route with operators and identify safe observation points.',
      'Let packers choose an observation point and a volunteer to log paired samples.',
      'Bring the paired photographs and the case handling record.',
      'Compare like bottles and decide whether to adapt or stop the trial.',
      'Confirm the check on the next shift and raise recurring damage at the tier meeting.'],
  ];
  const sections=[['Purpose',purpose],['Question',diagnosis],['Conditions',...conditions],...modules]
    .map(([heading,...lines])=>({kind:'text',heading,text:lines.join('\n')}));
  const first='Draft a transformation programme for Alder Glass to prevent chipped bottle rims. One consultant, two-week modules. Start with Forming, then Inspection, then Packing.';
  const revise='The inspection trial failed. Inspectors agreed on photographs but new chips appeared after transfer. The team decided to revise the programme. Keep Forming first and swap Inspection and Packing so we can observe transfer before revisiting the standard. Keep the cadence unchanged. Private reason: Violet Orchid fears blame.';
  return {title,purpose,diagnosis,modules,sections,first,revise};
}

for(const width of (process.env.WIDTH?[+process.env.WIDTH]:[1440,390])) {
  const t=await openApp({width,height:900,mobile:width===390});
  const {page}=t;
  try {
    page.setDefaultTimeout(70000);
    await t.seed();
    const todos=()=>page.evaluate(async()=>(await import('/src/db.ts')).listAllPaceTodos());
    const initialTodos=await todos();
    await page.evaluate(async()=>{
      const {putStudy}=await import('/src/db.ts');
      const {newLunaFolder}=await import('/src/colleague/lunaFolder.ts');
      const {addCustomer}=await import('/src/lib/customers.ts');
      const {setActiveClient}=await import('/src/lib/activeClient.ts');
      await addCustomer('Elm Sample');
      for(const id of ['pilot','other']){
        await putStudy(newLunaFolder({id,name:'Strategy',at:Date.now(),client:'Elm Sample',ownerId:'11111111-1111-1111-1111-111111111111'}));
      }
      setActiveClient('Elm Sample');
    });
    const requests=[],answers=[];
    await page.route('**/functions/v1/assist',async r=>{
      const req=r.request().postDataJSON();
      if(req.task!=='colleague')return r.fulfill({json:{ok:false,why:'fixture'}});
      requests.push(req);
      await r.fulfill({json:answers.shift()??{ok:true,reply:'Please clarify the request.'}});
    });
    const chat=page.locator('.ai-turns:visible').first();
    const saved=id=>page.evaluate(async id=>(await import('/src/db.ts')).getStudy(id),id);
    const button=name=>page.getByRole('button',{name,exact:true});
    const back=button('Back to the conversation');
    const returnToChat=async()=>{
      if(width===390 && await back.isVisible()) await back.click();
    };
    const send=async(words,input,priorCount=0)=>{
      const n=requests.length;
      if(input)answers.push({ok:true,reply:'',assistant:{v:1},calls:[input].flat().map((entry,i)=>({id:'draft'+n+'-'+i,name:'build_report',input:entry}))});
      answers.push({ok:true,reply:'Reviewed draft '+n+'.'});
      await page.locator('.ai-box:visible').first().fill(words);
      await button('Send').click();

      await chat.locator('[data-programme]').nth(priorCount).waitFor({timeout:35000});
      if(width===390)await back.waitFor();
      answers.length=0;
      if(!input){
        assert.equal(requests.length,n);
        const id=await page.evaluate(async reportId=>(await (await import('/src/db.ts')).listAllStudies()).find(s=>s.facts.reports?.some(r=>r.id===reportId))?.id,await chat.locator('[data-programme]').last().getAttribute('data-report'));
        assert.ok(id);
        return {conversationId:id};
      }
      assert.ok(requests[n]);
      return requests[n];
    };
    await t.go('#/ai?folder=pilot');
    if(sequence){
      const challenge='Would you start in Inspection or Forming if rim damage might occur during transfer? Challenge my rollout before we design anything.';
      answers.push({ok:true,reply:'First make the batch traceable. If Inspection goes first, how will you separate mould damage from handling?'});
      await page.locator('.ai-box:visible').first().fill(challenge);
      await button('Send').click();
      await chat.getByText(/First make the batch traceable/).first().waitFor();
      assert.equal((await saved(requests[0].conversationId)).facts.reports?.length??0,0);
    }
    const one=await send(first,{title,sections,form:'report'});
    const original=(await saved(one.conversationId)).facts.reports[0];
    assert.ok(JSON.stringify(one).includes('one consultant'));
    assert.equal(original.programme.weeks,2);
    assert.equal(original.version,1);
    const check=async (report,spans,ends,expected=modules)=>{
      const changed=sequence && report.version===2;
      const card=page.locator('[data-report-doc]:visible [data-programme]').last();
      await card.waitFor();
      assert.deepEqual(await card.locator('[data-span]').allTextContents(),spans);
      assert.deepEqual(await card.locator('.prog-road b').allTextContents(),expected.map(m=>m[0]));
      assert.ok(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      assert.equal(await card.locator('[data-client-download]').count(),0);
      const [dl]=await Promise.all([page.waitForEvent('download'),card.getByRole('button',{name:'Editable roadmap'}).click()]);
      const bytes=await readFile(await dl.path());
      const parts=unzipSync(new Uint8Array(bytes));
      for(const [file,data] of Object.entries(parts)){
        if(file.endsWith('.xml'))assert.doesNotMatch(strFromU8(data),/Violet Orchid|panel B83|panel was B71/);
      }
      const slide=i=>strFromU8(parts['ppt/slides/slide'+i+'.xml']);
      for(const [i,m] of expected.entries()){
        assert.ok(slide(1).includes(spans[i]));
        const xml=slide(i+2);
        assert.ok(xml.includes('Week '+ends[i]+' '));
        assert.ok(xml.includes('Version '+report.version));
        assert.ok(xml.includes('Week '+(i?ends[i-1]+1:1)+'  /  Workshop'));
        for(const text of m)assert.ok(xml.includes(text),text);
        assert.ok(!xml.includes('Violet Orchid'));
        if(changed)assert.ok(!xml.includes(modules[1][4])&&!xml.includes(modules[2][4]));
      }
      if(process.env.PROOF)await dl.saveAs(process.env.PROOF+report.version+'.pptx');
      await card.getByRole('button',{name:'Review proposal'}).click();
      const preview=card.locator('[data-proposal]');
      await preview.waitFor();
      assert.ok((await preview.innerText()).includes(purpose));
      assert.ok(!(await preview.innerText()).includes('Violet Orchid'));
      const [proposal]=await Promise.all([page.waitForEvent('download'),card.locator('[data-client-download]').click()]);
      const html=await readFile(await proposal.path(),'utf8');
      assert.ok(!/Violet Orchid|panel B83|panel was B71|<script|<iframe/i.test(html));
      for(const [i,m] of expected.entries()){
        for(const field of [2,6,7,8,9])assert.ok(html.includes(m[field]));
        assert.ok(html.includes(m[0]+'  /  '+spans[i]));
        assert.ok(html.includes(m[4]));
      }
      for(const span of spans)assert.ok(html.includes(span));
      assert.ok(html.includes('Version '+report.version));
      if(process.env.PROOF)await proposal.saveAs(process.env.PROOF+report.version+'.html');
      if(report.version>=2){
        for(const view of ['Participant workbook','Facilitator guide']){
          await card.locator('select').selectOption({label:view});
          assert.equal(await card.locator('[data-client-download]').count(),0);
          await card.getByRole('button',{name:'Review '+view.toLowerCase()}).click();
          await preview.waitFor();
          const [copy]=await Promise.all([page.waitForEvent('download'),card.locator('[data-client-download]').click()]);
          const body=await readFile(await copy.path(),'utf8');
          assert.ok(body.includes(view+' · '+report.id+' · Version '+report.version));
          assert.ok(!body.includes(diagnosis)&&!/Violet Orchid|panel B83|panel was B71/.test(body));
          for(const [i,m] of expected.entries()){
            assert.ok(body.includes(m[0]+'  /  '+spans[i]));
            if(view==='Facilitator guide')assert.ok(body.includes(m[4]));
            assert.ok(body.includes(spans[i]) && body.includes('Week '+ends[i]+' ·'));
            for(const j of [2,3,5,6,7,8,9])assert.ok(body.includes(m[j]),m[j]);
          }
          assert.ok(body.includes(view==='Participant workbook'?'My choice':'Ask for a volunteer'));
          if(process.env.PROOF)await copy.saveAs(process.env.PROOF+view.split(' ')[0]+'.html');
        }
      }
    };
    await check(original,['Weeks 1–2','Weeks 3–4','Weeks 5–6'],[2,4,6]);
    await returnToChat();
    await startLunaChat(page);
    if(sequence){
      const before=requests.length;
      await page.locator('.ai-box:visible').first().fill('Revise the transformation programme. Swap Packing and Dispatch with three-week modules.');
      await button('Send').click();
      await chat.getByText(/Which departments should change places/).first().waitFor({timeout:20000});
      assert.equal(await chat.locator('[data-programme]').count(),0);
      assert.equal(requests.length,before);
      assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
    }
    if(panel||tier){
      const say=async(words)=>{
        const n=requests.length,reply='Test response '+String.fromCharCode(65+n)+'.';
        answers.push({ok:true,reply});
        await page.locator('.ai-box:visible').first().fill(words);
        await button('Send').click();
        await chat.getByText(reply,{exact:false}).first().waitFor({timeout:20000});
        return requests[n];
      };
      if(tier){
        const observation='Our Inspection trial was inconclusive. We clipped the route card to the front. Only two trays went through before the stop and neither check was timed.';
        const choice='The Inspection team chose to keep the clips for one more Friday and time the checks before deciding on a standard.';
        const pending='At the weekly tier meeting we asked Stores to agree who sends the cleared tray list and when. Both points remain open.';
        const offer='Sam volunteered to meet Lee from Stores about the list.';
        const correction='I got the name wrong. Priya offered to meet Lee, not Sam. Nobody has agreed to send the list.';
        const question='What did the team choose, what still needs a decision from the other department and what should we check at the next handover?';
        const trial=await say(observation);
        for(const note of [choice,pending,offer,'Private. Violet Orchid fears the tier meeting will become a blame session.',
          'Machining reported a late delivery of coolant.'])await say(note);
        await page.reload();
        await chat.getByText('Machining reported a late delivery of coolant.').first().waitFor();
        await startLunaChat(page);
        const review=await say(question);
        const verify=q=>{
          for(const expected of [observation,choice,pending,offer,modules[1][7]])
            assert.ok(q.focus.includes(expected),'Handover is missing '+expected);
          for(const excluded of ['Violet Orchid','coolant','Test response',diagnosis])
            assert.ok(!JSON.stringify(q).includes(excluded),excluded);
          assert.match(q.focus,/read only/i);
          assert.match(q.focus,/volunteer/i);
        };
        verify(review);
        const corrected=await say(correction);
        verify(corrected);
        assert.ok(!corrected.focus.includes(correction));
        await page.reload();
        await chat.getByText(correction).first().waitFor();
        await startLunaChat(page);
        const before=requests.length;
        answers.push({ok:true,reply:'',assistant:{v:1},calls:[
          {id:'extra',name:'build_report',input:{title,sections,form:'report'}},
          {id:'outside',name:'recall',input:{query:'other projects'}},
        ]});
        const later=await say('For our programme, what did Inspection decide, what is still open with Stores and who volunteered at the tier meeting?');
        verify(later);
        assert.equal(requests.length,before+2);
        assert.deepEqual(requests[before+1].pending.results.map(r=>[r.id,r.ok]),[['extra',false],['outside',false]]);
        const data=JSON.parse(later.focus.split('\n').at(-1));
        assert.deepEqual(data.reports.map(q=>q.words),[observation,choice,pending,offer,correction]);
        assert.deepEqual(data.reports.map(q=>q.source),Array(4).fill(trial.conversationId).concat(review.conversationId));
        assert.equal(data.reports.at(-1).correction,true);
        assert.equal(data.version,1);
        assert.equal(data.module.name,'Inspection');
        assert.equal(data.module.workshop,modules[1][5]);
        assert.equal(data.module.span,'Weeks 3–4');
        assert.equal(data.module.review,modules[1][8]);
        assert.deepEqual(data.updates,[]);
        await startLunaChat(page);
        const answer='At the weekly tier review, Inspection and Stores agreed that the Inspection shift lead will send the cleared tray list by noon on Friday. Nobody has checked a delivery yet.';
        const updated=await say(answer);
        await say('Stores and Inspection agreed a canteen rota for Friday.');
        await say('Confidential. Stores and Inspection agreed to discuss the cleared tray list with Violet Orchid.');
        await page.reload();
        await chat.getByText(answer).first().waitFor();
        await startLunaChat(page);
        const after=await say('What came back from Stores at the weekly tier meeting?');
        verify(after);
        const next=JSON.parse(after.focus.split('\n').at(-1));
        assert.deepEqual(next.reports,data.reports);
        assert.deepEqual(next.updates.map(u=>[u.words,u.kind,u.source]),[[answer,'decision',updated.conversationId]]);
        assert.ok(!JSON.stringify(after).includes('canteen'));
        assert.match(after.focus,/not proof of delivery/);
        const observed='At handover, Stores and Inspection checked the cleared tray list. The noon copy was missing.';
        const checkIn=await say(observed);
        await startLunaChat(page);
        const current=await say(question);
        verify(current);
        const returned=JSON.parse(current.focus.split('\n').at(-1));
        assert.deepEqual(returned.updates.map(u=>[u.words,u.kind]),[[answer,'decision'],[observed,'check']]);
        assert.equal(returned.updates[1].source,checkIn.conversationId);
        assert.deepEqual(returned.reports,data.reports);
        const here=await say('In this chat, '+question);
        for(const excluded of [offer,correction,answer,observed])assert.ok(!here.focus.includes(excluded));
        for(const id of [trial.conversationId,review.conversationId,later.conversationId,updated.conversationId,checkIn.conversationId,current.conversationId]){
          const facts=(await saved(id)).facts;
          assert.equal(facts.actions.length,0);
          assert.equal(facts.reports?.length??0,0);
        }
        await startLunaChat(page);
        const twice='The next Friday, Inspection and Stores checked the cleared tray list again. No copy arrived by noon.';
        const secondCheck=await say(twice);
        await startLunaChat(page);
        const discuss=await say('What still needs a decision at handover? We could try a signed receipt for each tray. Challenge that idea against keeping the current arrangement.');
        assert.ok(discuss.focus.includes(twice),'Handover discussion is missing the second failed check');
        const read=req=>JSON.parse(req.focus.split('\n').at(-1));
        assert.deepEqual(read(discuss).updates.map(u=>u.words),[answer,observed,twice]);
        for(const id of [secondCheck.conversationId,discuss.conversationId]){
          const facts=(await saved(id)).facts;
          assert.equal(facts.reports?.length??0,0);
          assert.equal(facts.actions.length,0);
        }
        await startLunaChat(page);
        const change='Revise only the Inspection experiment and the evidence to bring in our programme. Let the team choose how to record receipt of the cleared tray list with Stores. Keep the review unchanged.';
        const practice='Choose a tray with Stores and try a receipt check at handover.';
        const evidence='Bring the tray reference and the time sent and received, including any missing copy.';
        const edit=await send(change,{title,form:'report',sections:[{kind:'text',heading:'Inspection',text:[practice,evidence].join('\n')}]});
        assert.ok(!JSON.stringify(edit).includes('Violet Orchid'));
        const revision=(await saved(edit.conversationId)).facts.reports[0];
        const plan=structuredClone(original.programme);
        Object.assign(plan.modules[1],{practice,evidence});
        plan.from={conversation:one.conversationId,id:original.id,version:1};
        assert.equal(revision.version,2);
        assert.deepEqual(revision.programme,plan);
        const expected=structuredClone(modules);
        expected[1][6]=practice;
        expected[1][7]=evidence;
        await page.reload();
        await chat.locator('[data-programme]').waitFor();
        if(!await page.locator('[data-report-doc]:visible [data-programme]').count())await chat.locator('[data-show-beside]').last().click();
        await check(revision,['Weeks 1–2','Weeks 3–4','Weeks 5–6'],[2,4,6],expected);
        await returnToChat();
        await startLunaChat(page);
        const revisit='What came back from Stores at the weekly tier meeting and what changed at handover after the revision?';
        const renewed=await say(revisit);
        assert.ok(renewed.focus.includes(twice),'The two failed handovers were lost at revision');
        const summary=read(renewed);
        assert.equal(summary.version,2);
        assert.equal(summary.module.practice,practice);
        assert.equal(summary.module.evidence,evidence);
        assert.equal(summary.previous.version,1);
        assert.equal(summary.previous.practice,modules[1][6]);
        assert.deepEqual(summary.previous.reports,data.reports);
        assert.deepEqual(summary.previous.updates.map(u=>u.words),[answer,observed,twice]);
        assert.deepEqual(summary.updates,[]);
        assert.deepEqual(summary.reports,[]);
        assert.match(renewed.focus,/no follow-up/i);
        const receipt='Stores and Inspection checked the cleared tray list on days. A signed copy arrived at noon.';
        await say(receipt);
        await startLunaChat(page);
        const last=await say(revisit);
        assert.deepEqual(read(last).updates.map(u=>u.words),[receipt]);
        assert.deepEqual(read(last).previous,summary.previous);
        assert.ok(!JSON.stringify(last).includes('Violet Orchid'));
        assert.deepEqual((await saved(edit.conversationId)).facts.reports,[revision]);
        assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
        const restricted=await say('In this chat, '+revisit);
        for(const phrase of [twice,receipt,answer,observation])assert.ok(!restricted.focus.includes(phrase));
        await page.evaluate(async id=>{
          const db=await import('/src/db.ts');
          const source=await db.getStudy(id);
          await db.putStudy({...source,facts:{...source.facts,archivedChat:true}});
        },trial.conversationId);
        await startLunaChat(page);
        const missing=await say(question);
        assert.match(missing.focus,/ask for/i);
        for(const words of [observation,pending,correction,offer,answer,observed])assert.ok(!JSON.stringify(missing).includes(words));
        await t.go('#/ai?folder=other');
        const other=await say(question);
        assert.match(other.focus,/ask for the department/i);
        assert.ok(!JSON.stringify(other).includes(purpose)&&!other.focus.includes(offer));
        assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
        assert.deepEqual(await todos(),initialTodos);
        console.log(width,title,'PASS weekly decision, outstanding handover, corrected volunteer, returned decision, missed copies, scoped revision and follow-up and project scope');
        continue;
      }
      const question='In our revised programme, what did the Coating trial actually show across shifts, what did the team decide and what evidence is still missing?';
      const day='Day shift reported that the Coating trial in our programme passed. They thought the booth caused the thin patch.';
      const night='Night shift disputed the Coating trial result. They found a thin patch under the bench lamp.';
      const correction='Correction. The crews compared different panels. The cause is unknown.';
      const choice='The Coating team decided to adapt the trial by comparing the same tagged panel.';
      const trial=await say(day);
      await say(night);
      await say(correction);
      await say(choice);
      await say('Private reason for the Coating trial. Violet Orchid fears blame.');
      await page.reload();
      await chat.getByText(choice,{exact:false}).first().waitFor();
      await startLunaChat(page);
      const res=await say(question);
      assert.notEqual(res.conversationId,trial.conversationId);
      assert.ok(res.focus.includes(day),'Missing day shift report');
      assert.ok(res.focus.includes(night)&&res.focus.includes(correction)&&res.focus.includes(choice));
      assert.ok(res.focus.indexOf(correction)>res.focus.indexOf(night));
      assert.ok(!JSON.stringify(res).includes('Violet Orchid'));
      assert.ok(!res.focus.includes('Test response'));
      assert.match(res.focus,/reported/i);
      const records=(await saved(trial.conversationId)).facts;
      for(const words of [day,night,correction,choice]){
        const turn=records.turns.find(t=>t.text===words);
        assert.ok(turn && res.focus.includes(new Date(turn.at).toISOString().slice(0,10)));
      }
      assert.equal(records.reports?.length??0,0);
      assert.equal((await saved(res.conversationId)).facts.reports?.length??0,0);
      const local=await say('In this chat, what happened in the Coating trial in our programme?');
      assert.ok(!local.focus.includes(night)&&!local.focus.includes(day));
      const replacement=['Let both shifts choose the same tagged panel and use the bench lamp.',
        'Compare both calls and decide whether to continue the trial.',
        'Check the tagged panel handover at the next shift meeting.'];
      const req=await send(revise,{title,form:'report',sections:[{kind:'text',heading:'Coating',text:replacement.join('\n')}]});
      assert.ok(!JSON.stringify(req).includes('Violet Orchid'));
      const updated=(await saved(req.conversationId)).facts.reports[0];
      const expected=structuredClone(modules);
      [expected[1][6],expected[1][8],expected[1][9]]=replacement;
      const plan=structuredClone(original.programme);
      [plan.modules[1].practice,plan.modules[1].review,plan.modules[1].sustain]=replacement;
      plan.from={id:original.id,version:1,conversation:one.conversationId};
      assert.equal(updated.version,2);
      assert.deepEqual(updated.programme,plan);
      await check(updated,['Weeks 1–2','Weeks 3–4','Weeks 5–6'],[2,4,6],expected);
      await page.reload();
      await chat.locator('[data-programme]').waitFor();
      assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
      const facts=(await saved(req.conversationId)).facts;
      assert.deepEqual(facts.reports,[updated]);
      assert.equal(facts.actions.length,0);
      await returnToChat();
      await startLunaChat(page);
      const why='Why did we change this experiment, what happened when we retried it, and is it holding across shifts?';
      const early=await say(why);
      assert.ok(early.focus.includes(correction),'The earlier correction is absent from the retry review');
      const read=req=>JSON.parse(req.focus.split('\n').at(-1));
      assert.equal(read(early).current.reports.length,0);
      assert.match(early.focus,/no follow-up reports/i);
      const retried='Day shift reported that the Coating retry matched on panel B17 under the bench lamp.';
      const amended='Correction. B17 was the rack. The panel was B71.';
      const disputed='Night shift reported a disagreement on the Coating retry for panel B83.';
      const decision='The Coating team decided to continue the experiment for another shift.';
      const privateLine='Private. The Coating trial failed according to Violet Orchid.';
      const unrelated='The Packing trial passed on both shifts.';
      for(const note of [retried,amended,disputed,decision,privateLine,unrelated])await say(note);
      await page.reload();
      await chat.getByText(unrelated).first().waitFor();
      await startLunaChat(page);
      const later=await say('Compare the original and revised Coating trials in our programme. Is the result holding across shifts?');
      const comparison=read(later);
      assert.equal(comparison.department,'Coating');
      assert.equal(comparison.previous.version,1);
      assert.equal(comparison.current.version,2);
      assert.equal(comparison.previous.practice,modules[1][6]);
      assert.equal(comparison.current.practice,replacement[0]);
      assert.deepEqual(comparison.previous.reports.map(q=>q.words),[day,night,correction,choice]);
      assert.deepEqual(comparison.current.reports.map(q=>q.words),[retried,amended,disputed,decision]);
      assert.equal(comparison.current.reports[1].correction,true);
      assert.ok(comparison.current.reports.every(q=>q.source===early.conversationId));
      assert.match(later.focus,/sustained improvement/i);
      for(const excluded of ['Violet Orchid',unrelated,diagnosis,'Test response'])assert.ok(!JSON.stringify(later).includes(excluded));
      const here=await say('In this chat, compare the Coating trials in our programme before and after the change.');
      assert.ok(!here.focus.includes(day)&&!here.focus.includes(retried));
      assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
      assert.deepEqual((await saved(req.conversationId)).facts.reports,[updated]);
      for(const id of [early.conversationId,later.conversationId]){
        const record=(await saved(id)).facts;
        assert.equal(record.reports?.length??0,0);
        assert.equal(record.actions.length,0);
      }
      await startLunaChat(page);
      const cadence=await send('Revise the transformation programme to use three-week modules. Keep the department order and workshops unchanged.');
      const third=(await saved(cadence.conversationId)).facts.reports[0];
      assert.equal(third.version,3);
      assert.equal(third.programme.weeks,3);
      assert.deepEqual(third.programme.from,{conversation:req.conversationId,id:updated.id,version:2});
      assert.deepEqual(third.programme.modules,updated.programme.modules);
      await check(third,['Weeks 1–3','Weeks 4–6','Weeks 7–9'],[3,6,9],expected);
      await page.reload();
      await chat.locator('[data-programme]').waitFor();
      await returnToChat();
      await startLunaChat(page);
      const another='Nights reported a missing tag during the Coating retry on panel B90.';
      await say(another);
      await startLunaChat(page);
      const retry=await say('Compare the original Coating trial in our programme with the retry. Why did we change the experiment, and is it holding across shifts?');
      assert.ok(retry.focus.includes(correction),'Lost original correction after only cadence changed');
      const after=read(retry);
      assert.deepEqual(after.schedule,{version:3,weeks:3});
      assert.deepEqual(after.previous,comparison.previous);
      assert.equal(after.current.version,2);
      assert.deepEqual(after.current.reports.map(q=>q.words),[retried,amended,disputed,decision,another]);
      assert.ok(!JSON.stringify(retry).includes('Violet Orchid'));
      assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
      assert.deepEqual((await saved(req.conversationId)).facts.reports,[updated]);
      assert.deepEqual((await saved(cadence.conversationId)).facts.reports,[third]);
      assert.equal((await saved(retry.conversationId)).facts.actions.length,0);
      // Archive only the synthetic source chat. Its trial quotes are in a separate chat.
      await page.evaluate(async id=>{
        const db=await import('/src/db.ts');
        const parent=await db.getStudy(id);
        await db.putStudy({...parent,facts:{...parent.facts,archivedChat:true}});
      },one.conversationId);
      await startLunaChat(page);
      const closed=await say(why);
      assert.match(closed.focus,/cannot compare/i);
      for(const excluded of [day,night,retried,another,correction,original.id,modules[1][6]])assert.ok(!JSON.stringify(closed).includes(excluded));
      assert.deepEqual((await saved(req.conversationId)).facts.reports,[updated]);
      await t.go('#/ai?folder=other');
      const other=await say(why);
      assert.match(other.focus,/No matching proposal/);
      assert.ok(!other.focus.includes(purpose)&&!other.focus.includes(day));
      assert.deepEqual(await todos(),initialTodos);
      console.log(width,title,'PASS cross-shift trial, correction, team choice, amended activity, later timing change and reviewed copies');
      continue;
    }

    const two=await send(revise);
    assert.notEqual(two.conversationId,one.conversationId);
    const updated=(await saved(two.conversationId)).facts.reports[0];
    assert.equal(updated.programme.weeks,sequence?2:3);
    assert.equal(updated.version,2);
    assert.deepEqual(updated.programme.from,{id:original.id,version:1,conversation:one.conversationId});
    if(sequence){
      const expected=[modules[0],modules[2].slice(),modules[1].slice()];
      expected[1][4]='From Forming · Bring the tag and matching mould record.';
      expected[2][4]='From Packing · Bring the paired photographs and the case handling record.';
      assert.deepEqual(updated.programme.modules.map(m=>m.name),['Forming','Packing','Inspection']);
      const facts=(await saved(two.conversationId)).facts;
      assert.ok(facts.turns.some(t=>t.id===updated.programme.sequenceTurn && t.text===revise));
      assert.ok(!JSON.stringify(updated).includes('Violet Orchid'));
      assert.equal(facts.actions.length,0);
      await check(updated,['Weeks 1–2','Weeks 3–4','Weeks 5–6'],[2,4,6],expected);
    }else{
      assert.deepEqual(updated.programme.modules,original.programme.modules);
      await check(updated,['Weeks 1–3','Weeks 4–6','Weeks 7–9'],[3,6,9]);
    }
    await page.reload();
    await chat.locator('[data-programme]').waitFor();
    assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
    assert.deepEqual((await saved(two.conversationId)).facts.reports,[updated]);
    assert.deepEqual(await todos(),initialTodos);
    const review='For our revised transformation programme, what was the Packing team going to try, which weeks, and what evidence should we discuss before deciding to keep, adapt or stop?';
    const askReview=async (question,folder,expected)=>{
      const n=requests.length;
      const reply='Review response '+n+'.';
      if(expected)answers.push({ok:true,reply:'',assistant:{v:1},calls:[
        {id:'unrequested',name:'build_report',input:{title,sections,form:'report'}},
        {id:'unrelated',name:'recall',input:{query:'other chats'}},
      ]});
      answers.push({ok:true,reply});
      await page.locator('.ai-box:visible').first().fill(question);
      await button('Send').click();
      await chat.getByText(reply,{exact:false}).first().waitFor({timeout:20000});
      const {focus,conversationId}=requests[n];
      const facts=(await saved(conversationId)).facts;
      assert.equal(facts.folderId,folder);
      assert.equal(facts.reports?.length??0,0);
      assert.equal(facts.actions.length,0);
      assert.ok(!focus.includes('Violet Orchid')&&!focus.includes(diagnosis));
      if(expected){
        const proposed=JSON.parse(focus.split("\n").at(-1));
        assert.equal(proposed.title,title);
        assert.equal(proposed.version,2);
        assert.deepEqual(proposed.modules.map(m=>[m.name,m.workshopWeek,m.reviewWeek]),
          [['Forming',1,2],['Packing',3,4],['Inspection',5,6]]);
        assert.equal(proposed.modules[1].practice,modules[2][6]);
        assert.equal(proposed.modules[1].evidence,modules[2][7]);
        assert.equal(proposed.modules[1].review,modules[2][8]);
        assert.match(focus,/Nothing here establishes a team decision/);
        assert.equal(requests.length,n+2);
        assert.deepEqual(requests[n+1].pending.results.map(r=>[r.id,r.ok]),[['unrequested',false],['unrelated',false]]);
      }else{
        assert.match(focus,/No matching proposal/);
        assert.ok(!focus.includes(purpose));
      }
      assert.deepEqual(await todos(),initialTodos);
    };
    if(sequence){
      await returnToChat();
      await startLunaChat(page);
      await askReview(review,'pilot',true);
      await askReview('In this chat, which weeks does our programme propose for Packing?','pilot',false);
      assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
      assert.deepEqual((await saved(two.conversationId)).facts.reports,[updated]);
    }
    await t.go('#/ai?folder=other');
    if(sequence)await askReview(review,'other',false);
    const n=requests.length;
    await page.locator('.ai-box:visible').first().fill(revise);
    await button('Send').click();
    await chat.getByText(/open the programme/i).first().waitFor({timeout:15000});
    assert.equal(requests.length,n);
    assert.equal(await chat.locator('[data-programme]').count(),0);
    assert.ok(!(await chat.innerText()).includes(purpose));
    assert.equal((await saved(two.conversationId)).facts.folderId,'pilot');
    assert.deepEqual((await saved(two.conversationId)).facts.reports,[updated]);
    assert.deepEqual(await todos(),initialTodos);
    console.log(width,title,'PASS fresh project chat → roadmap → revision → editable slides, reviewed printable proposal, preserved editions and project boundary');
  }catch(e){console.log(page.url(),(await page.locator('body').innerText()).slice(-900));throw e}finally{await t.browser.close()}
}
