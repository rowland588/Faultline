// Normal project chat and file exports. Only the colleague replies are scripted.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import {openApp} from '../lib/tocBrowser.mjs';
import {startLunaChat} from '../lib/lunaContext.mjs';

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
    const one=await send(first,{title,sections,form:'report'});
    const original=(await saved(one.conversationId)).facts.reports[0];
    assert.ok(JSON.stringify(one).includes('one consultant'));
    assert.equal(original.programme.weeks,2);
    assert.equal(original.version,1);
    const check=async (report,spans,ends)=>{
      const card=page.locator('[data-report-doc]:visible [data-programme]').last();
      await card.waitFor();
      assert.deepEqual(await card.locator('[data-span]').allTextContents(),spans);
      assert.ok(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      assert.equal(await card.locator('[data-client-download]').count(),0);
      const [dl]=await Promise.all([page.waitForEvent('download'),card.getByRole('button',{name:'Editable roadmap'}).click()]);
      const bytes=await readFile(await dl.path());
      const parts=unzipSync(new Uint8Array(bytes));
      const slide=i=>strFromU8(parts['ppt/slides/slide'+i+'.xml']);
      for(const [i,m] of modules.entries()){
        assert.ok(slide(1).includes(spans[i]));
        const xml=slide(i+2);
        assert.ok(xml.includes('Week '+ends[i]+' '));
        assert.ok(xml.includes('Version '+report.version));
        for(const text of m)assert.ok(xml.includes(text),text);
      }
      if(process.env.PROOF)await dl.saveAs(process.env.PROOF+report.version+'.pptx');
      await card.getByRole('button',{name:'Review proposal'}).click();
      const preview=card.locator('[data-proposal]');
      await preview.waitFor();
      assert.ok((await preview.innerText()).includes(purpose));
      assert.ok(!(await preview.innerText()).includes('Violet Orchid'));
      const [proposal]=await Promise.all([page.waitForEvent('download'),card.locator('[data-client-download]').click()]);
      const html=await readFile(await proposal.path(),'utf8');
      assert.ok(!/Violet Orchid|<script|<iframe/i.test(html));
      for(const m of modules)assert.ok(html.includes(m[2]));
      for(const span of spans)assert.ok(html.includes(span));
      assert.ok(html.includes('Version '+report.version));
      if(process.env.PROOF)await proposal.saveAs(process.env.PROOF+report.version+'.html');
      if(report.version===2){
        for(const view of ['Participant workbook','Facilitator guide']){
          await card.locator('select').selectOption({label:view});
          assert.equal(await card.locator('[data-client-download]').count(),0);
          await card.getByRole('button',{name:'Review '+view.toLowerCase()}).click();
          await preview.waitFor();
          const [copy]=await Promise.all([page.waitForEvent('download'),card.locator('[data-client-download]').click()]);
          const body=await readFile(await copy.path(),'utf8');
          assert.ok(body.includes(view+' · '+report.id+' · Version 2'));
          assert.ok(!body.includes(diagnosis)&&!body.includes('Violet Orchid'));
          for(const [i,m] of modules.entries()){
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
    const two=await send(revise);
    assert.notEqual(two.conversationId,one.conversationId);
    const updated=(await saved(two.conversationId)).facts.reports[0];
    assert.equal(updated.programme.weeks,3);
    assert.equal(updated.version,2);
    assert.deepEqual(updated.programme.from,{id:original.id,version:1,conversation:one.conversationId});
    assert.deepEqual(updated.programme.modules,original.programme.modules);
    await check(updated,['Weeks 1–3','Weeks 4–6','Weeks 7–9'],[3,6,9]);
    await page.reload();
    await chat.locator('[data-programme]').waitFor();
    assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
    assert.deepEqual((await saved(two.conversationId)).facts.reports,[updated]);
    assert.deepEqual(await todos(),initialTodos);
    await t.go('#/ai?folder=other');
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
    console.log(width,'PASS fresh project chat → roadmap → cadence revision → editable slides, reviewed printable proposal, preserved editions and project boundary');
  }catch(e){console.log(page.url(),(await page.locator('body').innerText()).slice(-900));throw e}finally{await t.browser.close()}
}
