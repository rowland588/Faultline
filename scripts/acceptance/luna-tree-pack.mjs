import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {workspaceDoor} from '../lib/workspaceDoor.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

// Ordinary saved tree, no objective desk. Scripted replies test routing, editing and print, not model judgement.
const tree={id:randomUUID(),title:'Shift basics',revision:4,customer:'sample bakery',owner_id:'11111111-1111-1111-1111-111111111111',
  plan:{kind:'tree',status:'Active',history:[],next:'',review:'',dashboard:'',note:'PRIVATE NOTE',
    outcome:'Recurring stops stay resolved across shifts',
    conditions:[{id:'visible',text:'The team can see each repeat stop'},{id:'response',text:'Every stop gets a decision and a check'}],
    steps:[
      {id:'board',condition:'visible',what:'Post the gap on the shift board'},
      {id:'call',condition:'response',what:'Ask the duty manager for a decision'},
      {id:'transfer',condition:'response',parent:'call',what:'Hand the next check to the incoming lead'},
    ],
    actions:[{id:'mine',what:'PRIVATE ACTION',who:'PRIVATE OWNER',due:'',done:false}],
    materials:[{id:randomUUID(),title:'Earlier edition',pages:[{heading:'Earlier study',body:'PRIVATE STUDY',question:'',answer:''}]}],
  }};
const rows=[tree,{...structuredClone(tree),id:randomUUID(),title:'Unrelated design'}];
const original=structuredClone(rows);
const advice='Carry one issue ID from the shift board to the duty manager and back to the next shift.';
const request='Build me the shift meeting board, handover sheet and escalation log for these branches';
const revision='Add a reply deadline to the escalation log and keep the issue ID on every page.';
const title='Shift meeting pack';
const pages=[
  {heading:'Shift meeting board',body:'At shift start, read back each open issue and agree the first check.',
    columns:['Issue ID','Measure / unit','Target','Actual','Gap','Action','Owner','Due']},
  {heading:'Handover sheet',body:'The incoming lead reads back the next check and when it is due.',
    columns:['Issue ID','Open risk','Next check','Lead','Check time']},
  {heading:'Escalation log',body:'Ask the duty manager for a decision. Tell the team and check the result at the line.',
    columns:['Issue ID','Decision needed','Receiver','Answer','Team told','Line check'],question:'Did the stop recur?',answer:'TRAINER ONLY'},
];
// The first reply cannot place the handover. The person picks its nested step.
// The revision omits destinations, so links must follow the pages, not the order of the tree.
const first=pages.map((p,i)=>({...p,at:['1.1','2.99','2.1'][i]}));
const revised=structuredClone(pages);
revised[2].columns.splice(3,0,'Reply deadline');
const replies=[advice,
  JSON.stringify({reply:'Use the same issue ID throughout.',material:{title,pages:first}}),
  JSON.stringify({reply:'The escalation log now records the reply deadline.',material:{title,pages:[revised[2]]}})];
