import {describe,expect,it} from 'vitest';
import {eligibleTrees,workspaceTarget} from '../treeTarget';
import {approvedBoard,referencedBoard} from '../boardReference';
import {savedBoardOptions} from '../savedBoardOptions';
import {emptyPlan,type Stream} from '../tracker';
import {designReview,namedTrees,recentReview,reviewScope} from '../treeReview';

const tree=(title:string,id:string):Stream=>({id,title,owner_id:'owner',customer:'mill',revision:3,
  plan:{...emptyPlan(),kind:'tree',note:'PRIVATE',outcome:'Purpose of '+id,
    conditions:[{id:'handover',text:'Every open stop reaches the next team'}],
    steps:[{id:'record',condition:'handover',what:'Record unresolved stops'},
      {id:'check',condition:'handover',parent:'record',what:'Check the decision at handover'}]}});
const shift=tree('Tier 1 · Shift System Lever Tree','shifts');
const safety=tree('Safety','safety');
const rows=[shift,safety,tree('Shift system','short')];
const review=(q:string,history:string[]=[])=>designReview(rows,'owner','mill',q,history);
const question='What would you change in my Tier One shift system lever tree?';
const first=['You · '+question,'Luna · Add an escalation route under 1.'];
const follow=[...first,'You · What should go under branch 1?','Luna · Call the shift lead.'];

describe('Design a saved Lever Tree with Luna',()=>{
  it('reads the named design and its nested steps across speech and punctuation',()=>{
    for(const q of [question,'Does the Tier-1 Shift System tree hang together?',
      'How does my Tier 1 shift system lever tree look?','Can you suggest a new step in the Tier 1 shift system tree?',
      'Would you change anything on the Tier 1 Shift System tree?','Help me design the Tier 1 shift system tree.']){
      const text=review(q);
      expect(text).toContain('Purpose of shifts');
      expect(text).toContain('"key":"1.1.1","text":"Check the decision at handover","role":"step","parent":"1.1"');
      expect(text).toContain('Write a proposed condition and the practical steps');
      expect(text).not.toMatch(/PRIVATE|Purpose of short|Purpose of safety/);
    }
  });
  it('uses one scope for consecutive design questions and the later handoff',()=>{
    expect(reviewScope(rows,'What should go under branch 1?',first)).toEqual([shift]);
    expect(reviewScope(rows,'How can I word the Safety step?',first)).toEqual([shift]);
    expect(recentReview(rows,follow)).toEqual({targets:[shift],discussion:follow});
    const text=review('Would the steps be enough?',follow);
    expect(text).toContain('Purpose of shifts');
    expect(text).toContain('Call the shift lead.');
    expect(text).not.toContain('Purpose of short');
  });
  it('keeps a clarification but leaves the earlier proposal behind on correction',()=>{
    expect(review('Tier one shift system, please.',['You · Review my lever tree.','Luna · Which one?'])).toContain('Purpose of shifts');
    const corrected=review('No, I meant Safety.',follow);
    expect(corrected).toContain('Purpose of safety');
    expect(corrected).not.toMatch(/Purpose of shifts|Call the shift lead|escalation route/);
  });
  it('clarifies genuine ambiguity or missing names without supplying any branches',()=>{
    expect(namedTrees(rows,'Review Shift system and Tier 1 Shift system')).toHaveLength(2);
    for(const q of ['Review the Shift system and Tier 1 Shift system trees','Review the Dispatch tree']){
      expect(reviewScope(rows,q,first)).toEqual([]);
      expect(review(q,first)).not.toMatch(/Purpose of|escalation route/);
    }
    expect(reviewScope([...rows,{...shift,id:'duplicate'}],question,[])).toEqual([]);
  });
  it('does not narrow general advice, new designs or operational reviews',()=>{
    for(const q of ['What do you think of our safety culture?','Review our supplier conditions.',
      'What do you think of this new product?','Help me design a new safety lever tree.',
      'Review the evidence on the Safety tree','Review the Safety tree for my other customer.']){
      expect(review(q,first)).toBeUndefined();
      expect(recentReview(rows,[...first,'You · '+q,'Luna · Another topic.'])).toBeUndefined();
    }
  });
  it('breaks on private and incomplete turns and filters other customers and owners before matching',()=>{
    for(const stop of ['Private note','Switch to another customer','Review the trial results']){
      expect(review('Would the steps be enough?',[...first,'You · '+stop,'Luna · PRIVATE'])).toBeUndefined();
    }
    expect(recentReview(rows,[...first,'You · Review the Safety tree'])).toBeUndefined();
    const other=tree(shift.title,'foreign');
    const text=designReview([...rows,{...other,customer:'elsewhere'},{...other,owner_id:'someone'}],
      'owner','mill',question,[]);
    expect(text).toContain('Purpose of shifts');
    expect(text).not.toContain('foreign');
  });
  it('keeps a branch question on its selected step without resending a past answer containing an extract',()=>{
    const text=designReview([shift],'owner','mill','What do you think of this?',
      ['You · '+question,'Luna · PREVIOUS EXTRACT'],'check');
    expect(text).toContain('"selected":"1.1.1"');
    expect(text).not.toContain('PREVIOUS EXTRACT');
  });
});


