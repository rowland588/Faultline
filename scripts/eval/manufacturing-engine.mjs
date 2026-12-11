import {openApp} from '../lib/tocBrowser.mjs';
import {connectPack,examineEngine} from './manufacturing.mjs';
import {writeFile} from 'node:fs/promises';
const [dir,key,out]=process.argv.slice(2);
const t=await openApp({width:390,height:844,mobile:true,profile:process.env.EXAM_PROFILE});
try{
  await t.seed();
  const files=await connectPack(t,dir);
  const audit=await examineEngine(t,files,key);
  const groups=files.groups;
  const separateSites=groups.length===5 && groups.every(g=>g?.includes('Site') && g.includes('Line'));
  await writeFile(out,JSON.stringify({audit,files:Object.keys(files.inputs),dashboard:{groups,separateSites}},null,2));
  console.log(JSON.stringify(audit));
  if(!separateSites || audit.some(a=>a.failures)) process.exitCode=1;
} catch(error){console.error((await t.page.locator('body').innerText()).slice(-1600));throw error;}
finally{await t.browser.close();}
