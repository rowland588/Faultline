import {it,expect} from 'vitest';
import {appendReading,compareReadings,correctReading,resultLines,type Reading} from '../branchResults';
import {emptyPlan,type Stream} from '../tracker';
import {impactReview,workspaceImpact,discussionOnly} from '../impactReview';

const base:Reading={id:'original',date:'2026-07-01',at:'2026-07-01T09:00:00Z',node:'belt',subject:'Control waste',metric:'Dough waste',unit:'kg',per:'tonne',
  higher:false,amount:24,exposure:4,source:'Scale A',basis:'White loaf 800 g',change:'',kind:'Measured'};
const first={...base,id:'first',baseline:base.id,amount:9,exposure:1,change:'New divider',source:'Scale B'};
const second={...first,id:'repeat',date:'2026-07-03',amount:16,exposure:4,source:'Scale C'};
const amend={amount:12,exposure:4,source:'Corrected ticket',kind:'Measured' as const,why:'PRIVATE duplicate',at:'2026-07-05T17:00:00Z'};
const readings=[base,first,second];
const row:Stream={id:'a',title:'Yield',owner_id:'owner',customer:'sample bakery',revision:2,plan:{...emptyPlan(),kind:'tree',outcome:'Reduce waste',
  conditions:[{id:'c',text:'Reduce scrap'}],steps:[{id:'belt',condition:'c',what:base.subject}],readings}};
