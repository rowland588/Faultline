import { describe, expect, it } from 'vitest';
import { reviseStrategy, strategyIntent, strategySections } from '../strategy';
import { writingGuidance, writingRequest } from '../../../colleague/knowledgeDocuments';

describe('A3 strategy draft',()=>{
  it('recognises a request to draft the proposal separately from a correction or a question',()=>{
    const words='Can you draft a landscape strategy A3 for our pilot?';
    const task=writingRequest(words);
    expect(task?.kind).toBe('strategy A3');
    expect(writingGuidance(task!.kind,words)).toContain('six text sections');
    expect(strategyIntent('Please update our A3 strategy with one coach')).toBe('revise');
    for(const other of ['How would you structure an A3 strategy?', 'Do not edit the A3 strategy',
      'Draft an A3 brief for an investigation','Build a 5S training presentation','Create an A3 problem solving sheet']){
      expect(strategyIntent(other)).toBeUndefined();
    }
  });
  it('requires five distinct conditions and at least one step each, without dependencies',()=>{
    const sections=['Purpose','Dispatch','Production','Maintenance','Supply','Quality'].map(heading=>({
      kind:'text' as const,heading,text:'Trace one run.\nReturn the decision.',
    }));
    expect(strategySections(sections)).toBe(true);
    expect(strategySections(sections.slice(1))).toBe(false);
    for(const bad of [{text:'  '},{heading:'Dispatch'},{text:'x'.repeat(101)},{chartId:'chart'},{evidence:['result']}]){
      expect(strategySections([...sections.slice(0,5),{...sections[5],...bad}])).toBe(false);
    }
  });
});

describe('one A3 edition for related corrections', () => {
  const sections = ['Purpose','Dispatch','Coaching','Stores','Review','Quality'].map((heading,i) =>
    ({id:String(i),kind:'text' as const,heading,text:'Observe one shift.'}));
  const report = {strategy:{},form:'report' as const,id:'A',version:2,title:'Pilot',at:1,updated:1,sections};
  const coach = {sectionId:'2',section:{text:'Coach Dispatch first.'}};
  const review = {sectionId:'4',section:{text:'Review on Friday.'}};
  const both = 'Revise conditions 2 and 4 in the strategy A3.';

  it('accepts either order, without touching the source or other branches', () => {
    const result = reviseStrategy(report,[review,coach],both);
    expect(result).toEqual(sections.map(s => s.id==='2' ? {...s,...coach.section} : s.id==='4' ? {...s,...review.section} : s));
    expect(sections.every(s=>s.text==='Observe one shift.')).toBe(true);
  });
  it('rejects a partial, duplicate, unchanged, unsupported or misdirected correction as a whole', () => {
    expect(reviseStrategy(report,[coach],both)).toBeUndefined();
    expect(reviseStrategy(report,[coach],'Update two conditions')).toBeUndefined();
    expect(reviseStrategy(report,[coach,review],'Revise condition 2 and condition 3')).toBeUndefined();
    for (const other of [coach,{...review,sectionId:'unknown'},{...review,section:{text:'Observe one shift.'}},
      {...review,section:{text:'x'.repeat(101)}},{...review,section:{...review.section,chartId:'chart'}}]) {
      expect(reviseStrategy(report,[coach,other],'Change the coaching and review')).toBeUndefined();
    }
    expect(sections[2].text).toBe('Observe one shift.');
  });
});
