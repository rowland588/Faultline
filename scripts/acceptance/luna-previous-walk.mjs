// Real chat entry point and IndexedDB, simulated model. Inspect the request before any answer is trusted.
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';

for (const [width,customer,reading,correction,topic] of [
  [390,'Moor Bakery','The wrapper stopped for 18 minutes.','Correction, 12 minutes not 18.','downtime'],
  [1440,'Kite Finishing','The anodising queue reached 47 racks.','Actually, 37 racks, not 47.','waiting'],
]) {
  const t=await openApp({width,height:width===390?844:900,mobile:width===390});
  const {page}=t;
  try {
    await t.seed();
    const requests=[];
    await page.route('**/functions/v1/assist',route=>{
      requests.push(route.request().postDataJSON());
      return route.fulfill({json:{ok:true,reply:'Synthetic reply '+requests.length+'.'}});
    });
    const originals=await page.evaluate(async ({customer,reading,correction})=>{
      const db=await import('/src/db.ts');
      const {newConversation}=await import('/src/colleague/conversation.ts');
      const {newLunaFolder}=await import('/src/colleague/lunaFolder.ts');
      const {addLineToFactory}=await import('/src/lib/lines.ts');
      const {setActiveClient}=await import('/src/lib/activeClient.ts');
      for(const clientName of [customer,'Other site']) {
        const w=await addLineToFactory('Line 2');
        await db.updateWorkspace({...w,clientName});
      }
      setActiveClient(customer);
      const yesterday=new Date(); yesterday.setDate(yesterday.getDate()-1);yesterday.setHours(23,59,50,0);
      const at=+yesterday;
      await db.putStudy(newLunaFolder({id:'other-folder',name:'Private project',at,client:'Other site'}));
      for(const [id,client,words,folderId] of [
        ['prior',customer,[reading,correction,'NEW-SHIFT-MARKER. End of inspection.']],
        ['foreign','Other site',['OTHER-MARKER']],
        ['personal','',['PERSONAL-MARKER']],
        ['conflicted',customer,['CONFLICT-MARKER'],'other-folder'],
        ['archived',customer,['ARCHIVE-MARKER']],
        ['other-owner',customer,['OWNER-MARKER']],
        ['here',customer,[]],
      ]) {
        const s=newConversation({id,name:id,at,client,folderId,startedWalk:id!=='here'});
        s.facts.turns=words.map((text,i)=>({id:id+i,at:at+i*15000+1000*(id==='prior'?0:1),kind:i===0?'said':'typed',text}));
        if(id==='archived')s.facts.archivedChat=true;
        if(id==='other-owner')s.ownerId='22222222-2222-2222-2222-222222222222';
        await db.putStudy(s);
      }
      return (await db.getStudy('prior')).facts;
    },{customer,reading,correction});
    await t.go('#/ai?c=here');
    const ask=async words=>{
      const n=requests.length;
      const box=page.locator('.ai-box:visible').first();
      await box.fill(words);
      await page.getByRole('button',{name:'Send',exact:true}).click();
      await page.getByText('Synthetic reply '+(n+1)+'.',{exact:false}).last().waitFor({timeout:20000});
      assert.equal(requests.length,n+1);
      assert.doesNotMatch(JSON.stringify(requests[n]),/OTHER-MARKER|PERSONAL-MARKER|CONFLICT-MARKER|ARCHIVE-MARKER|OWNER-MARKER/);
      assert.equal(new URL(page.url()).hash,'#/ai?c=here');
      return requests[n].focus;
    };
    const focus=await ask('What did we say about '+topic+' on our last walk?');
    assert.ok(focus.includes(reading) && focus.includes(correction),'Prior observation and its correction must reach the same request');
    assert.ok(focus.indexOf(reading)<focus.indexOf(correction));
    assert.match(focus,/"correctedReading":"[^"]*(?:12 minutes|37 racks)/,'The code must project the corrected reading while retaining audit words');
    const overnight=await ask('What did we say about '+topic+' on yesterday’s walk?');
    assert.ok(overnight.includes(reading));
    assert.match(overnight,/"correctedReading":"[^"]*(?:12 minutes|37 racks)/,'Midnight must not undo a confirmed correction');
    assert.match(overnight,/"correctedAt":/);
    assert.doesNotMatch(overnight,/NEW-SHIFT-MARKER/);
    const gap=await ask('What did we say about humidity on yesterday’s walk?');
    assert.match(gap,/no matching/i);
    assert.ok(!gap.includes(reading));
    await ask('What would you check before changing the process?');
    const saved=await page.evaluate(async()=>{
      const db=await import('/src/db.ts');
      return [(await db.getStudy('prior')).facts,(await db.getStudy('here')).facts];
    });
    assert.deepEqual(saved[0],originals);
    assert.equal(saved[1].turns.length,8);
    assert.equal(saved[1].actions.length,0);
    assert.deepEqual(t.errors,[]);
    console.log('PASS',width,'prior walk, correction, missing reading, customer isolation, original records intact');
  } finally {await t.browser.close()}
}
