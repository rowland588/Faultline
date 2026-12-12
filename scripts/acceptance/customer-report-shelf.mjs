import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openApp} from '../lib/tocBrowser.mjs';

// Both teams issue an identically titled handover. Each visit must open its own.
async function customerReportShelf(t) {
  const {page}=t;
  await page.evaluate(async()=>{
    const {putStudy}=await import('/src/db.ts');
    const {addCustomer,archiveCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {newLunaFolder}=await import('/src/colleague/lunaFolder.ts');
    const {saveHtmlArtifact}=await import('/src/colleague/htmlArtifacts.ts');
    for(const [id,client,note] of [['cedar','Cedar Film','The film guide moved.'],['maple','Maple Canning','The inlet sensor stopped.'],['closed','Closed Mill','The old blending trial.'],['personal','','My own reference.']]){
      if(client) await addCustomer(client);
      const at=Date.now(),folderId=id==='maple'?'maple-project':undefined;
      if(folderId) await putStudy(newLunaFolder({id:folderId,name:'Filler improvement',at,client}));
      const chat=newConversation({id:'scope-'+id,at,name:'Shift handover',client:folderId?'':client,folderId});
      const report={id:'report-'+id,title:'Shift handover',form:'report',at,updated:at,version:1,
        sections:[{id:'finding',kind:'text',heading:'Observation',text:note}]};
      const older={...report,id:'earlier-'+id,title:'Superseded shift draft',updated:at-1000,
        sections:[{id:'old',kind:'text',heading:'Draft',text:'An obsolete fault description.'}]};
      await putStudy({...chat,facts:{...chat.facts,reports:[report,older]}});
      await saveHtmlArtifact(chat.id,report,'<html><body>'+note+'</body></html>');
    }
    await archiveCustomer('Closed Mill');
    setActiveClient('Cedar Film');
  });
  await t.go('#/ai?drawer=chats');
  const library=page.locator('[data-luna-library]:visible').last();
  await library.locator('summary').first().click();
  await library.getByRole('button',{name:/All reports/}).click();
  const shelf=page.locator('[data-luna-reports]');
  const keys=shelf.locator('[data-luna-report^="scope-"]'), html=shelf.locator('[data-luna-artifact]').filter({hasText:'Shift handover'});
  const scope=async (names,owners)=>{
    await shelf.locator('[data-luna-report="scope-'+names[0]+'"]').waitFor();
    assert.deepEqual((await keys.evaluateAll(nodes=>nodes.map(n=>n.dataset.lunaReport.slice(6)))).sort(),[...names].sort());
    assert.equal(await html.count(),names.length);
    for(const owner of owners){
      assert.ok((await keys.allTextContents()).some(row=>row.includes(owner)),owner+' must be identified on the report');
      assert.ok((await html.allTextContents()).some(row=>row.includes(owner)),owner+' must be identified on the saved page');
    }
  };
  const change=async customer=>{
    await page.evaluate(async name=>{(await import('/src/lib/activeClient.ts')).setActiveClient(name);window.dispatchEvent(new StorageEvent('storage',{key:'faultline.client'}));},customer);
  };
  await scope(['cedar'],[]);
  const pdf=await t.pdfText(()=>keys.getByRole('button',{name:/as a PDF/}).click(),'cedar-report');
  assert.ok(pdf.includes('The film guide moved.') && !pdf.includes('The inlet sensor stopped.') && !pdf.includes('obsolete fault'));
  await change('Maple Canning');
  await scope(['maple'],[]);
  const [download]=await Promise.all([page.waitForEvent('download'), html.getByRole('button',{name:/Download/}).click()]);
  const contents=await readFile(await download.path(),'utf8');
  assert.ok(contents.includes('The inlet sensor stopped.') && !contents.includes('The film guide moved.'));
  await change('');
  await scope(['cedar','maple','personal'],['Cedar Film','Maple Canning']);
  console.log('PASS same-title customer papers and HTML pages respect customer, project and archive. Deliberate All customers identifies each. The downloaded PDF contains only the selected evidence.');
}

for (const width of [1366,390]) {
  const t=await openApp({width,height:900,mobile:width===390});
  try {
    await t.seed();
    await customerReportShelf(t);
    assert.deepEqual(t.errors,[]);
  } finally {
    await t.browser.close();
  }
}
