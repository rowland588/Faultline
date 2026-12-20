// No browser storage is shared. Simulate only the records, private draft relay and assistant replies.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const full=process.argv.includes('--full')||new URL(import.meta.url).searchParams.has('full');
const client=full?'Sample Machining':'Sample Bakery';
const initial=full?'Revise the saved whiteboard on branch 1.1 of the Shift basics Lever Tree. Change Turning to CNC turning and Scrap (kg) to Scrap (g).':
  'Revise the saved whiteboard on branch 1.1 of the Shift basics Lever Tree. Change Mixing to Blending and Waste (kg) to Waste (g).';
const review=full?'That board feels too busy. How would you simplify it without losing any measures?':
  'What do you think of that board? Is it good enough for the morning meeting? What would you change?';
const advice=full?'Keep all six measures for CNC turning and Milling. Move Downtime (min) ahead of Output (parts) and Scrap (g) so the handover starts with lost time. Keep the other measures in their current order.':
  'Blending and Packing show output and waste, but the team cannot see time lost. Add Downtime (min) for both lines so the morning team can decide which stop to investigate first.';
const apply='Make those changes';
const title=full?'Machining shift board':'Shift performance whiteboard';
const prior=full?{heading:'Machining results',body:'Enter the readings for each machine at handover.',question:'Which loss needs attention first?',
  board:{lines:['Turning','Milling'],kpis:['Output (parts)','Scrap (kg)','Downtime (min)','Rework (parts)','Changeover (min)','Cycle time (s)']}}:
  {heading:'Shift results',body:'Write the readings at handover.',question:'Which gap needs a response?',
  board:{lines:['Mixing','Packing'],kpis:['Output (units)','Waste (kg)']}};
const revised=full?{...prior,board:{lines:['CNC turning','Milling'],
  kpis:['Output (parts)','Scrap (g)','Downtime (min)','Rework (parts)','Changeover (min)','Cycle time (s)']}}:
  {...prior,board:{lines:['Blending','Packing'],kpis:['Output (units)','Waste (g)']}};
// Specify the expected order independently from the one-based indices returned by the model.
const edited={...revised,board:{...revised.board,kpis:full?
  ['Downtime (min)','Output (parts)','Scrap (g)','Rework (parts)','Changeover (min)','Cycle time (s)']:
  [...revised.board.kpis,'Downtime (min)']}};
const answer='What would you like to change at handover?';
const cloud=[],chat=randomUUID(),day=86400000,started=Date.now()-30000;
const turns=[
  {id:randomUUID(),at:started,kind:'typed',text:'We are reviewing our shift handover.'},
  {id:randomUUID(),at:started+1,kind:'reply',text:answer},
];
const tree={id:randomUUID(),owner_id:'11111111-1111-1111-1111-111111111111',customer:client.toLowerCase(),revision:4,title:'Shift basics',
  plan:{kind:'tree',status:'Active',history:[],next:'',review:'',dashboard:'',actions:[],note:'PRIVATE NOTE',
    outcome:'Each shift knows which gap to address',
    conditions:[{id:'visible',text:'Every line sees its shift result'},{id:'response',text:'The next shift knows the decision'}],
    steps:[{id:'board',condition:'visible',what:full?'Review machining losses at handover':'Display the line results at handover'},{id:'handover',condition:'response',what:'Check the next shift'}]}};
