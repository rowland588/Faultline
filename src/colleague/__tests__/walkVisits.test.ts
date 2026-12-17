import {describe,expect,it} from 'vitest';
import {inspectionReview,rateQuestion} from '../walkRate';
import {referencesEarlierWalk,visitChanges,visitLocation} from '../walkVisits';
import {skipWalkEvidence} from '../walkReport';
import {discussWalk} from '../walkPartner';
import {newConversation,type ColleagueTurn} from '../conversation';

const reading=(text:string)=>({text,day:'2026-12-15'});
const first=reading('On the North wrapper I weighed 16 kg of bread waste over one hour.');
const again=reading('On the North wrapper we measured 12 kg of bread waste in an hour.');
it('uses the same measure and window, including the direction of the change',()=>{
  expect(visitChanges([first],[again])).toMatchObject([{difference:4,direction:'lower',unit:'kg'}]);
  const press=(n:number)=>reading('At press H we counted '+n+' pieces in 30 minutes.');
  expect(visitChanges([press(76)],[press(89)])).toMatchObject([{difference:13,direction:'higher'}]);
  expect(visitChanges([press(89)],[press(89)])).toMatchObject([{difference:0,direction:'unchanged'}]);
});
it('does not merge uncertain observations, stations, repeated readings or incompatible windows',()=>{
  for(const [a,b] of [['North','West'],['bread','dough'],['kg','g'],['an hour','20 minutes'],['12','roughly 12'],['12','12 kg and 14'],['12','-12']]){
    expect(visitChanges([first],[reading(again.text.replace(a,b))])).toEqual([]);
  }
  expect(visitChanges([first,first],[again])).toEqual([]);
});
it('does not compare identical language recorded at different or unknown locations',()=>{
  const generic=(n:number)=>reading('We weighed '+n+' kg of scrap over one hour.');
  // A newer walk at a different location is not proof that the earlier machine improved.
  expect(visitChanges([{...first,location:'line-A'}],[{...again,location:'line-B'}])).toEqual([]);
  expect(visitChanges([{...first,location:'line-A'}],[again])).toEqual([]);
  expect(visitChanges([generic(18)],[generic(12)])).toEqual([]);
  expect(visitChanges([reading('At the wrapper I weighed 18 kg of scrap over one hour.')],[reading('At the wrapper I weighed 12 kg of scrap over one hour.')])).toEqual([]);
  expect(visitChanges([{...generic(18),location:'line-A',stationKnown:true}],[{...generic(12),location:'line-A',stationKnown:true}])).toMatchObject([{difference:6,direction:'lower'}]);
  expect(visitChanges([{...first,locationConflict:true}],[again])).toEqual([]);
  const rack=(n:number,location:string)=>({...reading('We counted '+n+' racks of rework over one hour.'),location,stationKnown:true});
  expect(visitChanges([rack(37,'anodising-1')],[rack(28,'anodising-1')])).toMatchObject([{difference:9,unit:'racks'}]);
  expect(visitChanges([rack(37,'anodising-1'),rack(40,'anodising-2')],[rack(28,'anodising-1')])).toEqual([]);
});
it('does not verify a change when either visit contains an unresolved explicit correction',()=>{
  const uncertain=reading('Actually, I meant 10 kg, not 12.');
  expect(visitChanges([first],[again,uncertain])).toEqual([]);
  expect(visitChanges([first,uncertain],[again])).toEqual([]);
});
it('allows a direct request during quiet capture and excludes it from observation counts',()=>{
  for(const q of ['Luna, compare this with the previous walk','Luna, how has waste changed since the last visit?','Luna, what did we weigh on yesterday’s walk?']){
    expect(referencesEarlierWalk(q)).toBe(true);
    expect(discussWalk([],q,{noteOrigin:'walk'})).toBe(true);
    expect(skipWalkEvidence(q)).toBe(true);
  }
  expect(skipWalkEvidence('The team changed the rolls since our last visit.')).toBe(false);
});

