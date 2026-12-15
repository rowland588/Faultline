import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

export async function printCopy(page,click,label,expected,excluded){
  const popup=page.waitForEvent('popup');
  await click(label);
  const view=await popup;
  await view.locator('main').waitFor();
  const input=await view.pdf({preferCSSPageSize:true,printBackground:true});
  const text=execFileSync('pdftotext',['-raw','-','-'],{input,encoding:'utf8'}).replace(/\s+/g,' ');
  const info=execFileSync('pdfinfo',['-'],{input,encoding:'utf8'});
  if(label==='Print A3'){
    assert.match(info,/Pages:\s+1\b/);
    assert.match(info,/Page size:\s+11[89]\d(?:\.\d+)? x 84\d(?:\.\d+)?/);
  }
  assert.match(text,expected);assert.doesNotMatch(text,excluded);
  assert.doesNotMatch(text,/Print or save PDF|Exit workspace|Private notes|Ask Luna/);
  console.log('PASS',label,info.match(/Page size:.*/)?.[0],input.length,'bytes');
  await view.close();
}
