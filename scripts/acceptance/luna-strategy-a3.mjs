// Normal project chat and file exports. Only the colleague replies are scripted.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import {openApp} from '../lib/tocBrowser.mjs';
import {startLunaChat} from '../lib/lunaContext.mjs';

const sections = [
  ['Purpose','Return every shift decision to the team that raised it.'],
  ['Dispatch owns the handover','Dispatch tests a handover with the late shift.'],
  ['Both teams have a coach','Run both pilots together.'],
  ['Engineering hears exceptions','Bring a delayed repair to the daily review.'],
  ['Leaders close the loop','Name the person who will report back.'],
  ['Teams verify the change','Trace a decision on the next shift.'],
].map(([heading,text])=>({kind:'text',heading,text}));
const change = {kind:'text',heading:'One coach supports Dispatch',text:'Pilot Dispatch first. Invite Engineering to observe.'};
const follow = {kind:'text',heading:'Leaders report back on Friday',text:'Review the pilot with Dispatch on Friday.'};
const first = 'Draft a one-page landscape A3 strategy for our shift handover with a purpose, five conditions for success and proposed departmental steps.';
const revise = 'Revise the handover strategy A3. Only one coach is available. Change two conditions together. In condition 2 pilot Dispatch first. For condition 4 report back on Friday.';
const title='Shift handover';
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

      await chat.locator('[data-report]').nth(priorCount).waitFor();
      if(width===390)await back.waitFor();
      answers.length=0;
      assert.ok(requests[n]);
      return requests[n];
    };
    const check=async revised=>{
      const pane=page.locator('[data-work-made]:visible [data-report]');
      const card=width===390 && await back.isVisible() ? pane.last() : chat.locator('[data-report]').last();
      const preview=card.locator('[data-purpose-sheet]');
      await preview.waitFor();
      const sheet=card.locator('.mw-sheet');
      assert.ok(await sheet.evaluate(el=>el.clientWidth>0 && el.scrollWidth<=el.clientWidth+1),'The sheet needs horizontal scrolling');
      if(width===390){
        const list=card.locator('.strategy-reading:visible');
        assert.equal(await list.locator('li').count(),5);
        assert.ok((await list.innerText()).includes(revised?change.text:sections[2].text));
      }
      const contains=words=>{
        const text=words.replace(/\s+/g,' ');
        for(const s of sections.map((s,i)=>!revised?s:i===2?change:i===4?follow:s)) {
          if(s.heading!=='Purpose')assert.ok(text.includes(s.heading),s.heading+' missing from '+text.slice(0,430));
          assert.ok(text.includes(s.text),s.text+' missing from '+text.slice(0,430));
        }
        assert.ok(!text.includes(revised?sections[2].text:change.text));
        assert.ok(!text.includes(revised?sections[4].text:follow.text));
        assert.ok(text.includes('TANGIBLE ACTIONS'));
      };
      contains(await preview.locator('text').allTextContents().then(a=>a.join(' ')));
      for(const ext of ['pdf','pptx']){
        const [dl]=await Promise.all([page.waitForEvent('download'),card.locator('[data-report-'+ext+']').click()]);
        const path=await dl.path();
        if(process.env.LUNA_A3_DIR)await dl.saveAs(process.env.LUNA_A3_DIR+'/'+width+'-'+dl.suggestedFilename());
        if(ext==='pdf'){
          const meta=execFileSync('pdfinfo',[path],{encoding:'utf8'});
          assert.match(meta,/Pages:\s+1\b/);
          assert.match(meta,/Page size:\s+1190.* x 841/);
          contains(execFileSync('pdftotext',['-raw',path,'-'],{encoding:'utf8'}));
        }else{
          const zip=unzipSync(await readFile(path));
          const slide=strFromU8(zip['ppt/slides/slide1.xml']);
          assert.ok(!zip['ppt/slides/slide2.xml'] && !slide.includes('<p:pic>'));
          contains([...slide.matchAll(/<a:t>([^<]+)<\/a:t>/g)].map(m=>m[1]).join(' '));
        }
        console.log(width,dl.suggestedFilename());
      }
    };
    await t.go('#/ai?folder=pilot');
    const one=await send(first,{title,sections,form:'report'});
    const original=(await saved(one.conversationId)).facts.reports[0];
    assert.ok(JSON.stringify(one).includes('six text sections'), 'No A3 authoring guidance');
    assert.ok(await chat.locator('[data-purpose-sheet]').count(),'No one-page strategy preview in project chat');
    await check(false);
    await returnToChat();
    await startLunaChat(page);
    const edits=[{reportId:original.id,op:'replace',sectionId:original.sections[2].id,section:change},
      {reportId:original.id,op:'replace',sectionId:original.sections[4].id,section:follow}];
    const two=await send(revise,edits);
    assert.notEqual(two.conversationId,one.conversationId);
    assert.ok(JSON.stringify(two).includes(original.sections[2].id));
    await returnToChat();
    await page.reload();
    await check(true);
    assert.ok((await chat.innerText()).includes('Saved version 2'));
    const after=(await saved(two.conversationId)).facts;
    assert.equal(after.folderId,'pilot');
    assert.equal(after.reports.length,1);
    const copy=after.reports[0];
    assert.notEqual(copy.id,original.id);
    assert.equal(copy.version,original.version+1);
    assert.deepEqual(copy.strategy.from,{conversation:one.conversationId,id:original.id,version:original.version});
    assert.equal(after.actions.length,0);
    assert.equal(await chat.locator('[data-report-present]').count(),0);
    assert.deepEqual(copy.sections,original.sections.map((s,i)=>i===2?{...s,...change}:i===4?{...s,...follow}:s));
    assert.deepEqual((await saved(one.conversationId)).facts.reports,[original]);
    assert.ok(!(await chat.innerText()).includes('Email this to the site manager'));
    const review={kind:'text',heading:'Teams verify the change',text:'Trace two decisions on Friday.'};
    const third=await send('Change just the review step on this proposal. Trace two decisions on Friday.',
      {reportId:copy.id,op:'replace',sectionId:copy.sections[5].id,section:review},1);
    assert.equal(third.conversationId,two.conversationId);
    const versions=(await saved(two.conversationId)).facts.reports;
    assert.equal(versions.length,2);
    assert.deepEqual(versions.find(r=>r.id===copy.id),copy);
    const latest=versions.find(r=>r.id!==copy.id);
    assert.equal(latest.version,3);
    assert.deepEqual(latest.strategy.from,{conversation:two.conversationId,id:copy.id,version:2});
    assert.deepEqual(latest.sections,copy.sections.map((s,i)=>i===5?{...s,...review}:s));
    await returnToChat();
    await t.go('#/ai?folder=pilot');
    await page.reload();
    const staleClaim='Both corrections saved.';
    const incomplete={reportId:latest.id,op:'replace',sectionId:latest.sections[2].id,section:sections[2]};
    const invalid={...incomplete,sectionId:'missing',section:sections[4]};
    // The provider claims success even though one edit is missing or unusable.
    for(const [index,inputs] of [[incomplete],[incomplete,invalid]].entries()){
      const start=requests.length;
      answers.push({ok:true,reply:staleClaim,assistant:{v:1},calls:inputs.map((input,i)=>({id:'partial'+i,name:'build_report',input}))});
      await page.locator('.ai-box:visible').first().fill('Revise the strategy A3. Restore conditions 2 and 4 to the original wording.');
      await button('Send').click();
      await chat.getByText(/couldn’t verify the revisions/).nth(index).waitFor();
      assert.equal(requests.length,start+1);
      const failed=(await saved(requests[start].conversationId)).facts;
      assert.equal(failed.folderId,'pilot');
      assert.equal(failed.reports?.length??0,0);
      assert.ok(!JSON.stringify(failed.turns).includes(staleClaim));
      assert.deepEqual((await saved(two.conversationId)).facts.reports,versions);
    }
    await t.go('#/ai?c='+one.conversationId);
    await check(false);
    await t.go('#/ai?folder=other');
    await page.reload();
    const n=requests.length;
    await page.locator('.ai-box:visible').first().fill(revise);
    await button('Send').click();
    await chat.getByText(/Open the strategy proposal/).first().waitFor();
    assert.equal(requests.length,n);
    assert.equal((await saved(one.conversationId)).facts.folderId,'pilot');
    assert.equal(await chat.locator('[data-purpose-sheet]').count(),0);
    assert.ok(!(await chat.innerText()).includes(change.text));
    assert.deepEqual(await todos(),initialTodos);
    console.log('PASS A3 proposal, scoped revision and original',width,original.id,copy.id);
  }catch(e){
    console.log((await page.locator('body').innerText()).slice(-650));
    throw e;
  }finally{await t.browser.close();}
}
