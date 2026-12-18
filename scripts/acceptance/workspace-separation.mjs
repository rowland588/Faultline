/* Clear workspaces over connected records: docs/WORKSPACES.md. */
import { openApp } from '../lib/tocBrowser.mjs';
import { mkdirSync } from 'node:fs';
import { openFold } from '../lib/folds.mjs';
const t = await openApp(); const { page: p, ok } = t;
const shots = process.env.UI_REVIEW_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const {wsId} = await t.seed();
await t.go('#/room');
ok(JSON.stringify((await p.locator('.nv-rail .nv-ri .nv-ri-l').allInnerTexts()).map(s=>s.trim())) === JSON.stringify(['Luna','Tools','Actions','Projects']), 'four distinct workspaces, including delivery through Actions; no duplicate Today or Testing destinations in the sidebar');
ok(await p.locator('.nv-rail').count() === 1 && await p.locator('.nv-rail .nv-ri').filter({ hasText: /^Tools$/ }).count() === 1, 'the factory keeps direct access to the app workspaces');
const record = await p.evaluate(async () => {
  const db = await import('/src/db.ts');
  const s = (await db.listAllStudies()).find(s => s.tool === 'capability' && s.projectId && !s.deletedAt);
  return { id: s.id, name: s.name, projectId: s.projectId, workspaceId: s.workspaceId };
});
await p.locator('.nv-rail .nv-ri').filter({ hasText: /^Tools$/ }).click();
await p.getByRole('tab', { name: 'Saved work', exact: true }).click();
ok(await p.getByRole('heading', { name: 'Tools', exact: true }).count() === 1 && await p.locator('[data-ai-chats]').isVisible(), 'Tools has one page title and keeps the Luna menu');
const link = p.locator(`[data-use="study:${record.id}"] .line-use-open`);
await link.waitFor({ timeout: 60000 });
ok(await p.locator('.line-use-group > h3').count() > 0 && await link.locator('.line-use-kind').count() === 1, 'saved work groups uses by place while each original tool remains named and directly openable');
ok((await link.innerText()).includes(record.name), 'saved work includes a project-linked use without duplicating it');
const sixm = await p.evaluate(async () => (await import('/src/tools/sixm/sixmTool.ts')).sixmsOf(await (await import('/src/db.ts')).allProjects())[0]?.id);
ok(!!sixm && await p.locator(`[data-use="sixm:${sixm}"]`).count() === 1, '6M is included in saved tool work under its own tool name');
await link.click();
await p.getByRole('heading', { name: record.name, exact: true }).waitFor();
ok((await p.locator('.nv-rail .nv-ri.is-on').innerText()).trim() === 'Tools' && await p.locator('.nv-tabs').count() === 0, 'opening saved work stays in Tools instead of switching into its project');
const after = await p.evaluate(async id => (await import('/src/db.ts')).getStudy(id), record.id);
ok(after.projectId === record.projectId && after.workspaceId === record.workspaceId, 'workspace separation preserves the saved ownership and line');
await p.evaluate(async projectId => (await import('/src/snag/quick.ts')).remember('project', projectId), record.projectId);
await p.locator('.nv-top .qs-top').click();
await p.getByRole('dialog').getByLabel('Which project', { exact: true }).waitFor();
ok(await p.getByRole('dialog').getByLabel('Which project', { exact: true }).inputValue() === '', 'quick capture in Tools inherits neither the saved record project nor a remembered project');
await p.keyboard.press('Escape');
await p.getByRole('dialog').waitFor({ state: 'hidden' });
await p.locator('.nv-top .nv-crumb').filter({ hasText: /^Capability$/ }).click();
await p.getByRole('button', { name: 'New capability study', exact: true }).waitFor();
ok(p.url().includes('workspace=tools'), 'returning to the tool list keeps the same workspace');
await p.getByRole('button', { name: 'New capability study', exact: true }).click();
const dialog = p.getByRole('dialog');
await dialog.locator('form input').first().fill('Standalone workspace check');
await dialog.getByRole('button', { name: 'Start it', exact: true }).click();
await p.getByRole('heading', { name: 'Standalone workspace check', exact: true }).waitFor();
const own = await p.evaluate(async () => (await (await import('/src/db.ts')).listAllStudies()).find(s => s.name === 'Standalone workspace check'));
ok(!!own && !own.projectId && p.url().includes('workspace=tools'), 'a tool can be started and used without a project');
await t.go('#/balances?workspace=tools');
await p.getByRole('button', { name: 'New line capacity', exact: true }).click();
await openFold(p, 'new-line-tool-project');
await p.getByRole('dialog').getByLabel('Attach to a project').selectOption(record.projectId);
await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'hidden' });
await p.getByRole('button', { name: 'New line capacity', exact: true }).click();
await openFold(p, 'new-line-tool-project');
ok(await p.getByRole('dialog').getByLabel('Attach to a project').inputValue() === '', 'each new tool use starts without a previous optional project selection');
await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'hidden' });
// A project study can be unassigned. Use the actual seeded line and allow
// the capacity dialog's history.back() to finish before changing the URL.
await p.waitForFunction(() => !history.state?.flPanel);
const line = await p.evaluate(async id => (await import('/src/db.ts')).getWorkspace(id), wsId);
await t.go(`#/programs?line=${wsId}`);
await p.getByRole('heading', { name: 'Programs', exact: true }).waitFor();
ok(!!line?.name && (await p.locator('.lp .pace-eyebrow').first().innerText()).includes(line.name.toUpperCase()), 'Programs opens the requested line, never the factory fallback');
ok(await p.locator('.nv-tabs .nv-tab.is-on').filter({hasText:/^Programs$/}).count() === 1 && await p.locator('.lp-lines').count() === 0, 'verification stays in the line Programs page without an all-lines selector');
await t.go('#/programs?workspace=testing');
ok(await p.getByRole('heading',{name:'Programs',exact:true}).isVisible() && await p.locator('.nv-rail .nv-ri').filter({hasText:/^Testing$/}).count() === 0, 'old Testing links open compatible Programs without restoring a duplicate workspace');
await p.evaluate(async () => {
  const db = await import('/src/db.ts'); const { addLineToFactory } = await import('/src/lib/lines.ts');
  for (const letter of ['A', 'B']) {
    const line = await addLineToFactory(`Workspace ${letter} line`);
    await db.updateWorkspace({ ...line, clientName: `Workspace ${letter}` });
    const now = Date.now();
    await db.putStudy({ id: `workspace-${letter}-study`, name: `${letter}-only saved work`, tool: 'capability', workspaceId: line.id, facts: {}, uses: [], startedAt: now, createdAt: now, updatedAt: now });
    await db.addLineProgram(line.id, { what: `${letter}-only verification`, machine: 'Packer' });
    if (letter === 'B') { await db.putStudy({ id: 'workspace-luna-B-conversation', name: 'B-only conversation', tool: 'talk', workspaceId: line.id, facts: { colleague: true }, uses: [], startedAt: now, createdAt: now, updatedAt: now }); (await import('/src/lib/recentPlaces.ts')).notePlace({ kind: 'line', scope: 'Workspace B line', to: `/lines/${line.id}`, at: now }); }
    if (letter === 'A') await db.putStudy({ id: 'workspace-luna-conversation', name: 'Luna conversation stays in Luna', tool: 'talk', workspaceId: line.id, facts: { colleague: true }, uses: [], startedAt: now, createdAt: now, updatedAt: now });
  }
  (await import('/src/lib/activeClient.ts')).setActiveClient('Workspace A');
});
// The same machine name at two customers must never be a lookup key.
await p.setViewportSize({width:390,height:844});
await t.go('#/tools');
const {randomUUID}=await import('node:crypto');
const rows=[];
const uploads=[];
await p.route('**/storage/v1/object/**',async route=>{
  const req=route.request();
  if(req.method()==='OPTIONS')return route.fulfill({status:204});
  if(req.method()!=='POST'||!new URL(req.url()).pathname.includes('/consultant-evidence/'))return route.abort();
  uploads.push(req.postDataBuffer());
  return route.fulfill({json:{Key:'ok',Id:randomUUID()}});
});
  await p.route('**/rest/v1/consultant_workstreams*',async r=>{
    const req=r.request(),method=req.method(),query=new URL(req.url()).searchParams;
    const equal=(key,value)=>query.get(key)==='eq.'+value;
    if(method==='OPTIONS')return r.fulfill({status:204});
    let data=rows.filter(s=>equal('customer',s.customer)&&equal('owner_id',s.owner_id));
    if(method==='POST'){
      const item={id:randomUUID(),revision:1,...req.postDataJSON()};rows.push(item);data=[item];
    }else if(method==='PATCH'){
      data=data.filter(s=>equal('revision',s.revision)&&equal('id',s.id));
      for(const s of data)Object.assign(s,req.postDataJSON());
    }
    await r.fulfill({json:method==='GET'?data:data[0]??null});
  });

