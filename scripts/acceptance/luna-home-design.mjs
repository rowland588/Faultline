// Start on ordinary Luna home. Only customer storage and assistant replies are simulated.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BASE,openApp} from '../lib/tocBrowser.mjs';
import {privateDrafts} from '../lib/returnPointFixture.mjs';

const request='Draw a whiteboard for branch 1.1 of the Shift basics Lever Tree.';
const clarification='Which lines, KPIs and units should go on the whiteboard?';
const labels='Mixing and Packing. Output (units) and Waste (kg).';
const revision='Add Downtime (min) to that board. Keep both lines and the existing measures.';
const lines=['Mixing','Packing'],kpis=['Output (units)','Waste (kg)'],updated=[...kpis,'Downtime (min)'];
const title='Shift performance whiteboard';
const material=measures=>({reply:'A blank row for each line.',material:{title,pages:[
  {heading:'Shift results',body:'Write the readings at handover.',question:'Which gap needs a response?',board:{lines,kpis:measures}},
]}});
const replies=[{reply:clarification},material(kpis),material(updated)],sent=[],writes=[];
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
  await privateDrafts(page);
  await (t.audit??page).evaluate(async()=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer('Sample Bakery');await addCustomer('Sample Produce');setActiveClient('Sample Bakery');
  });
  let switchOnLoad=false;
  await page.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='OPTIONS')return r.fulfill({status:204});
    const same=(row,key)=>query.get(key)==='eq.'+row[key];
    const scoped=rows.filter(row=>same(row,'owner_id')&&same(row,'customer'));
    if(req.method()==='GET'){
      if(query.get('select')==='*'){
        if(switchOnLoad){
          switchOnLoad=false;
          await page.evaluate(async()=>(await import('/src/lib/activeClient.ts')).setActiveClient('Sample Produce'));
        }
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
    const reply=replies[sent.length];
    sent.push(r.request().postDataJSON());
    return r.fulfill({json:{ok:true,reply:JSON.stringify(reply)}});
  });

  const input=page.locator('.ai-box:visible').first();
  const customer=name=>page.locator('[data-associate-home] .associate-date').getByText(name,{exact:true});
  const home=async(switchDuringLoad=false)=>{
    await t.go('#/ai');
    await customer('Sample Bakery').waitFor({timeout:140000});
    assert.equal(await page.locator('dialog.mw:visible').count(),0);
    await input.fill(request);
    switchOnLoad=switchDuringLoad;
    await page.getByRole('button',{name:'Send',exact:true}).click();
  };
  await home();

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
    assert.ok(context.question.includes(words));
    assert.doesNotMatch(JSON.stringify(call),/PRIVATE NOTE|Unrelated design|Produce only instruction/);
    assert.deepEqual(writes,[]);
    assert.deepEqual(rows,original);
    return context;
  };
  await log.getByText(clarification,{exact:false}).waitFor();
  await rail.getByText('Private · Sample Bakery',{exact:true}).waitFor();
  await checkTurn(request,1);
  assert.equal(await board.count(),0);
  assert.equal(await save.count(),0);

  const draft=async(words,measures,count)=>{
    await box.fill(words);await box.press('Enter');
    const context=await checkTurn(words,count);
    const grid=board.getByRole('table',{name:'Measures by line'});
    await grid.getByRole('columnheader',{name:measures.at(-1),exact:true}).waitFor();
    assert.deepEqual(await grid.getByRole('columnheader').allTextContents(),['Line',...measures]);
    assert.deepEqual(await grid.getByRole('rowheader').allTextContents(),lines);
    assert.deepEqual(await grid.getByRole('cell').allTextContents(),Array(lines.length*measures.length).fill(''));
    const follow=board.getByRole('table',{name:'Follow-up'});
    assert.deepEqual(await follow.getByRole('columnheader').allTextContents(),['Issue','Action','Owner','Check time']);
    // Document width misses a board that scrolls inside the dialog. Check wrapped text in its own cell too.
    const issues=await board.evaluate(async region=>{
      await document.fonts.ready;
      const problems=[],fragments=[];
      let left=0,right=document.documentElement.clientWidth;
      for(let el=region;el;el=el.parentElement){
        if(el!==region&&getComputedStyle(el).overflowX==='visible')continue;
        const start=el.getBoundingClientRect().left+el.clientLeft;
        left=Math.max(left,start);
        right=Math.min(right,start+el.clientWidth);
      }
      if(region.scrollWidth>region.clientWidth)problems.push('Board needs horizontal scrolling');
      for(const header of region.querySelectorAll('[role=columnheader],[role=rowheader]')){
        const label=header.textContent,cell=header.getBoundingClientRect();
        if(cell.left<left-1||cell.right>right+1)problems.push(label+' outside the visible board');
        const text=document.createRange();
        text.selectNodeContents(header);
        if(!text.getClientRects().length)problems.push(label+' hidden');
        for(const box of text.getClientRects()){
          if(box.left<cell.left-1||box.right>cell.right+1||box.top<cell.top-1||box.bottom>cell.bottom+1)
            problems.push(label+' outside its cell');
          for(const previous of fragments){
            const b=previous.box;
            if(box.left<b.right-1&&box.right>b.left+1&&box.top<b.bottom-1&&box.bottom>b.top+1)
              problems.push(label+' overlaps '+previous.label);
          }
          fragments.push({label,box});
        }
      }
      return problems;
    });
    assert.deepEqual(issues,[],'Whiteboard at '+width+'px: '+issues.join(', '));
    assert.ok(await t.wide()<=0);
    return context;
  };
  const first=await draft(labels,kpis,2);
  assert.ok(first.discussion.some(line=>line.includes(request)));
  assert.ok(first.discussion.some(line=>line.includes(clarification)));
  const change=await draft(revision,updated,3);
  assert.deepEqual(change.prior[0].board,{lines,kpis});

  await save.click();
  await log.getByText(/materials are also in Documents/).waitFor();
  assert.deepEqual(writes,[['PATCH',tree.id]]);
  assert.equal(sent.length,replies.length);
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
  console.log('PASS home to workspace, clarify, revise and save once on Sample Bakery / Shift basics / 1.1',width);

  // Hold the second workspace read until the active customer has changed.
  await page.goto('about:blank');
  await home(true);
  await customer('Sample Produce').waitFor();
  await page.locator('dialog.mw:visible').waitFor({state:'hidden'});
  assert.equal(await input.inputValue(),request);
  assert.equal(sent.length,replies.length);
  assert.deepEqual(writes,[['PATCH',tree.id]]);
  assert.deepEqual(other,original[2]);
  assert.deepEqual(t.errors,[]);
  console.log('PASS customer switch during workspace load keeps the home draft unsent',width);
}finally{await t.browser.close();}
