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
  // Text in the composer can already match before Send has committed the turn.
  const savedCorrection=page.locator('.ai-turn.is-person[data-kind="typed"]').filter({hasText:correction});
  await savedCorrection.waitFor({timeout:15000});
  const correctionId=await savedCorrection.getAttribute('data-turn');
  const stored=async()=>page.evaluate(async id=>{
    const db=await import('/src/db.ts');
    return (await db.getStudy('finish-now')).facts.turns.filter(t=>t.id===id&&!t.struck).map(t=>t.text);
  },correctionId);
  assert.deepEqual(await stored(),[correction]);
  await page.reload();
  await savedCorrection.waitFor({timeout:15000});
  assert.deepEqual(await stored(),[correction]);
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
  // What was current is now the baseline. An answered question between
  // the measurement and correction must still be present for resolution.
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const client='Ash Vale Coatings';
    const at=Date.now()+1000;
    const s=newConversation({id:'finish-later',at,client,name:'Finishing',startedWalk:true});
    s.facts.turns=[{id:'later-count',kind:'said',who:'acceptance',at,text:'At press H we counted 20 racks of rework in 30 minutes.'}];
    await db.putStudy(s);
  });
  await page.goto('about:blank');await t.go('#/ai?c=finish-later');
  await page.locator('.ai-box:visible').first().fill('Luna, how has rework changed since the previous walk?');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText(/24 racks before and 20 racks this time, 4 racks lower/).waitFor({timeout:25000});
  assert.match(prompts.at(-1),/"from":24,"to":20,"unit":"racks","difference":4,"direction":"lower"/);
  const later=await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    return [(await db.getStudy('finish-now')).facts.turns,(await db.getStudy('finish-later')).facts.turns.at(-1)];
  });
  assert.deepEqual(later[0],turns);
  assert.match(later[1].text,/4 racks lower/);
  console.log('PASS revised count becomes the next visit baseline with original exchange intact');
  // A falling loss can hide another loss increasing. A list of individually
  // valid numbers cannot establish which measure each figure belongs to.
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    const client='Orchard Test Kitchen';
    await addCustomer(client);setActiveClient(client);
    const now=Date.now();
    for(const [id,at,offcuts,trim] of [['mix-before',now-86400000,32,9],['mix-now',now-45000,25,14]]){
      const s=newConversation({id,at,client,name:'Mixing',startedWalk:true});
      const lines=['At mixer East we weighed '+offcuts+' kg of bread waste over one hour.',
        'At mixer East we weighed '+trim+' kg of dough waste over one hour.'];
      if(id==='mix-now')lines.push('We changed recipe.','The foreman says the adjustment fixed all waste.');
      s.facts.turns=lines.map((text,i)=>({id:id+i,kind:'said',who:'acceptance',at:at+1000*i,text}));
      await db.putStudy(s);
    }
  });
  const mixed=[];
  await page.route('**/functions/v1/assist',r=>{
    const body=r.request().postDataJSON();
    if(body?.task!=='colleague')return r.fulfill({json:{ok:true}});
    mixed.push(body.turns.map(t=>t.text).join(''));
    return r.fulfill({json:{ok:true,reply:'Dough waste fell from 32 kg to 25 kg, 7 kg lower. Bread waste rose from 9 kg to 14 kg, 5 kg higher.'}});
  });
  await page.goto('about:blank');await t.go('#/ai?c=mix-now');
  const compare=async (question,id="mix-now")=>{
    const read=()=>page.evaluate(async key=> (await (await import('/src/db.ts')).getStudy(key)).facts.turns,id);
    const prior=(await read()).length;
    await page.locator('.ai-box:visible').first().fill(question);
    await page.getByRole('button',{name:'Send',exact:true}).click();
    for(const end=Date.now()+25000;Date.now()<end;){
      const turns=await read();
      const answer=turns.at(-1);
      if(turns.length>prior&&answer.walkAdvice&&!answer.answering){
        await page.getByText(answer.text,{exact:false}).last().waitFor({timeout:5000});
        return answer;
      }
      await page.waitForTimeout(200);
    }
    throw Error('No saved comparison');
  };
  const result=await compare('Luna, how did bread waste and dough waste change since the last walk?');
  assert.match(mixed[0],/"from":32,"to":25.*"from":9,"to":14/);
  assert.match(result.text,/bread waste[^.]*32 kg[^.]*25 kg[^.]*7 kg lower/i);
  assert.match(result.text,/dough waste[^.]*9 kg[^.]*14 kg[^.]*5 kg higher/i);
  assert.match(result.text,/product mix/);
  assert.equal(result.walkOrigin,'rechecked');
  assert.ok(!result.walkIncluded);
  await page.reload();
  const single=await compare('Luna, compare just dough waste with the previous visit.');
  assert.match(single.text,/dough waste[^.]*5 kg higher/i);
  assert.doesNotMatch(single.text,/bread waste|32 kg|25 kg/i);
  assert.doesNotMatch(mixed.join(''),/PRIVATE-MILL|Ash Vale|Juniper/);
  console.log('PASS two waste streams stay distinct in the saved decision and a focused follow-up');
  // A fall in the reject count can hide a worse rejection rate. The same
  // instruction must give a different decision after the denominator is fixed.
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    const client='Fictional Alloy Works';
    await addCustomer(client);setActiveClient(client);
    const now=Date.now();
    for(const [id,at,rejected,inspected] of [['forge-prev',now-86400000,20,1000],['forge-now',now-30000,12,400]]){
      const s=newConversation({id,at,client,name:'Raven blanks',startedWalk:true});
      const lines=['At press Raven we counted '+rejected+' pieces rejected in 30 minutes.',
        'At press Raven we counted '+inspected+' pieces inspected in 30 minutes.'];
      if(id==='forge-now')lines.unshift('The supervisor says the new setting fixed our rejects.');
      s.facts.turns=lines.map((text,i)=>({id:id+i,kind:'said',who:'acceptance',at:at+1000*i,text}));
      await db.putStudy(s);
    }
  });
  await page.goto('about:blank');await t.go('#/ai?c=forge-now');
  const requests=mixed.length;
  const q='Luna, how did our reject rate change since the last walk?';
  const firstRate=await compare(q,'forge-now');
  console.log('First rate',firstRate.text);
  assert.match(firstRate.text,/20 of 1000.*2%.*12 of 400.*3%.*1 percentage point higher/);
  assert.match(firstRate.text,/reported|team’s account/i);
  assert.match(firstRate.text,/inspection|classification/i);
  assert.doesNotMatch(firstRate.text,/fixed it|roll out|bread waste/i);
  const revisedVolume='Correction, 1200 pieces, not 400.';
  await page.locator('.ai-box:visible').first().fill(revisedVolume);
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.locator('.ai-turn.is-person[data-kind="typed"]').filter({hasText:revisedVolume}).waitFor({timeout:15000});
  await page.reload();
  const fixedRate=await compare('Luna, what about now?','forge-now');
  assert.match(fixedRate.text,/12 of 1200.*1%.*1 percentage point lower/);
  assert.equal(mixed.length,requests);
  assert.ok(firstRate.byCode&&fixedRate.byCode);
  assert.equal(fixedRate.timing?.rounds??0,0);
  const storedRates=await page.evaluate(async()=>(await (await import('/src/db.ts')).getStudy('forge-now')).facts.turns);
  assert.ok(storedRates.some(t=>t.text===firstRate.text&&t.walkAdvice&&!t.walkIncluded));
  assert.ok(storedRates.some(t=>t.text?.includes('400 pieces inspected')));
  assert.equal(storedRates.filter(t=>t.text===revisedVolume).length,1);
  assert.doesNotMatch(fixedRate.text,/400|Orchard|Juniper/);
  console.log('PASS reject counts fell but the rate rose, then reversed on corrected inspection volume without model calls');
}catch(e){console.error((await page.locator('body').innerText()).slice(-760));throw e;}finally{await t.browser.close();}
