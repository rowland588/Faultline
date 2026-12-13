import assert from 'node:assert/strict';

// A real local save, a simulated loss of only the acknowledgement, then a reload.
export async function workRecovery(t) {
  const {page} = t;
  const cid = 'lost-acknowledgement';
  await page.evaluate(async id => {
    const {putStudy} = await import('/src/db.ts');
    const {newConversation} = await import('/src/colleague/conversation.ts');
    await putStudy(newConversation({id, at:Date.now(), name:'Packing handover'}));
  }, cid);
  const calls = [];
  const queue = [
    {ok:true,assistant:{v:1,rounds:['brief']},calls:[{id:'brief',name:'build_report',input:{
      title:'Night brief',sections:[{heading:'At work',kind:'text',text:'Priority for tonight is the change to labels. Shift lead to check the first approved pack with the operator before handover.'}],
    }}]},
    {ok:true,reply:'The draft is ready.'},
  ];
  await page.route('**/functions/v1/assist', route => {
    calls.push(route.request().postDataJSON());
    return queue.length ? route.fulfill({json:queue.shift()}) : route.abort();
  });
  await t.go('#/ai?c=' + cid);
  const box=page.locator('.ai-box:visible');
  await box.fill('Write a shift briefing for tonight.');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  const read = () => page.evaluate(async id => {
    const {getStudy} = await import('/src/db.ts');
    const {outputsOfConversation} = await import('/src/capabilities/data.ts');
    const chat = await getStudy(id);
    return {turns:chat.facts.turns, reports:outputsOfConversation(chat).reports};
  },cid);
  await page.locator('[data-report]').first().waitFor({state:'attached'});
  const stored = await read();
  assert.equal(stored.reports.length,1);
  const request = stored.turns.find(t => t.kind==='typed');
  const reply = stored.turns.find(t => t.inReplyTo === request.id);
  assert.equal(request.workBrief.operation,request.id);
  assert.equal(request.workBrief.output,'document');
  assert.equal(reply.kind,'reply');
  assert.ok(stored.reports[0].savedOperations.includes(request.id+':0'));
  const originalCalls = calls.length;
  assert.ok(originalCalls > 0);
  async function interrupt(changed, retry='button') {
    await page.evaluate(async ({cid,rid,changed}) => {
      const {patchStudy} = await import('/src/db.ts');
      await patchStudy(cid, chat => ({facts:{...chat.facts,
        ...(changed ? {workbooks:[{id:'new',name:'Replacement.xlsx',status:'ready',at:23,bytes:111}]} : {}),
        turns:chat.facts.turns.map(t => t.id===rid ? {...t,text:'',used:[],answering:'failed',why:'Test interruption'} : t),
      }}));
    },{cid,rid:reply.id,changed});
    await page.reload();
    if (retry==='button') await page.getByRole('button',{name:'Ask again',exact:true}).click();
    else {
      await page.getByRole('button',{name:'Ask again',exact:true}).waitFor();
      await box.fill(retry);
      await page.getByRole('button',{name:'Send',exact:true}).click();
    }
  }
  await interrupt(false);
  await page.getByText(/I found the saved document/).first().waitFor();
  const recovered=await read();
  assert.deepEqual(recovered.reports,stored.reports);
  const receipt = recovered.turns.find(t => t.id===reply.id);
  assert.equal(receipt.inReplyTo,request.id);
  assert.equal(receipt.used[0].refs[0].id,stored.reports[0].id+'@'+stored.reports[0].version);
  assert.equal(calls.length,originalCalls);
  console.log('PASS interrupted acknowledgement reopens the saved edition without a second draft or gateway call');
  await interrupt(false,'Luna, try that again please.');
  await page.getByText(/I found the saved document/).first().waitFor();
  assert.deepEqual((await read()).reports,stored.reports);
  assert.equal(calls.length,originalCalls);
  console.log('PASS conversational retry resolves the original instruction');
  await interrupt(true);
  await page.getByText(/Which files should I use now/).first().waitFor();
  assert.deepEqual((await read()).reports,stored.reports);
  assert.equal(calls.length,originalCalls);
  console.log('PASS changed workbook on retry asks one question before calling any model or writing');
  queue.push({ok:true,reply:'Check the two dates on the handover.'});
  await interrupt(true,'How can I check the dates on our handover?');
  await page.getByText(/Check the two dates on the handover/).first().waitFor();
  assert.equal((await read()).turns.filter(t => t.answering).length,0);
  assert.deepEqual((await read()).reports,stored.reports);
  assert.equal(calls.length,originalCalls+1);
  console.log('PASS an unrelated new request clears the old retry without repeating a write');
  // Stop must give control back even if the connection stays open forever.
  let release, arrived;
  const held = new Promise(resolve => {release=resolve;});
  const started = new Promise(resolve => {arrived=resolve;});
  const slow = async route => {
    arrived();
    await held;
    await route.fulfill({json:{ok:true,assistant:{v:1,rounds:['late']},calls:[
      {id:'late',name:'build_report',input:{title:'Late write',sections:[{heading:'Result',kind:'text',text:'Discard this.'}]}}
    ]}}).catch(()=>{});
  };
  await page.route('**/functions/v1/assist', slow);
  await box.fill('Write a briefing about the late label change.');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  let timeout;
  try {
    await Promise.race([started,new Promise((_,reject) => {timeout=setTimeout(()=>reject(Error('Expected a pending request')),15000);})]);
    await page.locator('[data-ai-stop]').click();
    await page.getByRole('button',{name:'Send',exact:true}).waitFor({timeout:3000});
    await page.getByText(/Stopped, as you asked/).first().waitFor({timeout:3000});
  } finally {
    clearTimeout(timeout);
    release();
    await page.unroute('**/functions/v1/assist',slow);
  }
  await page.reload();
  await box.waitFor();
  assert.deepEqual((await read()).reports,stored.reports);
  assert.equal((await read()).turns.filter(t => t.answering).length,0);
  console.log('PASS Stop returned Send before the connection answered, with no late write after reload');
}