const fileCopy=async(control,title)=>{
  await control.click();
  const dialog=p.getByRole('dialog',{name:'Save to Evidence'});
  await dialog.getByLabel('Heading').fill(title);
  await dialog.getByLabel('Folder (optional)').fill('Shift handover');
  await dialog.getByRole('button',{name:'Save finding'}).click();
  await dialog.getByText(/Saved in Workspace A · Evidence/).waitFor();
  await dialog.getByRole('button',{name:'Done'}).click();
};
const samplePhoto={name:'Roller.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(()=>{
  const c=document.createElement('canvas');c.width=600;c.height=360;
  const ctx=c.getContext('2d');ctx.fillStyle='#004960';ctx.fillRect(0,0,600,360);
  ctx.fillStyle='white';ctx.fillRect(280,20,40,320);
  return c.toDataURL().split(',')[1];
}),'base64')};
await p.getByRole('button',{name:/^Mark a photo/}).click();
await p.getByLabel('Photo to mark').setInputFiles(samplePhoto);
async function markSpot(x,y,note){
  const photo=p.locator('.pin-wrap .pin-img');
  await photo.waitFor();
  await photo.evaluate(img=>img.decode());
  const size=await photo.boundingBox();
  await photo.click({position:{x:size.width*x,y:size.height*y}});
  await p.locator('.evm-box textarea').fill(note);
  await p.locator('.evm-box').getByRole('button',{name:'Save',exact:true}).click();
}
await markSpot(.25,.25,'Inspect bolt');
await markSpot(.7,.6,'Verify roller');
await p.locator('.pin-dot').first().click();
await markSpot(.44,.35,'Inspect guard');
ok(await p.locator('.pin-dot').count()===2 && (await p.locator('.evm-list').innerText()).includes('Inspect guard')
   && (await p.locator('.pin-dot').first().evaluate(el=>parseFloat(el.style.left)))>40,'two notes retained, first dot moved and corrected');
