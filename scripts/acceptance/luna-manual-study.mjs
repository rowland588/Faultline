// Manual customer visit. Only the signed-in storage boundary is simulated.
import {printCopy} from '../lib/workspacePrint.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

for(const width of process.env.WIDTH?[Number(process.env.WIDTH)]:[390,1360]){
const step=width===390;
const client='Sample Bakery',owner='11111111-1111-1111-1111-111111111111';
const rows=[],collections=[],calls=[];
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
const panel=page.locator('dialog.mw');
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const open=async()=>{
  await workspaceDoor(page,client);
  await button(panel,'My work').click();
  await panel.getByRole('region',{name:'My objectives',exact:true}).waitFor();
};
const name='Operational control tier meetings',doc='Decision card.txt',content='Before handover, confirm who owns issue 72.';
const uploads=new Map();
const replacement=content.replace('72','73');
let recovering=false,missingId,missingReads=0,committed=false;
let offline=false,interrupted=false,posts=0,check='original';
const releaseUpload=Promise.withResolvers();
async function setup(t){
  const {page}=t;
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await page.route('**/api/luna-speak*',r=>r.abort());
  await page.route('**/functions/v1/assist',r=>{calls.push(true);return r.abort();});
  const seed=await t.seed();
  const line=seed.line7WsId;
  await privateDrafts(page);
  await page.evaluate(async({client,line})=>{
    const db=await import('/src/db.ts');
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer(client);await addCustomer('Sample Produce');
    const actual=await db.getWorkspace(line);
    await db.updateWorkspace({...actual,clientName:client});
    await db.updateWorkspace({...actual,id:'line-elsewhere',name:'Foreign filler',clientName:'Sample Produce'});
    setActiveClient(client);
  },{client,line});
  await page.route('**/rest/v1/consultant_workstreams*',r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    if(offline)return r.abort('internetdisconnected');
    if(req.method()==='POST'){
      const row={...req.postDataJSON(),id:randomUUID(),revision:1};
      assert.equal(row.owner_id,owner);assert.equal(row.customer,'sample bakery');
      (row.plan.collection?collections:rows).push(row);
      if(step&&!interrupted&&row.plan.collection){
        interrupted=offline=true;
        return r.abort('internetdisconnected');
      }
      return r.fulfill({json:row});
    }
    const matches=(row,key)=>query.get(key)==='eq.'+row[key];
    const scope=[...rows,...collections].filter(s=>matches(s,'owner_id')&&matches(s,'customer'));
    if(req.method()==='GET')return r.fulfill({json:scope});
    const row=scope.find(s=>matches(s,'id')&&matches(s,'revision'));
    if(req.method()!=='PATCH')return r.abort();
    if(!row)return r.fulfill({json:[]});
    Object.assign(row,req.postDataJSON());
    if(recovering&&!committed&&row.plan.collection?.type==='evidence'){
      committed=offline=true;
      return r.abort('internetdisconnected');
    }
    return r.fulfill({json:row});
  });
  await page.route('**/storage/v1/object/**',async r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    if(offline)return r.abort('internetdisconnected');
    assert.ok(path.includes('/consultant-evidence/'+owner+'/'));
    const id=path.split('/').pop();
    if(req.method()==='POST'){
      const bytes=recovering?replacement:content;
      assert.ok(req.postDataBuffer().includes(Buffer.from(bytes)));
      await releaseUpload.promise;
      posts++;
      assert.ok(!uploads.has(id));
      if(recovering&&!missingId){
        missingId=id;offline=true;
        return r.abort('internetdisconnected');
      }
      uploads.set(id,bytes);
      if(!step&&!interrupted){
        interrupted=offline=true;
        return r.abort('internetdisconnected');
      }
      return r.fulfill({json:{Key:path,Id:randomUUID()}});
    }
    assert.equal(req.method(),'GET');
    if(missingId&&id===missingId&&!uploads.has(id)){
      missingReads++;
      return r.fulfill({status:400,json:{statusCode:'404',message:'Object not found',error:'not_found'}});
    }
    if(check==='denied')return r.fulfill({status:403,json:{message:'Access changed'}});
    if(check==='different')return r.fulfill({body:'X'.repeat(content.length),contentType:'text/plain'});
    assert.ok(uploads.has(id));return r.fulfill({body:uploads.get(id),contentType:Buffer.isBuffer(uploads.get(id))?'image/png':'text/plain'});
  });
  await t.go('#/ai');
  return line;
}
try{
  const line=await setup(t);
  await open();
  const objectives=panel.getByRole('region',{name:'My objectives'});
  await objectives.getByLabel(/What are you here to achieve/).fill(name);
  await button(objectives,'Start manually').click();
  assert.equal(await panel.getByLabel('Purpose',{exact:true}).inputValue(),name);
  await button(panel,'Back').click();await button(panel,'Discard changes').click();
  assert.equal(rows.length,0);assert.equal(calls.length,0);
  const click=name=>button(panel,name).click({timeout:16000});
  await click('Lever Trees');await click('+ New Lever Tree');await click('Edit tree');
  await panel.getByLabel('Tree name',{exact:true}).fill(name);
  const purpose=panel.getByLabel('Purpose',{exact:true});
  await purpose.fill('Pass every open decision to the next shift');await purpose.press('Enter');
  const focus=page.locator('textarea:focus');
  await focus.fill('Each issue has an owner');
  await click('Back');
  await click('Edit tree');
  const firstCondition=panel.getByLabel('Condition 1',{exact:true});
  assert.equal(await firstCondition.inputValue(),'Each issue has an owner');
  await firstCondition.press('Enter');
  await focus.fill('Check the decision card');await focus.press('Enter');await focus.fill('Verify handover');
  await click('+ Condition');await focus.fill('Tier 3 decides');await focus.press('Enter');await focus.fill('Review standards');
  const branch=panel.locator(step?'.vt-step':'.vt-condition').first().locator('.mw-tree-evidence');
  await branch.locator('summary').click();
  await branch.locator('input[type=file]').setInputFiles({name:doc,mimeType:'text/plain',buffer:Buffer.from(content)});
  try{
    await panel.getByRole('status').filter({hasText:'Attaching file'}).waitFor();
    assert.ok(await button(panel,'Save tree').isDisabled());
    assert.ok(await button(panel,'Back').isDisabled());
    assert.equal(rows.length,0);
  }finally{releaseUpload.resolve();}
  // Storage or Evidence has committed, but the reply was lost while offline.
  await branch.getByRole('alert').filter({hasText:doc}).waitFor();
  assert.ok(interrupted);
  assert.ok(await button(panel,'Back').isEnabled());
  assert.equal(rows.length,0);
  assert.equal(uploads.size,1);
  assert.equal(collections.length,step?1:0);
  offline=false;
  check=step?'denied':'different';
  await button(branch,'Retry upload').click();
  await branch.getByRole('alert').filter({hasText:step?'access':'differs'}).waitFor();
  assert.equal(posts,1);
  assert.equal(collections.length,step?1:0);
  assert.equal(await branch.getByRole('button',{name:'Open file'}).count(),0);
  check='original';
  await button(branch,'Retry upload').click();
  await branch.getByText(doc,{exact:true}).first().waitFor({timeout:18000});
  await branch.locator('summary').click();await click('Save tree');
  await button(panel,name).waitFor();
  const saved=rows.find(x=>x.title===name);
  assert.ok(saved);
  assert.equal(posts,1);
  assert.equal(uploads.size,1);
  assert.equal(collections.length,1);
  assert.equal(collections[0].plan.collection.entries.length,1);
  console.log('PASS retry after lost confirmation reused one file and one entry',step?'filing':'storage');
  const evidenceKey='upload|'+[...uploads.keys()][0];
  const attached=step?saved.plan.steps[0].id:saved.plan.conditions[0].id;
  assert.deepEqual(saved.plan.evidenceLinks,{[attached]:[evidenceKey]});
  assert.equal(saved.plan.steps[0].what,'Check the decision card');
  assert.equal(collections[0].plan.collection.entries[0].key,evidenceKey);
  const engineering={id:randomUUID(),owner_id:owner,customer:'sample bakery',revision:1,title:'Engineering response',
    plan:{kind:'tree',status:'Active',next:'',review:'',note:'',dashboard:'',history:[],actions:[],
      outcome:'Restore equipment safely',conditions:[{id:'verify',text:'Operations confirms the result'}],
      steps:[{id:'check',condition:'verify',what:'Agree a check with the shift lead'}]}};
  const original=structuredClone(engineering);
  const basics=structuredClone(engineering);
  basics.id=randomUUID();basics.title='Getting the Basics Right';basics.plan.outcome='Agree site standards';
  const originalBasics=structuredClone(basics);
  rows.push(engineering,basics);
  await page.reload();await open();await click('Lever Trees');
  await button(panel.locator('.mw-tree-heading h3'),name).click();
  const map=page.getByRole('dialog',{name:'Strategy map'});
  const pin=map.locator('[data-pin="'+saved.plan.conditions[0].id+'"]');
  await pin.locator('.sm-name').first().click();
  await button(pin,'Link a supporting tree').click();
  await map.getByLabel('Supporting tree').selectOption(engineering.id);
  await map.getByLabel('Open on').selectOption('purpose');
  await button(map,'Connect trees').click();
  await map.getByText('Connection saved.',{exact:true}).waitFor();
  await button(map,'Zoom out').click();
  const tier3=saved.plan.conditions[1].id;
  const lastPin=map.locator('[data-pin="'+tier3+'"]');
  await lastPin.locator('.sm-name').first().click();
  await button(lastPin,'Link a supporting tree').click();
  await map.getByLabel('Supporting tree').selectOption(basics.id);
  await map.getByLabel('Open on').selectOption('purpose');
  await button(map,'Connect trees').click();
  await map.getByRole('heading',{name:basics.title,exact:true}).waitFor();
  const linksToEngineering=()=>collections.find(r=>r.plan.collection?.type==='strategy').plan.collection.strategy.links;
  const expected=[{parent:saved.id,branch:saved.plan.conditions[0].id,child:engineering.id,focus:'purpose'},
    {parent:saved.id,branch:tier3,child:basics.id,focus:'purpose'}];
  assert.deepEqual(linksToEngineering(),expected);
  await button(map,'Close map').click();
  console.log('PASS both supporting trees linked',expected);
  const [first,final]=saved.plan.conditions.map(c=>c.id);
  const ids=saved.plan.steps.map(s=>s.id);
  const tree=panel.locator('.mw-plan-page').filter({has:button(page,name)});
  await button(tree,name).click();
  await button(map,'Edit this tree').click();
  await click('Back');
  await button(map,'Close map').click();
  await button(tree,'Edit tree').click();
  const canvas=panel.locator('[data-visual-tree]');
  assert.ok(await canvas.locator('.vt-tools').evaluate(el=>el.scrollWidth<=el.clientWidth));
  assert.deepEqual(await canvas.getByRole('button').evaluateAll(nodes=>nodes.filter(n=>n.closest('header,.vt-tools')).map(n=>n.textContent)),
    ['Back','Save tree','+ Condition','Undo','Fit tree']);
  if(width===390)assert.ok(await canvas.locator('.vt-area').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await firstCondition.fill('Proposed only');
  await click('Back');await click('Keep editing');
  assert.equal(await firstCondition.inputValue(),'Proposed only');
  await click('Back');await click('Discard changes');
  await button(tree,'Edit tree').click();
  assert.equal(await firstCondition.inputValue(),'Each issue has an owner');
  console.log('PASS manual Back to form, map and list with protected edits',width);
  await click('Add condition below 1');
  assert.equal(await focus.getAttribute('aria-label'),'Condition 2');
  await focus.fill('Tier 2 reviews');
  await click('Add below 1.1');
  assert.equal(await focus.getAttribute('aria-label'),'Step 1.2');
  await focus.fill('Ask for support');await click('Save tree');
  await button(tree,name).waitFor();
  const [a,b,c]=saved.plan.conditions;
  assert.deepEqual([a.id,c.id],[first,final]);
  assert.equal(b.text,'Tier 2 reviews');
  assert.equal(new Set([a.id,b.id,c.id]).size,3);
  const siblings=saved.plan.steps.filter(s=>s.condition===first);
  assert.deepEqual(siblings.map(s=>s.what),['Check the decision card','Ask for support','Verify handover']);
  assert.deepEqual(saved.plan.steps.filter(s=>s.id!==siblings[1].id).map(s=>s.id),ids);
  assert.deepEqual(saved.plan.evidenceLinks,{[attached]:[evidenceKey]});
  assert.deepEqual(linksToEngineering(),expected);
  console.log('PASS inserted condition and sibling retain links and evidence',width);
  // Follow a supporting tree and return to the same condition, including after a reload.
  await page.reload();await open();await click('Lever Trees');
  await button(tree,name).click();
  await button(lastPin.locator('xpath=ancestor::section[1]'),'Explore '+basics.title).click();
  await button(map,'Zoom out').click();
  const condition=pin.locator('.sm-name').first();
  await condition.click();
  for(const back of ['Zoom out',name+' · Each issue has an owner']){
    await button(map,'Explore Engineering response').click();
    await map.locator('[data-pin=verify] .sm-name').click();
    await button(map,back).click();
    await pin.locator('.sm-name[aria-expanded=true]').first().waitFor();
    await button(map,'Close map').click();
    if(back==='Zoom out'){
      await page.reload();await open();
      assert.equal(await panel.getByRole('region',{name:'My objectives',exact:true}).locator('.mw-resume').count(),0);
      assert.ok(!saved.plan.objective);
    }
    await click('Resume · '+name+' / Each issue has an owner');
    await pin.locator('.sm-name[aria-expanded=true]').first().waitFor();
  }
  await button(map,'Close map').click();
  assert.deepEqual(linksToEngineering(),expected);assert.deepEqual(engineering,original);
  console.log('PASS Zoom out and Supports resume the originating condition',width);
  const verify=async()=>{
    await click('Lever Trees');
    const plan=panel.locator('.mw-plan-page').filter({has:button(page,name)});
    await button(plan,'Edit tree').click({timeout:18000});
    await branch.locator('summary').click();await button(branch,'Open file').click({timeout:14000});
    const a=branch.getByRole('link',{name:'Download original'});
    await a.waitFor({timeout:12000});assert.equal(await a.getAttribute('download'),doc);
    assert.equal(await a.evaluate(async el=>(await fetch(el.href)).text()),content);
    assert.equal(calls.length,0);assert.equal(uploads.size,1);
    console.log('PASS manual tree and original reopened',width);
  };
  await page.reload();await open();await verify();
  await page.reload();await open();await click('Projects & tools');await click('Open toolkit');
  const studyName='Handover check on pack weights';
  const act=async loc=>loc.first().click({timeout:19000});
  await act(button(page,'Capability — open tool'));
  await act(button(page,'New capability study'));
  await page.getByLabel('What is it of?').fill(studyName);
  await page.getByLabel(/On which machine/).fill('Filler 2');
  const select=page.getByLabel('Save study on line');await select.waitFor({timeout:12000});assert.equal(await select.inputValue(),'');assert.equal(await select.locator('[value="line-elsewhere"]').count(),0);
  await select.selectOption(line);
  await act(button(page,'Start it'));
  await page.getByLabel('Lower limit',{exact:true}).fill('495');
  await page.getByLabel('Upper limit',{exact:true}).fill('505');
  await page.getByLabel('Unit',{exact:true}).fill('g');await act(button(page,'Agree these'));
  await page.locator('.ie-agreed').waitFor();
  const values=[499,501,500,503,497,499,501,502,498,500,506,494];
  for(const value of values){await page.keyboard.type(String(value));await page.keyboard.press('Enter');await page.waitForTimeout(150)}
  await page.getByText(/12 readings, mean 500 g/).first().waitFor();
  const id=decodeURIComponent(page.url().split('/capability/')[1]?.split('?')[0] ?? '');
  const study=await page.evaluate(async id=>(await import('/src/db.ts')).getStudy(id),id);
  assert.deepEqual(study.facts.readings.map(r=>r.value),values);
  assert.match((await page.locator('body').innerText()),/12 readings, mean 500 g .*2 outside/);
  assert.equal(study.workspaceId,line);assert.equal(study.machine,'Filler 2');
  await t.go('#/ai');await open();await click('Projects & tools');

  await panel.getByText(studyName,{exact:true}).first().waitFor({timeout:8500});
  const result=panel.locator('.mw-file').filter({hasText:studyName});
  await act(button(result.locator('..'),'Save to Evidence'));
  const dialog=page.getByRole('dialog',{name:'Save to Evidence'});
  await dialog.getByLabel(/What does it show/).fill('Two packs outside the 495–505 g limits.');
  await act(button(dialog,'Save finding'));await act(button(dialog,'Done'));
  await click('Evidence');
  const group=panel.getByRole('group',{name:'Lever Tree links for '+studyName});
  await act(button(group,'Attach to Lever Tree'));
  await group.getByLabel('Lever Tree',{exact:true}).selectOption(saved.id);
  await group.getByLabel('Goal, condition or step').selectOption(attached);
  await act(button(group,'Attach evidence'));await group.getByRole('status').filter({hasText:/Linked to/}).waitFor();
  const links=saved.plan.evidenceLinks[attached];
  assert.equal(links.length,2);assert.ok(links.includes(evidenceKey));assert.ok(links.some(k=>k.includes(id)));
  assert.equal(rows.length,3);assert.equal(collections.length,2);
  assert.equal(collections[0].plan.collection.entries.length,2);
  await page.reload();await open();await verify();await branch.getByText(studyName,{exact:true}).waitFor();
  console.log('PASS 12 readings saved with original file and capability result linked to same branch',links,await branch.innerText());
  await click('Back');await click('My work');
  const objective=p=>p.getByRole('region',{name:'My objectives',exact:true});
  const card=p=>objective(p).getByRole('article',{name,exact:true});
  await objective(panel).getByLabel('Use an existing tree').selectOption(saved.id);
  await button(card(panel),'Edit tree').waitFor();
  assert.equal(saved.plan.objective,true);
  const linkedEvidence=card(panel).locator('.obj-evidence');
  const openEvidence=async()=>{
    await linkedEvidence.locator('summary').click();
    await linkedEvidence.getByRole('button').click();
    await branch.getByText(studyName,{exact:true}).waitFor();
  };
  await openEvidence();
  const box=panel.getByLabel('Tree name',{exact:true});
  await box.fill('Edit in progress');assert.equal(await button(branch,'Open source').count(),0);
  await box.fill(name);
  // An open branch is not an authority to read a later, reassigned study.
  const move=newClient=>page.evaluate(async({id,newClient})=>{
    const db=await import('/src/db.ts');
    const record=await db.getStudy(id);
    await db.updateWorkspace({...await db.getWorkspace(record.workspaceId),clientName:newClient});
  },{id,newClient});
  await move('Sample Produce');
  await act(button(branch,'Open source'));await branch.getByRole('alert').waitFor();
  assert.ok(await panel.isVisible());
  await move(client);
  await act(button(branch,'Open source'));
  await page.waitForURL('**/capability/'+id+'*',{timeout:18000});
  await page.getByText(/12 readings, mean 500 g/).first().waitFor({timeout:16000});
  console.log('PASS opened exact study from branch, blocked while editing',page.url());
  await page.locator('.nv-back:visible').first().click();
  await branch.locator('summary').waitFor({timeout:25000});
  await branch.getByText(studyName,{exact:true}).waitFor();
  assert.equal(await branch.evaluate(el=>el.open),true);
  assert.equal(await panel.getByLabel('Tree name',{exact:true}).inputValue(),name);
  assert.equal(await branch.evaluate(el=>el.closest('[data-vt-node]').dataset.vtNode),attached);
  assert.deepEqual(linksToEngineering(),expected);assert.deepEqual(engineering,original);
  assert.deepEqual(saved.plan.actions,[]);
  await click('Back');
  await button(card(panel),'Edit tree').waitFor();
  await openEvidence();
  console.log('PASS Back returns to exact tree and evidence step then My work',width);
  await act(button(branch,'Open source'));
  await page.waitForURL('**/capability/'+id+'*',{timeout:18000});
  // Another session changes this attachment while the study is open.
  saved.plan.evidenceLinks[attached]=[evidenceKey];saved.revision++;
  await page.locator('.nv-back:visible').first().click();
  await panel.getByText('This branch or its source is no longer available here. Check Lever Trees.',{exact:true}).waitFor();
  assert.equal(await branch.count(),0);
  assert.equal(await panel.getByLabel('Tree name',{exact:true}).count(),0);
  assert.deepEqual(linksToEngineering(),expected);assert.deepEqual(engineering,original);
  console.log('PASS changed attachment blocks stale return',width);


  // Simulate a later revision with private notes, another branch and a dependency.
  const work={...engineering,id:randomUUID(),title:'Confirm cover for the shift',
    plan:{kind:'work',status:'Active',next:'',review:'',note:'Private rota',history:[],actions:[]}};
  rows.push(work);
  saved.plan.situation='Three shift handovers this week';
  saved.plan.note='Unshared note';
  saved.plan.conditions.push({id:'restricted',text:'Internal staffing options'});
  saved.plan.steps.push({id:'two',condition:'restricted',what:'Review confidential roster'});
  saved.plan.dependencies=[{node:saved.plan.conditions[0].id,stream:work.id}];
  saved.revision++;
  const before=structuredClone(rows);
  await page.reload();await open();await click('Lever Trees');
  await tree.locator('.mw-options summary').click();
  await button(tree,'Preview for client').click();
  await panel.getByRole('checkbox',{name:/Internal staffing/}).uncheck();
  await panel.getByRole('checkbox',{name:/Tier 2 reviews/}).uncheck();
  for(const name of [/Now · Three shift/,/Show dependency .*Confirm cover/]){
    const option=panel.getByRole('checkbox',{name});
    assert.equal(await option.isChecked(),false);
    await option.check();
  }
  await click('Preview selection');
  const excluded=/Tier 2 reviews|Internal staffing|confidential roster|Unshared note|Engineering response|Private rota|Decision card.txt/;
  const checkCopy=text=>{
    assert.match(text,/Three shift handovers this week/);
    assert.match(text,/Confirm cover for the shift/);
    assert.match(text,/Check the decision card/);
    assert.match(text,/Review standards/);
    assert.doesNotMatch(text,excluded);
  };
  checkCopy(await panel.textContent());
  await printCopy(page,click,'Print selection',/Three shift handovers this week.*Confirm cover for the shift/,excluded);
  const [popup]=await Promise.all([page.waitForEvent('popup'),click('Approve and present')]);
  await popup.getByText(/Three shift handovers this week/).first().waitFor();
  checkCopy(await popup.locator('body').textContent());
  await popup.emulateMedia({media:'print'});
  checkCopy(await popup.locator('body').innerText());
  await popup.close();
  assert.deepEqual(rows,before);
  assert.deepEqual(basics,originalBasics);
  assert.deepEqual(linksToEngineering(),expected);
  console.log('PASS preview, A3 PDF and presentation show only approved content',width);
  assert.equal(calls.length,0);
  // Reopen the pinned parent from a fresh browser with only the shared records.
  await page.reload();await open();
  const initial=structuredClone(saved),filed=structuredClone(collections);
  await button(card(panel),'Unpin').click();
  const picker=objective(panel).getByLabel('Use an existing tree');
  await picker.waitFor();
  assert.equal(await card(panel).count(),0);
  const {objective:wasPinned,...withoutPin}=initial.plan;
  assert.equal(wasPinned,true);
  assert.deepEqual(saved.plan,withoutPin);
  await picker.selectOption(saved.id);
  await button(card(panel),'Edit tree').waitFor();
  assert.equal(saved.revision,initial.revision+2);
  assert.deepEqual(saved.plan,initial.plan);
  assert.deepEqual(collections,filed);
  assert.deepEqual(linksToEngineering(),expected);
  console.log('PASS unpin and re-pin preserve original evidence and links',width);
  const pinned=structuredClone(saved),changed='Tier 2 reviews the handover';
  const next=await openApp({width:step?1360:390,height:844,mobile:!step});
  try{
    await setup(next);
    const p=next.page,desk=p.locator('dialog.mw');
    await workspaceDoor(p,client);await button(desk,'My work').click();
    await button(card(desk),'View tree').waitFor();
    assert.equal(await objective(desk).locator('article').count(),1);
    await button(card(desk),'View tree').click();
    const view=p.getByRole('dialog',{name:'Strategy map'});
    for(const [node,child] of [[first,engineering],[final,basics]]){
      const section=view.locator('[data-pin="'+node+'"]').locator('xpath=ancestor::section[1]');
      await button(section,'Explore '+child.title).click();
      await view.getByRole('heading',{name:child.title,exact:true}).waitFor();
      await button(view,'Zoom out').click();
    }
    await button(view,'Close map').click();
    const evidence=card(desk).locator('.obj-evidence');
    await evidence.locator('summary').click();
    await evidence.getByRole('button').click();
    const editor=desk.locator('[data-visual-tree]');
    assert.equal(await editor.getByLabel('Tree name',{exact:true}).inputValue(),name);
    const file=editor.locator('[data-vt-node="'+attached+'"] .mw-tree-evidence').first();
    await button(file,'Open file').click();
    const download=file.getByRole('link',{name:'Download original'});
    assert.equal(await download.getAttribute('download'),doc);
    assert.equal(await download.evaluate(async el=>(await fetch(el.href)).text()),content);
    await button(editor,'Back').click();
    await button(card(desk),'Edit tree').click();
    await editor.getByLabel('Condition 2',{exact:true}).fill(changed);
    await button(editor,'Save tree').click();
    await button(card(desk),'Edit tree').waitFor();
  }finally{await next.browser.close();}
  assert.equal(rows.length,before.length);
  assert.equal(saved.revision,pinned.revision+1);
  assert.equal(saved.plan.objective,true);
  assert.deepEqual(saved.plan.conditions.map(c=>c.id),pinned.plan.conditions.map(c=>c.id));
  assert.equal(saved.plan.conditions[1].text,changed);
  for(const key of ['evidenceLinks','steps','dependencies','note'])assert.deepEqual(saved.plan[key],pinned.plan[key]);
  assert.deepEqual(linksToEngineering(),expected);
  assert.deepEqual(engineering,original);assert.deepEqual(basics,originalBasics);
  assert.equal(uploads.size,1);assert.equal(calls.length,0);
  await page.reload();await open();await button(card(panel),'Edit tree').click();
  assert.equal(await panel.getByLabel('Condition 2',{exact:true}).inputValue(),changed);
  console.log('PASS pinned objective, both supporting trees, original file and manual edit across browser sessions',width);
  // Same name and length. Interrupt before storage and again after Evidence commits.
  const originalTree=structuredClone(saved);
  const attachedFile=scope=>scope.locator('[data-vt-node="'+attached+'"] .mw-tree-evidence').first();
  const source=attachedFile(panel);
  await source.locator('summary').click();
  await button(source,'Open file').waitFor();
  recovering=true;
  await source.locator('input[type=file]').setInputFiles({name:doc,mimeType:'text/plain',buffer:Buffer.from(replacement)});
  const alert=source.getByRole('alert').filter({hasText:doc});
  await alert.waitFor();
  assert.ok(missingId);assert.equal(posts,2);assert.equal(uploads.size,1);
  offline=false;
  const read=page.waitForRequest(r=>r.method()==='GET'&&new URL(r.url()).pathname.endsWith('/'+missingId));
  await button(source,'Retry upload').click();await read;await alert.waitFor();
  assert.ok(committed);assert.equal(missingReads,1);assert.equal(posts,3);
  assert.equal(uploads.size,2);assert.equal(uploads.get(missingId),replacement);
  const second='upload|'+missingId;
  const entries=collections.find(r=>r.plan.collection.type==='evidence').plan.collection.entries;
  assert.deepEqual(entries.filter(f=>f.name===doc).map(f=>f.key),[evidenceKey,second]);
  assert.deepEqual(saved,originalTree);
  const untouched=structuredClone(collections);
  await click('Back');
  await button(card(panel),'Edit tree').waitFor();
  offline=false;
  const visit=await openApp({width:step?1360:390,height:844,mobile:!step});
  try{
    await setup(visit);
    const p=visit.page,desk=p.locator('dialog.mw');
    await workspaceDoor(p,client);await button(desk,'My work').click();
    await button(card(desk),'Edit tree').click();
    const files=attachedFile(desk);
    await files.locator('summary').click();
    await button(files,'Open file').waitFor();
    const picker=files.getByLabel('Link existing evidence');
    await button(files,'Unlink').click();
    const options=picker.locator('option').filter({hasText:doc});
    const labels=await options.allTextContents();
    assert.equal(labels.length,2);assert.equal(new Set(labels).size,2);
    const review=files.getByRole('group',{name:'Check before linking'});
    const inspect=async(key,text)=>{
      await picker.selectOption(key);
      await button(review,'Open file').click();
      await review.locator('pre').getByText(text,{exact:true}).waitFor();
      const original=review.getByRole('link',{name:'Download original'});
      assert.equal(await original.evaluate(async a=>(await fetch(a.href)).text()),text);
    };
    await inspect(evidenceKey,content);
    await button(review,'Cancel').click();
    await review.waitFor({state:'hidden'});
    await picker.selectOption(second);
    check='denied';await button(review,'Open file').click();
    await review.getByRole('alert').waitFor();
    assert.equal(await button(review,'Link this file').count(),0);
    check='original';await inspect(second,replacement);
    assert.deepEqual(saved,originalTree);
    await button(review,'Link this file').click();
    await review.waitFor({state:'hidden'});
    await files.locator('summary').click();
    await button(desk,'Save tree').click();await button(card(desk),'Edit tree').waitFor();
  }finally{await visit.browser.close();}
  const revised=structuredClone(originalTree.plan);
  revised.evidenceLinks[attached]=[...revised.evidenceLinks[attached].filter(k=>k!==evidenceKey),second];
  assert.equal(saved.revision,originalTree.revision+1);
  const stamp=saved.plan.history[0].at;
  assert.equal(new Date(stamp).toISOString(),stamp);
  revised.history.unshift({at:stamp,text:'Plan updated'});
  assert.deepEqual(saved.plan,revised);
  assert.deepEqual(collections,untouched);
  assert.equal(uploads.get(evidenceKey.split('|')[1]),content);
  assert.equal(posts,3);assert.equal(calls.length,0);
  await page.reload();await open();await button(card(panel),'Edit tree').click();
  await source.locator('summary').click();
  await button(source,'Open file').click();
  const reopened=source.getByRole('link',{name:'Download original'});
  assert.equal(await reopened.evaluate(async a=>(await fetch(a.href)).text()),replacement);
  console.log('PASS same-name replacement after interrupted filing, both originals intact',width,second);
  await click('Back');await button(card(panel),'Edit tree').waitFor();
  const byBranch=card(panel).locator('.obj-evidence');
  await byBranch.locator('summary').click();await byBranch.getByRole('button').click();
  await button(source,'Open file').waitFor();
  // Another visit changes a filing while its storage response is outstanding.
  const baseline=structuredClone(saved);
  const holdOriginal=async(scope,file,whileHeld)=>{
    const url=u=>u.pathname.endsWith('/'+file.id);
    const gate=Promise.withResolvers();
    const pause=async r=>{
      if(r.request().method()==='GET')await gate.promise;
      return r.fallback();
    };
    await page.route(url,pause);
    const requested=page.waitForRequest(r=>r.method()==='GET'&&url(new URL(r.url())));
    try{
      await button(scope,'Open file').click();
      const request=await requested;
      try{await whileHeld();}finally{gate.resolve();}
      const response=await request.response();
      if(response)await response.finished();
    }finally{gate.resolve();await page.unroute(url,pause);}
  };
  const linked=entries.find(f=>f.key===second);
  const originalAt=linked.at;
  const download=scope=>scope.getByRole('link',{name:'Download original'});
  const readBytes=scope=>download(scope).evaluate(async a=>Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer())));
  await holdOriginal(source,linked.file,async()=>{linked.at++;});
  await source.getByRole('alert').waitFor();
  assert.equal(await download(source).count(),0);
  linked.at=originalAt;
  await button(source,'Open file').click();
  assert.equal(await download(source).evaluate(async a=>(await fetch(a.href)).text()),replacement);
  const summary=source.locator('summary');
  await summary.click();
  offline=true;
  await summary.click();
  await source.getByRole('alert').filter({hasText:'Could not load saved evidence'}).waitFor();
  assert.equal(await download(source).count(),0);
  assert.equal(await source.getByLabel('Link existing evidence').count(),0);
  offline=false;
  await summary.click();
  console.log('PASS stale download and failed refresh withheld the original',width);

  // New synthetic camera files filed on another device. Identical names, distinct pixels.
  const photo=async(colour,name)=>{
    const bytes=Buffer.from(await page.evaluate(c=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=8;
      const g=canvas.getContext('2d');g.fillStyle=c;g.fillRect(0,0,8,8);
      return canvas.toDataURL().split(',')[1];
    },colour),'base64');
    const id=randomUUID(),item={key:'upload|'+id,name,at:Date.now(),kind:'Upload',folder:'Calibration',excerpt:'',file:{id,name,size:bytes.length}};
    uploads.set(id,bytes);entries.push(item);return item;
  };
  const red=await photo('red','Gauge.png'),blue=await photo('blue','Gauge.png'),single=await photo('green','Reading.png');
  const originals=structuredClone(collections);
  await summary.click();
  const choose=source.getByLabel('Link existing evidence');
  const review=source.getByRole('group',{name:'Check before linking'});
  await choose.selectOption(red.key);
  await holdOriginal(review,red.file,async()=>{
    await choose.selectOption(blue.key);
    await button(review,'Open file').click();
    await download(review).waitFor();
  });
  assert.equal(await choose.inputValue(),blue.key);
  assert.deepEqual(await readBytes(review),[...uploads.get(blue.file.id)]);
  await review.getByRole('img',{name:'Gauge.png',exact:true}).waitFor();
  blue.folder='Moved since opening';
  await button(review,'Link this file').click();
  const refused=source.getByRole('alert').filter({hasText:'Could not confirm'});
  await refused.waitFor();
  await review.waitFor({state:'hidden'});
  blue.folder='Calibration';
  assert.equal(await button(source,'Unlink').count(),1);
  await summary.click();await summary.click();
  await choose.waitFor();
  single.at++;await choose.selectOption(single.key);
  await refused.waitFor();single.at--;
  assert.equal(await button(source,'Unlink').count(),1);
  assert.deepEqual(saved,baseline);assert.deepEqual(collections,originals);
  await summary.click();await summary.click();
  await choose.selectOption(single.key);
  await source.locator('b').filter({hasText:single.name}).first().waitFor();
  assert.equal(await button(source,'Unlink').count(),2);
  await button(panel,'Back').click();await button(panel,'Discard changes').click();
  await button(card(panel),'Edit tree').waitFor();
  assert.deepEqual(saved,baseline);
  await button(panel,'Evidence').click();
  const row=panel.getByRole('heading',{name:single.name,exact:true}).locator('xpath=ancestor::section[1]');
  await button(row,'Open file').click();
  assert.deepEqual(await readBytes(row),[...uploads.get(single.file.id)]);
  assert.deepEqual(collections,originals);assert.equal(calls.length,0);
  console.log('PASS delayed namesake, changed folder, single selection and exact PNG from Evidence',width,single.file.id);
  if(step){
    const renamed='Daily control and escalation';
    const draft='Verify the receiving lead has accepted the issue';
    const foreign=structuredClone(collections.find(r=>r.plan.collection.type==='evidence'));
    foreign.id=randomUUID();foreign.customer='sample produce';
    const otherId=randomUUID();
    foreign.plan.collection.entries=[{...linked,key:'upload|'+otherId,file:{...linked.file,id:otherId}}];
    uploads.set(otherId,content);
    collections.push(foreign);
    const otherBefore=structuredClone(foreign);
    await page.reload();await open();
    await button(card(panel),'Edit tree').click();
    const input=panel.getByLabel('Condition 1',{exact:true});
    await input.fill(draft);
    await summary.click();await button(source,'Open file').waitFor();

    const secondVisit=await openApp({width:1360,height:900});
    try{
      await setup(secondVisit);
      const p=secondVisit.page,desk=p.locator('dialog.mw');
      await workspaceDoor(p,client);await button(desk,'My work').click();
      await button(card(desk),'Edit tree').click();
      await desk.getByLabel('Tree name',{exact:true}).fill(renamed);
      await button(desk,'Save tree').click();
      await button(desk.getByRole('article',{name:renamed,exact:true}),'Edit tree').waitFor();
      await button(desk,'Evidence').click();
      const filed=desk.getByRole('heading',{name:linked.name,exact:true}).last().locator('xpath=ancestor::section[1]');
      await button(filed,'Open file').click();
      assert.equal(await download(filed).evaluate(async a=>(await fetch(a.href)).text()),replacement);
      await button(filed,'Write finding').click();
      await desk.getByLabel('Folder (optional)').fill('Night review');
      await button(desk,'Save finding').click();
      await filed.getByText(/Night review/).first().waitFor();
    }finally{await secondVisit.browser.close();}
    const revisedTitle=structuredClone(saved);
    assert.equal(revisedTitle.title,renamed);
    assert.equal(revisedTitle.revision,baseline.revision+1);
    assert.deepEqual(revisedTitle.plan.evidenceLinks,baseline.plan.evidenceLinks);
    const mine=collections.find(r=>r.customer===saved.customer&&r.plan.collection.type==='evidence');
    assert.equal(mine.plan.collection.entries.find(f=>f.key===second).folder,'Night review');
    await button(source,'Open file').click();
    await source.getByRole('alert').waitFor();
    assert.equal(await download(source).count(),0);
    await summary.click();await summary.click();
    await button(source,'Open file').click();
    assert.equal(await download(source).evaluate(async a=>(await fetch(a.href)).text()),replacement);
    await button(panel,'Save tree').click();
    await panel.getByRole('alert').filter({hasText:'Renamed elsewhere'}).waitFor();
    assert.deepEqual(saved,revisedTitle);
    assert.equal(await panel.getByLabel('Tree name',{exact:true}).inputValue(),renamed);
    assert.equal(await input.inputValue(),draft);
    await button(panel,'Save tree').click();
    const updated=panel.getByRole('article',{name:renamed,exact:true});
    await button(updated,'Edit tree').waitFor();
    assert.equal(saved.revision,revisedTitle.revision+1);
    assert.equal(saved.plan.conditions[0].text,draft);
    assert.deepEqual(saved.plan.history.slice(1),revisedTitle.plan.history);
    assert.deepEqual(saved.plan.evidenceLinks,baseline.plan.evidenceLinks);
    assert.deepEqual(foreign,otherBefore);
    await page.reload();await open();await button(updated,'Edit tree').click();
    assert.equal(await input.inputValue(),draft);
    const localPurpose='Verify every escalation on the next shift';
    await purpose.fill(localPurpose);
    await input.fill('Keep the open draft');
    saved.plan.conditions[0].text='Independent change';saved.revision++;
    const remote=structuredClone(saved);
    const beforeRecovery=structuredClone(collections);
    await button(panel,'Save tree').click();
    await panel.getByRole('alert').filter({hasText:'Tree changed elsewhere'}).waitFor();
    assert.equal(await input.inputValue(),'Keep the open draft');
    assert.equal(await purpose.inputValue(),localPurpose);
    assert.deepEqual(saved,remote);
    await page.reload();await open();await button(updated,'Edit tree').click();
    assert.equal(await input.inputValue(),'Independent change');
    assert.equal(await purpose.inputValue(),remote.plan.outcome);
    await button(panel,'Review my wording').click();
    const review=page.getByRole('dialog',{name:'Review my wording'});
    await review.getByText('My edit · Keep the open draft').waitFor();
    await review.getByText('In the tree · Independent change').waitFor();
    assert.equal(await review.locator('input:checked').count(),0);
    await review.getByLabel('Use my wording for Purpose').check();
    await button(review,'Apply selected wording').click();
    assert.equal(await input.inputValue(),'Independent change');
    assert.equal(await purpose.inputValue(),localPurpose);
    assert.deepEqual(saved,remote);
    await summary.click();await button(source,'Open file').click();
    assert.equal(await download(source).evaluate(async a=>(await fetch(a.href)).text()),replacement);
    // A second save conflict while recovering just the purpose. Another
    // visit moves a step, files its photo and changes the instruction.
    const sameName={...structuredClone(saved),id:randomUUID(),customer:'sample produce'};
    rows.push(sameName);
    const untouched=structuredClone(sameName);
    const movedId=siblings[1].id;
    const movedNode=panel.locator('[data-vt-node="'+movedId+'"]');
    const localStep='Ask Engineering to confirm the safe response';
    const stepText=movedNode.getByRole('textbox',{name:/^Step /});
    await stepText.fill(localStep);
    const moved=saved.plan.steps.find(s=>s.id===movedId);
    moved.condition=b.id;
    moved.what='Receiving lead confirms support';
    saved.plan.evidenceLinks[movedId]=[single.key];
    saved.revision++;
    const latest=structuredClone(saved);
    await button(panel,'Save tree').click();
    await panel.getByRole('alert').filter({hasText:'Tree changed elsewhere'}).waitFor();
    assert.deepEqual(saved,latest);
    assert.deepEqual(collections,beforeRecovery);
    await page.reload();await open();await button(updated,'Edit tree').click();
    assert.equal(await purpose.inputValue(),latest.plan.outcome);
    await button(panel,'Review my wording').click();
    await review.getByText('My edit · Keep the open draft').waitFor();
    const copyOnly=review.locator('section').filter({hasText:localStep});
    await copyOnly.waitFor();
    assert.equal(await copyOnly.getByRole('checkbox').count(),0);
    assert.equal(await review.locator('input:checked').count(),0);
    await review.getByLabel('Use my wording for Purpose').check();
    await button(review,'Apply selected wording').click();
    assert.equal(await purpose.inputValue(),localPurpose);
    assert.equal(await stepText.inputValue(),moved.what);
    const added=movedNode.locator('.mw-tree-evidence').first();
    await added.locator('summary').click();
    await button(added,'Open file').click();
    assert.deepEqual(await readBytes(added),[...uploads.get(single.file.id)]);
    assert.deepEqual(saved,latest);
    console.log('PASS second conflict protected moved step and latest photo',saved.id,movedId,single.key);
    await button(panel,'Save tree').click();
    await button(updated,'Edit tree').waitFor();
    assert.equal(saved.revision,latest.revision+1);
    assert.equal(saved.plan.outcome,localPurpose);
    assert.deepEqual(saved.plan.conditions,latest.plan.conditions);
    assert.deepEqual(saved.plan.steps,latest.plan.steps);
    assert.deepEqual(saved.plan.evidenceLinks,latest.plan.evidenceLinks);
    assert.deepEqual(saved.plan.history.slice(1),latest.plan.history);
    assert.deepEqual(collections,beforeRecovery);
    assert.deepEqual(foreign,otherBefore);
    await page.reload();await open();await button(updated,'Edit tree').click();
    assert.equal(await purpose.inputValue(),localPurpose);
    assert.equal(await input.inputValue(),'Independent change');
    assert.deepEqual(sameName,untouched);
    assert.equal(await stepText.inputValue(),moved.what);
    await button(panel,'Review my wording').waitFor({timeout:9000});
    await button(panel,'Review my wording').click();
    await copyOnly.waitFor();
    assert.equal(await copyOnly.getByRole('checkbox').count(),0);
    await review.getByText('My edit · Keep the open draft').waitFor();
    assert.equal(await review.getByText('My edit · '+localPurpose).count(),0);
    await button(review,'Forget this local copy').click();
    assert.equal(await button(panel,'Review my wording').count(),0);
    console.log('PASS recovered purpose after reload and kept newer condition and original',saved.id,second);
    assert.equal(calls.length,0);
    console.log('PASS renamed tree, moved file, retained draft and divergent edit protected',saved.id,second);
  }
}catch(e){console.log(page.url(),(await page.locator('body').innerText()).slice(-830));throw e}finally{await t.browser.close();}
}