const sent=[],writes=[],reads=[];
const fields='id,owner_id,customer,revision,removed:plan->>deletedOn,collection_type:plan->collection->>type';
let hold,changed=false;
const width=Number(process.env.WIDTH)||390;
const t=await openApp({width,height:844,mobile:width===390});
const {page}=t;
try{
  await page.context().route(url=>url.origin!==new URL(BASE).origin,r=>r.abort());
  await t.seed();
  await privateDrafts(page);
  await (t.audit??page).evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');setActiveClient('Sample Bakery');
  });
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    const same=(row,key)=>query.get(key)==='eq.'+row[key];
    const scoped=rows.filter(row=>same(row,'owner_id')&&same(row,'customer'));
    if(req.method()==='GET'){
      const select=query.get('select');
      reads.push(select);
      if(select==='*')return r.fulfill({json:scoped});
      assert.equal(select,fields);
      const versions=scoped.map(({id,owner_id,customer,revision,plan})=>({
        id,owner_id,customer,revision:revision+(changed?1:0),removed:plan.deletedOn??null,collection_type:plan.collection?.type??null,
      }));
      if(hold){
        const wait=hold;
        hold=undefined;
        wait.started();
        await wait.release;
        return r.fulfill({json:versions}).catch(()=>{}); // The browser may already have cancelled this read.
      }
      return r.fulfill({json:versions});
    }
    const row=scoped.find(s=>same(s,'id')&&same(s,'revision'));
    writes.push([req.method(),row?.id]);
    if(req.method()!=='PATCH'||!row)return r.abort();
    Object.assign(row,req.postDataJSON());
    return r.fulfill({json:row});
  });
  await page.route('**/functions/v1/assist',async r=>{
    const body=r.request().postDataJSON(),reply=replies[sent.length];
    sent.push(body);
    return r.fulfill({json:{ok:true,reply}});
  });
  await t.go('#/ai');
  await workspaceDoor(page);
  const panel=page.locator('dialog.mw');
  const rail=panel.locator('.wa-panel');
  await panel.getByRole('button',{name:'Luna',exact:true}).click();
  const send=async words=>{
    const box=rail.getByLabel('Ask about this workspace');
    await box.fill(words);await box.press('Enter');
    await rail.getByRole('log').getByText('You · '+words,{exact:true}).waitFor({timeout:12000});
  };
  const context=i=>JSON.parse(sent[i].turns[0].text.split('\n').at(-1));
  await send('Open the Shift basics lever tree');
  await rail.getByText(/Opened “Shift basics”/).waitFor({timeout:6000});
  assert.equal(sent.length,0);
  await send('What do you think of the Shift basics lever tree?');
  assert.equal(sent[0].workspace,'discussion');
  assert.deepEqual(context(0).trees.map(x=>x.title),[tree.title]);
  await send(request);
  assert.equal(sent[1].workspace,'objective');
  const draft=context(1);
  assert.equal(draft.question,request);
  assert.equal(draft.objective,tree.title);
  assert.equal(draft.focus,'root');
  assert.equal(draft.prior,undefined);
  assert.ok(draft.discussion.some(line=>line.includes(advice)));
  assert.ok(draft.nodes.some(n=>n.at==='2.1.1'&&n.text===tree.plan.steps[2].what));
  const branch=i=>rail.getByLabel('Page '+i+' · Branch');
  const save=rail.getByRole('button',{name:'Save it',exact:true});
  await branch(2).waitFor({timeout:6000});
  assert.equal(await branch(2).inputValue(),'purpose');
  await save.click();
  await rail.getByText(/Choose a branch for each page/).last().waitFor({timeout:6000});
  assert.deepEqual(writes,[]);
  await branch(2).selectOption('transfer');
  // A changed edition blocks the request without losing the correction.
  const editor=rail.getByLabel('Ask about this workspace');
  const submit=rail.getByRole('button',{name:'Send',exact:true});
  const warning=rail.getByText(/Saved work changed or is unavailable/);
  changed=true;
  await editor.fill(revision);
  await submit.click();
  await warning.waitFor({timeout:6000});
  assert.equal(await editor.inputValue(),revision);
  assert.equal(sent.length,2);
  assert.deepEqual(writes,[]);

  // Stop during a pending check, then retry before its stale response arrives.
  let started,release;
  const began=new Promise(resolve=>{started=resolve;});
  hold={started,release:new Promise(resolve=>{release=resolve;})};
  await submit.click();
  await Promise.race([began,page.waitForTimeout(6000).then(()=>{throw Error('Revision check did not start');})]);
  await rail.getByRole('button',{name:/Working.*Stop/}).click();
  await submit.waitFor({timeout:2500});
  assert.equal(await editor.inputValue(),revision);
  assert.equal(await branch(2).inputValue(),'transfer');
  assert.equal(sent.length,2);
  changed=false;
  const priorReads=reads.length;
  await submit.click();
  release();
  await rail.getByRole('log').getByText('You · '+revision,{exact:true}).waitFor({timeout:12000});
  assert.equal(await warning.count(),0);
  assert.deepEqual(reads.slice(priorReads),[fields]);

  assert.equal(sent[2].workspace,'objective');
  assert.equal(context(2).question,revision);
  assert.deepEqual(context(2).prior.map(p=>[p.heading,p.at]),[
    ['Shift meeting board','1.1'],['Handover sheet','2.1.1'],['Escalation log','2.1']]);
  assert.doesNotMatch(JSON.stringify(sent),/PRIVATE (?:NOTE|ACTION|OWNER|STUDY)|Unrelated design|Earlier edition/);
  await rail.locator('.wa-visual-key').getByText(/Reply deadline/).waitFor({timeout:6000});
  assert.deepEqual(await Promise.all([1,2,3].map(i=>branch(i).inputValue())),['board','transfer','call']);
  assert.ok(await t.wide()<=0);
  assert.deepEqual(rows,original);
  assert.deepEqual(writes,[]);
  await save.click();
  await rail.getByText(/materials are also in Documents/).waitFor({timeout:9000});
  assert.deepEqual(writes,[['PATCH',original[0].id]]);
  assert.equal(tree.revision,5);
  assert.equal(tree.title,original[0].title);
  for(const key of ['kind','objective','conditions','steps','actions','note'])assert.deepEqual(tree.plan[key],original[0].plan[key]);
  assert.deepEqual(rows[1],original[1]);
  const [pack,...older]=tree.plan.materials;
  assert.deepEqual(older,original[0].plan.materials);
  assert.equal(pack.title,title);
  assert.deepEqual(pack.pages.map(p=>p.columns),revised.map(p=>p.columns));
  assert.equal(pack.origin.node,'purpose');
  assert.deepEqual(pack.origin.pages,[0,2,1].map((step,page)=>({
    page,node:tree.plan.steps[step].id,subject:tree.plan.steps[step].what})));

  await page.reload();
  await workspaceDoor(page);
  await panel.getByRole('button',{name:'Documents',exact:true}).click();
  const edition=panel.locator('.wa-library > details').filter({hasText:title});
  await edition.locator(':scope > summary').click({timeout:10000});
  await edition.getByRole('button',{name:'Prepare client copy'}).click();
  const picker=page.getByRole('dialog',{name:'Client copy'});
  const approve=picker.getByRole('button',{name:/Approve client copy/});
  assert.ok(await approve.isDisabled());
  assert.equal(await picker.locator('input:checked').count(),0);
  for(const i of [0,2])await picker.getByRole('checkbox',{name:'Include '+(i+1)+' · '+pages[i].heading}).check();
  await approve.click();
  const paper=page.context().waitForEvent('page',{timeout:12000});
  await picker.getByRole('button',{name:'Print A3'}).click();
  const sheet=await paper;
  await sheet.emulateMedia({media:'print'});
  await sheet.locator('main.sheet').last().waitFor();
  const copy=await sheet.locator('body').textContent();
  assert.match(copy,/Client copy/);
  assert.match(copy,/Shift meeting board/);
  assert.match(copy,/Escalation log/);
  assert.doesNotMatch(copy,/Handover sheet|incoming lead|TRAINER ONLY|PRIVATE|Shift basics|Unrelated design/);
  assert.deepEqual(await sheet.locator('thead').evaluateAll(tables=>tables.map(el=>Array.from(el.querySelectorAll('th'),th=>th.textContent))),
    [0,2].map(i=>['No.',...revised[i].columns]));
  const pdf=await sheet.pdf({preferCSSPageSize:true,printBackground:true});
  const info=execFileSync('pdfinfo',['-'],{input:pdf,encoding:'utf8'});
  assert.match(info,/Pages:\s+2\b/);
  assert.match(info,/Page size:.*A3/);
  const printed=execFileSync('pdftotext',['-raw','-','-'],{input:pdf,encoding:'utf8'}).replace(/\s+/g,'');
  assert.match(printed,/Shiftmeetingboard.*Escalationlog.*Replydeadline/i);
  assert.doesNotMatch(printed,/Handoversheet|incominglead|TRAINERONLY|PRIVATE|Shiftbasics|Unrelateddesign/i);
  assert.equal(sent.length,3);
  assert.equal(writes.length,1);
  assert.deepEqual(t.errors,[]);
  console.log('PASS saved Lever Tree, reviewed branch placement, revised shift pack, separate save and selected client print');
}finally{await t.browser.close();}
