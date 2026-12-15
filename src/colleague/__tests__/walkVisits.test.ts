import {expect,it} from 'vitest';
import {referencesEarlierWalk,visitChanges} from '../walkVisits';
import {skipWalkEvidence} from '../walkReport';
import {discussWalk} from '../walkPartner';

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
