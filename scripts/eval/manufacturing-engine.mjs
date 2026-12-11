import {openApp} from '../lib/tocBrowser.mjs';
import {connectPack,examineEngine,examineDeliveries} from './manufacturing.mjs';
import {readFile,writeFile} from 'node:fs/promises';
const [dir,key,out]=process.argv.slice(2);
const t=await openApp({width:390,height:844,mobile:true,profile:process.env.EXAM_PROFILE});
try{
  await t.seed();
  const files=await connectPack(t,dir);
  const audit=await examineEngine(t,files,key);
  const groups=files.groups;
  const separateSites=groups.length===5 && groups.every(g=>g?.includes('Site') && g.includes('Line'));
  const expected=JSON.parse(await readFile(key,'utf8'));
  const months=[...new Set(Object.keys(expected.groups.production).map(key=>key.split('|')[3]))];
  const lines=[...new Set(Object.keys(expected.groups.production).map(key=>key.split('|')[1]))];
  const fullCoverage=months.every(month=>files.choices?.periods?.some(p=>p.value===month)) && lines.every(line=>files.choices?.lines?.includes(line));
  const deliveries=process.env.MANUFACTURING_EDITIONS
    ? await examineDeliveries(t,files,expected,process.env.MANUFACTURING_EDITIONS).catch(error=>({passed:false,error:error.message}))
    : undefined;
  await writeFile(out,JSON.stringify({audit,deliveries,files:Object.keys(files.inputs),dashboard:{groups,separateSites,fullCoverage,months,lines}},null,2));
  console.log(JSON.stringify({audit,deliveries,separateSites,fullCoverage}));
  if(deliveries?.passed===false || !separateSites || !fullCoverage || audit.some(a=>a.failures)) process.exitCode=1;
} catch(error){console.error((await t.page.locator('body').innerText()).slice(-1600));throw error;}
finally{await t.browser.close();}
