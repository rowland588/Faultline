import {draftExplanation} from './objectives';
import {describe,expect,it} from 'vitest';
import {clientCopy,edition,sheets,trainerCopy} from './publication';
import {pageVisual,visualText,sheetInstructions} from './pageVisual';
import {workProposal} from './workAdvice';
import {combined} from './workspaceLinks';
import {emptyPlan,type Stream} from './tracker';

const page={heading:'Check the batch',body:'Compare like for like.',question:'What changed?',answer:'TRAINER ONLY',detail:'HIDDEN'};
const original={id:'a3355cc2-af34',title:'INTERNAL',origin:{title:'SECRET',revision:2,at:'2026-12-17T15:27:00Z',links:3},
  pages:[page,{...page,body:'EXCLUDED'},{...page,heading:'Check the next run'}]};

describe('Workspace editions for a meeting',()=>{
  it('requires an explicit valid selection and title',()=>{
    for(const indices of [[],[-1],[0,3],[0.1],[NaN]]) expect(clientCopy(original,'Brief',indices)).toBeUndefined();
    expect(clientCopy(original,'  ',[0])).toBeUndefined();
    expect(clientCopy(original,'x'.repeat(96),[0])).toBeUndefined();
  });
  it('retains the edition and order without copying hidden data or editing the source',()=>{
    const before=structuredClone(original);
    const copy=clientCopy(original,'Finish review',[2,0,2])!;
    expect(copy.pages.map(p=>p.heading)).toEqual(['Check the batch','Check the next run']);
    expect(copy.reference).toBe('Revision 2 · 2026-12-17 · A3355CC2');
    expect(JSON.stringify(copy)).not.toMatch(/TRAINER|HIDDEN|EXCLUDED|SECRET|INTERNAL/);
    copy.pages[0].heading='Changed';
    expect(original).toEqual(before);
    expect(trainerCopy(original).pages[0].answer).toBe('TRAINER ONLY');
    expect(edition({...original,origin:undefined})).toBe('Saved edition · A3355CC2');
  });
  it('balances sheets and preserves every point once in order',()=>{
    for(let n=1;n<=10;n++){
      const pages=Array.from({length:n},(_,i)=>({...page,heading:String(i)}));
      const groups=sheets(trainerCopy({...original,pages}));
      expect(groups.every(g=>g.pages.length<=4 && (n===1||g.pages.length>=2))).toBe(true);
      expect(groups.flatMap(g=>g.pages)).toEqual(pages);
    }
  });
});


describe('A plan and a writable floor check',()=>{
  const plan={...page,steps:['Match the lot','Time the release','Verify on the next shift']};
  const sheet={...page,columns:['Run','Speed (packs/min)','Waste (kg)']};
  it('preserves editions, isolates label arrays and gives each visual its own A3',()=>{
    const item={...original,pages:[page,plan,sheet,page,{...sheet,columns:['Secret','Unapproved']}]};
    const client=clientCopy(item,'Release study',[3,2,1,0])!;
    expect(sheets(client).map(s=>s.from)).toEqual([0,1,2,3]);
    expect(visualText(client.pages[1])).toContain('Verify on the next shift');
    expect(visualText(client.pages[2])).toContain('Waste (kg)');
    expect(JSON.stringify(client)).not.toMatch(/Unapproved|Secret|TRAINER|HIDDEN/);
    client.pages[2].columns![0]='Different';
    expect(sheet.columns[0]).toBe('Run');
    expect(clientCopy(item,'Review',[1])?.pages[0].columns).toBeUndefined();
  });
  it('reads a previous recording header, without interpreting measurements or ordinary prose as a table',()=>{
    const old={...page,heading:'Record one row per run',body:'Line | Speed (rpm) | Waste (kg). Use one clock.'};
    expect(pageVisual(old).columns).toEqual(['Line','Speed (rpm)','Waste (kg)']);
    expect(pageVisual({...old,heading:'Plan'})).toEqual({});
    expect(pageVisual({...old,body:'A | 1 | 2'})).toEqual({});
    expect(pageVisual({...old,body:'We recorded the first event.'})).toEqual({});
  });
  it('accepts structured labels through the workstream writer without creating tasks',()=>{
    const p=emptyPlan();
    const propose=(value:unknown)=>workProposal(p,'Check','',JSON.stringify({
      reply:'Draft',changes:{material:{title:'Timing',pages:[value]}}
    }));
    const built=propose(sheet).next;
    expect(built.materials?.[0].pages[0].columns).toEqual(sheet.columns);
    expect(built.actions).toEqual([]);
    for(const columns of [['Date'],['Time',' time '],['Shift',{}],['a','b'.repeat(33)],Array.from({length:9},(_,i)=>String(i))]){
      expect(()=>propose({...page,columns})).toThrow();
    }
    expect(()=>propose({...sheet,steps:plan.steps})).toThrow();
    expect(p.materials?.length??0).toBe(0);
  });
});

