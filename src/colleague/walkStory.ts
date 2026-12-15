import {walkPassages} from './recallTerms';
import type {ColleagueTurn} from './conversation';
import {walkReadings,unresolvedWalkCorrection,correctionReview} from './walkReadings';
import {stageIn} from '../lib/data/investigation/fromWalk';

const norm=(s:string)=>s.toLowerCase().replace(/[,.?!]/g,'').trim().replace(/\s+/g,' ').replace(/^(?:hey )?luna (?:please )?/,'');
export const recapRequest=(s:string)=>/^(?:what (?:have we|have you|did we) (?:found|find|seen|learnt|learned)|summarise (?:this|the|our) (?:waste )?walk|where are we on (?:this|the) walk)(?: so far)?$/.test(norm(s));
const digits=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
export function compareRequest(s:string){
  if(/^compare (?:these|the last) (?:two|2)(?: photos| pictures| images)?$/.test(norm(s)))return [];
  const m=/^compare (?:photos?|pictures?|images?) (\w+) (?:and|with|to|against) (?:(?:photo|picture|image) )?(\w+)$/.exec(norm(s));
  if(!m)return;
  const number=(v:string)=>/^\d+$/.test(v)?Number(v):digits.indexOf(v);
  return [number(m[1]),number(m[2])];
}

const number='([0-9](?:[0-9]|,[0-9])*(?:\\.[0-9]+)?)';
function counterCheck(line:string){
  const get=(label:string)=>{
    const match=new RegExp('\\b(?:'+label+')\\s*(?:pieces|count)?\\s*[:=–-]?\\s*'+number+'(?![\\d,.]*\\d|\\s*(?:%|kg|g\\b))','i').exec(line);
    return match?Number(match[1].replace(/,/g,'')):NaN;
  };
  const over=get('over|overweight'),accept=get('accept|accepted'),under=get('under|underweight'),total=get('total|total pieces'),pass=get('pass|passed');
  if(![over,accept,under,total].every(n=>Number.isSafeInteger(n)&&n>=0)||!total)return '';
  const sum=over+accept+under;
  if(sum!==total)return 'The categories add to '+sum+', while the displayed total is '+total+'. Check the readings and counter window.';
  return 'Over, accepted and under account for all '+total+' pieces.'+(Number.isSafeInteger(pass)&&over>0&&pass===over+accept?' The pass count includes '+over+' overweight pieces.':'')+
    (/abnormal/i.test(line)?' Keep abnormal indications separate until their definition is confirmed.':'');
}
const repeated=/\bsame (?:full |waste )?(?:skip|bin|load|waste|container)\b/i;
const container=/\b(?:skip|waste bin|waste container|bin of (?:waste|dough))\b/i;
const denial=/\b(?:isn't|wasn't|not|isn’t|wasn’t|different|another|could|maybe|possibly|might|whether|is this|is that|is it)\b.{0,30}\bsame\b/i;
const estimate=/(?:estimate[d]?|about|roughly|around|approximately|[~≈])[^\d]{0,18}([\d,.]+)\s*(kg|kilograms?)\b/i;
const words=(t:ColleagueTurn)=>(t.text||t.heard||t.transcript||'').trim();

