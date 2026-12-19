// The input from CLAUDE.md owns coverage. These estimates only influence
// ordering. A new story gets the median cost until the next timing refresh.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const seconds=JSON.parse(readFileSync(new URL('./acceptance-seconds.json',import.meta.url),'utf8'));
const costs=Object.values(seconds).sort((a,b)=>a-b);
const fallback=costs[Math.floor(costs.length/2)];

export function plan(stories,count){
  if(!Number.isSafeInteger(count)||count<1||count>stories.length)throw Error('Invalid shard count');
  if(new Set(stories).size!==stories.length||stories.some(s=>!/^[a-z0-9-]+$/.test(s)))throw Error('Invalid or duplicate story');
  const jobs=stories.map(name=>({name,cost:Object.hasOwn(seconds,name)?seconds[name]:fallback}));
  // Longest first. Model each runner's two xargs workers, including the
  // imbalance when one long story occupies a worker for most of the run.
  const shards=Array.from({length:count},()=>({loads:[0,0],names:[]}));
  for(const {name,cost} of jobs.sort((a,b)=>b.cost-a.cost)){
    if(!Number.isFinite(cost)||cost<=0)throw Error('Invalid estimate for '+name);
    const slot=shards.reduce((a,b)=>b.loads[0]<a.loads[0]||
      (b.loads[0]===a.loads[0]&&b.loads[1]<a.loads[1])?b:a);
    slot.names.push(name);
    slot.loads[0]+=cost;
    if(slot.loads[0]>slot.loads[1])slot.loads.reverse();
  }
  return shards.map(s=>s.names);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [index,count]=process.argv.slice(2).map(Number);
  const stories=readFileSync(0,'utf8').trim().split(/\s+/);
  const assigned=plan(stories,count)[index];
  if(!assigned?.length)throw Error('Missing acceptance shard');
  console.log(assigned.join('\n'));
}
