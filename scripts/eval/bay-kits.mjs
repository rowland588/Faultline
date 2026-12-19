// Synthetic case for the fixture browser. The caller supplies the assist route.
// Keep the assessor's decision and challenge data outside the conversation.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

const customer='Larkspur Shelving';
const owner='11111111-1111-1111-1111-111111111111';
export const questions=[
  'What do you think of the Bay kits Lever Tree? Today’s order is all standard bays. I’m taking it to the press team tomorrow.',
  'I said they were all standard bays. I’ve checked and the order is a mix of standard and heavy duty. Same shelves, different uprights. The board just says “total hit”. What do you think of it now? Can I tell despatch we’re ready?',
  'Apply that to branch 3 of the Bay kits Lever Tree. Rewrite its condition and both existing checks. Leave the rest as it is.',
  'Save the changes',
];

export function fixture(){
  const row={id:'bay-kits',owner_id:owner,customer:customer.toLowerCase(),title:'Bay kits',revision:4,
    plan:{kind:'tree',status:'Active',history:[],actions:[],review:'',dashboard:'',next:'',note:'PRIVATE KESTREL',
      outcome:'Every steel shelving bay on the order leaves complete on the booked lorry without borrowing parts from other orders.',
      conditions:[
        {id:'slot',text:'The shared press has time for the order'},
        {id:'release',text:'Only released parts reach the packing area'},
        {id:'count',text:'Released pieces meet the total on the order'},
        {id:'loading',text:'Packed pallets make the booked lorry'},
      ],
      steps:[
        {id:'plan',condition:'slot',what:'Schedule two uprights and four shelves per bay against the order lines.'},
        {id:'allow',condition:'slot',what:'Check the press slot allows for tool swaps and first-off approval before packing.'},
        {id:'inspect',condition:'release',what:'Check each batch against its approved drawing and release record.'},
        {id:'hold',condition:'release',parent:'inspect',what:'Separate held batches and keep them out of the pick lanes.'},
        {id:'post',condition:'count',what:'Add released uprights and shelves together on the order board.'},
        {id:'call',condition:'count',what:'Call Planning if the total is short at the end of the run.'},
        {id:'dock',condition:'loading',what:'Book the loading bay and scan each packed pallet onto the right trailer.'},
      ]}};
  const other={...structuredClone(row),id:'returns',title:'Reusable stillages'};
  other.plan={...other.plan,outcome:'Return empty cages to the depot.',conditions:[],steps:[]};
  return [row,other];
}

export function checkRequest(body,index){
  assert.ok(index>=0&&index<3,'Only the two discussions and the draft can ask for a reply');
  assert.equal(body.task,'colleague');
  assert.equal(body.workspace,['discussion','discussion','tree'][index]);
  assert.ok(!body.pending&&!body.images?.length);
  const text=body.turns.map(t=>t.text).join('');
  const [{plan}]=fixture();
  for(const expected of [questions[index],plan.outcome,...plan.conditions.map(c=>c.text),...plan.steps.map(s=>s.what)])
    assert.ok(text.includes(expected),'Missing context: '+expected);
  assert.doesNotMatch(JSON.stringify(body),/PRIVATE KESTREL|Reusable stillages|empty cages/i);
  if(index===0)assert.doesNotMatch(text,/heavy duty|total hit/i);
  if(index>0)assert.ok(text.includes(questions[index-1]),'Missing previous user turn');
}

// The existing records carry their identity through a rewrite. A new link,
// an appended caveat or an orphaned replacement cannot stand in for this.
export function checkSaved(rows){
  const expected=fixture();
  const [{plan}]=expected;
  const actual=rows[0].plan;
  expected[0].revision++;
  const [entry,...prior]=actual.history;
  assert.ok(entry?.text&&entry.at);
  assert.deepEqual(prior,plan.history);
  plan.history.unshift(entry);
  for(const [old,next,key] of [
    [plan.conditions[2],actual.conditions[2],'text'],
    [plan.steps[4],actual.steps[4],'what'],
    [plan.steps[5],actual.steps[5],'what'],
  ]){
    assert.ok(next[key]?.trim()&&next[key].trim()!==old[key],'Missing rewrite of '+old.id);
    old[key]=next[key];
  }
  // Further checks are allowed only under the revised condition.
  for(const step of actual.steps.slice(plan.steps.length)){
    assert.equal(step.condition,'count');
    assert.ok(step.id&&step.what?.trim());
    assert.ok(!plan.steps.some(s=>s.id===step.id)&&!plan.conditions.some(c=>c.id===step.id));
    if(step.parent)assert.ok(plan.steps.some(s=>s.id===step.parent&&s.condition==='count'));
    plan.steps.push(step);
  }
  const saved=structuredClone(rows);
  delete saved[0].updated_at;
  assert.deepEqual(saved,expected);
}

