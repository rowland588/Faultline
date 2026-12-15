import type {ColleagueTurn} from './conversation';

const clean=(s:string)=>s.trim().replace(/^(?:hey )?(?:luna[, ]+)?(?:please )?/i,'').replace(/[.!?]+$/,'').trim();
export const transcriptRequest=(text:string)=>/^(?:show|give|make|prepare|open|create|copy|export)(?: me)? (?:a |the |my |this )?(?:copyable |full |original )?(?:walk )?transcript(?: of (?:this|the) walk)?$/i.test(clean(text));
export const galleryRequest=(text:string)=>/^(?:show|compare|open)(?: me)? (?:the |my |our |both |these )?(?:photo|picture|image) groups(?: side by side)?$/i.test(clean(text));
const names='zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const count=(s:string)=>/^\d+$/.test(s)?Number(s):names.indexOf(s.toLowerCase());
export function groupRequest(text:string){
  const parts=/^(?:group|label|name) (?:the )?(?:last (\w+) (?:photos?|pictures?|images?)|(?:photos?|pictures?|images?) ([\w ,]+?)) (?:as|under|together as|into) (.{1,60})$/i.exec(clean(text));
  if(!parts)return;
  const name=parts[3].trim();
  if(parts[1])return {name,last:count(parts[1]),positions:[]};
  const positions=parts[2].split(/\s*(?:,\s*(?:and\s+)?|\band\b)\s*/i).map(s=>count(s.trim()));
  return {name,positions};
}
export const mediaControl=(text:string)=>transcriptRequest(text)||galleryRequest(text)||!!groupRequest(text);

export function groupIds(rows:readonly ColleagueTurn[],request:NonNullable<ReturnType<typeof groupRequest>>){
  const photos=rows.filter(t=>!t.struck&&t.kind==='photo');
  const {positions,last}=request;
  if(last!==undefined)return last>0&&last<=photos.length?photos.slice(-last).map(t=>t.id):[];
  if(positions.some(n=>n<1||n>photos.length))return [];
  return [...new Set(positions.map(n=>photos[n-1].id))];
}

export function walkTranscript(rows:readonly ColleagueTurn[]){
  let photo=0;
  return rows.flatMap(t=>{
    if(t.struck||t.answering)return [];
    const timestamp=new Date(t.at).toLocaleString('en-GB');
    const text=(t.text||t.heard||t.transcript||'').trim();
    const who=t.kind==='reply'?'Luna':t.who||'You';
    const attachment=t.kind==='photo'?'[Photo '+(++photo)+(t.walkGroup?' · '+t.walkGroup:'')+']':t.media?'[Attachment]':'';
    return text||attachment?[[timestamp,who,attachment,text].filter(Boolean).join(' · ')]:[];
  }).join('\n');
}
