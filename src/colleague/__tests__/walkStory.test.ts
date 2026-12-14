import {it,expect} from 'vitest';
import {compareRequest,recapRequest,storyContext,walkStory} from '../walkStory';
import {isControl} from '../walkReport';
import type {ColleagueTurn} from '../conversation';
const said=(text:string):ColleagueTurn=>({id:text,at:10,kind:'said',heard:text});
const pic=(id:string,text=''):ColleagueTurn=>({id,at:12,kind:'photo',text});
const story=(...t:ColleagueTurn[])=>walkStory(t,isControl);

it('retains a stated repeat sighting across stations without costing an estimate',()=>{
  const s=story(said('Diverter buildup'),said('One full skip, roughly 120 kg'),pic('a','Full skip'),said('Doubles in tins at the prover'),pic('b'),said('The same waste as before, taken away without weighing.'));
  expect(s.recap).toContain('Count it once');
  expect(s.recap).toContain('Waste collection · Photo 1');
  expect(s.recap).toContain('120 kg is a visual estimate');
  expect(s.recap).toContain('first double');
  expect(s.recap).toContain('No hourly rate');
});
it('holds ambiguous loads open and never guesses based on similar images',()=>{
  const loads=[said('The first skip'),pic('a'),said('Another skip'),pic('b')];
  expect(story(...loads,said('same skip as before')).pending).toContain('Which earlier');
  for(const s of ['not the same skip','Is this the same skip?','Maybe the same skip'])expect(story(said('A skip'),said(s)).recap).not.toContain('Count it once');
  expect(story(...loads,said('same skip as before'),said('I mean photo one')).pending).toBe('');
});
it('checks complete counter sets without adding abnormalities or treating a mass as excess',()=>{
  const p={...pic('x'),walkReview:'Over 16, accept 80, under 4, total 100, pass 96, abnormal 8. Overweight mass 15 kg.'};
  expect(story(p).points).toEqual([]);
  expect(story({...p,walkApproved:true}).recap).toContain('pass count includes 16');
  expect(story({...p,walkApproved:true}).recap).toContain('separate from giveaway');
  expect(story(said('Over 16, accepted 80, under 4, total 102')).recap).toContain('add to 100');
  expect(story(said('Over 16 kg, accepted 80, under 4, total 102')).points).toEqual([]);
});
it('uses corrected, approved evidence only and drops comparisons when a source is removed',()=>{
  const a=pic('a'),b={...pic('b'),walkPair:{first:a.id,approved:true,text:'Dial difference'}};
  expect(story(a,b).recap).toContain('Dial difference');
  const ctx=storyContext([{...a,struck:true},b,said('Delay 13 minutes'),said('Correction, 9 minutes not 13'),{...pic('c'),walkReview:'Private draft'}],isControl);
  expect(ctx).toContain('9 minutes');expect(ctx).not.toMatch(/13 minutes|Private draft|Dial difference/);
});
it('separates instructions from evidence',()=>{
  expect(recapRequest('Luna, what have we found so far?')).toBe(true);
  expect(compareRequest('Luna compare photos two and five')).toEqual([2,5]);
  expect(story(said('Luna compare photos two and five')).evidence).toEqual([]);
});

import {followUpCheck} from '../walkFollowUp';
it('uses corrected evidence and withholds checks from missing, withdrawn or unapproved material',()=>{
  const question='What should I check next?';
  const empty=[said('No doubles at the prover'),{...said('Skip left without weighing'),struck:true},{...pic('draft'),walkReview:'Overweight mass 45 kg'}];
  expect(followUpCheck(question,empty,isControl)).toContain('specific observation');
  const rows=[said('Overweight mass 45 kg'),said('Correction, 42 kg not 45')];
  const reply:ColleagueTurn={id:'a',at:22,kind:'reply',byCode:true,walkAdvice:true,text:followUpCheck(question,rows,isControl)};
  expect(reply.text).toContain('excess above target');
  expect(followUpCheck('Why that one?',[...rows,reply],isControl)).toContain('42 kg');
  expect(followUpCheck('Why that one?',[reply],isControl)).toContain('evidence has changed');
});
