import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';

const t=await openApp({width:390,height:844,mobile:true});
const {page}=t;
try {
  await t.seed();
  await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    const {cacheBrand}=await import('/src/lib/brand.ts');
    cacheBrand({name:'Rowland Glew',business:'Streamline Synergy'});
    for (const [clientName,what] of [['Sample Bakery','Review dough weights'],['Sample Produce','Confirm tray yield']]) {
      await addCustomer(clientName);
      await db.putPaceTodo({id:crypto.randomUUID(),standalone:true,clientName,what,why:'Verify results',who:'Site lead',where:'Packing',when:'',due:'2020-01-01',state:'todo',createdAt:Date.now(),updatedAt:Date.now()});
    }
    setActiveClient('Sample Bakery');
  });
  await t.go('#/ai');
  const home=page.locator('[data-associate-home]');
  const panel=page.getByRole('dialog',{name:'My daily briefing'});
  const open=()=>home.getByRole('button',{name:/My daily briefing/}).first().tap();
  await home.locator('.associate-date').getByText('Sample Bakery',{exact:true}).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/Review dough weights|Confirm tray yield/);
  await open();
  await panel.getByText(/Review dough weights/).waitFor({timeout:12000});
  assert.doesNotMatch(await panel.innerText(),/Confirm tray yield/);
  await page.evaluate(async()=> (await import('/src/lib/activeClient.ts')).setActiveClient('Sample Produce'));
  await panel.waitFor({state:'hidden'});
  await home.locator('.associate-date').getByText('Sample Produce',{exact:true}).waitFor();
  await open();
  await panel.getByText(/Confirm tray yield/).waitFor();
  assert.doesNotMatch(await panel.innerText(),/Review dough weights/);
  await panel.getByText('Back to Luna').tap();
  assert.ok(await t.wide()<=0);
  await page.setViewportSize({width:1360,height:900});
  await open();
  await panel.getByText(/Confirm tray yield/).tap();
  await page.waitForURL(/#\/actions/);
  console.log('PASS two customers, hidden details, scoped actions, mobile and desktop');
} catch(e){console.error((await page.locator('body').innerText()).slice(-680));throw e;}
finally {await t.browser.close();}