export function walkStory(turns:readonly ColleagueTurn[],control:(s:string)=>boolean){
  const rows=walkReadings(turns).filter(t=>!t.struck);
  const evidence:string[]=[],links=new Set<string>(),checks=new Set<string>();
  const loads:{key:string;label:string;weight:string}[]=[];
  let station='',photo=0,observation=0,hasDoubles=false,hasTin=false,hasSetup=false,hasLoss=false;
  let pending='';
  const stages=new Set<string>();
  const photos=rows.filter(t=>t.kind==='photo');
  for(const t of rows){
    if(t.kind==='reply')continue;
    const image=t.kind==='photo';
    const text=words(t);
    if(!image&&(!text||control(text)))continue;
    if(!image&&unresolvedWalkCorrection(text)){
      const review=correctionReview(text);
      checks.add(review); evidence.push("Observation "+(++observation)+" — "+review); continue;
    }
    const reading=image&&t.walkApproved?t.walkReview||'':'';
    const line=[text,reading].filter(Boolean).join(' ');
    const stage=stageIn(text);
    if(stage){station=stage.name;stages.add(station);}
    const key=image?'Photo '+(++photo):'Observation '+(++observation);
    const label=(station?station+' · ':'')+key+(image&&t.walkGroup?' · '+t.walkGroup:'');
    evidence.push(label+' — '+(image?(text||'No caption')+(reading?' / Approved review: '+reading:''):text));
    if(image&&t.walkPair?.approved){
      const first=photos.findIndex(p=>p.id===t.walkPair?.first);
      if(first>=0)links.add('Photos '+(first+1)+' and '+photo+' · Approved comparison · '+t.walkPair.text);
    }
    const match=estimate.exec(text);
    const reference=/\b(?:same (?:skip|load|bin|waste)|i mean|it was|that was) (?:as |in |from )*(?:photo|picture) (\w+)/i.exec(text);
    if(reference&&(pending||repeated.test(text))&&!denial.test(text)&&!text.includes('?')){
      const n=Number(reference[1])||digits.indexOf(reference[1].toLowerCase());
      if(n>0&&n<=photo){
        links.add('Observer linked the repeat sighting to photo '+n+'. Count that load once.');
        pending='';
      }else pending='Which earlier photo shows this load?';
    }else if((repeated.test(text)||/\bsame one (?:as|from) (?:before|earlier)/i.test(text))&&!denial.test(text)&&!text.includes('?')){
      if(loads.length===1){
        const first=loads[0];
        links.add(first.label+' and '+key+' describe the same load according to the observer. Count it once.'+(first.weight?' '+first.weight+' is a visual estimate.':''));
      }else pending=loads.length?'Which earlier load does this refer to? Give the photo number.':'Which earlier photo shows this load?';
    }else if(container.test(text)&&!repeated.test(text)&&!text.includes('?')){
      const weight=match?match[1]+' kg':'';
      const previous=loads[loads.length-1];
      if(previous&&image&&previous.key.startsWith('Observation')&&!/another|different|second|new skip/i.test(text)&&evidence[evidence.length-2]?.includes(previous.key+' — ')){
        previous.label=label;previous.key=key;previous.weight=weight||previous.weight;
      }else loads.push({key,label,weight});
    }
    if(/\b(?:unweighed|without weighing|not (?:being )?weighed|no weighing|wasn.t weighed)\b/i.test(text))checks.add('Weigh the next load and record its source. No hourly rate can be verified from an unweighed load.');
    if(/\b(?:overweights?|over weight|over limit)\b/i.test(line)&&/kg\b|mass|giveaway/i.test(line))checks.add('Keep the total mass of overweight pieces separate from giveaway. Verify the active target and counter window.');
    const counter=counterCheck(line);
    if(counter)links.add(key+' · '+counter);
    if(/\b(?:doubles|two (?:pieces|portions|dough pieces) in (?:one|a|the same) tin)\b/i.test(text)&&!/(?:no|zero|without) doubles/i.test(text))hasDoubles=true;
    if(/\b(?:tins?|prover|proving|dough)\b/i.test(text))hasTin=true;
    if(/\b(?:presses|settings|dials?|set points?)\b/i.test(text))hasSetup=true;
    if(/\b(?:diverter|guard mesh)\b/i.test(text))hasLoss=true;
  }
  if(hasDoubles&&hasTin){
    if(hasSetup||hasLoss)checks.add('Investigate doubles separately. The walk has not established whether '+(hasSetup&&hasLoss?'settings or transfer losses are':hasSetup?'settings are':'transfer loss is')+' linked to them.');
    links.add('Priority to verify · Trace the first double at tin filling and match the same run at the prover exit.');
  }
  if(pending)checks.add(pending);
  const points=[...links,...checks];
  const brief=points.length?[...points.filter(p=>p.startsWith('Priority')), ...points.filter(p=>!p.startsWith('Priority'))].slice(0,5):evidence.slice(-3);
  return {evidence,points,photo,stages:[...stages],pending,
    recap:brief.length?brief.join(' '):'No observations or photos recorded yet.'};
}

// Keep context bounded. Photo contents only enter this index after approval.
export function storyContext(turns:readonly ColleagueTurn[],control:(s:string)=>boolean,question=''){
  const story=walkStory(turns,control);
  const entries=story.evidence;
  return JSON.stringify({route:story.stages,checks:story.points.slice(0,8),
    evidence:walkPassages(entries,question).map(e=>e.slice(0,320))});
}

export function acceptVisual(s:string){
  const m=/^(?:use|approve|include) (?:this |that |the )?(photo review|review|comparison)(?: (?:for|on) photo (\w+))?(?: in (?:the |my )?report)?$/.exec(norm(s));
  if(!m||(!m[2]&&!/^\s*(?:hey )?luna\b/i.test(s)))return;
  return {pair:m[1]==='comparison',number:m[2]?(/^\d+$/.test(m[2])?Number(m[2]):digits.indexOf(m[2])):undefined};
}
