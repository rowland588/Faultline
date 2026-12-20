// Choose an older board on a shared branch, optionally after reloading. All records and replies are synthetic.
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const resumeChoice=process.argv.includes('--resume');
const request='Revise the saved whiteboard on branch 1.1 of the Shift basics Lever Tree. Change Mixing to Blending and Waste (kg) to Waste (g).';
const title='Shift performance whiteboard';
const prior={heading:'Shift results',body:'Write the readings at handover.',question:'Which gap needs a response?',
  board:{lines:['Mixing','Packing'],kpis:['Output (units)','Waste (kg)']}};
const revised={...prior,board:{lines:['Blending','Packing'],kpis:['Output (units)','Waste (g)']}};
const answer='What would you like to change at handover?';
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
const origin={title:'Shift basics / 1.1',node:'board',subject:tree.plan.steps[0].what,revision:3,at:'2026-12-18T08:00:00.000Z',links:0};
const older={id:randomUUID(),title,origin,pages:[{...prior,answer:'PRIVATE trainer key'}]};
const newer={id:randomUUID(),title:'Oven performance whiteboard',origin:{...origin,revision:4,at:'2026-12-19T08:00:00.000Z'},
  pages:[{heading:'Oven checks',body:'Record the temperature at handover.',question:'Which oven needs attention?',answer:'',
    board:{lines:['Oven East','Oven West'],kpis:['Temperature (C)','Bake time (min)']}}]};
