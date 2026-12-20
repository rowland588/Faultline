// Continue an ordinary customer chat in the private editor. Storage and replies are synthetic.
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const labels='Our lines are Mixing and Packing. We use Output (units) and Waste (kg).';
const answer='Would you like to use those at shift handover?';
const resumeChoice=process.argv.includes('--resume');
const request=resumeChoice?'Could you turn that into the board for branch 1.1?':'Can you turn that into a whiteboard for branch 1.1 of the Shift basics Lever Tree?';
const revision='Add Downtime (min) to that board. Keep both lines and the existing measures.';
const lines=['Mixing','Packing'],kpis=['Output (units)','Waste (kg)'],updated=[...kpis,'Downtime (min)'];
const title='Shift performance whiteboard';
const material=measures=>({reply:'A blank row for each line.',material:{title,pages:[
  {heading:'Shift results',body:'Write the readings at handover.',question:'Which gap needs a response?',board:{lines,kpis:measures}},
]}});
const sent=[],writes=[],chat=randomUUID();
const tree={id:randomUUID(),owner_id:'11111111-1111-1111-1111-111111111111',customer:'sample bakery',revision:4,title:'Shift basics',
  plan:{kind:'tree',status:'Active',history:[],next:'',review:'',dashboard:'',actions:[],note:'PRIVATE NOTE',
    outcome:'Each shift knows which gap to address',
    conditions:[{id:'visible',text:'Every line sees its shift result'},{id:'response',text:'The next shift knows the decision'}],
    steps:[{id:'board',condition:'visible',what:'Display the line results at handover'},{id:'handover',condition:'response',what:'Check the next shift'}]}};
