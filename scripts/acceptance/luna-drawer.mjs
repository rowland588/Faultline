// The real desktop and phone drawer with synthetic customer, project and conversation records.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { BASE, openApp } from '../lib/tocBrowser.mjs';
import { openSeedPage } from '../lib/seedPage.mjs';
import { floorEvidenceAfterCorrection } from '../lib/floorEvidenceAfterCorrection.mjs';
import { restoreFloorEvidence } from '../lib/restoreFloorEvidence.mjs';
import { walkMeetingHandover } from '../lib/walkMeetingHandover.mjs';
import { startFakeCloud } from '../fake-cloud.mjs';

const t = await openApp({width:1440,height:900,args:['--disable-gpu','--disable-webgl']});
const {page,ok} = t;
// Vite serves the synthetic app without Vercel's optional voice service.
await page.route('**/api/luna-speak', route => route.request().method() === 'GET'
  ? route.fulfill({ json: { ok: false, key: false } })
  : route.abort());
const cloud = await startFakeCloud({port:40000 + process.pid % 8000, user:{id:'11111111-1111-1111-1111-111111111111',email:'acceptance@example.com'}});
const connect = context => context.route('**://*.supabase.co/**', async route => {
  const target = new URL(route.request().url());
  const response = await route.fetch({url:cloud.url+target.pathname+target.search});
  await route.fulfill({response});
});
await connect(t.ctx);
// Exercise one loaded release even when another local client edits a Vite module.
await t.ctx.routeWebSocket(url => url.host === new URL(BASE).host, () => {});
page.setDefaultNavigationTimeout(120000);
const directory = process.env.LUNA_DRAWER_SCREENSHOTS;
const shot = async name => {
  if (directory) { await mkdir(directory,{recursive:true}); await page.screenshot({path:join(directory,name+'.png'),animations:'disabled'}); console.log('Saved '+name); }
};
try {
  await openSeedPage(page,BASE);
  await page.evaluate(async()=>{
    const [{putStudy}, {newConversation}, {newLunaFolder}, {activeClientNow}] = await Promise.all([
      import('/src/db.ts'),import('/src/colleague/conversation.ts'),import('/src/colleague/lunaFolder.ts'),
      import('/src/lib/activeClient.ts'),
    ]);
    const client=(await activeClientNow()).client, at=Date.now();
    for (const [id,name] of [['shift','Carton line recovery'],['quality','Seal quality review']])
      await putStudy(newLunaFolder({id,at,name,client}));
    const topics = ['Night shift handover','Why is the filler stopping?','Build the weekly loss chart','Cycle time by station',
      'Recheck the seal trial','Prepare the team briefing','Compare last week’s shifts','A checklist for the line walk','Autumn output review','Find the original baseline'];
    for (const [index,name] of [...topics.entries()].reverse()) {
      const folderId=index===2?'shift':index===4?'quality':undefined;
      const chat=newConversation({id:'drawer-chat-'+index, at:at-index*60000, name, client, folderId});
      await putStudy({...chat, facts:{...chat.facts,turns:[{id:'q'+index,kind:'typed',who:'Operator',at:chat.updatedAt,text:name}]}});
    }
  });
  console.log('Prepared the fictional project and chat records');
  await page.goto(BASE+'/#/ai',{waitUntil:'domcontentloaded'});
  let drawer=page.locator('[data-luna-drawer]:visible');
  await drawer.locator('[data-conv="drawer-chat-0"]').waitFor({timeout:90000});
  const deskNotes = drawer.getByRole('region',{name:'Notes',exact:true});
  ok(await deskNotes.getByRole('button',{name:/Start line walk/}).isVisible() && await deskNotes.getByRole('button',{name:'New note'}).isVisible(),'The empty desktop Notes section offers a walk and a typed note');
  const beforeHistory = await drawer.evaluate(el =>
    !!(el.querySelector('[data-luna-library]').compareDocumentPosition(el.querySelector('[data-luna-chats]')) & Node.DOCUMENT_POSITION_FOLLOWING));
  ok(beforeHistory,'Library is reachable before the conversation history');
  ok(await drawer.locator('[data-conv]:visible').count()===8,'Recent chats show eight rows with project chats included once');
  await page.waitForFunction(async () => {
    const {syncStatus}=await import('/src/cloud/sync.ts');
    const sync=syncStatus();
    return sync.lastSyncedAt>0 && sync.state!=='error' && !sync.unsent;
  },null,{timeout:60000});
  await shot('luna-sidebar-desktop');
  const search=drawer.getByRole('searchbox',{name:'Search chats'});
  await search.fill('original baseline');
  ok(await drawer.locator('[data-conv]:visible').count()===1 && await drawer.getByText('Find the original baseline').isVisible(),'Search reaches older chats outside the first eight');
  await drawer.getByRole('button',{name:'New chat',exact:true}).click();
  ok(await search.inputValue()==='' && !page.url().includes('?c=') && await page.getByRole('textbox',{name:'Ask Luna',exact:true}).isVisible(),'New chat starts from a filtered desktop list in one click');
  await search.fill('Seal quality review');
  ok(await drawer.getByText('Recheck the seal trial').isVisible(),'A project name also finds its recent conversations');
  await search.fill('');
  await drawer.getByRole('button',{name:'Show all chats'}).click();
  ok(await drawer.getByText('Find the original baseline').isVisible(),'Show all chats lists the older history');
  await drawer.locator('[data-luna-projects] > details > summary').click();
  await drawer.locator('[data-luna-project="Carton line recovery"]').click();
  await drawer.locator('[data-luna-folder-name]').waitFor();
  ok(await drawer.locator('[data-luna-chats] [data-conv]:visible').count()===1,'Inside a project only its conversations appear');
  await drawer.locator('[data-luna-folder-back]').click();
  ok(await drawer.locator('[data-luna-project="Carton line recovery"]').evaluate(b=>b===document.activeElement),'Back restores keyboard focus to the project');
  await drawer.locator('[data-luna-projects] > details > summary').click();
  await drawer.locator('[data-luna-artifacts] > details > summary').click();
  ok(await drawer.getByText('No saved HTML yet.').isVisible(),'The Artifacts destination opens on demand');
  await drawer.locator('[data-luna-library] > details > summary').click();
  ok(await drawer.locator('[data-luna-media] > summary').isVisible() && !await drawer.getByRole('textbox',{name:'What to call this file'}).isVisible(),'Library keeps media and upload controls behind named destinations');
  await page.setViewportSize({width:390,height:844});
  const device = await t.ctx.newCDPSession(page);
  await device.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await device.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});
  await page.locator('.nv-top [data-ai-chats]:visible').click();
  drawer=page.locator('.sheet-scrim[data-env-drawer="left"] [data-luna-drawer]');
  await drawer.getByRole('searchbox',{name:'Search chats'}).waitFor();
  await shot('luna-sidebar-phone');
  await drawer.locator('[data-luna-library] > details > summary').click();
  await drawer.locator('[data-luna-media] > summary').click();
  await drawer.getByText(/^Factory Science ·/).click();
  const film = drawer.getByRole('button',{name:/How to Cut Lead Time/});
  const touch = async target => {
    await target.scrollIntoViewIfNeeded();
    const {x,y,width,height}=await target.boundingBox();
    await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
    await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await touch(film);
  const cinema = page.locator('dialog.luna-film-screen[open]');
  await cinema.waitFor();
  await page.waitForFunction(() => {
    const v=document.querySelector('dialog[open] video');
    return v?.currentTime>0 && v.videoWidth>0;
  });
  const fillsScreen = () => cinema.evaluate(el => {
    const rect=el.getBoundingClientRect();
    const film=el.querySelector('video').getBoundingClientRect();
    return el.matches(':modal') && rect.x===0 && rect.y===0 &&
      Math.abs(film.width-innerWidth)<=1 && Math.abs(film.height-innerHeight)<=1;
  });
  ok(await fillsScreen(),'The film plays over the entire phone with the app underneath');
  await device.send('Emulation.setDeviceMetricsOverride',{width:844,height:390,mobile:true,deviceScaleFactor:1});
  await page.waitForFunction(()=>innerWidth===844);
  ok(await fillsScreen(),'Rotating the phone keeps the same film full screen');
  await device.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});
  await touch(cinema.getByRole('button',{name:'Close film'}));
  await cinema.waitFor({state:'detached'});
  ok(await drawer.isVisible() && await film.isVisible(),'Close returns to the same film in the open Library');
  await touch(film);
  await cinema.waitFor();
  await page.evaluate(()=>history.back());
  await cinema.waitFor({state:'detached'});
  ok(await drawer.isVisible(),'Phone Back dismisses playback and preserves the Library');

  const tap=await drawer.locator('[data-luna-library] > details > summary').boundingBox();
  ok(tap?.height>=44 && await t.wide()<=0,'The phone drawer fits the screen and Library has a 44px target');
  await drawer.locator('[data-luna-projects] > details > summary').click();
  await drawer.locator('[data-luna-project="Carton line recovery"]').click();
  await drawer.getByRole('button',{name:'Build the weekly loss chart',exact:true}).click();
  ok((await page.evaluate(()=>location.hash)).includes('drawer-chat-2') && !await drawer.isVisible(),'Choosing a project chat dismisses the phone drawer and opens the correct conversation');
  await page.locator('.nv-top [data-ai-chats]:visible').click();
  const newChat=drawer.getByRole('button',{name:'New chat',exact:true});
  await touch(newChat);
  await drawer.waitFor({state:'hidden'});
  await page.getByRole('textbox',{name:'Ask Luna',exact:true}).waitFor();
  ok(!page.url().includes('c=drawer-chat-2') && page.url().includes('folder='),'New chat on a phone opens a fresh project conversation');
  await page.locator('.nv-top [data-ai-chats]:visible').click();
  const previousChat = drawer.getByRole('button', {name: 'Build the weekly loss chart', exact: true});
  await previousChat.waitFor();
  ok(await previousChat.isVisible(), 'The previous project chat is still available');

  const notes = drawer.getByRole('region',{name:'Notes',exact:true});
  await notes.locator('[data-luna-new-note]').waitFor();
  const starts = await notes.locator('[data-luna-new-note],[data-walk-start]').evaluateAll(buttons=>buttons.map(b=>b.getBoundingClientRect()));
  ok(starts.length===2 && starts.every(r=>r.height>=44 && r.width>=44) && starts[0].top===starts[1].top && !await notes.locator('[data-conv]').count(),'Blank Notes shows one row with two full touch targets');
  await touch(notes.getByRole('button',{name:'New note'}));
  await page.getByRole('button',{name:'Back to Notes'}).click();
  await notes.locator('[data-luna-new-note]').waitFor();
  ok(await notes.locator('[data-conv]').count()===0,'Leaving a blank note creates no saved record');
  await touch(notes.getByRole('button',{name:'New note'}));
  const noteScreen=page.locator('.ai-main:visible');
  ok(await noteScreen.getByRole('button',{name:/Start (line )?walk|Walk full screen|^Stop$|^Continue$/}).count()===0 &&
    !await noteScreen.getByLabel('Where I am',{exact:true}).isVisible(),'A new typed note has no idle walk controls or location form');
  await noteScreen.getByRole('button',{name:'Note options'}).click();
  await page.getByRole('menuitem',{name:/Where I am/}).click();
  await noteScreen.getByLabel('Where I am',{exact:true}).waitFor();
  const observation = 'Sealer stopped twice on the packing line';
  await page.getByRole('textbox',{name:'Write a line'}).fill(observation);
  await page.getByRole('button',{name:'Back to Notes'}).click();
  const kept = notes.locator('[data-conv]');
  await kept.waitFor();
  await touch(kept);
  await page.getByText(observation,{exact:true}).last().waitFor();
  ok(!await drawer.isVisible(),'A typed project note saves and reopens from Notes on the phone');
  await page.locator('.nv-top [data-ai-chats]:visible').click();
  await touch(notes.getByRole('button',{name:/Start line walk/}));
  await page.locator('[data-voice-mode]:visible').waitFor();
  await page.getByRole('button',{name:'Finish walk'}).click();
  await notes.waitFor();
  ok(await notes.isVisible(),'Finish walk returns to the project Notes list in one tap');
  await page.getByRole('dialog',{name:'Notes & chats'}).getByRole('button',{name:'Close',exact:true}).click();
  await drawer.waitFor({state:'hidden'});
  await t.go('#/ai');
  await page.locator('[data-home-walk] [data-walk-start]').click();
  await page.getByRole('button',{name:'Finish walk'}).waitFor();
  await page.locator('[data-voice-chat]:visible').click();
  await page.getByRole('textbox',{name:'Write a line'}).fill('Home walk on the test sealer');
  await page.getByRole('button',{name:'Back to Notes'}).click();
  await notes.locator('[data-conv]').first().click();
  await page.getByText('Home walk on the test sealer',{exact:true}).last().waitFor();
  ok(!await drawer.isVisible(),'A walk started on Home can switch to Text and reopen as a saved note');

  const floor = await walkMeetingHandover(t);
  await floorEvidenceAfterCorrection(t, floor);
  await restoreFloorEvidence(t, floor.walkId, connect);

} catch (e) { ok(false,e instanceof Error?e.stack:String(e));console.error((await page.locator('body').innerText()).slice(0,1200)); }
// Finish the in-flight synthetic backup before the browser and its local server close.
await page.goto('about:blank');
await t.ctx.unrouteAll({behavior:'wait'});
await cloud.close();
await t.finish('Luna drawer: two screen sizes, scoped projects, recent chat search and direct destinations.');