// The first tree in this workspace is unrelated. Another customer has the same title and branch number.
const unrelated={...structuredClone(tree),id:randomUUID(),title:'Unrelated design'};
const other={...structuredClone(tree),id:randomUUID(),customer:'sample produce'};
other.plan.steps[0].what='Produce only instruction';
const origin={title:'Shift basics / 1.1',node:'board',subject:tree.plan.steps[0].what,revision:4,at:new Date(started-day).toISOString(),links:0};
tree.plan.materials=[{id:randomUUID(),title,origin,pages:[{...prior,answer:'PRIVATE trainer key'}]}];
const rows=[unrelated,tree,other];
for(const device of ['phone','other chat','laptop']){
  const phone=device==='phone',control=device==='other chat',width=phone?390:1440;
  const request=phone?initial:review,expected=phone?prior:revised;
  const expectedCalls=phone||full?1:2;
  const proposed=phone?{...revised,answer:'PRIVATE revision five answer'}:{...edited,answer:''};
  const original=structuredClone(rows),sent=[],writes=[];
  const revision=phone?5:6;
  // For the control change only the conversation ID. Keep the same customer,
  // wording, timestamps and turn IDs, but isolate any draft the control writes.
  const id=control?randomUUID():chat;
  const t=await openApp({width,height:phone?844:900,mobile:phone});
  const {page}=t;
  page.setDefaultNavigationTimeout(150000);
  try{
    await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
    if(!phone)await page.clock.setFixedTime(new Date(Date.now()+day));
    await t.seed();
    const drafts=await privateDrafts(page,control?structuredClone(cloud):cloud);
    await (t.audit??page).evaluate(async({id,ownerId,turns,client})=>{
      const {addCustomer}=await import('/src/lib/customers.ts');
      const {setActiveClient}=await import('/src/lib/activeClient.ts');
      await addCustomer(client);await addCustomer('Sample Produce');setActiveClient(client);
      const db=await import('/src/db.ts');
      const {newConversation}=await import('/src/colleague/conversation.ts');
      const study=newConversation({id,at:turns[0].at,ownerId,name:'Shift handover',client});
      study.facts.turns=turns;
      await db.putStudy(study);
    },{id,ownerId:tree.owner_id,turns,client});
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
      const critique=full?{reply:advice,order:[3,1,2,4,5,6]}:{reply:advice};
      const reply=phone?{reply:full?'I changed the machine name and scrap unit.':'I changed the line name and waste unit.',material:{title,pages:[proposed]}}:
        full||sent.length===1?critique:{reply:'I added the downtime column.',material:{title,pages:[proposed]}};
      return r.fulfill({json:{ok:true,reply:JSON.stringify(reply)}});
    });

    await t.go('#/ai?c='+id);
    const transcript=page.locator('.ai-turns:visible').first();
    await transcript.getByText(answer,{exact:false}).waitFor({timeout:140000});
    assert.equal(await page.locator('dialog.mw:visible').count(),0);
    const input=page.locator('.ai-box:visible').first();
    assert.equal(sent.length,0);
    assert.deepEqual(writes,[]);
    assert.equal(await input.inputValue(),'');
    await input.fill(request);
    await page.getByRole('button',{name:'Send',exact:true}).click();

    const rail=page.locator('dialog.mw .wa-panel'),log=rail.getByRole('log');
    const box=rail.getByLabel('Ask about this workspace');
    const save=rail.getByRole('button',{name:'Save it',exact:true});
    if(control){
      await page.getByText(/Which saved whiteboard do you mean/).first().waitFor();
      assert.equal(await rail.getByRole('region',{name:'Whiteboard'}).count(),0);
      assert.equal(await save.count(),0);
      assert.equal(sent.length,0);
      assert.deepEqual(writes,[]);
      assert.deepEqual(rows,original);
      assert.deepEqual(t.errors,[]);
      console.log('PASS a different chat asks which board without sending a prompt or writing the tree');
      continue;
    }
    await rail.getByText('Private · '+client,{exact:true}).waitFor();
    await log.getByText('You · '+request,{exact:true}).waitFor();
    await rail.locator('.wa-identity h3').filter({hasText:tree.title}).waitFor();
    if(width>=1050)assert.equal(await page.locator('dialog.mw .mw-plan-page .mw-tree-heading h3').first().textContent(),tree.title);
    const contextOf=call=>JSON.parse(call.turns[0].text.split('\n').at(-1));
    if(!phone){
      await log.getByText(advice,{exact:false}).waitFor();
      assert.deepEqual(sent.map(call=>call.workspace),['objective']);
      assert.deepEqual(contextOf(sent[0]),{question:review,prior:[{board:revised.board}]});
      assert.equal(await save.count(),0,'Advice must not produce an editable draft');
      assert.deepEqual(rows,original);
      assert.deepEqual(writes,[]);
      await rail.locator('[data-draft-sync="synced"]').waitFor();
      const point=drafts.find(d=>d.channel==='work'&&d.customer===tree.customer&&d.owner_id===tree.owner_id);
      assert.ok(point.payload.history.some(line=>line.includes(advice)));
      assert.equal(point.payload.proposal,undefined);
      assert.equal(point.payload.boardRef.material,tree.plan.materials[0].id);
      assert.deepEqual(writes,[]);
      console.log('PASS the review used only the approved grid and left the board unchanged');

      await box.fill(apply);
      await box.press('Enter');
      await log.getByText('You · '+apply,{exact:true}).waitFor();
      if(full)assert.equal(sent.length,1,'Reordering the approved grid must not call the model again');
      await save.waitFor();
    }
    assert.deepEqual(sent.map(call=>call.workspace),Array(expectedCalls).fill('objective'));
    const context=contextOf(sent.at(-1));
    if(phone||!full){
      assert.equal(context.objective,tree.title);
      assert.equal(context.focus,'1.1');
      assert.equal(context.nodes.find(n=>n.at==='1.1').text,origin.subject);
      assert.equal(context.question,phone?initial:apply);
      assert.deepEqual(context.prior,[expected],'Only the expected edition may supply the grid, without its private answer');
      if(phone)assert.deepEqual(context.discussion,[]);
      else{
        assert.equal(context.discussion.length,2);
        assert.ok(context.discussion[0].includes(review));
        assert.ok(context.discussion[1].includes(advice));
      }
    }
    assert.ok(!JSON.stringify(sent).includes(answer));
    if(!phone){
      assert.doesNotMatch(JSON.stringify(context),/Scrap \(kg\)|Mixing|Waste \(kg\)|I changed the line name|We are reviewing our shift handover/);
      assert.equal(tree.revision,5);
    }
    assert.doesNotMatch(JSON.stringify(sent),/PRIVATE NOTE|PRIVATE trainer key|PRIVATE revision five answer|Unrelated design|Produce only|Sample Produce/i);

    const board=rail.getByRole('region',{name:'Whiteboard'});
    const grid=board.getByRole('table',{name:'Measures by line'});
    await grid.getByRole('columnheader',{name:proposed.board.kpis.at(-1),exact:true}).waitFor();
    assert.deepEqual(await grid.getByRole('columnheader').allTextContents(),['Line',...proposed.board.kpis]);
    assert.deepEqual(await grid.getByRole('rowheader').allTextContents(),proposed.board.lines);
    assert.deepEqual(await grid.getByRole('cell').allTextContents(),Array(proposed.board.lines.length*proposed.board.kpis.length).fill(''));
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
    assert.equal(sent.length,expectedCalls);
    assert.deepEqual([unrelated,other],[original[0],original[2]]);
    assert.equal(tree.revision,revision);
    assert.deepEqual(tree.plan.actions,[]);
    assert.deepEqual(tree.plan.steps,original[1].plan.steps);
    assert.deepEqual(tree.plan.conditions,original[1].plan.conditions);
    const [saved,...earlier]=tree.plan.materials;
    assert.deepEqual(earlier,original[1].plan.materials);
    assert.ok(saved.id&&earlier.every(m=>m.id!==saved.id));
    assert.equal(saved.title,title);
    assert.deepEqual(saved.pages,[proposed]);
    const {at,...issued}=saved.origin;
    assert.ok(Number.isFinite(Date.parse(at)));
    if(!phone)assert.ok(Date.parse(at)>=Date.parse(earlier[0].origin.at)+day);
    assert.deepEqual(issued,{title:origin.title,node:origin.node,subject:origin.subject,revision,links:0});
    assert.deepEqual(tree.plan.materials.map(m=>m.origin.revision),phone?[5,4]:[6,5,4]);

    await rail.locator('[data-draft-sync="synced"]').waitFor();
    const point=drafts.find(d=>d.channel==='work'&&d.customer===tree.customer&&d.owner_id===tree.owner_id&&
      d.payload.base?.id===tree.id&&d.payload.base.revision===revision);
    assert.ok(point,'The approved edition should sync before closing this browser');
    assert.deepEqual(point.payload.boardChat,{id:chat,turn:turns.at(-1).id});
    assert.deepEqual(point.payload.boardRef,{tree:tree.id,node:origin.node,revision,material:saved.id});
    assert.equal(point.payload.proposal,undefined);
    assert.equal(point.payload.draft.input,'');
    assert.deepEqual(writes,[['PATCH',tree.id]]);
    assert.equal(sent.length,expectedCalls);
    assert.deepEqual(t.errors,[]);
    console.log(phone?'PASS phone saved and synced revision 5 after approval':
      full?'PASS the laptop reordered six measures locally and saved revision 6 once after approval':
      'PASS the laptop drafted the advised downtime column on request and saved revision 6 once after approval');
  }finally{await t.browser.close();}
}