// The first tree in this workspace is unrelated. Another customer has the same title and branch number.
const unrelated={...structuredClone(tree),id:randomUUID(),title:'Unrelated design'};
const other={...structuredClone(tree),id:randomUUID(),customer:'sample produce'};
other.plan.steps[0].what='Produce only instruction';
const rows=[unrelated,tree,other],original=structuredClone(rows);
const width=Number(process.env.WIDTH)||390;
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
page.setDefaultNavigationTimeout(150000);
try{
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await t.seed();
  const drafts=await privateDrafts(page);
  await (t.audit??page).evaluate(async({chat,ownerId})=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const at=Date.now()-30000;
    const study=newConversation({id:chat,at,ownerId,name:'Shift handover',client:'Sample Bakery'});
    study.facts.turns=[
      {id:crypto.randomUUID(),at,kind:'typed',text:'We are reviewing our shift handover.'},
      {id:crypto.randomUUID(),at:at+1,kind:'reply',text:'What does each line record?'},
    ];
    await db.putStudy(study);
    const other=newConversation({id:crypto.randomUUID(),at,ownerId,name:'Separate shift',client:'Sample Produce'});
    other.facts.turns=[{id:crypto.randomUUID(),at,kind:'typed',text:'Produce only readings on the grading belt.'}];
    await db.putStudy(other);
  },{chat,ownerId:tree.owner_id});
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    const same=(row,key)=>query.get(key)==='eq.'+row[key];
    const scoped=rows.filter(row=>same(row,'owner_id')&&same(row,'customer'));
    if(req.method()==='GET'){
      if(query.get('select')==='*'){
        return r.fulfill({json:scoped});
      }
      return r.fulfill({json:scoped.map(({id,owner_id,customer,revision})=>({id,owner_id,customer,revision,removed:null,collection_type:null}))});
    }
    const row=scoped.find(s=>same(s,'id')&&same(s,'revision'));
    writes.push([req.method(),row?.id]);
    if(req.method()!=='PATCH'||!row)return r.abort();
    Object.assign(row,req.postDataJSON());
    return r.fulfill({json:row});
  });
  await page.route('**/functions/v1/assist',r=>{
    const call=r.request().postDataJSON();
    sent.push(call);
    if(!call.workspace){
      const body=[{delta:answer},{ok:true,reply:answer}].map(event=>'data: '+JSON.stringify(event)+'\n\n').join('');
      return r.fulfill({contentType:'text/event-stream',body});
    }
    const reply=material(sent.length===2?kpis:updated);
    return r.fulfill({json:{ok:true,reply:JSON.stringify(reply)}});
  });

  await t.go('#/ai?c='+chat);
  const transcript=page.locator('.ai-turns:visible').first();
  await transcript.getByText('What does each line record?',{exact:false}).waitFor({timeout:140000});
  const input=page.locator('.ai-box:visible').first();
  const send=async words=>{
    await input.fill(words);
    await page.getByRole('button',{name:'Send',exact:true}).click();
  };
  await send(labels);
  await transcript.getByText(answer,{exact:false}).last().waitFor();
  assert.equal(sent.length,1);
  assert.ok(!sent[0].workspace);
  assert.ok(sent[0].turns.some(turn=>turn.text?.includes(labels)));
  assert.equal(await page.locator('dialog.mw:visible').count(),0);
  await send(request);

  const rail=page.locator('dialog.mw .wa-panel'),log=rail.getByRole('log');
  const box=rail.getByLabel('Ask about this workspace');
  const save=rail.getByRole('button',{name:'Save it',exact:true});
  const board=rail.getByRole('region',{name:'Whiteboard'});
  const checkTurn=async(words,count)=>{
    await log.getByText('You · '+words,{exact:true}).waitFor();
    assert.equal(sent.length,count);
    const call=sent.at(-1);
    await rail.locator('.wa-identity h3').filter({hasText:tree.title}).waitFor();
    if(width>=1050)assert.equal(await page.locator('dialog.mw .mw-plan-page .mw-tree-heading h3').first().textContent(),tree.title);
    assert.equal(call.workspace,'objective');
    const context=JSON.parse(call.turns[0].text.split('\n').at(-1));
    assert.equal(context.objective,tree.title);
    assert.equal(context.focus,'1.1');
    assert.equal(context.nodes.find(n=>n.at==='1.1').text,tree.plan.steps[0].what);
    assert.equal(context.question,words);
    assert.doesNotMatch(JSON.stringify(call),/PRIVATE NOTE|Unrelated design|Produce only|Sample Produce/i);
    assert.deepEqual(writes,[]);
    assert.deepEqual(rows,original);
    return context;
  };
  const inspect=async measures=>{
    const grid=board.getByRole('table',{name:'Measures by line'});
    await grid.getByRole('columnheader',{name:measures.at(-1),exact:true}).waitFor();
    assert.deepEqual(await grid.getByRole('columnheader').allTextContents(),['Line',...measures]);
    assert.deepEqual(await grid.getByRole('rowheader').allTextContents(),lines);
    assert.deepEqual(await grid.getByRole('cell').allTextContents(),Array(lines.length*measures.length).fill(''));
    const follow=board.getByRole('table',{name:'Follow-up'});
    assert.deepEqual(await follow.getByRole('columnheader').allTextContents(),['Issue','Action','Owner','Check time']);
    assert.ok(await t.wide()<=0);
  };

  await rail.getByText('Private · Sample Bakery',{exact:true}).waitFor();
  if(resumeChoice){
    const pick=rail.getByRole('button',{name:tree.title,exact:true});
    const question=log.getByText(/Which Lever Tree should the whiteboard belong to/);
    const waitingForTree=async()=>{
      await question.waitFor();
      await pick.waitFor();
      await rail.getByRole('button',{name:unrelated.title,exact:true}).waitFor();
      assert.equal(await log.getByText('You · '+request,{exact:true}).count(),1);
      assert.equal(await log.getByText('You · '+labels,{exact:true}).count(),1);
      assert.equal(await question.count(),1);
      assert.equal(await box.inputValue(),'');
      assert.equal(await board.count(),0);
      assert.equal(await save.count(),0);
      assert.equal(sent.length,1,'Neither the question nor its restoration should invoke assist');
      assert.deepEqual(writes,[]);
      assert.deepEqual(rows,original);
    };
    await waitingForTree();
    await rail.locator('[data-draft-sync="synced"]').waitFor();
    const point=drafts.find(d=>d.channel==='work'&&d.customer===tree.customer&&d.owner_id===tree.owner_id);
    assert.ok(point?.payload.boardChoice,'The synced return point must retain the unresolved question');
    assert.deepEqual(point.payload.boardChoice.versions,{[tree.id]:tree.revision,[unrelated.id]:unrelated.revision});
    assert.equal(point.payload.history[point.payload.boardChoice.turn],'You · '+request);
    assert.doesNotMatch(JSON.stringify(point.payload),/Produce only|PRIVATE NOTE|"opening"|"proposal"/);
    await rail.getByRole('button',{name:'Close workspace assistant'}).click();
    await page.getByRole('button',{name:'Exit workspace',exact:true}).click();
    await page.locator('dialog.mw[open]').waitFor({state:'hidden'});
    await transcript.getByText(answer,{exact:false}).last().waitFor();
    assert.equal(await input.inputValue(),'');
    assert.equal(await page.evaluate(()=>localStorage.getItem('faultline.client')),'Sample Bakery');

    // Reload to remove any in-memory callbacks, then use the visible workspace return point.
    await page.reload();
    await transcript.getByText(answer,{exact:false}).last().waitFor({timeout:140000});
    await workspaceDoor(page,'Sample Bakery');
    const resume=page.locator('dialog.mw').getByRole('button',{name:/Continue with Luna · Workspace chat/});
    await resume.waitFor();
    assert.equal(await rail.count(),0);
    assert.equal(sent.length,1);
    await resume.click();
    await waitingForTree();
    await rail.getByRole('button',{name:'Talk',exact:true,disabled:false}).first().waitFor();
    assert.equal(sent.length,1);
    await pick.click();
    await board.waitFor();
  }
  const first=await checkTurn(request,2);
  assert.deepEqual(first.discussion,['You · '+labels],'Carry the original line names and KPIs from this chat');
  await inspect(kpis);
  await box.fill(revision);
  await box.press('Enter');
  const change=await checkTurn(revision,3);
  assert.deepEqual(change.prior[0].board,{lines,kpis});
  await inspect(updated);

  const composer=await box.elementHandle();
  await save.click();
  await log.getByText(/materials are also in Documents/).waitFor();
  await rail.getByRole('button',{name:'Talk',exact:true,disabled:false}).first().waitFor();
  await page.waitForFunction(el=>el.isConnected&&!el.disabled,composer,{timeout:10000});
  assert.deepEqual(writes,[['PATCH',tree.id]]);
  assert.deepEqual(sent.map(call=>call.workspace),[undefined,'objective','objective']);
  assert.doesNotMatch(JSON.stringify(sent),/Produce only/);
  assert.equal(await log.getByText('You · '+request,{exact:true}).count(),1);
  assert.deepEqual([unrelated,other],[original[0],original[2]]);
  assert.equal(tree.revision,5);
  assert.deepEqual(tree.plan.actions,[]);
  assert.deepEqual(tree.plan.steps,original[1].plan.steps);
  assert.equal(tree.plan.materials.length,1);
  const [saved]=tree.plan.materials;
  assert.equal(saved.title,title);
  assert.equal(saved.origin.node,'board');
  assert.equal(saved.origin.subject,tree.plan.steps[0].what);
  assert.equal(saved.pages.length,1);
  assert.deepEqual(saved.pages[0].board,{lines,kpis:updated});
  if(resumeChoice)assert.equal(await log.getByText('You · '+tree.title,{exact:true}).count(),1);
  else{
    await rail.getByRole('button',{name:'Close workspace assistant'}).click();
    await page.getByRole('button',{name:'Exit workspace',exact:true}).click();
    await transcript.getByText(answer,{exact:false}).last().waitFor();
    assert.equal(await input.inputValue(),'');
    assert.equal(await page.evaluate(()=>localStorage.getItem('faultline.client')),'Sample Bakery');
  }
  assert.equal(sent.length,3);
  assert.deepEqual(t.errors,[]);
  console.log('PASS ordinary chat to private Sample Bakery whiteboard on Shift basics / 1.1, revision and one approved save',width);
}finally{await t.browser.close();}