describe('A blank shift whiteboard',()=>{
  const board={lines:['Packing A','Packing B'],kpis:['Output (packs)','Waste (kg)']};
  const whiteboard={...page,heading:'Tier 1',body:'Write the shift figures on the board.',board};
  const propose=(value:unknown)=>workProposal(emptyPlan(),'Shift meeting','',JSON.stringify({
    reply:'Draft',changes:{material:{title:'Line review',pages:[value]}}
  })).next;

  it('previews one writable board from the proposal without measurements or tasks',()=>{
    const draft=propose({...whiteboard,board:{...board,readings:[123],notes:'PRIVATE'}});
    expect(draft.actions).toEqual([]);
    const pages=draft.materials![0].pages;
    expect(pages).toHaveLength(1);
    expect(pages[0].board).toEqual(board);
    expect(pageVisual(pages[0])).toEqual({board});
    for(const label of [...board.lines,...board.kpis])expect(visualText(pages[0])).toContain(label);
    expect(JSON.stringify(pages)).not.toMatch(/123|PRIVATE|HIDDEN/);
  });

  it('prints a board on its own sheet and publishes only selected labels, even from a saved edition',()=>{
    const saved={...whiteboard,board:{...structuredClone(board),notes:'PRIVATE',readings:['UNVERIFIED']}};
    const item={...original,pages:[page,saved,{...page,heading:'EXCLUDED'}]};
    expect(sheets(trainerCopy(item)).map(group=>group.from)).toEqual([0,1,2]);
    expect(clientCopy(item,'Review',[])).toBeUndefined();
    const copy=clientCopy(item,'Review',[1])!;
    expect(copy.pages).toEqual([{heading:saved.heading,body:saved.body,question:saved.question,answer:'',board}]);
    expect(JSON.stringify(copy)).not.toMatch(/PRIVATE|UNVERIFIED|TRAINER|HIDDEN|SECRET|EXCLUDED|INTERNAL/);
    copy.pages[0].board!.lines[0]='Changed line';
    copy.pages[0].board!.kpis[0]='Changed KPI';
    expect(saved.board.lines).toEqual(board.lines);
    expect(saved.board.kpis).toEqual(board.kpis);
  });

  it('validates both axes and rejects mixed visuals instead of silently losing the board',()=>{
    const six=['x'.repeat(32),'B','C','D','E','F'];
    const valid={lines:['Mill'],kpis:six};
    expect(propose({...page,board:valid}).materials![0].pages[0].board).toEqual(valid);
    for(const axis of ['lines','kpis']){
      for(const labels of [undefined,'Line',[],[' '],['A',1],['A',' a '],['x'.repeat(33)],[...six,'G']]){
        expect(()=>propose({...whiteboard,board:{...board,[axis]:labels}})).toThrow();
      }
    }
    expect(()=>propose({...whiteboard,columns:['Time','Count']})).toThrow();
    expect(()=>propose({...whiteboard,steps:['Count','Confirm']})).toThrow();
  });
});

describe('Strategy brief from the saved lever tree',()=>{
  const tree:Stream={id:'tree',owner_id:'owner',customer:'client',title:'Release',revision:1,
    plan:{...emptyPlan(),kind:'tree',outcome:'Reduce delays',conditions:[{id:'a',text:'Parts are ready'},{id:'b',text:'Checks are timely'}],
      grades:{a:{subject:'Parts are ready',day:'2026-12-16',stage:'In place'},b:{subject:'Old title',day:'2026-12-15',percent:80}},
      note:'PRIVATE',dependencies:[{node:'a',stream:'s'}]}};
  const work:Stream={...tree,id:'s',title:'PRIVATE',plan:{...emptyPlan(),status:'Waiting'}};
  it('keeps a dated judgement distinct from proof and a blocked dependency',()=>{
    const brief=combined(tree,{rows:[tree,work],findings:[],sources:[]},'Review');
    const [,a,b]=brief.pages;
    expect(a.body).toContain('In place · 2026-12-16');
    expect(a.body).toContain('No finding linked');
    expect(a.question).toContain('unblock');
    expect(b.body).toContain('No assessment recorded');
    expect(b.question).toContain('measure first');
    expect(JSON.stringify(brief)).not.toMatch(/PRIVATE|80%|Old title/);
    expect(tree.plan.materials).toBeUndefined();
  });
  it('keeps a completed task distinct from evidence and rejects lost links',()=>{
    expect(()=>combined(tree,{rows:[tree],findings:[],sources:[]},'Review')).toThrow(/unavailable/);
    const done:Stream={...work,plan:{...work.plan,status:'Complete'}};
    const brief=combined(tree,{rows:[tree,done],findings:[],sources:[]},'Review');
    expect(brief.pages[1].body).toContain('Outstanding dependencies · 0 of 1');
    expect(brief.pages[1].question).toContain('measure first');
  });
});

describe('Objective study review',()=>{
  it('keeps a design explanation separate from confirmation of an action',()=>{
    const line='One printable page with three columns and one row per collection. Keep bread and dough separate.';
    expect(draftExplanation(line)).toBe(line);
    for(const value of ['I saved that.', 'Sent to the team.', 'Already filed.', '{"reply":"ok"}', null, '', 'x'.repeat(551)])
      expect(draftExplanation(value)).toContain('Review the draft');
  });
  it('gives extra run fields space and prints the four standard labels once',()=>{
    expect(sheetInstructions('Run ID: ___ Line: ___ Product: ___ Shift: ___\nStart: ___ Finish: ___ Run time (min): ___\nTare the bin.')).toEqual(
      {extra:['Run ID','Product','Start','Finish','Run time (min)'],body:'Tare the bin.'});
    for(const body of ['Shift: Nights. Line: ___','Line: ___ and check the label.','Run ID: ___','Shift: ___ Product: biscuits'])
      expect(sheetInstructions(body)).toEqual({body,extra:[]});
  });
});