it('uses the recorded stop at observation time, not the current place',()=>{
  const walk=newConversation({id:'w',name:'walk',at:10,note:true,startedWalk:true});
  const a={at:10,how:'picked' as const,lineId:'old',line:'Line A',machine:'Wrapper'};
  const b={at:30,how:'picked' as const,lineId:'new',line:'Line B',machine:'Wrapper'};
  walk.facts={...walk.facts,...{walk:[a,b],position:b}};
  const turn=(at:number):ColleagueTurn=>({id:String(at),at,kind:'typed',text:'We measured scrap'});
  expect(visitLocation(walk,turn(20))).toMatchObject({stationKnown:true,place:'Line A › Wrapper'});
  expect(visitLocation(walk,turn(40))).toMatchObject({stationKnown:true,place:'Line B › Wrapper'});
  expect(visitLocation(walk,turn(20)).location).not.toBe(visitLocation(walk,turn(40)).location);
  expect(visitLocation(walk,turn(5))).toEqual({});
});

it('does not certify a second-hand tally or a forecast on a known line',()=>{
  for(const lead of ['The operator told us they counted','We predicted that we would have counted','They reportedly counted','We were told they measured']){
    const note=(n:number)=>({...reading(lead+' '+n+' racks of rework in 30 minutes.'),stationKnown:true,location:'rack-2'});
    expect(visitChanges([note(24)],[note(18)]),lead).toEqual([]);
  }
});

it('keeps a useful reply but refuses a reversed delta, swapped units, imported dates and certainty',async()=>{
  const {checkDecision}=await import('../walkDecision');
  const visit={earlier:[first],current:[again,reading('We ran a different loaf.')],verifiedChanges:visitChanges([first],[again])};
  const useful='Bread waste fell from 16 kg to 12 kg, a drop of 4 kg. Compare the same loaf before crediting the adjustment.';
  expect(checkDecision(visit,useful)).toBe(useful);
  for(const wrong of ['Waste rose from 16 kg to 12 kg, 4 kg higher.','Waste fell from 12 kg to 16 kg, 4 kg lower.',
    'Waste fell from 16 racks to 12 racks, 4 racks lower.','Waste fell from 16 kg to 12 kg, 4 kg lower. The adjustment worked.',
    'Waste fell from 16 kg to 12 kg, saving £2026 and 4 kg.']){
    const result=checkDecision(visit,wrong);
    expect(result).toMatch(/16 kg before and 12 kg this time, 4 kg lower/);
    expect(result).toMatch(/existing runs.*persists.*disappears.*product mix/);
  }
  expect(checkDecision({...visit,verifiedChanges:[],correctionCheck:'unresolved'},useful)).toContain('Which original measurement');
  expect(checkDecision({...visit,verifiedChanges:[],dateCheck:'mixed'},useful)).toContain('dates conflict');
  expect(checkDecision(visit,'There was rye bread.',false,'What loaf did we run last visit?')).toBeUndefined();
});

it('keeps a change with its own measure, even if all numbers in the response are genuine',async()=>{
  const {checkDecision}=await import('../walkDecision');
  const sample=(n:number,item:string)=>reading('At press H we counted '+n+' racks of '+item+' in 30 minutes.');
  const earlier=[sample(12,'rework'),sample(35,'rejects')];
  const current=[sample(19,'rejects'),sample(17,'rework'),reading('The supervisor says a new check fixed the problem.'),reading('We switched to a different alloy.')];
  const visit={earlier,current,verifiedChanges:visitChanges(earlier,current)};
  const reversed='Rework fell from 35 to 19 racks, down 16. Rejects rose from 12 to 17 racks, up 5.';
  const reply=checkDecision(visit,reversed);
  expect(reply).toMatch(/Rework went from 12 racks to 17 racks, 5 racks higher/);
  expect(reply).toMatch(/Rejects went from 35 racks to 19 racks, 16 racks lower/);
  expect(reply).toMatch(/opposite directions.*lead to check.*material.*same product.*persists.*disappears/);
  expect(checkDecision(visit,reversed,true,'How did rework change?')).not.toMatch(/rejects|35 racks/i);
  expect(checkDecision(visit,'The team used an alloy.',false,'Which material did we run?')).toBeUndefined();
});

