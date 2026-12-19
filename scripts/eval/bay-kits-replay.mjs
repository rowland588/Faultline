// The default answers intentionally fail the manufacturing review. A file of
// three captured reply strings can exercise the same path without spending.
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {openApp} from '../lib/tocBrowser.mjs';
import {runBayKits} from './bay-kits.mjs';

const input=process.argv[2];
const replies=input?JSON.parse(readFileSync(input,'utf8')):[
  'I would link the evidence and assign owners to each branch.',
  'Keep standard and heavy duty visible. Review readiness with the team.',
  JSON.stringify({reply:'Rewording for review.',edits:[
    {op:'rename',at:'3',text:'Total released output is visible to the team.'},
    {op:'rename',at:'3.1',text:'Post the total to the board every shift.'},
    {op:'rename',at:'3.2',text:'Review the board with Planning.'},
  ]}),
];
assert.ok(Array.isArray(replies)&&replies.length===3&&replies.every(s=>typeof s==='string'&&s.trim()));
const out=mkdtempSync(join(tmpdir(),'bay-kits-'));
console.log('Offline replay',out,input?'Captured answers':'Negative control. The revised design still fails.');
const t=await openApp({width:390,height:844,mobile:true});
try{
  await t.seed();
  let index=0;
  await t.page.route('**/functions/v1/assist',route=>route.fulfill({json:{ok:true,reply:replies[index++]}}));
  await runBayKits(t,out);
  assert.equal(index,3);
}finally{await t.browser.close();}
