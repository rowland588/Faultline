import assert from 'node:assert/strict';
export async function workspaceDoor(page,customer='Sample Bakery'){
  await page.locator(".ai-box:visible").first().waitFor();
  const button=page.locator('[data-luna-drawer]:visible .mw-open').last();
  if(!await button.waitFor({state:'visible',timeout:1000}).then(()=>true,()=>false))await page.locator('[data-ai-chats]:visible').first().click();
  await button.click();
  const space=page.locator('dialog.mw-space');
  await space.waitFor();
  if(await space.locator('.mw-choose').count())await space.getByRole('button',{name:customer,exact:true}).click();
  await space.locator('.mw-home').waitFor();
  await space.getByText('Loading workspace…',{exact:true}).waitFor({state:'hidden'});
  const browse=space.locator('details.wa-browse:not([open]) > summary');
  if(await browse.isVisible()){
    assert.equal(await browse.innerText(),'Browse workspace');
    assert.ok(await space.getByRole('button',{name:'Luna',exact:true}).isVisible());
    await browse.click();
    await space.locator('.wa-browse .mw-nav').waitFor();
  }
  assert.ok(await space.evaluate(el=>el.clientWidth>=document.documentElement.clientWidth-18 && el.clientHeight>=innerHeight-2));
}
