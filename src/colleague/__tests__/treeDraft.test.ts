import {proposalFor} from '../work/treeAdvice';
import {describe,expect,it} from 'vitest';
import {meetingTree,populate,readDraft,sampleAreas,treeRequest,writePrompt} from '../work/treeDraft';
import {emptyPlan} from '../work/tracker';

describe('Draft a complete business tree',()=>{
  it('takes a request for a tree, not a discussion or a refusal',()=>{
    for(const s of ['Luna make me a full lever tree meeting design system for all departments','Could you design a lever tree for stock control?','Build a meeting system for all departments'])expect(treeRequest(s)).toBe(true);
    for(const s of ['How do I create a lever tree?','Do not create a lever tree','Make a lever tree? Not yet.','Review this lever tree'])expect(treeRequest(s)).toBe(false);
  });
  it('retains each department and offers decisions, timing, feedback and an impact check',()=>{
    const names=[...sampleAreas,'Paint shop','Stores','Production  ','STORES'];
    const tree=meetingTree(names);
    const plan=populate({...emptyPlan(),kind:'tree'},tree);
    expect(plan.conditions).toHaveLength(5);
    expect(plan.actions).toEqual([]);
    expect(new Set(plan.steps!.map(s=>s.id)).size).toBe(plan.steps!.length);
    expect(plan.steps!.every(s=>plan.conditions!.some(c=>c.id===s.condition))).toBe(true);
    for(const name of names.slice(0,-2))expect(plan.steps!.filter(s=>s.what.startsWith(name+' · '))).toHaveLength(1);
    expect(JSON.stringify(plan)).toMatch(/10 minutes.*access with Production.*sponsor.*next handover.*measured impact/);
    expect(()=>populate(plan,tree)).toThrow();
  });
  it('limits a rewrite to the selected branch and retains the original ID',()=>{
    const tree=populate({...emptyPlan(),kind:'tree'},meetingTree(['Assembly']));
    const raw=JSON.stringify({reply:'Shorter wording',edits:[{op:'rename',at:'2',text:'Each lead resolves or escalates gaps'}]});
    expect(()=>proposalFor(tree,raw,'1')).toThrow();
    const next=proposalFor(tree,raw,'2').next;
    expect(next.conditions![1].id).toBe(tree.conditions![1].id);
    expect(next.conditions![1].text).toBe('Each lead resolves or escalates gaps');
    expect(next.steps).toEqual(tree.steps);
  });
  it('rejects truncated work and missing departments, and strips extra instructions',()=>{
    const d=meetingTree(['Assembly','Paint']);
    expect(()=>readDraft(JSON.stringify(d),['Assembly','Welding'])).toThrow();
    expect(()=>readDraft('Here is your tree',[])).toThrow();
    expect(()=>readDraft(JSON.stringify({...d,branches:[{condition:'Safety',steps:[]}]}),[])).toThrow();
    const proposal=readDraft(JSON.stringify({...d,actions:['Do this'],grades:{}}),['Assembly','Paint']);
    expect(proposal).toEqual(d);
    const prompt=writePrompt('Meeting system',['Assembly','Paint'],proposal,'Include the night shift');
    expect(prompt).toContain('Include the night shift');
    expect(prompt).toContain(d.title);
  });
});
