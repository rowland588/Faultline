import {describe,expect,it} from 'vitest';
import {boardReviewMessage,orderedKpis} from '../boardReview';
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

describe('A whiteboard with all six KPI columns occupied',()=>{
  const kpis=['Output (units)','Scrap (kg)','Time lost (min)','Holds (lots)','Rework (%)','Energy (kWh)'];
  const board={lines:['Line B','Line A'],kpis};

  it('asks for a decision and a trade-off with a separate order for the existing grid',()=>{
    const message=boardReviewMessage(words,[{...page,board}]);
    expect(JSON.parse(message.split('\n').slice(-1)[0])).toEqual({question:words,prior:[{board}]});
    expect(message).toContain('handover decision');
    expect(message).toContain('trade-off');
    expect(message).toContain('Preserve every line in place, every label and unit exactly');
    expect(message).toContain('Never invent numbers');
    expect(message).toContain('"reply" first');
    expect(message).toContain('"order" second');
    expect(message).toContain('original 1-based KPI position, excluding Line');
    expect(message).toContain('omit order or return [1,2,3,4,5,6]');
    expect(message).not.toMatch(/Private|Trainer only|clearer wording/);
    expect(boardReviewMessage(words,[{...page,board:first}])).not.toContain('"order"');
  });

  it('moves exact labels from their original positions without changing either input',()=>{
    const order=[3,1,6,4,2,5];
    const original=[...kpis];
    expect(orderedKpis(kpis,order)).toEqual([
      'Time lost (min)','Output (units)','Energy (kWh)','Holds (lots)','Scrap (kg)','Rework (%)',
    ]);
    expect(kpis).toEqual(original);
    expect(order).toEqual([3,1,6,4,2,5]);
  });

  it('never repairs a malformed order or proposes the same grid again',()=>{
    for(const order of [
      undefined,null,'3,1,6,4,2,5',{order:[3,1,6,4,2,5]},[1,2,3,4,5,6],
      [2,1,3,4,5],[2,1,3,4,5,6,7],[2,1,3,4,5,5],[0,1,2,3,4,5],[7,1,2,3,4,5],
      ['2',1,3,4,5,6],[2.5,1,3,4,5,6],[NaN,1,3,4,5,6],Array(6),
    ])expect(orderedKpis(kpis,order)).toBeUndefined();
    expect(orderedKpis(kpis.slice(0,5),[2,1,3,4,5,6])).toBeUndefined();
    expect(orderedKpis([...kpis,'Cost (£)'],[2,1,3,4,5,6])).toBeUndefined();
  });
});
