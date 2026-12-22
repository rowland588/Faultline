import {describe,expect,it} from 'vitest';
import {branchLabels,moveBranch} from '../work/branches';

describe('moving a Lever Tree branch',()=>{
  const steps=[
    {id:'root',condition:'a',what:'First'},
    {id:'child',condition:'a',parent:'root',what:'Same words'},
    {id:'leaf',condition:'a',parent:'child',what:'Check'},
    {id:'sibling',condition:'a',parent:'root',what:'Same words'},
    {id:'other',condition:'b',what:'Last'},
  ];
  it('moves a nested step and its children after existing work, keeping their IDs',()=>{
    const next=moveBranch(steps,'child','b');
    expect(next.map(s=>s.id)).toEqual(['root','sibling','other','child','leaf']);
    expect(branchLabels(next,'a',0)).toEqual(['1.1 First','1.1.1 Same words']);
    expect(branchLabels(next,'b',1)).toEqual(['2.1 Last','2.2 Same words','2.2.1 Check']);
    expect(steps[1]).toMatchObject({parent:'root',condition:'a'});
    expect(moveBranch(next,'child','b')).toBe(next);
    expect(moveBranch(next,'missing','b')).toBe(next);
  });
});