const inspect=(records:Reading[])=>impactReview(records,'belt',base.subject);
it('separates contradictory trials and changes the decision on a corrected baseline',()=>{
  expect(inspect(readings)).toMatch(/mixed/i);
  const corrected=correctReading(readings,base.id,amend);
  expect(inspect(corrected)).toMatch(/worse/i);
  expect(inspect(corrected)).not.toMatch(/mixed|PRIVATE|Scale A/i);
  expect(inspect(corrected)).toContain('3 → 9 kg per tonne');
  expect(inspect(corrected)).toContain('3 → 4 kg per tonne');
  expect(inspect(corrected)).toContain('tare');
  expect(resultLines(corrected,'belt',base.subject)[1]).toContain('Corrected baseline');
  expect(base.amount).toBe(24);
  expect(corrected[0].revisions?.[0]).toMatchObject({source:'Scale A',amount:24,why:'PRIVATE duplicate'});
  expect(corrected.slice(1)).toEqual([first,second]);
  expect(resultLines(corrected,'belt',base.subject).join(' ')).not.toMatch(/PRIVATE|Scale A/);
});
it('treats estimates and observations as leads and asks for a measured comparison',()=>{
  const report={...first,kind:'Reported estimate' as const};
  expect(compareReadings(base,report)).toBeUndefined();
  expect(inspect([base,report])).toMatch(/reported estimate/i);
  expect(inspect([base,report])).not.toContain('6 → 9');
  expect(inspect([{...base,kind:'Observation'},first])).toMatch(/measured baseline/i);
  expect(inspect([base,{...first,basis:'Other recipe'}])).not.toContain('6 →');
  expect(inspect([{...base,subject:'Old wording'}])).not.toContain('Scale A');
  expect(appendReading([base],report,report.date)).toHaveLength(2);
});
it('keeps both revisions, rejects invalid corrections and recalculates a press loss per operating hour',()=>{
  const press=readings.map(r=>({...r,metric:'Lost time',unit:'min',per:'hour',basis:'Press 7 · wheel',change:r.baseline?'Restored feed':''}));
  const changed=correctReading(press,first.id,{...amend,amount:0});
  const final=correctReading(changed,first.id,{...amend,amount:2});
  expect(final[1].revisions?.map(r=>r.amount)).toEqual([9,0]);
  expect(inspect(final)).toMatch(/6 → 0.5 min per hour/);
  expect(inspect(final)).toMatch(/starv/i);
  expect(inspect(final)).not.toMatch(/mixed|tare/i);
  for(const patch of [{amount:-1},{exposure:0},{source:''},{why:' '},{amount:NaN}])
    expect(()=>correctReading(press,first.id,{...amend,...patch})).toThrow();
});
it('scopes local answers to the named saved branch and excludes them from follow-up model prompts',()=>{
  const question='Did the change work on branch 1.1 of Yield?';
  const ask=(rows:Stream[],words=question)=>workspaceImpact(rows,'owner','Sample Bakery',words);
  const answer=ask([row,{...row,owner_id:'other'},{...row,customer:'foreign'}]);
  expect(answer).toMatch(/mixed/i);
  expect(discussionOnly(['You · '+question,'Luna · '+answer])).toEqual(['You · '+question]);
  expect(ask([{...row,customer:'other'}])).not.toMatch(/Scale A/);
  expect(ask([row,{...row,id:'duplicate'}])).not.toMatch(/Scale A/);
  expect(ask([row],'Add a test to branch 1.1 of Yield')).toBeUndefined();
  expect(ask([row],'What changed on branch 1.1 of Yield for another client?')).not.toMatch(/Scale A/);
});
it('withdraws the false gain on a different recipe and keeps the like-for-like failure',()=>{
  const edit={...amend,source:'Baking ticket 31',basis:'Seeded loaf 400 g',amount:16};
  const changed=correctReading(readings,second.id,edit);
  expect(changed[2].basis).toBe(edit.basis);
  expect(changed[2].revisions?.[0].basis).toBe(base.basis);
  expect(compareReadings(base,changed[2])).toBeUndefined();
  const result=inspect(changed);
  expect(result).toContain('6 → 9 kg per tonne');
  expect(result).toMatch(/Worse against baseline/);
  expect(result).toContain(edit.basis);
  expect(result).toContain('Baking ticket 31');
  expect(result).not.toMatch(/6 → 4|Mixed|PRIVATE/);
  expect(resultLines(changed,'belt',base.subject)[2]).toMatch(/Not comparable.*Seeded loaf/);
  expect(resultLines(readings,'belt',base.subject)[2]).toContain('6 → 4');
  const restored=correctReading(changed,second.id,{...edit,basis:base.basis});
  expect(restored[2].revisions?.map(r=>r.basis)).toEqual([base.basis,edit.basis]);
  expect(inspect(restored)).toMatch(/Mixed/);
});
it('quarantines every unmatched run after a baseline correction, without rewriting the trials',()=>{
  const changed=correctReading(readings,base.id,{...amend,basis:'Wholemeal 800 g'});
  expect(changed.slice(1)).toEqual([first,second]);
  expect(inspect(changed)).not.toMatch(/→|Improved|Worse|Mixed|PRIVATE/);
  expect(inspect(changed)).toMatch(/Wholemeal 800 g/);
  expect(inspect(changed)).toContain('White loaf 800 g');
  expect(inspect(changed)).toMatch(/matched|comparable/i);
  expect(()=>correctReading(readings,base.id,{...amend,basis:' '})).toThrow();
  expect(()=>correctReading(readings,base.id,{...amend,basis:'X'.repeat(221)})).toThrow();
});
it('can amend just the comparison basis and cannot change units or silently relabel subsequent data',()=>{
  const changed=correctReading(readings,base.id,{...amend,amount:24,source:base.source,basis:'Wholemeal'});
  const repeated=correctReading(changed,base.id,amend);
  expect(repeated[0].basis).toBe('Wholemeal');
  expect(repeated[0].revisions?.[1].basis).toBe('Wholemeal');
  expect(repeated[0].unit).toBe('kg');
  expect(repeated[0].per).toBe('tonne');
});
it('answers a natural impact question and retains the question while clarifying one missing tree',()=>{
  const ask=(words:string,history:string[]=[],rows=[row])=>workspaceImpact(rows,'owner','Sample Bakery',words,history);
  const words='Has 1.1 made any difference?';
  const clarify=ask(words);
  expect(clarify).toMatch(/Which.*tree/i);
  const history=['You · '+words,'Luna · '+clarify];
  expect(ask('Yield',history)).toContain('Mixed results');
  expect(ask('Yield',history,[row,{...row,id:'twin'}])).not.toMatch(/Scale A/);
  expect(ask('Yield',history,[{...row,customer:'another'}])).toBeUndefined();
  expect(ask('Tell me about bearings',history)).toBeUndefined();
  expect(ask('Has yield improved to 1.1?')).toBeUndefined();
  expect(ask('Has Yield 1.1 actually helped?')).toContain('6 → 4');
  expect(ask('Did branch 1.1 of Yield make a difference?')).toContain('6 → 9');
  expect(ask('Did branch 1.1 and 1.2 of Yield improve?')).not.toMatch(/Scale A/);
  expect(ask('Did the 1.1 kg change improve yield?')).toBeUndefined();
  expect(ask('Make an improvement plan for branch 1 of Yield')).toBeUndefined();
});
