import {describe,expect,it} from 'vitest';
import {emptyPlan,type Plan} from '../tracker';
import {clientCopy} from '../publication';
import type {Material} from '../workAdvice';
import {linkedPages,needsPlacement,onBranch,pageLinks,revisionPages} from '../materialBranches';

const plan:Plan={...emptyPlan(),kind:'tree',conditions:[{id:'a',text:'Start well'},{id:'b',text:'Respond'}],
  steps:[{id:'secret',condition:'a',what:'Internal branch'}]};
const pages=['Start','Feedback'].map(heading=>({heading,body:'Compare plan with actual.',question:'What changed?',answer:'Trainer only'}));
const links=pageLinks(plan,[{at:'1.1'},{at:'2'}]);
const pack:Material={title:'Huddle',id:'edition1',pages,origin:{at:'2026-12-19',revision:1,title:'Confidential',links:0,node:'purpose',pages:links}};

describe('One approved edition in several places',()=>{
  it('keeps one home, locates each page and excludes private coordinates from client output',()=>{
    expect(needsPlacement('Connect everything to the relevant branches.')).toBe(true);
    expect(needsPlacement('Create a board for this team.')).toBe(false);
    expect(onBranch(pack,'purpose')).toBe(true);
    expect(onBranch(pack,'a')).toBe(false);
    expect(linkedPages(pack,'secret')).toEqual([{node:'secret',page:0,subject:'Internal branch'}]);
    expect(linkedPages(pack,'b')[0].page).toBe(1);
    const copy=JSON.stringify(clientCopy(pack,'Shift start',[0]));
    expect(copy).toContain('Compare plan');
    expect(copy).not.toMatch(/Feedback|secret|Internal branch|Confidential|Trainer only/);
  });
  it('matches only current numbered destinations, never supplied record ids or stale text',()=>{
    expect(pageLinks(plan,[{at:'secret'},{at:2},{at:'purpose'},{at:'3.1'},{at:'1.1a'}])).toEqual([]);
    const changed={...plan,steps:[{id:'secret',condition:'a',what:'Replacement scope'}]};
    expect(pageLinks(changed,pages,pack)).toEqual([links[1]]);
    expect(revisionPages(pack,changed)[0].at).toBeUndefined();
    expect(pageLinks(plan,[pages[0],pages[0]],pack)).toEqual([]);
  });
  it('follows stable branch identities through renumbering and page reordering',()=>{
    const reordered={...plan,conditions:plan.conditions?.slice().reverse()};
    expect(revisionPages(pack,reordered).map(p=>p.at)).toEqual(['2.1','1']);
    expect(pageLinks(reordered,[pages[1],pages[0]],pack).map(l=>l.node)).toEqual(['b','secret']);
    expect(pageLinks(plan,[{...pages[0],at:'2'}],pack)[0].node).toBe('b');
  });
});
