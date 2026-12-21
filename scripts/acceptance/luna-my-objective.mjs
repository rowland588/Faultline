// Exercise My work on a phone and desktop. Only storage and Luna's reply are simulated.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const width=Number(process.env.WIDTH)||390;
const owner='11111111-1111-1111-1111-111111111111';
const client='Sample Bakery';
const tree=(title,outcome,extra={})=>({
  id:randomUUID(),owner_id:owner,customer:'sample bakery',title,revision:4,
  plan:{kind:'tree',status:'Active',next:'',review:'',note:'PRIVATE NOTE',dashboard:'',actions:[],history:[],
    outcome,conditions:[{id:'shift',text:'The team knows the next decision'}],
    steps:[{id:'discuss',condition:'shift',what:'Discuss the handover'}],...extra},
});
const basics=tree('Get the basics right','Set a consistent shift routine',{objective:true});
const engineering=tree('Engineering','Keep critical equipment available');
const title='Operational Business Control · Tier meeting design';
const step='Return the escalation decision to the line';
const embedded=tree(title,'Make the tier meeting useful to every shift',{
  kind:'work',conditions:[{id:'handover',text:'Open issues reach the right meeting'}],
  steps:[{id:'decision',condition:'handover',what:step}],
  actions:[{id:randomUUID(),what:'Check the agenda with Morgan',who:'Morgan',due:'2026-12-14',done:false}],
  materials:[{id:randomUUID(),title:'Escalation card',
    origin:{at:'2026-12-12',title,revision:3,links:0,node:'decision',subject:step},
    pages:[{heading:'Escalation',body:'Private document wording',question:'Who needs the decision?',answer:'Trainer answer'}]}],
});
const unselected=tree('Packaging reliability','Prevent repeat stoppages');
// Both trees have a 1.2. A correction refers to the parent in the current proposal.
engineering.plan.steps.push({id:'repair',condition:'shift',what:'Check the repair at restart'});
unselected.plan.steps.push({id:'wrapper',condition:'shift',what:'Verify the wrapper after changeover'});
const deleted=tree('Obsolete objective','Old shift pattern',{deletedOn:'2026-12-13',objective:true});
const removed=tree('Withdrawn tree','Old scope',{deletedOn:'2026-12-14'});
const plain=tree('Supplier visit','',{kind:'work',conditions:[],steps:[]});
const foreign={...structuredClone(embedded),id:randomUUID(),customer:'sample produce'};
const rows=[basics,engineering,embedded,unselected,deleted,removed,plain,foreign];
const original=structuredClone(rows),writes=[],calls=[];
const collections=[],collectionWrites=[];
const question='How should we phrase the decision for the next shift?';
const reply='Say what the line should do next and when to check back.';
const discussion='How do the Engineering and Packaging reliability Lever Trees fit together?';
const advice='The second tree supports the first by reducing repeat stoppages.';

