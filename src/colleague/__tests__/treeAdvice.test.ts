import {describe,expect,it} from 'vitest';
import {emptyPlan} from '../work/tracker';
import {outline,prompt,proposalFor} from '../work/treeAdvice';

const p={...emptyPlan(),note:'private note',situation:'private context',actions:[{id:'secret',what:'my personal task',who:'',due:'',done:false}],
  outcome:'Reduce waste',conditions:[{id:'a',text:'Weight'},{id:'b',text:'Process'}],
  steps:[{id:'s',condition:'a',what:'Weigh'},{id:'t',condition:'a',parent:'s',what:'Record'}]};
const propose=(...edits:unknown[])=>proposalFor(p,JSON.stringify({reply:'Draft',edits}));
describe('Lever Tree discussion',()=>{
  it('only sends labels, paths and selected node',()=>{
    const text=prompt(p,'Quality','t',[],'What is missing?');
    expect(text).toContain('"selected":"1.1.1"');
    expect(text).not.toMatch(/private note|private context|my personal task|secret/);
  });
  it('moves children as a group and keeps IDs, private commitments and the old draft',()=>{
    const {next}=propose({op:'move',at:'1.1',to:'2'},{op:'rename',at:'1.1.1',text:'Measure'});
    expect(outline(next).slice(-1)[0]).toEqual({key:'2.1.1',id:'t',text:'Measure'});
    expect(next.actions).toBe(p.actions);
    expect(p.steps[1].what).toBe('Record');
  });
  it('adds a branch and removes one leaf',()=>{
    const {next}=propose({op:'add',at:'root',text:'New condition',children:['Verify']},{op:'remove',at:'1.1.1'});
    expect(outline(next).slice(-1)[0]?.key).toBe('3.1');
    expect(outline(next).some(n=>n.id==='t')).toBe(false);
  });
  it('rejects missing targets, parent deletion, cycles and unrecognised commands',()=>{
    for(const edit of [{op:'remove',at:'4'},{op:'remove',at:'1.1'},{op:'move',at:'1.1',to:'1.1.1'},{op:'write',at:'root'}])
      expect(()=>propose(edit)).toThrow();
  });
});
