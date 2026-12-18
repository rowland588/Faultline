import { openApp } from '../lib/tocBrowser.mjs';

// An open report for Cedar must never collect Maple's walk photographs.
const t = await openApp({ width: 390, height: 844, mobile: true });
const { page, ok } = t;
try {
  await t.seed();
  const visit = await page.evaluate(async () => {
    await (await import('/src/lib/customers.ts')).addCustomer('Maple Canning');
    const created = await (await import('/src/lib/visits.ts')).startVisit({ client: 'Cedar Film', site: 'Packing hall' });
    if (!created.ok) throw Error(created.why);
    return created.visit.id;
  });
  await t.go('#/ai');
  const customer = page.locator('[data-client-switch] > button');
  await customer.click();
  await page.getByRole('menuitemradio', { name: 'Maple Canning' }).click();
  await customer.click();
  ok(await page.getByRole('menuitem', { name: /Start a visit report/ }).isVisible()
    && !await page.locator('[data-customer-visit]').count(), 'Maple can work independently while Cedar has an open report');
  await page.keyboard.press('Escape');
  await page.locator('[data-ai-chats]').click();
  const drawer = page.getByRole('dialog', { name: 'Notes & chats' });
  ok(await drawer.locator('.luna-drawer-primary button').first().innerText() === 'New chat', 'New chat is the first drawer action');
  await drawer.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('heading', { name: 'Tools', exact: true }).waitFor();
  ok(!await drawer.isVisible() && await page.locator('[data-ai-chats]').isVisible(), 'Tools opens directly and keeps Luna navigation');
  const main = page.locator('main.nv-main');
  await main.hover({ position: { x: 120, y: 220 } });
  await page.mouse.wheel(0, 720);
  await page.waitForFunction(() => document.querySelector('main.nv-main').scrollTop > 100, null, { timeout: 4500 });
  ok(await page.locator('[data-ai-chats]').isVisible(), 'A person can scroll the tool catalogue and keep the navigation within reach');
  await page.getByRole('button', { name: /Back —|Luna home/ }).first().click();
  await page.waitForURL(/#\/(ai(?:\?|$)|$)/);
  for (const company of ['Maple Canning', 'Cedar Film']) {
    await t.go('#/ai/walks');
    if (company === 'Cedar Film') {
      await customer.click();
      await page.getByRole('menuitemradio', { name: company }).click();
    }
    await page.locator('[data-walk-notes-start]').click();
    await page.locator('[data-conversation-chat]').click();
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 420;
      return c.toDataURL('image/png').split(',')[1];
    });
    await page.getByLabel('Choose photos').setInputFiles({
      name: company + '.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
    });
    await page.locator('img.ai-photo').last().waitFor();
    const bubble=page.locator('.ai-turn[data-kind=photo]').last();
    await bubble.getByRole('button',{name:'Mark photo',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Mark photo'});
    const photo=dialog.locator('.pin-img');
    await photo.evaluate(img=>img.decode());
    await photo.tap();
    await dialog.locator('textarea').fill(company+' check point');
    await dialog.getByRole('button',{name:'Save',exact:true}).click();
    await dialog.getByRole('button',{name:'Save changes'}).click();
    await bubble.getByRole('button',{name:'Edit marks (1)'}).click();
    await dialog.locator('.pin-dot').click();
    await dialog.locator('textarea').fill(company+' revised');
    await dialog.getByRole('button',{name:'Save',exact:true}).click();
    await dialog.getByRole('button',{name:'Save changes'}).click();
    await dialog.waitFor({state:'hidden'});
    const result = await page.evaluate(async visitId => {
      const db = await import('/src/db.ts');
      const visits = await import('/src/lib/visits.ts');
      const studies = await db.listAllStudies();
      const walk = studies.find(s => s.id === new URLSearchParams(location.hash.split('?')[1]).get('c'));
      const image = walk?.facts.turns?.find(turn => turn.kind === 'photo');
      const report = visits.visitsOf(studies).find(v => v.id === visitId);
      const found = visits.visitRecords(report, { studies, lines: await db.listWorkspaces(), snags: [] });
      return { pins:image?.pins, saved: !!(image && await db.getBlob(image.media.blobKey)), visit: image?.visitId, included: found.photos.some(photo => photo.key === image?.media.blobKey), count: found.photos.length };
    }, visit);
    ok(result.pins?.length===1 && result.pins[0].note===company+' revised' && Math.abs(result.pins[0].x-50)<2
      && Math.abs(result.pins[0].y-50)<2,company+' keeps the corrected photo mark at its original position');
    const cedar = company === 'Cedar Film';
    ok(result.saved && result.included === cedar && result.count === Number(cedar)
      && result.visit === (cedar ? visit : undefined), company + ' walk saves its original photo with the correct report membership');
  }
  await t.finish('Luna customer navigation and independent floor capture');
} finally { await t.browser.close(); }
