import {expect,it} from 'vitest';
import {manufacturingBrief} from '../manufacturing';
import {opensPartnerWalk,requestedPhoto,startPartner,partnerOn,partnerContext,discussWalk} from '../walkPartner';
import {buildWalkReport,isControl} from '../walkReport';
import {walkLinesOf} from '../walkInvestigation';
import {photoCaption} from '../liveWalk';
import {workedInCode,newConversation,type ColleagueTurn} from '../conversation';
import {walkReadings} from '../walkReadings';

const said=(heard:string,at=1):ColleagueTurn=>({kind:'said',heard,id:String(at),at});
const start=said('Luna, work with me');
const suggestion:ColleagueTurn={id:'s',kind:'reply',text:'Compare both lanes',walkAdvice:true,at:4};
const picture:ColleagueTurn={id:'p',kind:'photo',at:3,walkReview:'Hidden draft'};
it('discusses natural turns only during a walk and respects quiet capture',()=>{
  expect(startPartner("I'm going to do a waste walk, sending photos as we go")).toBe(true);
  expect(partnerOn([start,said('Luna, just listen')])).toBe(false);
  expect(discussWalk([start],'Why?',{noteOrigin:'walk'})).toBe(true);
  expect(discussWalk([start],'Why?',{noteOrigin:'note'})).toBe(false);
  expect(discussWalk([start],'Luna assign an action to Sam',{noteOrigin:'walk'})).toBe(false);
});
it('preserves evidence and original transcript across corrections, images and discussion',()=>{
  const rows=[start,said('Waste 35 kg',2),said('Actually, I meant 30 kg not 35',3),{...picture,at:4},{...suggestion,at:5}];
  const updated=walkReadings(rows);
  expect(updated[1].text).toBe('Waste 30 kg');
  expect(updated[2].kind).toBe('photo');
  expect(rows[1].heard).toBe('Waste 35 kg');
  const context=partnerContext(rows,'How do we check yield?',isControl);
  expect(context).toContain('30 kg');
  expect(context).toContain('Compare both lanes');
  expect(context).not.toMatch(/35 kg|Hidden draft/);
  expect(photoCaption('This last picture here is of the waste from doubles')).toBe('the waste from doubles');
});
it('labels a correction across a photo as unresolved for the colleague',()=>{
  const rows=[start,said('Waste 35 kg',2),picture,suggestion,said('Correction, 30 kg not 35',5)];
  expect(walkReadings(rows)).toEqual(rows);
  const context=partnerContext(rows,'What did we weigh?',isControl);
  expect(context).toContain('Unresolved correction');
  expect(context).toContain('do not treat either amount as a verified correction or a second measurement');
});
it('keeps consultant questions and unapproved advice separate from report evidence',()=>{
  for(const include of [false,true]){
    const s=newConversation({id:'test',name:'walk',at:1,note:true,startedWalk:true});
    s.facts={...s.facts,turns:[start,said('What do you think?',2),{...suggestion,walkIncluded:include}]};
    const r=buildWalkReport(s,{status:'building',audience:'us',askedAt:5,reportId:'r'},6);
    expect(JSON.stringify(r.report).includes('Compare both lanes')).toBe(include);
    expect(r.said).toBe(0);expect(r.actions).toBe(0);
    expect(walkLinesOf(s)).toEqual([]);
  }
});
it('brings relevant manufacturing checks to the discussion',()=>{
  expect(manufacturingBrief('Weight control and Cpk')).toContain('stability');
  expect(manufacturingBrief('What is our bottleneck?')).toContain('starvation');
  expect(manufacturingBrief('Is this staffing right?')).toContain('coverage');
});
it('uses only the requested walk photo and excludes suggestions from verified figures',()=>{
  const rows=[picture,suggestion,{...picture,id:'second'}];
  expect(requestedPhoto('What can you see on that screen?',rows)?.id).toBe('second');
  expect(requestedPhoto('Read photo one',rows)?.id).toBe('p');
  expect(requestedPhoto('Read photo 3',rows)).toBeNull();
  expect(requestedPhoto('I will send a photo',rows)).toBeUndefined();
  expect(workedInCode([{...suggestion,byCode:true}])).toEqual([]);
});
it('starts a current walk from chat without converting general discussion or future plans',()=>{
  expect(opensPartnerWalk('Luna, I’m going on a waste walk')).toBe(true);
  expect(opensPartnerWalk('Start a line walk')).toBe(true);
  expect(opensPartnerWalk('Work with me')).toBe(false);
  expect(opensPartnerWalk('How do I start a line walk?')).toBe(false);
  expect(startPartner('I’m going on a waste walk tomorrow with photos')).toBe(false);
  expect(startPartner('I’m going on a waste walk with photos, just listen')).toBe(false);
});
it('selects the requested walk image even when a later image shows a different setting',()=>{
  const rows=[picture,{...picture,id:'removed',struck:true},{...picture,id:'middle'},{...picture,id:'latest'}];
  for(const text of ['Read the display in the first photo','What can you see in the 1st picture?','Look at photo number one']){
    expect(requestedPhoto(text,rows)?.id).toBe('p');
  }
  expect(requestedPhoto('What about the previous image?',rows)?.id).toBe('middle');
  expect(requestedPhoto('Read the second photograph',rows)?.id).toBe('middle');
  expect(requestedPhoto('Check the last image',rows)?.id).toBe('latest');
  expect(requestedPhoto('Check the fourth picture',rows)).toBeNull();
  expect(requestedPhoto('Read the previous image',[picture])).toBeNull();
});
it('continues from the exact image across speech and typing and stops when the reference is lost',()=>{
  const answer={...suggestion,walkPhotoId:picture.id};
  const second={...picture,id:'second'};
  const rows=[picture,second,answer];
  const q='What about the bottom left?';
  expect(requestedPhoto(q,[...rows,{...said(q),kind:'typed',text:q}])).toBe(picture);
  expect(requestedPhoto('What about the next one?',rows)).toBe(second);
  expect(requestedPhoto('What about the previous one?',rows)).toBeNull();
  expect(requestedPhoto('Read it again',[second,answer])).toBeNull();
  expect(requestedPhoto(q,[...rows,suggestion])).toBeNull();
  expect(requestedPhoto(q,[...rows,{...picture,id:'new'}])).toBeNull();
  expect(requestedPhoto('Read it again',[{...picture,struck:true},second,answer])).toBeNull();
});
it('keeps unanswered requests out of findings and preserves the actual observation',()=>{
  const s=newConversation({id:'missing',name:'walk',at:1,note:true,startedWalk:true});
  s.facts={...s.facts,turns:[start,said('Read the third photo',2),said('What about the bottom left?',3),said('The waste skip left without weighing',4)]};
  const r=buildWalkReport(s,{status:'building',audience:'us',askedAt:5,reportId:'r'},6);
  expect(r.said).toBe(1);
  expect(walkLinesOf(s)).toHaveLength(1);
  expect(JSON.stringify(r.report)).not.toMatch(/third photo|bottom left/i);
  expect(JSON.stringify(r.report)).toContain('without weighing');
});
it('retrieves corrected evidence from mid-walk by meaning and separates text from speech',()=>{
  const rows=Array.from({length:60},(_,i)=>said('Routine checks complete',i));
  rows[20]=said('Sealer stopped 23 minutes',20);
  rows[21]=said('Correction, 17 minutes not 23',21);
  const text='Could downtime explain this?';
  const prompt=partnerContext([...rows,{kind:'typed',id:'q',at:100,text}],text,isControl);
  expect(prompt).toContain('Sealer stopped 17 minutes');
  expect(prompt).not.toContain('23 minutes');
  expect(prompt).toContain('Answer in writing');
  expect(partnerContext([...rows,said(text,100)],text,isControl)).toContain('headset');
});

it('does not treat an AI-assisted reply after a photo as approved visual evidence',()=>{
  const s=newConversation({id:'scope',name:'walk',at:1,note:true,startedWalk:true});
  const reply={...suggestion,walkOrigin:'assistant' as const,text:'Unapproved inference'};
  const photo:ColleagueTurn={...picture,walkReview:undefined};
  s.facts={...s.facts,turns:[photo,reply]};
  const report=buildWalkReport(s,{status:'building',audience:'out',askedAt:5,reportId:'r'},6);
  expect(JSON.stringify(report.report)).not.toContain('Unapproved inference');
  expect(JSON.stringify(walkLinesOf(s))).not.toContain('Unapproved inference');
});
