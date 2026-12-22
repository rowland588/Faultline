// A consultant thinks through a plan without a workbook, production line or assigned task.
// Replies are synthetic: this proves ordinary chat, request context, and recovery, not model judgement.
import assert from 'node:assert/strict';
import { openApp } from '../lib/tocBrowser.mjs';

const initial = 'Help me decide how to improve our operational management system.';
const first = 'Start with a shared purpose and a pilot team. Parallel pilots may be difficult without enough coaching capacity.';
const correction = 'Actually, we have one consultant. Departments must work sequentially. Challenge that approach and revise the plan.';
const revised = 'One department at a time is sensible, but the interfaces still need cross-functional agreement.\n\n**Proposed rollout**\n- Agree the site purpose together.\n- Pilot Production and review the evidence.\n- Adapt the method for Engineering after the review.';
const followup = 'What would be a practical first team objective?';
const last = 'Agree a shared purpose and make the shift handover reliable. Test the handover with the team before asking another department to adopt it.';
for (const width of [390, 1440]) {
  const t = await openApp({width, height: 900, mobile: width === 390});
  const {page} = t;
  try {
    await t.seed();
    const id = 'strategic-consulting-' + width;
    await page.evaluate(async id => {
      const db = await import('/src/db.ts');
      const {newConversation} = await import('/src/colleague/conversation.ts');
      await db.putStudy(newConversation({id, at: Date.now(), name: 'Operational strategy'}));
    },id);
    const requests = [];
    await page.route('**/functions/v1/assist', async route => {
      const request = route.request().postDataJSON();
      requests.push(request);
      await route.fulfill({json:{ok:true, reply:[first,revised,last][requests.length-1] ?? 'Unexpected request'}});
    });
    await t.go('#/ai?c='+id);
    const send = async (text, reply) => {
      await page.locator('.ai-box:visible').first().fill(text);
      await page.getByRole('button',{name:'Send',exact:true}).click();
      await page.locator('.ai-turns:visible').getByText(reply, {exact:false}).first().waitFor({timeout:30000});
    };
    await send(initial,first);
    await send(correction,'Proposed rollout');
    assert.match(JSON.stringify(requests[1].turns), /Start with a shared purpose/);
    assert.match(JSON.stringify(requests[1].turns), /Departments must work sequentially/);
    const box = page.locator('.ai-box:visible').first();
    await box.fill(followup);
    await page.reload();
    await page.locator('.ai-turns:visible').getByText('Proposed rollout',{exact:false}).first().waitFor({timeout:30000});
    assert.equal(await box.inputValue(),'');
    await page.getByRole('button',{name:'Continue typing',exact:true}).click();
    assert.equal(await box.inputValue(),followup);
    assert.equal(requests.length,2);
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.locator('.ai-turns:visible').getByText(last,{exact:false}).first().waitFor({timeout:30000});
    assert.match(JSON.stringify(requests[2].turns), /Departments must work sequentially/);
    assert.match(JSON.stringify(requests[2].turns), /Pilot Production and review the evidence/);
    const facts = await page.evaluate(async id => (await (await import('/src/db.ts')).getStudy(id)).facts,id);
    assert.equal(facts.actions?.length ?? 0,0);
    assert.equal(facts.turns.filter(t=>t.kind==='reply').length,3);
    assert.ok(facts.turns.some(t=>t.text===correction));
    assert.ok(facts.turns.some(t=>t.text===last));
    assert.equal(requests.length,3);
    await page.reload();
    await page.locator('.ai-turns:visible').getByText(last,{exact:false}).first().waitFor({timeout:30000});
    assert.equal(await page.getByRole('button',{name:'Continue typing',exact:true}).count(),0);
    assert.equal(await box.inputValue(),'');
    assert.equal(requests.length,3);
    console.log(`PASS ${width}px: no-upload strategic chat, correction, readable draft, reload and follow-up with no confirmed action`);
  } finally { await t.browser.close(); }
}