const t=await openApp({width,height:844,mobile:width<=390});
const {page}=t;
page.setDefaultNavigationTimeout(150000);
page.setDefaultTimeout(65000);
const panel=page.getByRole('dialog',{name:'Client workspace',exact:true});
const objectives=panel.getByRole('region',{name:'My objectives',exact:true});
const cards=objectives.locator('.obj-grid > article');
const card=row=>cards.filter({has:page.getByRole('heading',{name:row.title,exact:true})});
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const picker=objectives.getByRole('combobox',{name:'Use an existing tree',exact:true});
const open=async()=>{
  await workspaceDoor(page,client);
  await button(panel,'My work').click();
  await objectives.waitFor();
};
const checkList=async expected=>{
  for(const row of expected){
    const item=card(row);
    await button(item,'Work with Luna').waitFor();
    const actions=await item.getByRole('button').allTextContents();
    assert.deepEqual(actions.map(s=>s.trim()).filter(s=>['Edit tree','View tree','Work with Luna','Unpin'].includes(s)),
      ['Edit tree','View tree','Work with Luna','Unpin'],'Keep primary controls in order on each objective');
  }
  assert.equal(await cards.count(),expected.length);
  assert.equal(await panel.getByRole('group',{name:'My work view'}).count(),0);
  for(const name of ['Calendar','Gantt','+ New workstream','+ Add action','Print workstreams']){
    assert.equal(await button(panel,name).count(),0,'Planning control visible in My work: '+name);
  }
  assert.equal(await panel.locator('.mw-row:visible,.mw-work-actions:visible').count(),0);
  assert.doesNotMatch(await panel.innerText(),/Check the agenda with Morgan|Obsolete objective|Withdrawn tree|Supplier visit/);
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await t.wide()<=0);
};
const checkStored=unpin=>{
  const expected=structuredClone(original);
  const [old,,selected]=expected;
  selected.plan.objective=true;
  selected.revision++;
  if(unpin){delete old.plan.objective;old.revision++;}
  assert.deepEqual(writes,unpin?[embedded.id,basics.id]:[embedded.id]);
  assert.deepEqual(rows.map(({updated_at,...row})=>row),expected,'Only the selected objective flag and revision may change');
};
try{
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await page.route('**/api/luna-speak*',r=>r.abort());
  await t.seed();
  await privateDrafts(page);
  await page.evaluate(async name=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer(name);await addCustomer('Sample Produce');setActiveClient(name);
  },client);
  await page.route('**/rest/v1/consultant_workstreams*',r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    const matches=(row,key)=>query.get(key)==='eq.'+row[key];
    if(req.method()==='POST'){
      const row={...req.postDataJSON(),id:randomUUID(),revision:1};
      collectionWrites.push(row.plan?.collection?.type);
      if(row.owner_id!==owner||row.customer!==embedded.customer||!row.plan?.collection)return r.abort();
      collections.push(row);
      return r.fulfill({json:row});
    }
    const scoped=[...rows,...collections].filter(row=>matches(row,'owner_id')&&matches(row,'customer'));
    if(req.method()==='GET'){
      if(query.get('select')==='*')return r.fulfill({json:scoped});
      return r.fulfill({json:scoped.map(({id,owner_id,customer,revision,plan})=>({
        id,owner_id,customer,revision,removed:plan.deletedOn??null,collection_type:plan.collection?.type??null,
      }))});
    }
    const row=scoped.find(row=>matches(row,'id')&&matches(row,'revision'));
    if(row?.plan.collection)collectionWrites.push(row.plan.collection.type);
    else writes.push(row?.id);
    if(req.method()!=='PATCH'||!row)return r.abort();
    Object.assign(row,req.postDataJSON());
    return r.fulfill({json:row});
  });
  await page.route('**/functions/v1/assist',r=>{
    const request=r.request().postDataJSON();
    calls.push(request);
    const answer=calls.length===1?reply:advice;
    return r.fulfill({json:{ok:true,reply:request.workspace==='discussion'?answer:JSON.stringify({reply:answer})}});
  });

  await t.go('#/ai');
  await open();
  await checkList([basics]);
  await button(objectives,'+ Add objective').click();
  await picker.waitFor();
  const options=()=>picker.evaluate(el=>Array.from(el.options).filter(o=>o.value).map(o=>o.label).sort());
  assert.deepEqual(await options(),[engineering.title,title,unselected.title].sort());
  assert.deepEqual(rows,original);
  assert.deepEqual(await picker.selectOption({label:title}),[embedded.id]);
  await checkList([basics,embedded]);
  checkStored(false);
  assert.equal(calls.length,0);
  console.log('PASS My work pins the embedded tree in place and retains its action and branch document',width);

  const composeIn=row=>card(row).getByRole('textbox',{name:'Message Luna about '+row.title});
  await composeIn(basics).fill('Separate ad hoc question about the first shift');
  assert.equal(await composeIn(embedded).inputValue(),'');
  await composeIn(embedded).fill('Start on the tier board');
  assert.equal(await composeIn(basics).inputValue(),'Separate ad hoc question about the first shift');
  await composeIn(embedded).fill('');
  await composeIn(basics).fill('');
  assert.equal(calls.length,0);
  await button(card(embedded),'Work with Luna').click();
  const assistant=panel.getByRole('complementary',{name:'Private workspace assistant'});
  const desk=assistant.getByRole('region',{name:'Objective Lever Tree'});
  await (width<850?desk.locator('.od-toggle'):assistant.locator('.obj-context')).getByText(title,{exact:true}).waitFor();
  const toggle=desk.locator('.od-toggle');
  if(await toggle.isVisible())await toggle.click();
  const branch=desk.getByRole('navigation',{name:'Objective branches'}).getByRole('button').filter({hasText:step});
  await branch.getByText('1 document',{exact:true}).waitFor();
  await branch.click();
  await (width<850?desk.locator('.od-toggle'):assistant.locator('.obj-context')).getByText('1.1 · '+step,{exact:true}).waitFor();
  assert.equal(await assistant.getByLabel(/Use the pages of .*Escalation card/).isChecked(),false);
  await assistant.getByLabel('Ask about this workspace').fill(question);
  await button(assistant,'Send').click();
  await assistant.getByRole('log').getByText('Luna · '+reply,{exact:true}).waitFor();
  assert.equal(calls.length,1);
  assert.equal(calls[0].workspace,'objective');
  const context=JSON.parse(calls[0].turns[0].text.split('\n').at(-1));
  assert.equal(context.objective,title);
  assert.equal(context.focus,'1.1');
  assert.equal(context.question,question);
  assert.equal(context.nodes.find(n=>n.at==='1.1').text,step);
  assert.doesNotMatch(JSON.stringify(calls),/PRIVATE NOTE|Private document wording|Trainer answer|Morgan|Engineering|Get the basics right|Packaging reliability|Sample Produce/i);
  await button(assistant,'Close workspace assistant').click();
  await assistant.waitFor({state:'hidden'});
  await checkList([basics,embedded]);
  checkStored(false);
  console.log('PASS Luna uses the selected objective and branch without sending the private document or action',width);

  await button(card(basics),'Unpin').click();
  await card(basics).waitFor({state:'detached'});
  await checkList([embedded]);
  checkStored(true);
  await page.reload();
  await open();
  await checkList([embedded]);
  if(process.env.MY_WORK_SHOT)await page.screenshot({path:process.env.MY_WORK_SHOT});
  await button(objectives,'+ Add objective').click();
  await picker.waitFor();
  assert.deepEqual(await options(),[basics.title,engineering.title,unselected.title].sort());
  checkStored(true);
  assert.equal(calls.length,1);
  assert.deepEqual(t.errors,[]);
  console.log('PASS Unpin keeps the original tree available and the embedded objective survives reopening',width);

  await button(objectives,'Cancel').click();
  await picker.waitFor({state:'hidden'});
  await card(embedded).getByText('Active · 1.1 · '+step,{exact:true}).waitFor();
  assert.equal(await panel.getByText('Work with Luna',{exact:true}).count(),1);
  const direct=card(embedded).getByRole('textbox',{name:'Message Luna about '+title});
  await direct.fill('Put that document in Evidence');
  assert.equal(calls.length,1);
  await button(card(embedded),'Send to Luna').click();
  await desk.waitFor();
  await (width<850?desk.locator('.od-toggle'):assistant.locator('.obj-context')).getByText('1.1 · '+step,{exact:true}).waitFor();
  const ask=async words=>{
    await assistant.getByLabel('Ask about this workspace').fill(words);
    await button(assistant,'Send').click();
  };
  const log=assistant.getByRole('log');
  const file='Put that document in Evidence';
  await log.getByText(/Escalation card.*filed in Evidence as a private copy/).waitFor();
  assert.deepEqual(collectionWrites,['evidence']);
  assert.equal(collections.length,1);
  const evidence=structuredClone(collections[0]);
  const {entries}=evidence.plan.collection;
  assert.equal(entries.length,1);
  const source=embedded.plan.materials[0];
  assert.equal(entries[0].key,'material|'+JSON.stringify([embedded.id,source.id]));
  assert.equal(entries[0].kind,'Private document snapshot');
  assert.deepEqual(entries[0].workspaceDocument,{
    id:source.id,title:'Escalation card',pages:[{...source.pages[0],answer:''}],
  });
  assert.doesNotMatch(JSON.stringify(evidence),/Trainer answer|PRIVATE NOTE|Morgan/);
  await ask(file);
  await log.getByText(/Escalation card.*is already in Evidence/).waitFor();
  assert.deepEqual(collectionWrites,['evidence']);
  assert.deepEqual(collections,[evidence]);
  checkStored(true);
  assert.equal(calls.length,1);
  console.log('PASS Branch 1.1 files one private Escalation card in Evidence without the trainer answer or a model call',width);

  const review=button(assistant,'Review connection');
  const map=page.getByRole('dialog',{name:'Strategy map',exact:true});
  const unchanged=()=>{
    checkStored(true);
    assert.deepEqual(collectionWrites,['evidence']);
    assert.deepEqual(collections,[evidence]);
  };
  const compare=async expectedCalls=>{
    const answers=log.getByText('Luna · '+advice,{exact:true});
    const before=await answers.count();
    await ask(discussion);
    await answers.nth(before).waitFor();
    assert.equal(calls.length,expectedCalls);
    const request=calls.at(-1);
    assert.equal(request.workspace,'discussion');
    assert.match(request.turns[0].text,/Keep critical equipment available/);
    assert.match(request.turns[0].text,/Prevent repeat stoppages/);
    assert.doesNotMatch(request.turns[0].text,/Return the escalation decision|Get the basics right/);
    assert.ok(request.turns.some(turn=>turn.text.includes(discussion)));
    assert.doesNotMatch(JSON.stringify(request),/PRIVATE NOTE|Private document wording|Trainer answer|Morgan|Sample Produce/i);
    assert.equal(await review.count(),0);
    unchanged();
  };
  const reopen=async (lastRequest,pending=false)=>{
    await assistant.locator('[data-draft-sync="synced"]').waitFor({state:'attached'});
    await page.reload();
    await open();
    await checkList([embedded]);
    await button(card(embedded),'Work with Luna').click();
    await log.getByText('You · '+lastRequest,{exact:true}).last().waitFor();
    assert.equal(await review.count(),pending?1:0);
    assert.equal(await map.count(),0);
    unchanged();
  };
  const join='Join those two';
  const reverse='Actually, the other way round';
  const cancel='Cancel that connection';
  const follow=async words=>{
    const turns=log.getByText('You · '+words,{exact:true});
    const before=await turns.count();
    const priorCalls=calls.length;
    await ask(words);
    await turns.nth(before).waitFor();
    await review.waitFor({state:words===cancel?'detached':'visible'});
    assert.equal(calls.length,priorCalls,words+' should not need another model call');
    assert.equal(await map.count(),0);
    unchanged();
  };
  await compare(2);
  await reopen(discussion);
  await log.getByText('Luna · '+advice,{exact:true}).waitFor();
  await follow(join);
  await follow(reverse);
  await reopen(reverse,true);
  await follow(cancel);
  await reopen(cancel);
  assert.equal(calls.length,2);
  console.log('PASS A reversed connection can be cancelled and stays cancelled after reopening',width);

  await compare(3);
  await follow(join);
  const reversed=width<850;
  if(reversed)await follow(reverse);
  const [parent,child]=reversed?[unselected,engineering]:[engineering,unselected];
  const target=reversed?'wrapper':'repair';
  const move='Actually use branch 1.2 instead';
  const lastAnswer=log.getByText(/^Luna · /).last();
  assert.ok((await lastAnswer.innerText()).includes(parent.title+' (Goal)'));
  await follow(move);
  assert.ok((await lastAnswer.innerText()).includes(parent.title+' (1.2)'));
  await reopen(move,true);
  assert.ok((await lastAnswer.innerText()).includes(parent.title+' (1.2)'));
  await (width<850?desk.locator('.od-toggle'):assistant.locator('.obj-context')).getByText('1.1 · '+step,{exact:true}).waitFor();
  await review.click();
  await map.getByRole('heading',{name:'Link below '+parent.title,exact:true}).waitFor();
  await map.locator('fieldset').getByText(parent.plan.steps[1].what,{exact:true}).waitFor();
  assert.equal(await map.getByRole('combobox',{name:'Supporting tree',exact:true}).inputValue(),child.id);
  assert.equal(await map.getByRole('combobox',{name:'Open on',exact:true}).inputValue(),'purpose');
  assert.deepEqual(collectionWrites,['evidence']);
  assert.deepEqual(collections,[evidence]);
  await button(map,'Connect trees').click();
  await map.getByText('Connection saved.',{exact:true}).waitFor();
  assert.deepEqual(collectionWrites,['evidence','strategy']);
  assert.equal(collections.length,2);
  assert.deepEqual(collections[0],evidence);
  assert.deepEqual(collections[1].plan.collection,{
    type:'strategy',title:'Strategy map',entries:[],
    strategy:{links:[{parent:parent.id,branch:target,child:child.id,focus:'purpose'}]},
  });
  await button(map,'Close map').click();
  await map.waitFor({state:'hidden'});
  checkStored(true);
  assert.equal(calls.length,3);
  assert.deepEqual(t.errors,[]);
  console.log('PASS Only Connect trees saves the corrected 1.2 after reopening without another model call',parent.title,'→',child.title,width);

  // A second link is under discussion when the supporting tree changes elsewhere.
  const saved=structuredClone(collections);
  await ask('Join the '+parent.title+' and '+child.title+' Lever Trees');
  await review.waitFor();
  checkStored(true);
  child.revision++;
  parent.revision++;
  parent.plan.steps.unshift({id:'new-check',condition:'shift',what:'Confirm the guard check at handover'});
  const changed=structuredClone(rows);
  const draft='Use branch 1.1 instead';
  const input=assistant.getByLabel('Ask about this workspace');
  await ask(draft);
  const warning=assistant.getByText(/Saved work changed or is unavailable/);
  await warning.waitFor({state:'visible'});
  assert.equal(await input.inputValue(),draft);
  await button(assistant,'Refresh workspace').click();
  await warning.waitFor({state:'hidden'});
  await input.waitFor();
  assert.equal(await input.inputValue(),draft);
  assert.equal(await review.count(),0);
  assert.equal(await map.count(),0);
  assert.equal(calls.length,3);
  assert.deepEqual(writes,[embedded.id,basics.id]);
  assert.deepEqual(rows,changed);
  assert.deepEqual(collectionWrites,['evidence','strategy']);
  assert.deepEqual(collections,saved);
  assert.deepEqual(t.errors,[]);
  console.log('PASS A changed supporting tree shows a warning and refresh keeps the unsent correction without replaying it',width);
  await button(assistant,'Send').click();
  await log.getByText(/1.1 now means “Confirm the guard check at handover”/).waitFor();
  assert.equal(await review.count(),0);
  assert.equal(calls.length,3);
  await ask('Connect branch 1.1 of '+parent.title+' to '+child.title);
  await review.click();
  await map.locator('fieldset').getByText('Confirm the guard check at handover',{exact:false}).waitFor();
  assert.equal(await map.getByRole('combobox',{name:'Supporting tree',exact:true}).inputValue(),child.id);
  assert.equal(calls.length,3);
  assert.deepEqual(rows,changed);
  assert.deepEqual(collectionWrites,['evidence','strategy']);
  assert.deepEqual(collections,saved);
  assert.deepEqual(t.errors,[]);
  console.log('PASS A renumbered branch needs a fresh request and review. The original connection stays intact',width);
  {
    const target=width<850?basics:embedded;
    const priorWrites=writes.length;
    await page.reload();
    await open();
    const before=structuredClone(target.plan);
    const other=rows.filter(s=>s.id!==target.id);
    const originals=structuredClone(other);
    await button(panel,'Lever Trees').click();
    const plan=panel.locator('.mw-plan-page').filter({has:page.getByRole('button',{name:target.title,exact:true})});
    await button(plan,'Edit tree').click();
    const visual=panel.locator('[data-visual-tree]');
    await visual.waitFor();
    await visual.locator('summary').filter({hasText:'Tree options'}).click({timeout:15000});
    await button(visual,'Delete Lever Tree').click();
    const confirm=visual.getByRole('group',{name:'Delete Lever Tree?'});
    const text=await confirm.innerText();
    assert.ok(text.includes(target.title),text);
    assert.ok(text.includes('Deleted Lever Trees'));
    assert.ok(await confirm.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await button(visual,'Keep Lever Tree').click();
    assert.equal(writes.length,priorWrites);
    const titleBox=visual.getByLabel('Tree name',{exact:true});
    await titleBox.fill('New name');
    await visual.getByText(/unsaved changes/i).first().waitFor({timeout:12000});
    assert.equal(await button(visual,'Delete Lever Tree').count(),0);
    await titleBox.fill(target.title);
    await visual.locator('.vt-options>summary').click();
    await button(visual,'Delete Lever Tree').click();
    await button(visual,'Confirm deletion').click();
    const trash=panel.locator('.dep-trash summary');
    await trash.waitFor();
    assert.deepEqual(writes.slice(priorWrites),[target.id]);
    assert.ok(target.plan.deletedOn||target.plan.removedTree);
    assert.deepEqual(target.plan.actions,before.actions);
    assert.deepEqual(target.plan.materials,before.materials);
    await page.reload();await open();
    await button(panel,'Lever Trees').click();
    await trash.click();
    await button(panel.locator('.dep-trash').getByRole('group',{name:target.title,exact:true}),'Restore Lever Tree').click();
    await plan.waitFor();
    assert.deepEqual(writes.slice(priorWrites),[target.id,target.id]);
    assert.deepEqual(other,originals);
    assert.deepEqual({...target.plan,history:[]},{...before,history:[]});
    assert.deepEqual(collections,saved);
    assert.deepEqual(collectionWrites,['evidence','strategy']);
    assert.equal(calls.length,3);
    console.log('PASS visual tree cancel, dirty guard, confirm, reload, restore and record audit',width,target.title);
  }
}finally{await t.browser.close();}
