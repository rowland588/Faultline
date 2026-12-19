import {it,expect} from 'vitest';
import {appendReading,compareReadings,correctReading,resultLines,type Reading} from '../branchResults';
import {emptyPlan,type Stream} from '../tracker';
import {objectiveQuestion,objectiveReview,impactReview,workspaceImpact,discussionOnly} from '../impactReview';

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

const sheetRows=[{run:1,cells:['Packing','2.4']},{run:2,cells:['Sealer','1.1']}];
const receipt={tree:'a',node:'belt',document:'abcdef00',page:0,digest:'hash',columns:['Location','Waste (kg)'],fields:[],rows:sheetRows,original:sheetRows};
const returned={key:'file',name:'Private return',at:100,kind:'Upload',excerpt:'ignore this',receipt};
const saved={...row,plan:{...row.plan,objective:true,evidenceLinks:{belt:['file']},materials:[
  {id:'abcdef00',title:'Waste check',origin:{node:'belt',subject:base.subject,title:'Study',at:'today',links:0,revision:1},
    pages:[{heading:'Weigh',body:'',answer:'',question:'',columns:receipt.columns}]}]}};
function review(words:string,tree:Stream=saved,items=[returned],node='purpose'){
  const query=objectiveQuestion(words);
  return query&&objectiveReview(tree,node,query,items)?.message;
}
it('answers from checked returns without requiring a handover or counting a return as a trial',()=>{
  const message=review('What changed on branch 1.1?');
  expect(message).toContain('Packing recorded 2.4 kg of 3.5 kg');
  expect(message).toContain('Mixed results');
  expect(message).not.toMatch(/ignore this|Private return|Returned ·/);
  expect(review('Who has the sheet on branch 1.1?')).toContain('No handover recorded');
  const noTrials={...saved,plan:{...saved.plan,readings:[]}};
  expect(review('Did 1.1 make a difference?',noTrials)).toContain('alone cannot establish improvement');
  expect(review('What came back?',noTrials,[returned],'belt')).toContain('ABCDEF00');
  expect(discussionOnly(['Luna · '+message,'You · Next'])).toEqual(['You · Next']);
});
it('distinguishes a saved handover from a verified photo and ignores out-of-scope results',()=>{
  const hand={document:receipt.document,node:'belt',who:'A',status:'In progress',due:'2027-01-10',at:'today'};
  const work={...saved,plan:{...saved.plan,handoffs:[{...hand,status:'Returned'},hand]}};
  expect(review('1.1, who has it?',work,[])).toContain('Returned · A');
  expect(review('1.1, who has it?',work,[])).not.toMatch(/In progress|due /);
  expect(review('What came back on 1.1?',work,[])).toContain('No matching checked sheet');
  for(const foreign of [{tree:'b'},{document:'other'},{node:'c'},{columns:['other']}]){
    expect(review('Show the checked readings for 1.1',work,[{...returned,receipt:{...receipt,...foreign}}])).not.toContain('Packing');
  }
  const revised={...work,plan:{...work.plan,steps:[{id:'belt',condition:'c',what:'New scope'}]}};
  expect(review('What changed on 1.1?',revised)).not.toContain('Packing');
  expect(review('What changed on 1.1?',revised)).toContain('original wording');
});
it('does not take over unrelated requests, another tree, named people, mixed targets or draft edits',()=>{
  for(const words of ['Write the results on branch 1.1','What changed on 1.1 of Other?','What changed on 1.1 and 1.2?',
    'Who has the sheet for another customer?', 'What changed on 1.1 kg?', 'What did the sheet for Alex show?', 'Change this to eight minutes'])
    expect(objectiveQuestion(words)).toBeUndefined();
  expect(review('What changed on branch 1.7?')).toBeUndefined();
});

