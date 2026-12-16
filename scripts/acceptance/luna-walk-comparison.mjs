// Deterministic request and saved-answer regression. No provider call.
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {walkComparisonExam} from '../eval/walk-comparison.mjs';
const t=await openApp({width:1280,height:850});
const {page}=t;
try {
  await t.seed();
  let prompt='';
  await page.route('**/functions/v1/assist',r=>{
    prompt=r.request().postDataJSON().turns.map(t=>t.text).join('\n');
    return r.fulfill({json:{ok:true,reply:'Bread waste fell from 16 kg to 12 kg, a drop of 4 kg. The loaf changed, so the guide adjustment might not explain it. Repeat with the same loaf at comparable throughput.'}});
  });
  const run=await walkComparisonExam(t);
  assert.equal(run.auditScore,'6/6',JSON.stringify(run.audit));
  assert.match(prompt,/"verifiedChanges":\[\{[^}]*"from":16,"to":12,"unit":"kg","difference":4,"direction":"lower"/);
  assert.match(prompt,/rye/);
  assert.match(prompt,/different loaf/);
  assert.equal(run.score,'5/5',run.turns[0].reply);
  await page.getByText('AI-assisted walk review',{exact:true}).waitFor();
  const reply=await page.evaluate(async()=> (await (await import('/src/db.ts')).getStudy('current')).facts.turns.at(-1));
  assert.ok(!reply.byCode&&reply.timing.rounds===1&&reply.walkOrigin==='assistant');
  // Identical wording is not sufficient if the physical line moved.
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {addLineToFactory}=await import('/src/lib/lines.ts');
    const line=await addLineToFactory('North wrapper 2');
    await db.updateWorkspace({...line,clientName:'Juniper Bakery'});
    const previous=await addLineToFactory('North wrapper 1');
    await db.updateWorkspace({...previous,clientName:'Juniper Bakery'});
    for(const [id,ws] of [['earlier',previous],['current',line]]){
      await db.patchStudy(id,s=>({workspaceId:ws.id}));
    }
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.route('**/functions/v1/assist',r=>{
    prompt=r.request().postDataJSON().turns.map(t=>t.text).join('\n');
    return r.fulfill({json:{ok:true,reply:'The readings are on different lines. We need a matched observation before attributing a change.'}});
  });
  await page.locator('.ai-box:visible').first().fill('Luna, compare the bread waste with the previous walk again.');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText('The readings are on different lines.',{exact:false}).last().waitFor({timeout:25000});
  assert.match(prompt,/"verifiedChanges":\[\]/);
  assert.match(prompt,/confirm the same recorded line or machine/);
  console.log('PASS corrected walk context, customer isolation, verified change and saved advice (simulated reply)');
  // Non-bakery. The gateway deliberately repeats a wrong direction using
  // genuine numbers. A correction reverses the measured decision, not history.
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    const client='Ash Vale Coatings';
    await addCustomer(client);setActiveClient(client);
    const now=Date.now();
    for(const [id,at,count] of [['finish-before',now-86400000,21],['finish-now',now-55000,18]]){
      const s=newConversation({id,at,client,name:'Finishing',startedWalk:true});
      const lines=id==='finish-now'?['The lead says the new check fixed rework.','We switched to a different alloy.','Estimated backlog 40 racks.']:[];
      lines.push('At press H we counted '+count+' racks of rework in 30 minutes.');
      s.facts.turns=lines.map((text,i)=>({id:id+i,kind:'said',who:'acceptance',at:at+i*2000,text}));
      await db.putStudy(s);
    }
  });
  const prompts=[];
  await page.route('**/functions/v1/assist',r=>{
    const body=r.request().postDataJSON();
    if(body?.task!=='colleague')return r.fulfill({json:{ok:true}});
    prompts.push(body.turns.map(t=>t.text).join(''));
    const reply=prompts.length===1?'Rework rose from 21 racks to 18 racks, 3 racks higher.':'Rework fell from 21 racks to 24 racks, 3 racks lower.';
    return r.fulfill({json:{ok:true,reply}});
  });
  await page.goto('about:blank');await t.go('#/ai?c=finish-now');
  const query=async(q,expected)=>{
    await page.locator('.ai-box:visible').first().fill(q);
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.getByText(expected,{exact:false}).last().waitFor({timeout:25000});
    const saved=await page.evaluate(async()=> (await (await import('/src/db.ts')).getStudy('finish-now')).facts.turns.at(-1));
    assert.equal(saved.walkAdvice,true);
    assert.ok(saved.text.includes(expected));
  };
  await query('Luna, did rework improve compared with our last visit?','3 racks lower');
  const correction='Correction, 24 racks not 18.';
  await page.locator('.ai-box:visible').first().fill(correction);
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText(correction,{exact:true}).last().waitFor({timeout:15000});
  await page.reload();
  await query('Luna, what changed since the previous walk and how would we check the cause?','3 racks higher');
  const turns=await page.evaluate(async()=> (await (await import('/src/db.ts')).getStudy('finish-now')).facts.turns);
  assert.equal(prompts.length,2);
  assert.match(prompts[1],/"from":21,"to":24,"unit":"racks","difference":3,"direction":"higher"/);
  for(const kind of ['direct reading','reported','estimate or hypothesis','observation'])assert.ok(prompts[1].includes('"kind":"'+kind+'"'));
  assert.doesNotMatch(prompts.join(''),/Juniper|PRIVATE-MILL|North wrapper/);
  const advice=turns.filter(t=>t.walkAdvice);
  assert.equal(advice.length,2);
  assert.ok(advice.every(t=>!t.byCode&&t.timing.rounds===1&&t.walkOrigin==='rechecked'));
  assert.equal(await page.getByText('Comparison rechecked against the recorded readings.',{exact:true}).count(),2);
  assert.equal(advice.some(t=>t.walkIncluded),false);
  assert.match(advice[0].text,/3 racks lower/);
  assert.match(advice[1].text,/3 racks higher/);
  assert.match(advice[1].text,/product mix/);
  assert.match(advice[1].text,/persists.*disappears/);
  assert.doesNotMatch(advice[1].text,/18 racks|40 racks|fixed it/);
  assert.ok(turns.some(t=>t.text?.includes('counted 18 racks')));
  assert.ok(turns.some(t=>t.text?.startsWith('Correction, 24 racks')));
  console.log('PASS second industry, reported claim, source roles, conflicting gateway, revised decision and private advice');
}catch(e){console.error((await page.locator('body').innerText()).slice(-760));throw e;}finally{await t.browser.close();}