const [jpg]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Download marked copy'}).click()]);
ok(jpg.suggestedFilename().endsWith('.jpg') && !!await jpg.path() && await t.wide()<=1,'standalone photo tool outputs a marked copy on phone');
await fileCopy(p.locator('.mark-work .ev-file-action'),'Roller check');
ok(uploads.length===1&&uploads[0].includes(Buffer.from([255,216,255])),'marked JPEG filed directly into Evidence');
await p.getByRole('link',{name:'Tools',exact:false}).filter({hasText:'‹ Tools'}).click();
await p.getByRole('searchbox',{name:'Find a tool'}).fill('QR');
await p.getByRole('button',{name:/^Machine labels/}).click();
const packer=p.locator('.ml-choice').filter({hasText:'Packer'});
await packer.first().waitFor();
ok(await packer.count()===1 && (await packer.innerText()).includes('Workspace A line'), 'Tools offers only the active customer’s packer');
await packer.click();
await p.getByRole('heading',{name:'Packer',exact:true}).waitFor();
const printedLink=p.url().replace('&workspace=tools','');
const [label]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Print QR label'}).click()]);
const labelFile=await label.path();
const {execFileSync}=await import('node:child_process');
const paper=execFileSync('pdftotext',[labelFile,'-'],{encoding:'utf8'});
ok(paper.includes('Packer') && !paper.includes('Workspace B'),'label PDF names the correct machine');
await fileCopy(p.locator('.ml-label .ev-file-action'),'Packer QR');
ok(uploads.length===2&&uploads[1].includes(Buffer.from('%PDF-')),'a PDF of the label filed into the same folder');
const choose=p.getByLabel('Choose machine files');
await choose.setInputFiles([{name:'Empty.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(0)}]);
await p.getByText(/Choose a video, photo or document with content/).waitFor();
ok(await p.locator('.ml-file').count()===0,'an empty file cannot appear as an attachment');
const {readFileSync}=await import('node:fs');
await choose.setInputFiles([{name:'Team instructions.pdf',mimeType:'application/pdf',buffer:readFileSync(labelFile)},
  samplePhoto,{name:'Training.mp4',mimeType:'video/mp4',buffer:readFileSync('public/demo/oee-in-motion.mp4')}]);
await p.getByText(/Saved on this device/).waitFor();
await p.getByRole('button',{name:/Roller.png/}).click();
await p.getByRole('button',{name:'Mark photo',exact:true}).click();
await markSpot(.4,.6,'Check this bearing');
await p.getByRole('button',{name:'Save changes'}).click();
await p.getByRole('button',{name:'Edit marks (1)'}).waitFor();
await p.goto('about:blank');
await p.goto(printedLink);
await p.getByRole('button',{name:/Roller.png/}).click();
await p.getByRole('button',{name:'Edit marks (1)'}).click();
ok((await p.locator('.mark-editor .evm-list').innerText()).includes('Check this bearing'),'scanning again opens the editable photo note');
await p.getByRole('dialog',{name:'Mark photo'}).getByRole('button',{name:'Close',exact:true}).click();
await p.getByRole('button',{name:/Training.mp4/}).click();
const movie=p.locator('.ml-file video');
await movie.waitFor();
ok(await movie.evaluate(async v=>{v.muted=true;await v.play();v.pause();return v.duration>0;}),'the printed destination plays the uploaded training video');
await p.getByRole('button',{name:/Team instructions.pdf/}).click();
await p.locator('.ml-file iframe').waitFor();
const [copy]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Download original'}).click()]);
ok(readFileSync(await copy.path()).equals(readFileSync(labelFile)),'after a fresh open the original document matches byte for byte');
ok(await t.wide()<=1,'a phone can use the label and attachments without horizontal scroll');
await p.getByRole('button',{name:/Team instructions.pdf/}).click();
await p.locator('.ml-file iframe').waitFor({state:'detached'});
const openMachine=p.getByRole('link',{name:'Open machine record'});
await openMachine.scrollIntoViewIfNeeded();
await openMachine.click();
await p.waitForFunction(()=>location.hash.includes('/machine/Packer'));
await p.getByRole('link',{name:'Videos, documents and QR label'}).click();
await p.getByRole('button',{name:/Training.mp4/}).waitFor();
ok(p.url()===printedLink,'the line machine page points at the same files');
await p.evaluate(async()=>{await import('/src/db.ts');(await import('/src/lib/activeClient.ts')).setActiveClient('Workspace B');});
await p.reload();
await p.getByText(/This machine isn’t available here/).waitFor();
ok(!(await p.locator('body').innerText()).includes('Training.mp4'),'scanning the same code under another customer shows no files');
await p.evaluate(async()=>{await import('/src/db.ts');(await import('/src/lib/activeClient.ts')).setActiveClient('Workspace A');});
await p.setViewportSize({width:1360,height:900});
await t.go('#/tools?view=saved');
await p.locator('[data-use="study:workspace-A-study"]').waitFor();
await fileCopy(p.locator('[data-use="study:workspace-A-study"] .ev-file-action'),'Weight trial');
const filed=rows[0].plan.collection.entries;
ok(rows.length===1 && filed.length===3 && filed.every(f=>f.folder==='Shift handover') && filed[2].key.includes('workspace-A-study')
  && uploads.length===2 && !rows[0].plan.actions.length,'independent study links to the saved original alongside both files without a project or task');
ok(await p.locator('[data-use="study:workspace-B-study"]').count() === 0, 'Saved work respects the active client');
ok(await p.locator('[data-use="study:workspace-luna-conversation"]').count() === 0, 'Luna conversations stay in Luna instead of mixing with saved tool work');
await t.go('#/programs?workspace=testing');
await p.getByText('A-only verification', { exact: true }).waitFor();
ok(!(await p.locator('.lp').innerText()).includes('B-only verification'), 'Programs respects the active client, including standalone plans');
for (const width of [360, 1440]) {
  await p.setViewportSize({width, height: 1000});
  await p.keyboard.press('Control+.'); await p.locator('[data-everything]').waitFor();
  await p.locator('[data-everything-record="workspace-A-study"]').waitFor();
  ok(await p.locator('[data-everything-record="workspace-B-study"]').count() === 0, `Everything keeps other-client tool work out at ${width}px`);
  ok(await p.locator('[data-everything-talk="workspace-luna-conversation"]').count() === 1 && await p.locator('[data-everything-talk="workspace-luna-B-conversation"]').count() === 0, `Everything separates client conversations at ${width}px`);
  ok(!(await p.locator('[data-everything]').innerText()).includes('Workspace B line') && await p.locator('[data-everything] section[aria-label="Projects"]').count() === 0, `Everything separates lines, projects and recent places at ${width}px`);
  ok(await t.wide() <= 1, `Everything fits ${width}px`);
  await p.keyboard.press('Escape'); await p.locator('[data-everything]').waitFor({state:'hidden'});
}
await p.evaluate(async () => (await import('/src/lib/activeClient.ts')).setActiveClient(''));
await p.keyboard.press('Control+.'); await p.locator('[data-everything]').waitFor();
await p.locator('[data-everything-record="workspace-B-study"]').waitFor();
ok((await p.locator('[data-everything-record="workspace-B-study"]').innerText()).includes('Workspace B'), 'All customers restores other-client work and names its client');
await p.keyboard.press('Escape');

for (const width of [360, 820, 1440]) {
  await p.setViewportSize({ width, height: 1000 });
  for (const route of ['#/', '#/tools', '#/tools?view=saved', '#/programs?workspace=testing']) {
    await t.go(route);
    ok(await t.wide() <= 1, `${route} fits ${width}px`);
    if (shots) await p.screenshot({ path: `${shots}/${route === '#/' ? 'luna' : route.includes('saved') ? 'saved-work' : route.includes('programs') ? 'testing' : 'tools'}-${width}.png` });
  }
  if (width < 1100) {
    ok(await p.locator('.nv-bar').isVisible(), `the app navigation remains available at ${width}px`);
    await p.locator('.nv-bar button').filter({hasText:/^More$/}).click();
    await p.locator('.nv-sheet').waitFor();
    ok(await p.locator('.nv-sheet .nv-ri').filter({hasText:/^Today$/}).count() === 0 && await p.locator('.nv-sheet .nv-ri').filter({hasText:/^Testing$/}).count() === 0, `More has no duplicate Testing or Today at ${width}px`);
    await p.keyboard.press('Escape'); await p.locator('.nv-sheet').waitFor({state:'hidden'});
    await p.waitForFunction(() => !history.state?.flPanel);
    await t.go('#/');
    const box = await p.locator('.ai-compose').boundingBox(), menu = await p.locator('.nv-luna-chats:visible').boundingBox();
    ok(!!box && !!menu && menu.y + menu.height <= box.y && box.y + box.height <= 1001, `Luna's composer does not cover navigation at ${width}px`);
  }
}
await t.finish('Workspaces stay separate; records and evidence remain connected explicitly.');