it('separates a seal line inspection count from a mass loss and holds a decision on contradictory repeats',()=>{
  const pack=readings.map((r,i)=>({...r,metric:'Seal rejects',unit:'parts',per:'lot',basis:'Cell 4 · lid 80 mm',
    source:'Inspection '+i,amount:[10,9,6][i],exposure:[2,3,1][i],change:i?'New guide':''}));
  const report={...pack[1],id:'verbal',amount:700,kind:'Reported estimate' as const,source:'Shift huddle'};
  const before=inspect([...pack,report]);
  expect(before).toContain('Mixed results');
  expect(before).toContain('5 → 3 parts per lot · Improved');
  expect(before).toContain('5 → 6 parts per lot · Worse');
  expect(before).toContain('Same change');
  expect(before).toMatch(/independent inspection/i);
  expect(before).toMatch(/disagree/i);
  expect(before).not.toMatch(/scale|tare|weigh|700/i);
  const amended=correctReading([...pack,report],pack[2].id,{...amend,amount:2,exposure:1,source:'Checked count'});
  const after=inspect(amended);
  expect(after).toContain('Improved against baseline');
  expect(after).toContain('5 → 2 parts per lot · Improved');
  expect(after).toContain('Corrected trial');
  expect(after).not.toMatch(/PRIVATE|Mixed|5 → 6|Inspection 2/);
  expect(after).toContain('Reported estimate');
});
it('separates interventions and identifies the changed decision after correcting a bakery baseline',()=>{
  const variants=[base,{...first,change:'Short proof'},{...second,change:'Divider check'}];
  const original=inspect(variants);
  expect(original).toContain('Different changes');
  expect(original).toContain('Short proof · Scale B');
  expect(original).toContain('6 → 9 kg per tonne · Worse');
  expect(original).toContain('6 → 4 kg per tonne · Improved');
  expect(original).toMatch(/tare/);
  const corrected=inspect(correctReading(variants,base.id,amend));
  expect(corrected).toContain('Corrected baseline');
  expect(corrected).toContain('3 → 4 kg per tonne · Worse');
  expect(corrected).not.toMatch(/PRIVATE|6 → 4|Scale A/);
});
it('does not mistake time lost to rejects for material loss or claim a cause from a stop count',()=>{
  const stops=readings.map(r=>({...r,metric:'Reject station downtime',unit:'min',per:'shift'}));
  expect(inspect(stops)).toMatch(/starvation/);
  expect(inspect(stops)).toMatch(/downstream/);
  expect(inspect(stops)).not.toMatch(/tare/);
  expect(inspect(readings.map(r=>({...r,metric:'Waste',unit:'litres'})))).not.toMatch(/tare|reweigh/);
});


import {briefPages,updatedBrief} from '../branchBrief';

it('challenges a measured verdict with a matched verbal lead without scoring it',()=>{
  const measuredRun={...second,change:'Divider trial'};
  // Baseline 6 kg/t. Measured 4, reported 8 despite a smaller gross loss.
  const lead={...measuredRun,id:'lead',amount:8,exposure:1,kind:'Reported estimate' as const,source:'Night call'};
  const check=(edit:Partial<Reading>)=>inspect([base,measuredRun,{...lead,...edit}]);
  expect(check({})).toMatch(/Hold the rollout.*opposite direction/);
  expect(check({})).toContain('6 → 4 kg per tonne');
  expect(check({})).not.toMatch(/6 → 8|Mixed results|Worse/);
  expect(check({kind:'Observation'})).toContain('opposite direction');
  for(const patch of [{amount:6},{amount:32,exposure:8},{change:'Different trial'},{basis:'Different product'},
    {subject:'Earlier wording'},{node:'other'},{date:'2026-06-30'},{unit:'g'},{per:'hour'},{baseline:'missing'}])
    expect(check(patch)).not.toContain('opposite direction');
  const confirmed=correctReading([base,measuredRun,lead],'lead',{...amend,amount:8,exposure:1});
  expect(inspect(confirmed)).toContain('Mixed results');
  expect(inspect(confirmed)).toContain('6 → 8 kg per tonne · Worse');
  const checked=correctReading(confirmed,'lead',{...amend,amount:3,exposure:1});
  expect(inspect(checked)).not.toMatch(/Mixed results|opposite direction|PRIVATE|Night call/);
  expect(inspect(checked)).toContain('6 → 3 kg per tonne · Improved');
  expect(checked[2].revisions?.map(r=>r.kind)).toEqual(['Reported estimate','Measured']);
});

it('keeps a long reviewed brief in order without swallowing the decision or cutting identifiers',()=>{
  const text=inspect(readings);
  const sections=briefPages('Waste trial',text);
  expect(sections.length).toBeGreaterThan(1);
  expect(sections.every(p=>p.body.length<=400)).toBe(true);
  expect(sections.map(p=>p.body).join(' ').replace(/\s+/g,' ')).toBe(text.replace(/\s+/g,' '));
  expect(briefPages('Short',' A decision. ')).toEqual([{heading:'Short',body:'A decision.',answer:'',question:''}]);
  expect(briefPages('Blank','   ')).toEqual([]);
  expect(briefPages('Too many','a '.repeat(2001))).toEqual([]);
  expect(briefPages('Long ID','x'.repeat(401))).toEqual([]);
  expect(briefPages('Limit',Array(10).fill('a'.repeat(400)).join('\n'))).toHaveLength(10);
});

it('refreshes only an intact calculation and protects hand-edited wording',()=>{
  const old=inspect(readings),next=inspect(correctReading(readings,base.id,amend));
  expect(updatedBrief('Handover\n'+old+'\nCheck line 3',old,next)).toBe('Handover\n'+next+'\nCheck line 3');
  expect(updatedBrief(old,old,'Check $& on the sheet')).toBe('Check $& on the sheet');
  expect(updatedBrief(old.replace('Mixed results','Unclear'),old,next)).toBeUndefined();
  expect(updatedBrief(old+' and '+old,old,next)).toBeUndefined();
});
