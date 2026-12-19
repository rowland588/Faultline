import {describe,expect,it} from 'vitest';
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
