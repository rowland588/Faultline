/* A customer switch from another tab can land between following a chat link and hashchange.
 * Exercise both orders with same-name projects, a prior decision and a correction. Scripted replies only. */
import { openApp } from '../lib/tocBrowser.mjs';
import assert from 'node:assert/strict';

for (const width of [390, 1440]) {
  const t = await openApp({ width, height: 895, mobile: width === 390 });
  const { page } = t;
  try {
    page.setDefaultNavigationTimeout(120000);
    await t.seed();
    const names = ['Wye Sample', 'Vale Sample'];
    const plan = ['Bronze pilot', 'Quartz trial'];
    await page.evaluate(async ({ names, plan }) => {
      const db = await import('/src/db.ts');
      const { addCustomer } = await import('/src/lib/customers.ts');
      const { setActiveClient } = await import('/src/lib/activeClient.ts');
      const { newLunaFolder } = await import('/src/colleague/lunaFolder.ts');
      const { newConversation } = await import('/src/colleague/conversation.ts');
      for (const [i, client] of names.entries()) {
        await addCustomer(client);
        const at = Date.now() - 5 * 86400000;
        const folderId = 'ops-pilot-' + i;
        await db.putStudy(newLunaFolder({ id: folderId, at, name: 'Operations handover', client }));
        const chat = newConversation({ id: 'decision-' + i, at, name: 'Engineering handover', client, folderId });
        chat.facts.turns = [
          { id: 'idea' + i, kind: 'typed', who: 'You', at, text: plan[i] + '. We have two coaches for a parallel start in Production and Engineering.' },
          { id: 'reply' + i, kind: 'reply', who: 'Luna', at: at + 1000, text: 'Try two teams together with daily reviews.' },
        ];
        await db.putStudy(chat);
      }
      setActiveClient(names[0]);
    }, { names, plan });
    const saved = i => page.evaluate(async i => (await import('/src/db.ts')).getStudy('decision-' + i), i);
    const original = (await saved(1)).facts;
    const requests = [];
    const replies = ['Pilot Production first with one coach.', 'Keep the two coaches on parallel shifts.', 'One coach means starting in Production.'];
    await page.route('**/functions/v1/assist', async r => {
      const body = r.request().postDataJSON();
      if (body.task !== 'colleague') return r.fulfill({ json: { ok: false, why: 'fixture' } });
      requests.push(body);
      return r.fulfill({ json: { ok: true, reply: replies[requests.length - 1] } });
    });
    const switchTo = (client, id) => page.evaluate(({ client, id }) => {
      const key = 'faultline.client';
      const oldValue = localStorage.getItem(key);
      localStorage.setItem(key, client);
      if (id) location.hash = '#/ai?c=' + id;
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue: client, storageArea: localStorage }));
      return location.hash;
    }, { client, id });
    const correction = 'I need to correct that. We only have a single coach. Revise that recommendation.';
    await t.go('#/ai?c=decision-0');
    await page.reload();
    const turns = page.locator('.ai-turns:visible');
    for (const [index, i] of [0, 1, 0].entries()) {
      if (index === 1) {
        assert.equal(await switchTo(names[i], 'decision-1'), '#/ai?c=decision-1');
      } else if (index === 2) {
        assert.equal(await switchTo(names[i]), '#/ai');
        await page.locator('.ai-box:visible').first().waitFor();
        await t.go('#/ai?c=decision-0');
        await page.reload();
      }
      await turns.getByText(plan[i], { exact: false }).first().waitFor({ timeout: 60000 });
      assert.equal(await turns.getByText(plan[1 - i], { exact: false }).count(), 0);
      await page.locator('.ai-box:visible').first().fill(index === 0 ? correction : 'What did we decide about starting the pilot?');
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await turns.getByText(replies[index], { exact: false }).first().waitFor({ timeout: 40000 });
      const request = requests[index];
      assert.equal(request.conversationId, 'decision-' + i);
      assert.equal(request.client.toLowerCase(), names[i].toLowerCase());
      const text = JSON.stringify(request);
      assert.ok(text.includes(plan[i]) && !text.includes(plan[1 - i]));
      assert.equal(text.includes('only have a single coach'), i === 0);
      if (!index) assert.deepEqual((await saved(1)).facts, original);
      const rec = await saved(i);
      assert.equal(rec.facts.folderId, 'ops-pilot-' + i);
      assert.equal(rec.facts.actions.length, 0);
      assert.equal(rec.facts.turns.filter(x => x.text === correction).length, i === 0 ? 1 : 0);
      assert.equal(rec.facts.turns.length, [4, 4, 6][index]);
      assert.equal(rec.facts.turns.at(-1).text, replies[index]);
      console.log('PASS scoped correction', width, index, rec.id, rec.facts.turns.length);
    }
    assert.equal(await switchTo(names[1], 'decision-0'), '#/ai');
    assert.equal(await switchTo(names[0], 'decision-1'), '#/ai');
    assert.equal(await switchTo(names[1], 'missing'), '#/ai');
    assert.equal(requests.length, 3);
    assert.equal((await saved(1)).facts.turns.at(-1).text, replies[1]);
  } finally {
    await t.browser.close();
  }
}
