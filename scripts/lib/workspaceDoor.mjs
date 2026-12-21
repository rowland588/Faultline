import assert from 'node:assert/strict';
export async function workspaceDoor(page,customer='Sample Bakery'){
  await page.locator(".ai-box:visible").first().waitFor();
  const button=page.locator('[data-luna-drawer]:visible .mw-open').last();
  // The menu toggles the desktop sidebar. A slow workspace button can still belong to an open sidebar.
  const open=page.locator('[data-ai-slot="page"] > .ai-list:visible, [data-luna-drawer]:visible').first();
  if(!await open.isVisible())await page.locator('[data-ai-chats]:visible').first().click();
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

// Use the visible disclosure. Returning from an edit may already have left it open.
export async function openPlanning(panel,{initial=false}={}){
  const planning=panel.locator('details.mw-planning');
  const summary=planning.locator(':scope > summary').filter({hasText:'Workstreams and dates'});
  await summary.waitFor();
  const expanded=await planning.evaluate(el=>el.open);
  const views=planning.getByRole('group',{name:'My work view',exact:true});
  if(initial){
    assert.equal(expanded,false,'My work should open with planning collapsed');
    assert.equal(await views.isVisible(),false);
  }
  if(!expanded)await summary.click();
  await views.waitFor();
}
