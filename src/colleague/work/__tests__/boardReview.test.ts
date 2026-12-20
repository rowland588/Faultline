import {describe,expect,it} from 'vitest';
import {boardReviewMessage} from '../boardReview';
import type {revisionPages} from '../materialBranches';

const words='Would this work at handover?\nWhich change is worth the space?';
const page={heading:'Private heading',body:'Private note',question:'Private question',answer:'Trainer only',at:'2.1'};
const first={lines:['Mixer B','Mixer A'],kpis:['Waste (kg)','Output (units)']};
const second={lines:['Packing “West”'],kpis:['Stops (min)']};

describe('Read-only review of a saved whiteboard',()=>{
  it('keeps the question and exact grids in order while excluding the rest of the edition',()=>{
    const augmented={...first,notes:'Private observation'};
    const pages:ReturnType<typeof revisionPages>=[
      {...page,board:augmented},
      {...page,columns:['Batch','Check result']},
      {...page,steps:['Review','Sign off']},
      {...page,board:second},
    ];
    const before=structuredClone(pages);
    const message=boardReviewMessage(words,pages);
    expect(JSON.parse(message.split('\n').slice(-1)[0])).toEqual({question:words,prior:[{board:first},{board:second}]});
    expect(message).not.toMatch(/Private|Trainer only|2\.1|Batch|Sign off/);
    expect(pages).toEqual(before);
  });

  it('requests a judgement and a usable change in reply alone, allowing for the existing follow-up row',()=>{
    const message=boardReviewMessage(words,[{...page,board:first}]);
    expect(message).toContain('Issue, Action, Owner and Check time');
    expect(message).toContain('direct judgement');
    expect(message).toContain('actual words or column order');
    expect(message).toContain('trade-off');
    expect(message).toContain('Blank cells are intentional');
    expect(message).toContain('Return only JSON {"reply":"plain advice"}');
    expect(message).toContain('No tools, edits, assignments, save claims or material');
  });

  it('leaves unrelated pages out when there is no whiteboard to judge',()=>{
    const message=boardReviewMessage(words,[{...page,columns:['Operator','Weight (g)']}]);
    expect(JSON.parse(message.split('\n').slice(-1)[0])).toEqual({question:words,prior:[]});
    expect(message).toContain('ask which whiteboard');
  });
});