// The requested edition is deliberately second in the stored list.
tree.plan.materials=[newer,older];
const rows=[unrelated,tree,other],original=structuredClone(rows);
const width=Number(process.env.WIDTH)||390;
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
page.setDefaultNavigationTimeout(150000);
try{
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await t.seed();
  const drafts=await privateDrafts(page);
  await (t.audit??page).evaluate(async({chat,ownerId,answer})=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const at=Date.now()-30000;
    const study=newConversation({id:chat,at,ownerId,name:'Shift handover',client:'Sample Bakery'});
    study.facts.turns=[
      {id:crypto.randomUUID(),at,kind:'typed',text:'We are reviewing our shift handover.'},
      {id:crypto.randomUUID(),at:at+1,kind:'reply',text:answer},
    ];
    await db.putStudy(study);
    const other=newConversation({id:crypto.randomUUID(),at,ownerId,name:'Separate shift',client:'Sample Produce'});
    other.facts.turns=[{id:crypto.randomUUID(),at,kind:'typed',text:'Produce only readings on the grading belt.'}];
    await db.putStudy(other);
  },{chat,ownerId:tree.owner_id,answer});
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
    sent.push(r.request().postDataJSON());
    const reply={reply:'I changed the line name and waste unit.',material:{title,pages:[revised]}};
    return r.fulfill({json:{ok:true,reply:JSON.stringify(reply)}});
  });

  await t.go('#/ai?c='+chat);
  const transcript=page.locator('.ai-turns:visible').first();
  await transcript.getByText(answer,{exact:false}).waitFor({timeout:140000});
  assert.equal(await page.locator('dialog.mw:visible').count(),0);
  const input=page.locator('.ai-box:visible').first();
  await input.fill(request);
  await page.getByRole('button',{name:'Send',exact:true}).click();

  const rail=page.locator('dialog.mw .wa-panel'),log=rail.getByRole('log');
  const box=rail.getByLabel('Ask about this workspace');
  const save=rail.getByRole('button',{name:'Save it',exact:true});
  const board=rail.getByRole('region',{name:'Whiteboard'});
  const choices=rail.getByLabel('Choose a whiteboard',{exact:true});
  const option=item=>choices.getByRole('button',{name:item.title+' · Revision '+item.origin.revision,exact:true});
  const waitingForBoard=async()=>{
    await rail.getByText('Private · Sample Bakery',{exact:true}).waitFor();
    await log.getByText('You · '+request,{exact:true}).waitFor();
    await option(older).waitFor();
    await option(newer).waitFor();
    assert.equal(await choices.getByRole('button',{name:/ · Revision [0-9]+$/}).count(),2);
    assert.equal(await box.inputValue(),'');
    assert.equal(await board.count(),0);
    assert.equal(await save.count(),0);
    assert.equal(sent.length,0,'A pending choice must not send the brief or board contents');
    assert.deepEqual(writes,[]);
    assert.deepEqual(rows,original);
  };
  const exitToChat=async()=>{
    await rail.getByRole('button',{name:'Close workspace assistant'}).click();
    await page.getByRole('button',{name:'Exit workspace',exact:true}).click();
    await page.locator('dialog.mw[open]').waitFor({state:'hidden'});
    await transcript.getByText(answer,{exact:false}).waitFor();
    assert.equal(await input.inputValue(),'');
    assert.equal(await page.evaluate(()=>localStorage.getItem('faultline.client')),'Sample Bakery');
  };
  await waitingForBoard();
  if(resumeChoice){
    await rail.locator('[data-draft-sync="synced"]').waitFor();
    const point=drafts.find(d=>d.channel==='work'&&d.customer===tree.customer&&d.owner_id===tree.owner_id);
    assert.ok(point?.payload.boardChoice,'The pending board choice must sync before reloading');
    assert.deepEqual(point.payload.boardChoice.versions,{[tree.id]:tree.revision});
    assert.equal(point.payload.history[point.payload.boardChoice.turn],'You · '+request);
    assert.doesNotMatch(JSON.stringify(point.payload),/Produce only|PRIVATE NOTE|PRIVATE trainer key|Oven East|"opening"|"proposal"/);
    await exitToChat();
    await page.reload();
    await transcript.getByText(answer,{exact:false}).waitFor({timeout:140000});
    await workspaceDoor(page,'Sample Bakery');
    const resume=page.locator('dialog.mw').getByRole('button',{name:/Continue with Luna · /});
    await resume.waitFor();
    assert.equal(await rail.count(),0);
    assert.equal(sent.length,0);
    await resume.click();
    await waitingForBoard();
  }

  await option(older).click();
  await board.waitFor();
  assert.equal(await choices.count(),0);
  assert.equal(await log.getByText('You · '+request,{exact:true}).count(),1);
  await rail.locator('.wa-identity h3').filter({hasText:tree.title}).waitFor();
  if(width>=1050)assert.equal(await page.locator('dialog.mw .mw-plan-page .mw-tree-heading h3').first().textContent(),tree.title);
  assert.deepEqual(sent.map(call=>call.workspace),['objective']);
  const context=JSON.parse(sent[0].turns[0].text.split('\n').at(-1));
  assert.equal(context.objective,tree.title);
  assert.equal(context.focus,'1.1');
  assert.equal(context.nodes.find(n=>n.at==='1.1').text,origin.subject);
  assert.equal(context.question,request);
  assert.deepEqual(context.prior,[prior],'The editor needs the saved board, without the private answer');
  assert.doesNotMatch(JSON.stringify(sent),/PRIVATE NOTE|PRIVATE trainer key|Unrelated design|Produce only|Sample Produce|Oven East|Bake time \(min\)/i);

  const grid=board.getByRole('table',{name:'Measures by line'});
  await grid.getByRole('columnheader',{name:'Waste (g)',exact:true}).waitFor();
  assert.deepEqual(await grid.getByRole('columnheader').allTextContents(),['Line',...revised.board.kpis]);
  assert.deepEqual(await grid.getByRole('rowheader').allTextContents(),revised.board.lines);
  assert.deepEqual(await grid.getByRole('cell').allTextContents(),['','','','']);
  const follow=board.getByRole('table',{name:'Follow-up'});
  assert.deepEqual(await follow.getByRole('columnheader').allTextContents(),['Issue','Action','Owner','Check time']);
  assert.deepEqual(await follow.getByRole('cell').allTextContents(),['','','','']);
  assert.ok(await t.wide()<=0);
  assert.deepEqual(writes,[]);
  assert.deepEqual(rows,original);

  const composer=await box.elementHandle();
  await save.click();
  await log.getByText(/materials are also in Documents/).waitFor();
  await rail.getByRole('button',{name:'Talk',exact:true,disabled:false}).first().waitFor();
  await page.waitForFunction(el=>el.isConnected&&!el.disabled,composer,{timeout:10000});
  assert.deepEqual(writes,[['PATCH',tree.id]]);
  assert.equal(sent.length,1);
  assert.deepEqual([unrelated,other],[original[0],original[2]]);
  assert.equal(tree.revision,5);
  assert.deepEqual(tree.plan.actions,[]);
  assert.deepEqual(tree.plan.steps,original[1].plan.steps);
  assert.deepEqual(tree.plan.conditions,original[1].plan.conditions);
  assert.equal(tree.plan.materials.length,3);
  const [saved,...earlier]=tree.plan.materials;
  assert.deepEqual(earlier,original[1].plan.materials);
  assert.ok(saved.id&&earlier.every(item=>item.id!==saved.id));
  assert.equal(saved.title,title);
  assert.deepEqual(saved.pages,[{...revised,answer:''}]);
  const {at,...issued}=saved.origin;
  assert.ok(Number.isFinite(Date.parse(at)));
  assert.deepEqual(issued,{title:origin.title,node:origin.node,subject:origin.subject,revision:5,links:0});

  if(!resumeChoice)await exitToChat();
  assert.equal(sent.length,1);
  assert.deepEqual(writes,[['PATCH',tree.id]]);
  assert.deepEqual(t.errors,[]);
  console.log('PASS chose revision 3 on Shift basics 1.1, kept both saved boards and approved revision 5 once',width,resumeChoice?'after reload':'in chat');
}finally{await t.browser.close();}
