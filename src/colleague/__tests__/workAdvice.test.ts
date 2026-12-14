import {describe,expect,it} from 'vitest';
import {emptyPlan} from '../work/tracker';
import {workPrompt,workProposal} from '../work/workAdvice';
const p={...emptyPlan(),supports:'secret-link',note:'secret-note',dashboard:'secret-file',actions:[{id:'a',what:'Review',who:'Sam',due:'',done:false}]};
const propose=(changes:unknown)=>workProposal(p,'Review','Started',JSON.stringify({reply:'Draft',changes}));
describe('private work conversation',()=>{
  it('keeps unrelated and private fields out of the prompt',()=>{
    const q=workPrompt(p,'Review','Started',[],'How am I doing?');
    expect(q).toContain('Sam');expect(q).not.toContain('secret');
  });
  it('discusses without making changes',()=>{
    expect(propose({}).notes).toEqual([]);expect(propose({}).next).toEqual(p);
  });
  it('updates in place, retains links and appends progress without modifying the original',()=>{
    const a=propose({progress:'Done',actions:[{number:1,done:true}],status:'Complete',note:'overwrite',supports:'wrong'});
    expect(a.next.actions).toEqual([{...p.actions[0],done:true}]);
    expect(a.next.supports).toBe(p.supports);expect(a.next.note).toBe(p.note);
    expect(a.progress).toBe('Started\nDone');expect(p.actions[0].done).toBe(false);
  });
  it('rejects invalid dates, owners, unknown actions and incomplete work',()=>{
    for(const c of [{review:'2026-02-30'},{actions:[{number:2,done:true}]},{actions:[{number:1,who:3}]},{status:'Complete'},{actions:[{who:'Sam',what:'Review'}]}])expect(()=>propose(c)).toThrow();
  });
});