it('does not silently collapse two assets or treat two unchanged readings as evidence of improvement',async()=>{
  const {checkDecision}=await import('../walkDecision');
  const prior=[first,reading(first.text.replace('North','South'))];
  const visit={earlier:prior,current:prior,verifiedChanges:visitChanges(prior,prior)};
  expect(checkDecision(visit,'Both improved.')).toContain('Which machine');
  const values=[first,reading(first.text.replace('bread','dough'))];
  const same={earlier:values,current:values,verifiedChanges:visitChanges(values,values)};
  expect(checkDecision(same,'Both improved.')).toContain('show no change');
});

describe('Reject rate decisions',()=>{
  const batch=(bad:number,total:number)=>[
    reading('At packing North we counted '+bad+' rejected packs over one hour.'),
    reading('At packing North we inspected '+total+' packs in an hour.')
  ];
  it('checks the inspection basis before crediting a change to the sealer',()=>{
    const a=batch(15,500), b=batch(10,200);
    const result=inspectionReview(a,[...b,reading('The lead says the sealer fixed it.')]);
    expect(result).toMatch(/3%.*5%.*2 percentage points higher.*opposite directions/);
    expect(result).toMatch(/reported improvement conflicts.*classification differences.*process records/);
    expect(inspectionReview(a,batch(10,1000),true)).toMatch(/1%.*2 percentage points lower/);
    expect(inspectionReview(a,batch(30,1000))).toContain('unchanged');
    expect(inspectionReview(a,batch(0,50))).toContain('0%');
    expect(rateQuestion('What proportion of packs were rejected?')).toBe(true);
    expect(rateQuestion('Did the production rate change?')).toBe(false);
  });
  it('handles a paired reading and keeps defects, output and reported totals separate',()=>{
    const paired=[reading('At press H we recorded 7 rejected pieces out of 1,400 inspected pieces in 30 minutes.')];
    expect(inspectionReview(paired,paired)).toContain('7 of 1400 (0.5%)');
    for(const text of ['The lead says we inspected 500 packs in an hour.','At packing North we counted 500 packs made in an hour.',
      'At packing North we inspected roughly 500 packs in an hour.','At packing North we inspected 9 packs in an hour.',
      'At packing North we inspected 0 packs in an hour.','At packing South we inspected 500 packs in an hour.',
      'At packing North we inspected 500 pieces in an hour.','At packing North we inspected 500 packs in 30 minutes.']){
      expect(inspectionReview(batch(12,300),[batch(11,300)[0],reading(text)])).not.toContain('%');
    }
    expect(inspectionReview(batch(10,500),[...batch(9,600),...batch(8,600)])).not.toContain('%');
    expect(inspectionReview(batch(10,500),[...batch(8,600),reading('Correction, 10 packs not 20.')])).toContain('original reading');
    expect(inspectionReview(batch(10,500),batch(9,400).map(o=>({...o,locationConflict:true})))).not.toContain('%');
  });
});

it('requires an immediate correction by the same speaker to recover the question',async()=>{
  const {inspectionFollowUp}=await import('../walkPartner');
  const history:ColleagueTurn[]=[
    {kind:'said',text:'Luna, how did the reject rate change since our last visit?',at:1,id:'a',who:'A'},
    {kind:'reply',text:'Review',walkAdvice:true,byCode:true,at:2,id:'r',who:'Luna'},
    {kind:'typed',text:'Correction, 1200 pieces not 400.',at:3,id:'c',who:'A'}
  ];
  expect(inspectionFollowUp(history,'Luna, what about now?')).toBe(history[0].text);
  expect(inspectionFollowUp(history,'How about the packing rate?')).toBeUndefined();
  for(const change of [{struck:true},{who:'B'},{text:'A new shift has started.'}])
    expect(inspectionFollowUp([...history.slice(0,2),{...history[2],...change}],'And now?')).toBeUndefined();
});
