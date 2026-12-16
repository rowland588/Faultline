import {describe,expect,it} from 'vitest';
import {branchContext,inspectBranch} from '../work/branchContext';
import {layout,proposal,result,reviewWorkspace,standard} from '../work/workspaceReview';
import type {Plan,Stream} from '../work/tracker';

const plan:Plan={kind:'tree',status:'Active',note:'private',history:[],actions:[],next:'',review:'',dashboard:'',
  outcome:'Reduce rejects',conditions:[{id:'c',text:'Check the scales'},{id:'other',text:'Other condition'}],
  steps:[{id:'s',condition:'c',what:'Check the zero'}],
  grades:{c:{subject:'Check the scales',day:'2026-12-01',percent:12,stage:'In progress'}},
  evidenceLinks:{s:['hidden-key'],other:['private-name']},
  dependencies:[{node:'s',stream:'w',task:'a'}]};
const row:Stream={id:'r',owner_id:'one',customer:'mine',title:'Quality',revision:1,plan};
const work:Stream={...row,id:'w',title:'Calibration',plan:{kind:'work',status:'Waiting',note:'never share',history:[],next:'',review:'',dashboard:'',
  actions:[{what:'Check weight',id:'a',due:'2026-12-15',done:false,who:'team'}]}};

describe('Workspace review',()=>{
  it('names the direct gap and separate child link, with live dependency state and no file identifiers',()=>{
    const b=branchContext(plan,'c',[work]);
    expect(b.map(x=>x.key)).toEqual(['1','1.1']);
    expect(b[0].fileLinks).toBe(0);
    expect(b[1].dependencies).toEqual(['Waiting']);
    const answer=inspectBranch('show me the evidence',b);
    expect(answer).toMatch(/12%.*No file linked directly\nBelow.*1 evidence link.*1 waiting/);
    expect(JSON.stringify(b)).not.toMatch(/hidden-key|Other condition|private-name|Check weight/);
    expect(branchContext(plan,'missing',[work])).toEqual([]);
    expect(branchContext({...plan,conditions:[{id:'c',text:'Replaced'}]},'c',[])[0].grade).toBeUndefined();
    expect(branchContext(plan,'s',[])[0].dependencies).toEqual(['Unavailable']);
  });
  it('keeps only current work and separates a private action from an evidence gap',()=>{
    const review=reviewWorkspace([row,work,{...work,customer:'other'}, {...work,owner_id:'other'}, {...work,plan:{...work.plan,deletedOn:'today'}}],'one','mine','2026-12-16');
    expect(review.buckets.due).toHaveLength(1);
    expect(review.buckets.gaps.map(x=>x.node)).toEqual(['c']);
    expect(review.buckets.waiting).toHaveLength(2);
    expect(review.summary).not.toContain('never share');
    expect(reviewWorkspace([row],'one','else').trees).toHaveLength(0);
  });
  it('rejects unsupported views and sanitises extra fields',()=>{
    for(const cards of [[],['gaps','gaps'],['__proto__'],['constructor'],['code']])
      expect(layout({...standard,cards},['work'])).toBeUndefined();
    expect(()=>proposal('{"proposal":"Run","view":{"first":"work","cards":["due"],"tool":"script"}}')).toThrow();
    expect(proposal(JSON.stringify({proposal:'OK',view:{...standard,script:'no'}})).view).toEqual(standard);
  });
  it('calculates locally and refuses invalid denominators and impossible totals',()=>{
    expect(result('yield','225','250')).toBe('90% yield');
    expect(result('variance','325','370')).toBe('-45 units vs plan');
    expect(result('loss','4','200')).toBe('20 kg/tonne');
    expect(result('rate','75','15')).toBe('300 units/hour');
    expect(result('rate','15','0')).toMatch(/positive/);
    expect(result('loss','101','100')).toMatch(/exceeds/);
  });
});
