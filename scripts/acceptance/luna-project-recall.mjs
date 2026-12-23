// A different chat in the same project, a week later. All model replies are scripted.
import assert from 'node:assert/strict';
import { openApp } from '../lib/tocBrowser.mjs';
import { openLunaConversations, startLunaChat } from '../lib/lunaContext.mjs';

for (const width of [390, 1440]) {
  const t = await openApp({ width, height: 900, mobile: width === 390 });
  const { page } = t;
  try {
    page.setDefaultTimeout(90000);
    await t.seed();
    const ownerId = '11111111-1111-1111-1111-111111111111';
    const original = 'We decided to start the rollout in both departments with two facilitators.';
    const corrected = 'Correction. Only Jo can facilitate. We agreed to pilot Dispatch alone on Tuesday.';
    await page.evaluate(async ({ ownerId, original, corrected }) => {
      const db = await import('/src/db.ts');
      const { newLunaFolder } = await import('/src/colleague/lunaFolder.ts');
      const { newConversation } = await import('/src/colleague/conversation.ts');
      const { addCustomer } = await import('/src/lib/customers.ts');
      const { setActiveClient } = await import('/src/lib/activeClient.ts');
      const at = Date.now() - 7 * 86400000;
      for (const client of ['Elm Sample', 'Ash Sample']) await addCustomer(client);
      for (const [i, client] of ['Elm Sample', 'Elm Sample', 'Ash Sample'].entries()) {
        const folderId = 'rollout-' + i;
        const folder = newLunaFolder({ id: folderId, at, name: 'Management system', client, ownerId });
        folder.facts.goal = i ? 'Excluded goal' : 'Reliable shift handover';
        await db.putStudy(folder);
        const chat = newConversation({ id: 'history-' + i, name: 'Pilot choice', at, client, ownerId, folderId });
        chat.facts.turns = [
          { id: 'old', at, kind: 'typed', who: 'You', text: i ? 'We decided on the excluded rollout.' : original },
          { id: 'suggestion', at: at+1000, kind: 'reply', who: 'Luna', text: 'We agreed to the invented rollout.' },
          { id: 'change', at: at+86400000, kind: 'typed', who: 'You', text: i ? 'Correction. Excluded site.' : corrected },
          { id: 'removed', at: at+86401000, kind: 'typed', who: 'You', text: 'Correction. We agreed to a struck rollout.', struck: true },
        ];
        await db.putStudy(chat);
      }
      setActiveClient('Elm Sample');
    }, { ownerId, original, corrected });
    const requests = [];
    await page.route('**/functions/v1/assist', async route => {
      const req = route.request().postDataJSON();
      if (req.task !== 'colleague') return route.fulfill({ json: { ok: false, why: 'fixture' } });
      requests.push(req);
      return route.fulfill({ json: { ok: true, reply: 'Discussion response ' + requests.length + '.' } });
    });
    const button = name => page.getByRole('button', { name, exact: true });
    const send = async text => {
      const index = requests.length;
      await page.locator('.ai-box:visible').first().fill(text);
      await button('Send').click();
      await page.locator('.ai-turns:visible').getByText('Discussion response ' + (index + 1) + '.', { exact: false }).first().waitFor({ timeout: 60000 });
      const req = requests[index];
      if (index < 3) assert.doesNotMatch(JSON.stringify(req), /excluded rollout|Excluded site|Excluded goal|invented rollout|struck rollout/);
      return req;
    };
    const saved = id => page.evaluate(async id => (await import('/src/db.ts')).getStudy(id), id);
    const before = (await saved('history-0')).facts;
    await t.go('#/ai?folder=rollout-0');
    await page.reload();
    await page.locator('.ai-box:visible').first().waitFor({ timeout: 90000 });
    const recall = await send('What did we decide about the rollout?');
    const chat = await saved(recall.conversationId);
    assert.equal(chat.facts.folderId, 'rollout-0');
    assert.ok(recall.focus.includes(corrected), 'Missing the later correction in project recall');
    assert.ok(recall.focus.includes(original) && recall.focus.includes('Pilot choice'));
    assert.equal(chat.facts.actions.length, 0);
    const local = await send('What did I say earlier in this chat?');
    assert.ok(!local.focus.includes(corrected));
    assert.deepEqual((await saved('history-0')).facts, before);
    console.log('PASS corrected decision in new project chat', width);

    await t.go('#/ai?folder=rollout-0&projectView=overview');
    const home = page.locator('.luna-project-home');
    const details = home.getByText('Project instructions', { exact: true });
    await details.click();
    const first = 'Discuss the Cedar approach before the pilot.';
    const revised = 'Challenge the Larch approach before the pilot.';
    for (const words of [first, revised]) {
      await button(words === first ? 'Add instructions' : 'Edit instructions').click();
      await home.getByLabel('Instructions for Luna').fill(words);
      await button('Save instructions').click();
      await home.getByText(words, { exact: true }).waitFor();
      assert.equal((await saved('rollout-0')).facts.instructions, words);
    }
    await page.reload();
    await details.click();
    await home.getByText(revised, { exact: true }).waitFor();
    assert.ok(await t.wide() <= 1);
    if (width === 1440) {
      const pdf = await t.pdfText(() => button('Download overview').click(), 'management-system');
      assert.match(pdf, /Reliable shift handover/);
      assert.doesNotMatch(pdf, /Cedar|Larch|Jo can facilitate|Excluded goal/);
    }
    await button('Back to chat').click();
    await startLunaChat(page);
    const work = await send('What would be a useful challenge to our management system design?');
    assert.notEqual(work.conversationId, recall.conversationId);
    assert.ok(work.focus.includes(revised) && !work.focus.includes(first));
    const next = await saved(work.conversationId);
    assert.equal(next.facts.folderId, 'rollout-0');
    assert.equal(next.facts.actions.length, 0);
    await openLunaConversations(page);
    await page.locator('[data-luna-folder-back]:visible').click();
    await page.locator('[data-project-id="rollout-1"]:visible').click();
    await page.locator('[data-luna-drawer]:visible').getByRole('button', { name: 'New chat', exact: true }).click();
    const other = await send('Which rollout did we agree on?');
    assert.ok(other.focus.includes('Excluded site'));
    assert.ok(!JSON.stringify(other).includes(revised) && !JSON.stringify(other).includes(corrected));
    assert.equal((await saved(other.conversationId)).facts.folderId, 'rollout-1');
    assert.deepEqual((await saved('history-0')).facts, before);
    console.log('PASS revised instructions in fresh chat, separate same-name project', width);
    // On a cold return, let the conversation load before the slower project list.
    // Hold only the IndexedDB list response. No delay in the New chat interaction.
    await page.addInitScript(()=>{
      const getAll=IDBObjectStore.prototype.getAll;
      let delayed=true;
      IDBObjectStore.prototype.getAll=function(...args){
        const req=getAll.apply(this,args);
        if(delayed && this.name==='studies'){
          const add=req.addEventListener.bind(req);
          req.addEventListener=(name,fn,...opts)=>add(name,name==='success'?function(e){
            setTimeout(()=>{delayed=false; fn.call(req,e);},4200);
          }:fn,...opts);
        }
        return req;
      };
    });
    await page.goto(new URL('/?restore=1#/ai?c=history-0',page.url()).href,{waitUntil:'domcontentloaded'});
    await page.locator('.ai-turns:visible').getByText('Only Jo can facilitate.',{exact:false}).first().waitFor();
    await startLunaChat(page);
    assert.match(page.url(),/folder=rollout-0/);
    const fresh = await send('What did we decide about the rollout?');
    assert.equal((await saved(fresh.conversationId)).facts.folderId, 'rollout-0');
    assert.ok(fresh.focus.includes(corrected) && !fresh.focus.includes('Excluded site'));
    console.log('PASS New chat during project restoration',width);
  } finally {
    await t.browser.close();
  }
}