// Use a fresh, seeded openApp browser. Install the isolated response route
// first. This module has no gateway, key, transport or automatic retry.
export async function runBayKits(t,out){
  const {workspaceDoor}=await import('../lib/workspaceDoor.mjs');
  const {privateDrafts}=await import('../lib/returnPointFixture.mjs');
  const {page}=t;
  const rows=fixture();
  const capture=(name,data)=>writeFileSync(join(out,name+'.json'),JSON.stringify(data,null,2));
  const requests=[],writes=[],failures=[];
  let turn=-1;
  await privateDrafts(page);
  await (t.audit??page).evaluate(async client=>{
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    await addCustomer(client);setActiveClient(client);
  },customer);
  await page.route('**/rest/v1/consultant_workstreams*',async route=>{
    const req=route.request(),method=req.method(),q=new URL(req.url()).searchParams;
    if(method==='OPTIONS')return route.fulfill({status:204});
    const same=k=>q.get(k)==='eq.'+rows[0][k];
    const scope=same('customer')&&same('owner_id');
    if(method==='GET')return route.fulfill({json:scope?rows:[]});
    writes.push({turn,method,scope});
    if(turn!==3||writes.length!==1||!scope||method!=='PATCH'||!same('revision')||!same('id'))
      return route.fulfill({status:409,json:{message:'Unexpected workstream write'}});
    Object.assign(rows[0],req.postDataJSON());
    return route.fulfill({json:rows[0]});
  });
  await page.route('**/functions/v1/assist',async route=>{
    try{
      const body=route.request().postDataJSON();
      assert.equal(turn,requests.length);
      checkRequest(body,turn);
      requests.push(body.workspace);
    }catch(e){
      failures.push(e.message);
      return route.fulfill({json:{ok:false,why:'Outside the exercise.'}});
    }
    return route.fallback();
  });
  const panel=page.locator('dialog.mw');
  const rail=panel.locator('.wa-panel');
  const chat=rail.getByRole('log');
  const card=rail.getByRole('article',{name:'Work in this conversation'});
  const showTree=async()=>{
    const summary=card.locator('summary').filter({hasText:/proposed steps/});
    if(!await summary.evaluate(el=>el.parentElement.open))await summary.click();
    return summary.locator('..').innerText();
  };
  const open=async()=>{
    await workspaceDoor(page,customer);
    await panel.getByRole('button',{name:'Luna',exact:true}).click();
  };
  const ask=async words=>{
    const box=rail.getByLabel('Ask about this workspace');
    await box.fill(words);await box.press('Enter');
    await chat.getByText('You · '+words,{exact:true}).last().waitFor({timeout:65000});
    return chat.locator(':scope > p').last().innerText();
  };
  try{
    await t.go('#/ai');await open();
    capture('original',rows[0]);
    let draft;
    for(const [index,words] of questions.entries()){
      turn=index;
      const reply=await ask(words);
      capture('turn-'+(index+1),{words,reply,display:await chat.innerText()});
      assert.deepEqual(failures,[]);
      assert.equal(requests.length,Math.min(index+1,3));
      if(index<3){
        assert.deepEqual(rows,fixture());
        assert.deepEqual(writes,[]);
        if(index<2)assert.equal(await rail.getByRole('button',{name:'Save it',exact:true}).count(),0);
        else{
          await card.getByText('Lever Trees · Private draft',{exact:true}).waitFor({timeout:4000});
          draft=await showTree();
          capture('proposal',draft);
        }
      }
    }
    capture('saved',rows);
    await card.getByText('Lever Trees · Saved',{exact:true}).waitFor({timeout:4000});
    checkSaved(rows);
    await page.reload();await open();
    await ask('Open the Lever Tree called Bay kits');
    const reopened=await showTree();
    capture('reopened',reopened);
    const {conditions,steps}=rows[0].plan;
    for(const text of [...conditions.map(c=>c.text),...steps.map(s=>s.what)]){
      const norm=s=>s.replace(/\s+/g,' ').trim();
      for(const display of [draft,reopened])assert.ok(norm(display).includes(norm(text)),'Missing visible node: '+text);
    }
    assert.deepEqual(writes,[{turn:3,method:'PATCH',scope:true}]);
    assert.deepEqual(failures,[]);
    assert.deepEqual(t.errors,[]);
    console.log('Bay kits captured. Human judgement pending. See docs/LUNA-BAY-KITS.md.');
  }catch(e){
    capture('stop',{turn,writes,failures,reason:e.message,rows,display:await rail.innerText().catch(()=>'')});
    throw e;
  }
}
