import { describe,expect,it } from 'vitest';
import { readProgramme } from '../programme';
import { reorderedModules,requestedOrder,sequenceRequest } from '../programmeSequence';

const text=(heading:string,text:string)=>({kind:'text' as const,heading,text});
const names=['Cut','Cut and seal','Release','Metal shop'];
const plan=readProgramme([text('Purpose','Prevent escapes'),text('Question','Where does it slip?'),
  text('Conditions','Traceable\nReliable\nDurable\nVisible\nSafe'),...names.map(name=>text(name,[
    'Traceable','Agree what fits','Ask for help','Check the joint','Match the parts','Choose a comparison',
    'Bring the '+name+' example.','Keep or stop','Check at shift start',
  ].join('\n')))],2);
if(!plan)throw new Error('Invalid sample');
const sample=plan;

describe('Programme sequence changes',()=>{
  it('keeps questions and tentative options conversational',()=>{
    for(const words of ['Should we swap Cut and Release in the programme?',
      'What if we move Release before Cut in the programme?',
      'Discuss our programme and swap options with the coach.',
      'Do not swap Cut and Release in the programme.',
      'Swap the chairs and table.'])
      expect(sequenceRequest(words),words).toBe(false);
  });
  it('recognises names in the saved plan, including overlapping and multiword names',()=>{
    const swap='Swap Cut and seal with Release in the programme.';
    expect(sequenceRequest(swap)).toBe(true);
    expect(requestedOrder(sample,swap)).toEqual(['Cut','Release','Cut and seal','Metal shop']);
    expect(requestedOrder(sample,'Move Metal shop ahead of Cut and seal.')).toEqual(['Cut','Metal shop','Cut and seal','Release']);
    expect(requestedOrder(sample,'Move Cut after Release.')).toEqual(['Cut and seal','Release','Cut','Metal shop']);
    expect(requestedOrder(sample,'Put Release first.')).toEqual(['Release','Cut','Cut and seal','Metal shop']);
    expect(requestedOrder(sample,'Move Cut last.')).toEqual(['Cut and seal','Release','Metal shop','Cut']);
  });
  it('asks instead of committing an ambiguous or partial change',()=>{
    for(const words of ['Swap Cut and Cut','Swap Cut and Cutting','Swap Cut and Release or Metal shop',
      'Move Release before Cut and move Cut before Metal shop','Swap Release and Cut and remove Metal shop',
      'Keep Cut first and swap Cut and Release','Move Release ahead of Cut if they agree',
      'Swap Cut and Release, and shorten the workshop.'])
      expect(requestedOrder(sample,words),words).toBeUndefined();
    expect(reorderedModules(sample,['Cut','Cut','Release','Metal shop'])).toBeUndefined();
    expect(reorderedModules(sample,names.slice(1))).toBeUndefined();
    expect(reorderedModules(sample,[...names.slice(1),'Unknown'])).toBeUndefined();
  });
  it('takes the handover from the previous department without rewriting the source',()=>{
    const before=structuredClone(sample);
    const next=reorderedModules(sample,['Release','Cut','Cut and seal','Metal shop']);
    expect(next?.[0].interface).toContain('Traceable');
    expect(next?.[1].interface).toBe('From Release · Bring the Release example.');
    expect(next?.[3].interface).toBe('From Cut and seal · Bring the Cut and seal example.');
    expect(sample).toEqual(before);
  });
});