describe('Review the design open in My work',()=>{
  const ask='Luna what do you think of the Lever Tree? Is it good enough? What’s missing? What should we add?';
  const answer='Add a fallback when nobody answers under 1.1.';
  const history=['You · '+ask,'Luna · '+answer];
  it('judges the visible wording and proposes actual steps without sending private notes',()=>{
    const draft={...shift,plan:{...shift.plan,objective:true,outcome:'Make changes survive handover'}};
    const open=[safety,draft];
    expect(reviewScope(open,ask,[],draft.id)).toEqual([draft]);
    const text=designReview(open,'owner','mill',ask,[],'record',draft.id);
    expect(text).toContain('lead with a direct judgement');
    expect(text).toContain('Give the actual words');
    expect(text).toContain('Make changes survive handover');
    expect(text).toContain('"selected":"1.1"');
    expect(text).toContain('Check the decision at handover');
    expect(text).not.toMatch(/PRIVATE|Purpose of safety/);
    expect(draft.plan.steps).toHaveLength(2);
  });
  it('keeps the same design through brief follow-ups and hands the proposal to the editor',()=>{
    for(const question of ['Is it good enough?','What’s missing?','What should we add?','Which actions should we add?']){
      expect(reviewScope(rows,question,history,shift.id)).toEqual([shift]);
      expect(designReview(rows,'owner','mill',question,history,undefined,shift.id)).toContain(answer);
    }
    expect(workspaceTarget('Yes do that',history,rows,shift)).toMatchObject({matches:[shift],edit:true,discussion:history});
  });
  it('respects a named design over the open one and refuses unknown or ambiguous names',()=>{
    const named=designReview(rows,'owner','mill','Review the Safety tree',[],'record',shift.id);
    expect(named).toContain('Purpose of safety');
    expect(named).not.toMatch(/Purpose of shifts|"selected"/);
    expect(reviewScope([shift],ask,[])).toEqual([shift]);
    expect(reviewScope(rows,ask,[])).toEqual([]);
    expect(reviewScope(rows,'Review the Dispatch tree',[],shift.id)).toEqual([]);
    expect(reviewScope(rows,'Review the tree called Dispatch',[],shift.id)).toEqual([]);
    expect(reviewScope([...rows,{...safety,id:'duplicate'}],'Review the Safety tree',[],shift.id)).toEqual([]);
    expect(workspaceTarget('Yes do that',['You · Review the Dispatch tree','Luna · Which one?'],rows,shift)?.matches).toEqual([]);
  });
  it('leaves deliverables, explicit edits, private matters and progress requests on their own routes',()=>{
    for(const q of ['Review the tree and create me a whiteboard','Help me design a document for this tree',
      'Can you add an escalation step to this tree?', 'Review outstanding actions on this tree',
      'Review the evidence on this tree','Between us, what is missing from the tree?']){
      expect(reviewScope(rows,q,history,shift.id)).toBeUndefined();
    }
  });
});

describe('A workstream with an explicitly chosen Lever Tree',()=>{
  const embedded=(kind?:'work'):Stream=>{
    const row=tree('Shift control','embedded');
    row.plan.kind=kind;
    row.plan.objective=true;
    row.plan.actions=[{id:'personal',what:'PRIVATE reminder',who:'PRIVATE owner',due:'',done:false}];
    row.plan.materials=[{id:'board',title:'Shift grid',origin:{node:'record',subject:'Record unresolved stops',
      title:row.title,revision:row.revision,links:0,at:'2026-12-20'},
      pages:[{heading:'Handover',body:'Check each line.',board:{lines:['Mixing'],kpis:['Output (kg)']},
        question:'',answer:'PRIVATE key'}]}];
    return row;
  };
  const revise='Revise the saved whiteboard on branch 1.1 of the Shift control Lever Tree.';
  const ask='Review the Shift control Lever Tree.';
  it.each(['work' as const,undefined])('scopes design and board reads without changing kind %s',kind=>{
    const row=embedded(kind);
    const original=structuredClone(row);
    const text=designReview([row,{...row,owner_id:'other'},{...row,customer:'elsewhere'}],'owner','mill',ask,[]);
    expect(text).toContain('Record unresolved stops');
    expect(text).not.toContain('PRIVATE');
    expect(savedBoardOptions([row],revise)?.boards.map(b=>b.id)).toEqual(['board']);
    const ref=approvedBoard(row,'board');
    expect(ref).toEqual({tree:row.id,revision:row.revision,node:'record',material:'board'});
    expect(referencedBoard([row],ref!)?.saved.id).toBe('board');
    expect(workspaceTarget('Open the Shift control workstream',[],[row])?.matches).toEqual([row]);
    expect(row).toEqual(original);
  });
  it('rejects a withdrawn, deleted or removed strategy and plain work',()=>{
    const row=embedded('work');
    const ref=approvedBoard(row,'board')!;
    for(const patch of [{objective:false},{deletedOn:'2026-12-20'},{removedTree:{at:'2026-12-20'}},
      {outcome:'',conditions:[]},{collection:{type:'studio' as const,title:'Document',entries:[]}}]){
      const rows=[{...row,plan:{...row.plan,...patch}}];
      expect(eligibleTrees(rows)).toEqual([]);
      expect(designReview(rows,'owner','mill',ask,[])).toBeUndefined();
      expect(referencedBoard(rows,ref)).toBeUndefined();
      expect(savedBoardOptions(rows,revise)).toBeUndefined();
    }
  });
  it('keeps generic tree edits away from personal work and overlapping titles',()=>{
    const row=embedded('work'),rows=[row,tree('Control','control')];
    expect(workspaceTarget('Add a step to the Shift control Lever Tree',[],rows)?.matches).toEqual([]);
    expect(workspaceTarget('Apply those changes',['You · '+ask,'Luna · Add a step.'],rows)?.matches).toEqual([]);
  });
});
