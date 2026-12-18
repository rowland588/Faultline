import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {openApp} from '../lib/tocBrowser.mjs';

const width=Number(process.env.WIDTH)||390;
const t=await openApp({width,height:844,mobile:width===390});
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

  await t.go('#/ai');
  const panel=page.locator('dialog.mw');
  const click=name=>panel.getByRole('button',{name,exact:true}).click({timeout:10000});
  await workspaceDoor(page);
  {
    const requestTree=panel.getByLabel('Ask about this workspace');
    const calls=[];
    const replies=[
      'We can compare the two shift handovers.',
      'Use the release checklist for the second shift.',
      {title:'Release delays',purpose:'Reduce late shift waits',branches:[
        {condition:'Press 6 release checks are complete',steps:['Late shift lead verifies the release checklist']},
      ]},
      {reply:'Propose a signed check.',edits:[{op:'rename',at:'1.1',text:'Late shift lead signs the release checklist'}]},
      {reply:'Propose a matching check.',edits:[{op:'add',at:'1',text:'Compare the release times on matched runs'}]},
      {reply:'Proposed follow up.',changes:{actions:[{what:'Observe a matched run',who:'Morgan'}]}},
    ];
    const route=async r=>{
      calls.push(r.request().postDataJSON().turns);
      const reply=replies.shift();
      await r.fulfill({json:{ok:true,reply:typeof reply==='string'?reply:JSON.stringify(reply)}});
    };
    await page.route('**/functions/v1/assist',route);
    const workAtStart=rows.length;
    await click('Luna');
    const result=panel.locator('.wa-result');
    const ask=async text=>{
      await requestTree.fill(text);await requestTree.press('Enter');
      await panel.getByRole('log').getByText('You · '+text,{exact:true}).last().waitFor({timeout:15000});
    };
    await page.evaluate(()=>{
      window.SpeechRecognition=class{
        start(){window.mockDictation=this;}
        stop(){this.onend?.();}
        abort(){this.onend?.();}
      };
      window.speechSynthesis.speak=u=>{u.onend?.();};
    });
    const speak=async transcript=>{
      const rail=panel.locator('.wa-panel');
      await rail.getByRole('button',{name:'Talk',exact:true}).click({timeout:7000});
      await page.evaluate(words=>window.mockDictation.onresult({resultIndex:0,results:[{0:{transcript:words},isFinal:true,length:1}]}),transcript);
      await rail.getByRole('button',{name:'Stop & send'}).click({timeout:7000});
      await rail.getByRole('log').getByText('You · '+(transcript==='Save it'?'Save it.':transcript),{exact:true}).waitFor({timeout:12000});
    };
    await ask('Help me think through a lever tree for release delays on Press 4. Do not create anything yet.');
    // The browser may leave the synthesis engine paused after a previous session.
    await page.evaluate(()=>{
      const synth=window.speechSynthesis;
      Object.defineProperty(synth,'paused',{configurable:true,get:()=>!window.audioResumed});
      synth.resume=()=>{window.audioResumed=true;};
      synth.speak=u=>{
        window.workspaceVolume=u.volume;
        if (window.audioResumed)u.onerror?.({error:'audio-busy'});
      };
    });
    const rail=panel.locator('.wa-panel');
    await rail.getByRole('button',{name:'Read aloud',exact:true}).click();
    await rail.getByText(/Voice playback failed/).waitFor({timeout:5000});
    assert.equal(await page.evaluate(()=>window.workspaceVolume),1);
    await rail.getByRole('button',{name:'Mute',exact:true}).click();
    await page.evaluate(()=>{window.speechSynthesis.speak=u=>{u.onend?.();};});
    await rail.getByRole('button',{name:'Read aloud',exact:true}).click();
    await rail.getByText(/Voice playback failed/).waitFor({state:'hidden'});
    console.log('PASS browser voice resumes at full level, reports failure and retries');
    await speak('Correction, Press 6. Only the late shift. Use the release checklist.');
    assert.equal(rows.length,workAtStart);
    await ask('Make that lever tree.');
    assert.equal(calls.length,3);
    const brief=calls[2][0].text;
    assert.match(brief,/release delays[\s\S]+Press 6.*late shift/);
    assert.doesNotMatch(brief,/second shift|PRIVATE|SECRET PRESS/);
    assert.match(await result.textContent(),/Press 6 release checks/);
    await ask('Change the first step to signing the checklist');
    assert.match(await result.textContent(),/signs the release checklist/);
    assert.equal(rows.length,workAtStart);
    await speak('Save it?');
    assert.equal(rows.length,workAtStart);
    await speak('Save it');
    await result.getByText('Lever Trees · Saved').waitFor({timeout:12000});
    await result.locator('summary').click();
    await ask('Save the tree');
    assert.equal(rows.length,workAtStart+1);
    const first=rows.find(s=>s.title==='Release delays');
    assert.deepEqual(first.plan.actions,[]);
    assert.doesNotMatch(JSON.stringify(first),/Press 4|Make that lever tree|second shift/);
    assert.match(JSON.stringify(first),/Press 6/);
    const originalStep=first.plan.steps[0].id;
    const other={...structuredClone(first),id:randomUUID(),title:'Planned stops'};
    rows.push(other);
    const e={...structuredClone(first),id:randomUUID(),title:'Evidence',plan:{actions:[],steps:[],collection:{type:'evidence',title:'Evidence',entries:[{name:'delivery.png',key:'upload|sample',at:1,file:{name:'delivery.png',id:'sample',size:6},kind:'Upload',excerpt:''}]}}};
    rows.push(e);
    await page.reload();await workspaceDoor(page);await click('Luna');
    await ask('Reopen lever tree');
    const choices=panel.getByLabel('Choose saved work');
    await choices.waitFor({timeout:10000});
    assert.match(await choices.textContent(),/Release delays/);
    await ask('Release delays');
    assert.equal(calls.length,4);
    assert.match(await result.textContent(),/Release delays/);
    await ask('Add a check of release times on matched runs');
    assert.equal(first.plan.steps.length,1);
    await ask('Save the changes');
    await result.getByText('Lever Trees · Saved').waitFor({timeout:12000});
    assert.equal(first.plan.steps[0].id,originalStep);
    assert.equal(first.plan.steps.length,2);
    assert.equal(first.revision,2);
    assert.equal(other.revision,1);
    assert.equal(rows.length,workAtStart+3);
    await ask('Create a workstream called Verify release');
    await ask('Ask Morgan to observe a matched run');
    assert.equal(rows.length,workAtStart+3);
    assert.match(await result.textContent(),/Morgan/);
    await ask('Save the workstream');
    await result.getByText('My work · Saved').waitFor({timeout:12000});
    assert.equal(rows.length,workAtStart+4);
    assert.equal(rows.find(s=>s.title==='Verify release').plan.actions[0].who,'Morgan');
    assert.equal(first.plan.actions.length,0);
    await ask('Reopen lever tree Release delays');
    const compound={reply:'Proposed second condition',edits:[
      {op:'add',at:'root',text:'Shift handover is verified',children:['Check the release checklist together']}
    ],links:[{kind:'finding',name:'delivery.png',at:'2'},{kind:'dependency',name:'Verify release',at:'2.1',action:1}],combine:'Release review'};
    replies.push({...compound,links:[...compound.links,{kind:'finding',name:'Nonexistent.png',at:'2'}]});
    await ask('Add the second condition and attach delivery.png and Nonexistent.png.');
    assert.match(await panel.getByRole('log').textContent(),/couldn’t match/);
    assert.doesNotMatch(await result.textContent(),/Shift handover is verified/);
    assert.equal(first.revision,2);
    replies.push(compound);
    await ask('Add a handover condition. Attach delivery.png to it, link action 1 from Verify release to its step and make a brief from it all.');
    assert.match(await result.textContent(),/Shift handover is verified/);
    assert.match(await result.textContent(),/Release review/);
    assert.equal(first.revision,2);
    await ask('Save it.');
    await result.getByText('Lever Trees · Saved').waitFor({timeout:12000});
    assert.equal(first.revision,3);
    const second=first.plan.conditions[1];
    assert.equal(first.plan.evidenceLinks[second.id].length,1);
    const file=rows.flatMap(r=>r.plan.collection?.type==='evidence'?r.plan.collection.entries:[]).find(f=>f.name==='delivery.png');
    assert.deepEqual(first.plan.evidenceLinks[second.id],[file.key]);
    const dependency=rows.find(s=>s.title==='Verify release');
    assert.deepEqual(first.plan.dependencies,[{node:first.plan.steps.find(s=>s.condition===second.id).id,stream:dependency.id,task:dependency.plan.actions[0].id}]);
    assert.equal(first.plan.actions.length,0);
    const pack=first.plan.materials[0];
    assert.equal(pack.origin.links,2);
    assert.equal(pack.pages[2].heading,second.text);
    assert.doesNotMatch(JSON.stringify(pack),/Morgan|delivery.png|upload\||PRIVATE|Nonexistent/);
    await result.locator('summary').filter({hasText:'Release review'}).click();
    await result.evaluate(el=>el.scrollIntoView({block:'start'}));
    const downloading=page.waitForEvent('download');
    await result.getByRole('button',{name:'Document',exact:true}).click();
    const doc=await readFile(await (await downloading).path(),'utf8');
    assert.match(doc,/Shift handover is verified/);
    assert.doesNotMatch(doc,/Morgan|delivery.png|upload\||PRIVATE/);
    const powerpoint=page.waitForEvent('download');
    await result.getByRole('button',{name:'PowerPoint',exact:true}).click();
    const ppt=await readFile(await (await powerpoint).path());
    const deck=unzipSync(new Uint8Array(ppt));
    assert.match(strFromU8(deck['ppt/slides/slide3.xml']),/Shift handover is verified/);
    const beforeBrief=calls.length;
    await result.getByRole('button',{name:'Draft strategy brief'}).click();
    await result.getByText(/Strategy brief .*Review draft/).waitFor({timeout:10000});
    assert.equal(first.revision,3);
    await ask('Save it');
    await result.getByText('Lever Trees · Saved').waitFor({timeout:12000});
    assert.equal(calls.length,beforeBrief);
    assert.equal(first.revision,4);
    const strategy=first.plan.materials[0];
    assert.equal(strategy.origin.revision,4);
    assert.equal(first.plan.materials[1].id,pack.id);
    assert.match(strategy.pages[2].body,/No assessment recorded\n1 finding link\nOutstanding dependencies · 1 of 1/);
    assert.match(strategy.pages[2].question,/outstanding step/);
    assert.doesNotMatch(JSON.stringify(strategy),/Morgan|delivery.png|upload\||PRIVATE/);
    assert.equal(first.plan.actions.length,0);
    console.log('PASS strategy from saved tree, no model call, no implied progress or new actions');
    await ask('Close draft');
    const pages=[{heading:'Look at the release',body:'Compare handover times.',question:'Who confirms the check?'}];
    replies.push({reply:'Draft',material:{title:'Handover lesson',pages}});
    await ask('Make a standalone training document for handovers');
    await ask('Save the document');
    await result.getByText('Documents · Saved').waitFor({timeout:12000});
    const lesson=rows.find(s=>s.plan.collection?.type==='studio');
    assert.equal(lesson.plan.actions.length,0);
    await page.reload();await workspaceDoor(page);await click('Luna');
    await ask('Reopen document Handover lesson');
    replies.push({reply:'Update',material:{title:'Handover lesson',pages:[{...pages[0],body:'Check the log with the next shift.'}]}});
    await ask('Use the log from the next shift instead');
    assert.match(calls.at(-1)[0].text,/Compare handover times/);
    await ask('Save the changes');
    await result.getByText('Documents · Saved').waitFor({timeout:12000});
    assert.equal(lesson.revision,2);
    assert.equal(lesson.plan.materials.length,2);
    assert.equal(lesson.plan.materials[1].pages[0].body,'Compare handover times.');
    // A new subject, an explicit correction, an unselected page and a trainer key.
    await ask('Close draft');
    {
    replies.push('An unsupported diagnosis needs checking.','Compare the event order.',{reply:'Draft',material:{title:'Die release decision',pages:[
      {heading:'Check the release delay before replacing the clamp',
       body:'Press 12 lost 28 minutes at die release. The team suspects a slow clamp. A wait for sign-off was also reported. The log does not separate those intervals.',
       steps:['Match the die and product','Time the sign-off wait','Time the clamp cycle','Compare the same events'],
       question:'Does the delay occur before sign-off or during the clamp cycle? Verify the event order before recommending a change.'},
      {heading:'Record one row per comparable release',
       body:'Use one clock. Record the sign-off and the start and end of the clamp cycle separately. Leave unobserved times blank. Keep all approved controls in place.',
       columns:['Die ID','Product','Request time','Sign-off time','Clamp start','Clamp end','First good part'],
       question:'Compare matching runs only. Check overlapping intervals before adding any lost time.',
       answer:'TRAINER RESPONSE ONLY'},
      {heading:'Private preparation',body:'For internal review',columns:['PRIVATE FIELD','Note']}
    ]}});
    const beforeStudy=JSON.stringify(rows);
    await ask('Press 12 lost 48 minutes at die release. The team suspects a slow clamp. How should I investigate?');
    await ask('Correction, the stop log shows 28 minutes. We waited for a signed release. Compare the sign-off with the clamp cycle.');
    await ask('Turn that into a client brief with a plan and a simple check sheet.');
    const handoff=calls.at(-1)[0].text;
    assert.match(handoff,/Press 12 lost 48 minutes[\s\S]*Correction, the stop log shows 28 minutes/);
    assert.match(handoff,/one row per observation/);
    assert.match(handoff,/corrected finding/);
    assert.doesNotMatch(handoff.split("\n").at(-1),/unsupported diagnosis|trainer key|PRIVATE|coating|handover lesson/i);
    assert.equal(JSON.stringify(rows),beforeStudy);
    await ask('Save the document');
    await result.getByText('Documents · Saved').waitFor({timeout:12000});
    const pack=rows.find(s=>s.title==='Die release decision');
    assert.equal(pack.plan.actions.length,0);
    assert.match(pack.plan.materials[0].pages[0].body,/28 minutes/);
    assert.doesNotMatch(JSON.stringify(pack.plan.materials),/48 minutes|unsupported diagnosis/);
    assert.match(pack.plan.materials[0].pages[1].body,/clamp cycle/);
    assert.match(handoff,/"steps"/);
    assert.match(handoff,/"columns"/);
    assert.equal(pack.plan.materials[0].pages[1].columns.length,7);
    const saved=JSON.stringify(rows);
    await page.reload();await workspaceDoor(page);await click('Luna');
    await ask('Reopen document Die release decision');
    await result.locator('summary').filter({hasText:'Die release decision'}).click();
    const press=name=>result.getByRole('button',{name,exact:true}).click();
    await press('Prepare client copy');
    await result.getByLabel('Client title').fill('Press 12  ·  Die release study');
    const choose=n=>result.getByRole('checkbox',{name:new RegExp('Include '+n+' ·')});
    await choose(1).check();await choose(2).check();
    const confirm=result.getByRole('button',{name:/Approve client copy/});
    assert.match(await result.getByRole('dialog').innerText(),/Clamp start/);
    await confirm.click();
    const popup=page.waitForEvent('popup');
    await press('Open client view');
    const view=await popup;
    await view.locator('table').waitFor();
    assert.equal(await view.locator('ol li').count(),4);
    assert.equal(await view.locator('tbody td').count(),70);
    assert.equal(await view.locator('tbody td').evaluateAll(cells=>cells.every(c=>!c.textContent)),true);
    assert.equal(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.doesNotMatch(await view.content(),/PRIVATE FIELD|TRAINER RESPONSE ONLY|48 minutes/);
    const {PDFDocument}=await import('pdf-lib');
    const paper=await view.pdf({preferCSSPageSize:true,printBackground:true});
    const pdf=await PDFDocument.load(paper);
    assert.equal(pdf.getPageCount(),2);
    assert.ok(pdf.getPages().every(p=>Math.abs(p.getWidth()-1191)<3 && Math.abs(p.getHeight()-842)<3));
    await view.close();
    const download=async name=>{
      const event=page.waitForEvent('download');
      await press(name);
      return readFile(await (await event).path());
    };
    const html=(await download('Client document')).toString();
    assert.match(html,/<table>/);
    assert.doesNotMatch(html,/PRIVATE FIELD|TRAINER RESPONSE ONLY/);
    const presentation=await download('Client PowerPoint');
    const archive=unzipSync(new Uint8Array(presentation));
    const xml=n=>strFromU8(archive['ppt/slides/slide'+n+'.xml']);
    assert.match(xml(1),/Time the sign-off wait/);
    assert.match(xml(2),/<a:tbl>/);
    assert.equal(xml(2).match(/<a:tc>/g)?.length,35);
    assert.match(xml(2),/First good part/);
    for(const bytes of Object.values(archive))assert.doesNotMatch(strFromU8(bytes),/PRIVATE FIELD|TRAINER RESPONSE ONLY/);
    await press('Change selection');await choose(2).uncheck();await confirm.click();
    assert.doesNotMatch((await download('Client document')).toString(),/<table>|Clamp start/);
    await press('Back to private edition');
    assert.equal(JSON.stringify(rows),saved);
    console.log('PASS approved strategy, ten writing rows and editable table, withdrawn page excluded');
    console.log('PASS discussion to corrected client brief with a usable check, no automatic actions');
    await ask('Close draft');
    }
    const title='Coating trial · trainer briefing';
    const coating=[
      {heading:'Pinholes on booth 4',body:'9 of 180 panels showed pinholes. The prior log recorded 3 of 180.',question:'Were the two lots comparable?',answer:'FACILITATOR ONLY · Confirm the lot identifiers.'},
      {heading:'Private preparation',body:'RESTRICTED · Check my negotiating limits.'},
      {heading:'Separate the possible causes',body:'A different substrate batch or inspection lighting could explain the change. Neither has been confirmed.',question:'Did both shifts inspect under the same lighting?'},
      {heading:'Check before changing the process',body:'Compare matched panels from both lots under the agreed lighting. Keep approved settings unchanged.',question:'Does the difference follow the batch?'},
    ];
    replies.push({reply:'Proposed lesson',material:{title,pages:coating}});
    await ask('Prepare a training document on coating pinholes for the shift handover. Keep my preparation on a separate page.');
    assert.doesNotMatch(calls.at(-1)[0].text,/Press 12|clamp cycle|signed release/);
    await ask('Save the document');
    await result.getByText('Documents · Saved').waitFor({timeout:12000});
    const study=rows.find(s=>s.title===title);
    const firstEdition=structuredClone(study.plan.materials[0]);
    const revised=structuredClone(coating);
    revised[0].body='6 of 180 panels showed pinholes. The prior log recorded 3 of 180.';
    replies.push({reply:'Updated count',material:{title,pages:revised}});
    await ask('Correction, six panels on booth four, not nine. Keep the denominator, other pages and trainer key.');
    assert.match(calls.at(-1)[0].text,/9 of 180/);
    await ask('Save the changes');
    await result.getByText('Documents · Saved').waitFor({timeout:12000});
    assert.equal(study.revision,2);
    assert.deepEqual(study.plan.materials[1],firstEdition);
    const unchanged=JSON.stringify(rows);
    const reference=study.plan.materials[0].id.replace(/-/g,'').slice(0,8).toUpperCase();
    await result.locator('summary').filter({hasText:title}).click();
    const press=name=>result.getByRole('button',{name,exact:true}).click();
    await press('Prepare client copy');
    const approve=result.getByRole('button',{name:/Approve client copy/});
    assert.ok(await approve.isDisabled());
    await result.getByLabel('Client title').fill('Coating quality review');
    for(const i of [4,1,3])await result.getByRole('checkbox',{name:new RegExp('Include '+i+' ·')}).check();
    await approve.click();
    const privateText=/FACILITATOR ONLY|RESTRICTED|Private preparation|trainer briefing|9 of 180|negotiating limits/i;
    const allowed=text=>{
      assert.doesNotMatch(text,privateText);
      assert.match(text,/Coating quality review/);
      assert.match(text,/Revision 2/);
      assert.ok(text.includes(reference));
      assert.match(text,/6 of 180/);
      assert.ok(text.indexOf('Pinholes on booth')<text.indexOf('Separate the possible causes'));
      assert.match(text,/Does the difference follow the batch/);
    };
    const popup=page.waitForEvent('popup');
    await press('Open client view');
    const view=await popup;
    await view.locator('main').waitFor();
    allowed(await view.content());
    assert.equal(await view.evaluate(()=>window.opener===null&&document.documentElement.scrollWidth<=innerWidth+1),true);
    const {PDFDocument}=await import('pdf-lib');
    const pdf=await PDFDocument.load(await view.pdf({preferCSSPageSize:true,printBackground:true}));
    assert.equal(pdf.getPageCount(),1);
    const size=pdf.getPage(0).getSize();
    assert.ok(Math.abs(size.width-1191)<3 && Math.abs(size.height-842)<3);
    await view.close();
    const download=async name=>{
      const event=page.waitForEvent('download');
      await press(name);
      return readFile(await (await event).path());
    };
    allowed((await download('Client document')).toString());
    const archive=unzipSync(new Uint8Array(await download('Client PowerPoint')));
    for(const bytes of Object.values(archive))assert.doesNotMatch(strFromU8(bytes),privateText);
    const texts=[1,2,3].map(n=>strFromU8(archive['ppt/slides/slide'+n+'.xml']));
    assert.equal(archive['ppt/slides/slide4.xml'],undefined);
    assert.ok(texts.every(x=>x.includes('<a:t>')&&x.includes(reference)));
    allowed(texts.join(' '));
    await press('Change selection');
    await result.getByRole('checkbox',{name:/Include 3 ·/}).uncheck();
    assert.equal(await result.getByRole('button',{name:'Client PowerPoint'}).count(),0);
    await press('Cancel');
    await result.getByRole('dialog',{name:'Client copy'}).waitFor({state:'hidden'});
    assert.equal(JSON.stringify(rows),unchanged);
    console.log('PASS revised client edition, isolated A3 page, editable slides without private notes, original preserved');
    await page.reload();await workspaceDoor(page);await click('Documents');
    const creations=panel.getByLabel('Workspace creations');
    const earlier=creations.locator('details').filter({has:page.locator('summary').filter({hasText:/Release review · Release delays/})});
    await earlier.locator(':scope > summary').click({timeout:12000});
    await earlier.getByRole('button',{name:'Prepare client copy'}).waitFor({timeout:10000});
    assert.match(await earlier.textContent(),/Revision 3/);
    const current=creations.locator('summary').filter({hasText:/Strategy brief · Release delays/});
    await current.waitFor({timeout:10000});
    assert.match(await current.textContent(),/Revision 4/);
    assert.match(await creations.textContent(),/Check the log with the next shift/);
    console.log('PASS atomic tree, finding, action, combined brief, HTML and PowerPoint download, standalone document editions and Documents reload');
    assert.equal(replies.length,0);
    assert.ok(await t.wide()<=0);
    await page.unroute('**/functions/v1/assist',route);
    await page.reload();await workspaceDoor(page);await click('Lever Trees');
    await panel.getByRole('group',{name:/Release delays/}).getByRole('button',{name:/Evidence for/}).waitFor({timeout:12000});
    // Decision criteria must appear before the provider responds, and travel
    // into the saved, editable draft when the reply omits both calculations.
    await click('Luna');
    let count=0,complete;
    const delayed=new Promise(resolve=>{complete=resolve});
    const prior=rows.length;
    await page.route('**/functions/v1/assist',async r=>{
      const body=r.request().postDataJSON();
      const sent=body.turns.map(t=>t.text).join('');
      const tree=++count===2;
      assert.equal(body.workspace,tree?'tree':'discussion');
      assert.equal(body.stream,true);
      assert.match(sent,/80 accepted bottles per available hour/);
      assert.match(sent,/£2\.25 maximum variable cost/);
      if(!tree)await delayed;
      const answer=tree?JSON.stringify({title:'Bottling decision',purpose:'Decide on supply',branches:[
        {condition:'Output is sustainable',steps:['Measure the trial.']},
        {condition:'Contribution meets target',steps:['Check the variable cost.']}
      ]}):'Consider the trial first.';
      await r.fulfill({json:{ok:true,reply:answer}});
    });
    const offer='Help me think about a lever tree. Demand is 600 bottles per shift. We have 7.5 hours per shift. We charge £3.10 per bottle and need 85p contribution per bottle.';
    await requestTree.fill(offer);await requestTree.press('Enter');
    const checks=panel.getByRole('region',{name:'Decision checks'});
    await checks.getByText(/80 accepted bottles/).waitFor({timeout:6000});
    assert.match(await checks.innerText(),/£2\.25 maximum variable cost/);
    assert.equal(rows.length,prior);
    complete();
    await panel.getByRole('log').getByText(/Consider the trial first/).waitFor();
    await ask('Make that lever tree.');
    assert.match(await result.textContent(),/80 accepted bottles/);
    assert.match(await result.textContent(),/£2\.25 maximum variable cost/);
    assert.equal(rows.length,prior);
    await ask('Save it');
    await result.getByText('Lever Trees · Saved').waitFor();
    assert.equal(count,2);
    const bottled=rows.find(r=>r.title==='Bottling decision');
    assert.deepEqual(bottled.plan.actions,[]);
    assert.match(bottled.plan.steps[0].what,/80 accepted bottles/);
    assert.match(bottled.plan.steps[1].what,/£2\.25/);
    assert.ok(await t.wide()<=0);
    console.log('PASS decision checks before reply and on saved commercial tree');
    await ask('Close draft');
    await page.unroute('**/functions/v1/assist');
    const sent=[];
    await page.route('**/functions/v1/assist',async r=>{
      const body=r.request().postDataJSON();
      sent.push(body.turns.map(t=>t.text).join(''));
      const reply=body.workspace==='tree'?JSON.stringify({title:'Revised supply',purpose:'Verify the revised order',branches:[
        {condition:'Output is sustainable',steps:['Measure the trial.']},
        {condition:'Contribution meets target',steps:[sent.length===3?'Maximum variable cost is £1.60.':'Check costs.']}
      ]}):'Review the new basis.';
      await r.fulfill({json:{ok:true,reply}});
    });
    await ask('Different customer. We have 8 hours a week.');
    assert.equal(sent.length,0);
    assert.equal(rows.length,prior+1);
    await ask('Discuss a lever tree for filling. We have orders for 900 tins a week. We have 20 hours a week. We charge £2 per tin and need 40p contribution per tin.');
    assert.match(await checks.innerText(),/£1\.60 maximum/);
    assert.doesNotMatch(sent[0],/600 bottles per shift/);
    await ask('The selling price has been withdrawn.');
    assert.match(await checks.innerText(),/What selling price/);
    assert.doesNotMatch(await checks.innerText(),/£1\.60/);
    await ask('Make that lever tree. Correction, 600 tins a week.');
    assert.equal(sent.length,3);
    assert.match(sent[2],/30 accepted tins/);
    assert.doesNotMatch(sent[2],/45 accepted tins|£1\.60/);
    assert.equal(rows.length,prior+1);
    await panel.getByRole('log').getByText(/proposed tree still used the old variable cost ceiling/).waitFor({timeout:7000});
    await ask('Make a lever tree for filling. We need 600 tins a week. We have 20 hours a week. Leave the price open.');
    assert.equal(sent.length,4);
    await ask('Save it');
    await result.getByText('Lever Trees · Saved').waitFor({timeout:12000});
    const revisedSupply=rows.find(r=>r.title==='Revised supply');
    assert.match(revisedSupply.plan.steps[0].what,/30 accepted tins/);
    assert.equal(revisedSupply.plan.steps[1].what,'Check costs.');
    assert.deepEqual(revisedSupply.plan.actions,[]);
    assert.match(bottled.plan.steps[1].what,/£2\.25/);
    console.log('PASS customer change stays local, price withdrawal and final volume correction reach only the new tree');
    await page.reload();await workspaceDoor(page);await click('Luna');
    await page.unroute('**/functions/v1/assist');
    let proposals=0;
    await page.route('**/functions/v1/assist',async r=>{
      const body=r.request().postDataJSON();
      proposals++;
      assert.equal(body.workspace,'tree');
      assert.doesNotMatch(JSON.stringify(body),/Revised supply|900 tins|PRIVATE SENTINEL/);
      await r.fulfill({json:{ok:true,reply:JSON.stringify({reply:'Proposed check',edits:[{op:'add',at:'1',text:'Check release with Engineering weekly.'}]})}});
    });
    const baseline=first.revision;
    await ask('Please add a weekly check to the Release delays lever tree under branch 1.');
    await result.getByText(/Check release with Engineering weekly/).first().waitFor({state:'attached',timeout:9000});
    assert.equal(proposals,1);
    assert.equal(first.revision,baseline);
    await ask('Save the changes');
    await result.getByText('Lever Trees · Saved').waitFor({timeout:12000});
    assert.equal(first.revision,baseline+1);
    assert.ok(first.plan.steps.some(s=>s.what==='Check release with Engineering weekly.'));
    assert.equal(revisedSupply.revision,1);
    console.log('PASS named edit without opening an editor, approval updates only the selected revision');
    console.log('PASS chat-only discussion, correction, draft, revision, save, reopen and edit in place. Separate private workstream. Simulated replies.');
    console.log('PASS simulated speech correction, tentative question, voice approval and typed resumption');
  }
} catch(e){console.error((await page.locator('body').innerText()).slice(-900));throw e;}
finally{await t.browser.close();}
