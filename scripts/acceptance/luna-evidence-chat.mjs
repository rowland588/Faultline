import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openApp} from '../lib/tocBrowser.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
const rows=[];
try {
  await t.seed();
  await page.evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
  });
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),method=req.method(),query=new URL(req.url()).searchParams;
    const equal=(key,value)=>query.get(key)==='eq.'+value;
    if(method==='OPTIONS')return r.fulfill({status:204});
    let data=rows.filter(s=>equal('customer',s.customer)&&equal('owner_id',s.owner_id));
    if(method==='POST'){
      const item={id:randomUUID(),revision:1,...req.postDataJSON()};rows.push(item);data=[item];
    }else if(method==='PATCH'){
      data=data.filter(s=>equal('revision',s.revision)&&equal('id',s.id));
      for(const s of data)Object.assign(s,req.postDataJSON());
    }
    await r.fulfill({json:method==='GET'?data:data[0]??null});
  });

  const cid=randomUUID();
  await page.evaluate(async id=>{
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const db=await import('/src/db.ts');
    const at=Date.now();
    const record=newConversation({id,at,name:'Oven checks',client:'Sample Bakery',startedWalk:true});
    record.facts.turns=[{id:crypto.randomUUID(),kind:'typed',text:'Private observation outside the issued report.',at}];
    record.facts.reports=[{id:'trial',at,updated:at,version:1,title:'Oven study',form:'report',sections:[
      {id:'trial-seen',kind:'text',heading:'Finding',text:'The belt stopped for 12 minutes.'}
    ]}];
    await db.putStudy(record);
  },cid);
  let requests=0;
  await page.route('**/functions/v1/assist',route=>{requests++;return route.abort();});
  await t.go('#/ai?c='+cid);
  const send=async words=>{
    await page.locator('.ai-box:visible').first().fill(words);
    await page.getByRole('button',{name:'Send',exact:true}).click();
  };
  await send('Luna, put that in Evidence.');
  await page.getByText(/saved in Sample Bakery · Evidence/).last().waitFor();
  await send('Luna, add it to Friday’s review.');
  await page.getByText(/Private draft. Nothing presented/).last().waitFor();
  assert.equal(requests,0);
  assert.equal(rows.length,2);
  for(const row of rows){
    const [item]=row.plan.collection.entries;
    assert.ok(item.key.includes(cid));
    assert.match(item.excerpt,/12 minutes/);
    assert.doesNotMatch(JSON.stringify(row),/Private observation/);
    assert.deepEqual(row.plan.actions,[]);
  }
  const review=rows.find(r=>r.plan.collection.type==='presentation');
  const folder=rows.find(r=>r.plan.collection.type==='evidence');
  const tree={...folder,id:randomUUID(),title:'Waste control',plan:{kind:'tree',status:'Active',steps:[],actions:[],history:[],
    next:'',review:'',note:'',dashboard:'',outcome:'Recover lost time',conditions:[{id:'belt',text:'The conveyor runs reliably'}]}};
  rows.push(tree,{...tree,title:'Independent programme',id:randomUUID(),plan:{...tree.plan,outcome:'PRIVATE other work',conditions:[]}});
  await page.goto('about:blank');await t.go('#/ai');
  await workspaceDoor(page);
  const panel=page.locator('dialog.mw');
  const click=name=>panel.getByRole('button',{name,exact:true}).click();
  await click('My work');
  await panel.getByText(/Start with one piece/).waitFor();
  assert.equal(await panel.locator('.mw-row').count(),0);
  await click('Evidence');await panel.getByText(/The belt stopped/).waitFor();
  await click('Edit or move');
  await panel.getByLabel('Folder (optional)').fill('Line 2 losses');
  await click('Save finding');
  await panel.getByText('Finding saved.').waitFor();
  await panel.getByRole('combobox',{name:'Folder',exact:true}).selectOption({label:'Line 2 losses (1)'});
  await panel.getByRole('searchbox',{name:'Search evidence'}).fill('12 minutes');
  await click('Attach to Lever Tree');
  await panel.getByRole('combobox',{name:'Lever Tree',exact:true}).selectOption(tree.id);
  await panel.getByLabel('Goal, condition or step').selectOption('belt');
  await click('Attach evidence');
  await panel.getByText(/Linked to Waste control/).waitFor();
  await panel.getByRole('combobox',{name:'Lever Tree links'}).selectOption('loose');
  await panel.getByText('No matching findings.').waitFor();
  await panel.getByRole('combobox',{name:'Lever Tree links'}).selectOption('linked');
  await panel.getByRole('button',{name:'Open linked tree'}).waitFor();
  assert.equal(folder.plan.collection.entries[0].folder,'Line 2 losses');
  assert.deepEqual(tree.plan.evidenceLinks.belt,[folder.plan.collection.entries[0].key]);
  assert.deepEqual(tree.plan.actions,[]);
  assert.doesNotMatch(JSON.stringify(review),/Line 2 losses/);
  console.log('PASS filed report organised and filtered with one saved condition link, no private task or change to draft');
  await click('Presentations');await panel.getByText('Friday’s review').click();
  await panel.getByText(/The belt stopped/).waitFor();
  // The initial diagnosis is a perfectly usable tree before a broader programme exists.
  const original=JSON.stringify(tree);
  await click('Lever Trees');
  await click('All trees');
  const map=page.getByRole('dialog',{name:'Strategy map'});
  const press=name=>map.getByRole('button',{name,exact:true}).click();
  const heading=name=>map.getByRole('heading',{name,exact:true}).waitFor();
  const createAbove=async (title,goal,condition)=>{
    await press('Add above');
    await map.getByLabel('Wider tree').selectOption('new');
    await map.getByLabel('New tree name').fill(title);
    await map.getByLabel('Wider goal or purpose').fill(goal);
    await map.getByLabel('First condition').fill(condition);
    await map.getByLabel('Connect at').selectOption('condition');
    await press('Create and connect');
    await heading(title);
  };
  await heading('All trees');
  await press('Open tree · Waste control');
  await heading('Waste control');
  await press('Set as master');
  await map.getByText('Master tree saved.').waitFor();
  await createAbove('Stable operations','Protect the daily plan','Equipment runs reliably');
  await press('Explore Waste control');
  await heading('Waste control');
  await createAbove('Engineering','Maintain asset reliability','Repeat failures are controlled');
  await press('Zoom out');
  await heading('Stable operations');
  await press('Explore Engineering');
  await press('Explore Waste control');
  await heading('Waste control');
  await map.locator('[data-pin=belt] .sm-name').click();
  await map.getByRole('button',{name:/Open evidence/}).click();
  await page.getByText('Close evidence',{exact:true}).last().click();
  const structure=()=>rows.find(r=>r.plan.collection?.type==='strategy').plan.collection.strategy;
  assert.equal(structure().links.length,2);
  assert.equal(structure().master,rows.find(r=>r.title==='Stable operations').id);
  assert.equal(JSON.stringify(tree),original);
  assert.equal(await map.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await press('Link a supporting tree');
  await map.getByLabel('Supporting tree').selectOption(structure().master);
  await map.getByLabel('Open on').selectOption('purpose');
  await press('Connect trees');
  await map.getByText(/would create a loop/).waitFor();
  await press('Cancel');
  await press('Close map');
  await page.reload();await workspaceDoor(page);
  await click('Lever Trees');await click('Strategy map');
  await heading('Stable operations');
  await press('All trees');
  await heading('All trees');
  await press('Fit all');
  assert.equal(await map.locator('.sm-card').count(),4);
  assert.equal(await map.locator('.sm-edge').count(),2);
  await map.getByLabel('Trace connections').selectOption(tree.id);
  assert.equal(await map.locator('.sm-edge').count(),1);
  await map.locator('.sm-edge').first().click();
  await heading('Waste control');
  await press('Zoom out');await heading('Engineering');
  await press('All trees');
  await press('Prepare client view');
  for(const name of ['Stable operations','Engineering'])await map.getByLabel('Include tree · '+name).check();
  const [room]=await Promise.all([page.waitForEvent('popup'),press('Present selected trees')]);
  await room.getByRole('heading',{name:'All trees',exact:true}).waitFor();
  assert.equal(await room.locator('.sm-card').count(),2);
  assert.equal(await room.locator('.sm-edge').count(),1);
  assert.doesNotMatch(await room.content(),/Independent programme|PRIVATE other work|Waste control|Oven study/);
  await room.getByRole('button',{name:'Open tree · Stable operations'}).click();
  await room.getByRole('button',{name:'Explore Engineering',exact:true}).click();
  await room.getByRole('heading',{name:'Engineering',exact:true}).waitFor();
  assert.doesNotMatch(await room.content(),/Waste control|belt stopped|Private observation|Oven study|Add above|Workspace · Strategy map/);
  await room.getByRole('button',{name:'Zoom out',exact:true}).click();
  await room.getByRole('heading',{name:'Stable operations',exact:true}).waitFor();
  await room.close();
  await press('Close map');
  console.log('PASS all trees, shared route, private and meeting maps, grew above a saved diagnosis, inserted a level, reopened master, retained evidence, refused a loop, isolated the selected client route');
  await page.evaluate(async()=>(await import('/src/lib/activeClient.ts')).setActiveClient('Sample Produce'));
  await page.goto('about:blank');await t.go('#/ai');
  await workspaceDoor(page);await click('Evidence');
  await panel.getByRole('button',{name:'All findings (0)',exact:true}).waitFor();
  await click('Videos (0)');
  await panel.getByText(/No video findings yet/).waitFor();
  assert.doesNotMatch(await panel.innerText(),/belt stopped|Oven study/);
  await click('Presentations');
  await panel.getByLabel('Presentation name').waitFor();
  assert.doesNotMatch(await panel.innerText(),/Friday/);
  assert.deepEqual(t.errors,[]);
  console.log('PASS walk report filed in Evidence and named draft, original retained, no private observation or task, second customer isolated');
} catch(e){console.error((await page.locator('body').innerText()).slice(-850));throw e;}
finally{await t.browser.close();}
