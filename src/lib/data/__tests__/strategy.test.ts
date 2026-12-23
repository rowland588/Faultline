import { describe, expect, it } from 'vitest';
import { strategyIntent, strategySections } from '../strategy';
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
