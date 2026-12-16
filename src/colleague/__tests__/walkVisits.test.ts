import {expect,it} from 'vitest';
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
