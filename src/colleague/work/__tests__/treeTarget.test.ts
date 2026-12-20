import {designReview} from '../treeReview';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {compose,homeDesignRequest,type Choice,type WorkspaceDraft} from '../workspaceDraft';
import {emptyPlan,type Stream} from '../tracker';
import {invokeColleague} from '../../colleagueAsk';

vi.mock('../../colleagueAsk',()=>({invokeColleague:vi.fn()}));
vi.mock('../../../lib/activeClient',()=>({activeClientNow:async()=>({client:'Plant'})}));
const tree=(title:string,id='eng'):Stream=>({id,title,owner_id:'owner',customer:'plant',revision:4,
  plan:{...emptyPlan(),kind:'tree',outcome:'Reduce downtime',note:'PRIVATE SENTINEL',
    conditions:[{id:'old',text:'Losses are visible'}],steps:[{id:'job',condition:'old',what:'Review downtime'}]}});
const eng=tree('Engineering Lever Tree');
const base=tree('Back to basics','base');
const extra=[{...tree('Engineering','foreign'),customer:'elsewhere'},{...tree('Engineering','other'),owner_id:'someone'},
  {...tree('Engineering','archived'),plan:{...eng.plan,deletedOn:'2026-01-01'}}];
const ask=vi.mocked(invokeColleague);
function session(rows:Stream[]=[eng,base,...extra]){
  let current:WorkspaceDraft|undefined,choice:Choice|undefined;
  const history:string[]=[];
  const persist=vi.fn(async(d:WorkspaceDraft)=>({...d.base!,revision:5,plan:d.plan}));
  return {read:()=>current,persist,history,send:async(words:string,signal=new AbortController().signal)=>{
    const result=await compose({owner:'owner',client:'Plant',rows,current,choice,history,persist,
      choose:v=>{choice=v;},replace:v=>{current=v;}},words,signal);
    if(result&&!signal.aborted)history.push('You · '+words,'Luna · '+result);
    return result;
  }};
}
const add='Please add a weekly check of critical spares under branch 1 on the Engineering lever tree.';
describe('Edit a saved tree from a workspace discussion',()=>{
  beforeEach(()=>{
    ask.mockReset();
    ask.mockResolvedValue({ok:true,reply:JSON.stringify({reply:'Check spares',edits:[{op:'add',at:'1',text:'Verify critical spares weekly'}]})} as Awaited<ReturnType<typeof invokeColleague>>);
  });
  it('recognises a fresh design brief without diverting a file or a general question',()=>{
    for(const text of ['Luna, what do you think of the Levertree? Is it good enough? What should we add?',
      'What is missing from the Shift basics lever tree?', 'Review the Engineering Lever Tree','Can you sketch a white board for our team?',
      'I want to create a design for a whiteboard. Draw it out for me.'])
      expect(homeDesignRequest(text),text).toBe(true);
    for(const text of ['What is a lever tree?', 'Read this whiteboard', 'Write a report from the whiteboard',
      'Draw a whiteboard from this photo', 'Review the tree', 'Open a new Lever Tree', 'Show me the sales dashboard',
      'Review the lever tree for another customer', 'Create a private note about the whiteboard'])
      expect(homeDesignRequest(text),text).toBe(false);
  });
  it('requires selection before resolving a branch number common to two trees',async()=>{
    const s=session();
    const text='Draw a whiteboard for branch 1.1. Show rejects (%) on press A.';
    expect(await s.send(text)).toMatch(/Which Lever Tree/);
    expect(ask).not.toHaveBeenCalled();
    ask.mockResolvedValueOnce({ok:true,reply:JSON.stringify({reply:'One row.',material:{title:'Press A',
      pages:[{heading:'Yield',body:'Enter rejects',board:{lines:['Press A'],kpis:['Rejects (%)']}}]}})});
    await s.send(base.title);
    expect(ask).toHaveBeenCalledTimes(1);
    const prompt=ask.mock.calls[0][0];
    expect(prompt.workspace).toBe('objective');
    expect(prompt.turns[0].text).toContain(text);
    expect(s.read()?.base?.id).toBe(base.id);
    expect(s.read()?.plan.materials?.[0].origin?.node).toBe('job');
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('can stop while choosing a board tree and retry without losing the brief',async()=>{
    const s=session(),stop=new AbortController();
    s.history.push('You · Show rejects (%) on press A.');
    const text='Turn that into a whiteboard for branch 1.1';
    expect(await s.send(text)).toMatch(/Which Lever Tree/);
    ask.mockImplementationOnce(async()=>{stop.abort();return {ok:true,reply:'Late response'};});
    await s.send(base.title,stop.signal);
    expect(s.read()).toBeUndefined();
    ask.mockResolvedValueOnce({ok:true,reply:JSON.stringify({reply:'Ready',material:{title:'Press A',
      pages:[{heading:'Yield',body:'Enter rejects',board:{lines:['Press A'],kpis:['Rejects (%)']}}]}})});
    await s.send(eng.title);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1][0].turns[0].text).toContain('Show rejects (%) on press A.');
    expect(s.read()?.base?.id).toBe(eng.id);
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('routes an explicit request with no open card to a proposal against the same revision',async()=>{
    const s=session();
    expect(await s.send(add)).toMatch(/draft/i);
    expect(s.read()?.base).toBe(eng);
    expect(s.read()?.plan.steps?.[1].what).toBe('Verify critical spares weekly');
    expect(eng.plan.steps).toHaveLength(1);
    expect(s.persist).not.toHaveBeenCalled();
    expect(ask.mock.calls[0][0]).toMatchObject({workspace:'tree'});
    expect(JSON.stringify(ask.mock.calls[0][0])).not.toMatch(/PRIVATE SENTINEL|Back to basics/);
    await s.send('Save it?');expect(s.persist).not.toHaveBeenCalled();
    await s.send('Save the changes');
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(s.read()?.base?.revision).toBe(5);
    expect(s.read()?.plan.actions).toEqual([]);
  });
  it('resolves a clear follow-up to a named discussion but keeps questions read-only',async()=>{
    const s=session();
    expect(await s.send('What would you add to the Engineering lever tree?')).toBeUndefined();
    s.history.push('You · Review the Engineering lever tree.','Luna · Add a weekly check of critical spares.');
    await s.send('Apply those changes.');
    expect(s.read()?.base).toBe(eng);
    expect(JSON.stringify(ask.mock.calls[0][0])).toContain('weekly check of critical spares');
  });
  it('opens titles in spoken order without a model and refuses a conflicting unsaved switch',async()=>{
    const s=session();
    expect(await s.send('Open the Engineering lever tree')).toMatch(/Opened/);
    expect(ask).not.toHaveBeenCalled();
    await s.send(add);
    expect(await s.send('Update the Back to basics lever tree with handover checks')).toMatch(/unsaved/);
    expect(s.read()?.base).toBe(eng);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('preserves the request while the owner picks the exact saved title',async()=>{
    const s=session([tree('Engineering · Maintenance'),tree('Engineering · Safety','b'),...extra]);
    expect(await s.send(add)).toMatch(/Which/);
    expect(ask).not.toHaveBeenCalled();
    await s.send('Engineering · Maintenance');
    expect(s.read()?.base?.id).toBe('eng');
    expect(JSON.stringify(ask.mock.calls[0][0])).toContain('weekly check of critical spares');
  });
  it('never guesses another record or treats advice, refusal or a new tree as a saved edit',async()=>{
    const s=session([base,...extra]);
    expect(await s.send(add)).toMatch(/find|which/i);
    expect(s.read()).toBeUndefined();
    expect(ask).not.toHaveBeenCalled();
    const o=session();
    await o.send('Do not edit the Engineering lever tree.');
    expect(o.read()).toBeUndefined();
    expect(ask).not.toHaveBeenCalled();
  });
  it('keeps private work in the named workstream and leaves the business tree unchanged',async()=>{
    const work={...tree('Tool change','work'),plan:emptyPlan()};
    const s=session([eng,work]);
    ask.mockResolvedValueOnce({ok:true,reply:JSON.stringify({reply:'Proposal',changes:{next:'Time the next changeover'}})} as Awaited<ReturnType<typeof invokeColleague>>);
    await s.send('Update the Tool change workstream with a next step to time changeover');
    expect(s.read()?.plan.next).toBe('Time the next changeover');
    expect(s.read()?.base).toBe(work);
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('keeps a changed offered revision out of the editor',async()=>{
    const a=tree('Engineering · Parts'),b=tree('Engineering · Services','two');
    const s=session([a,b]);
    await s.send(add);
    a.revision++;
    expect(await s.send(a.title)).toMatch(/changed/);
    expect(ask).not.toHaveBeenCalled();
    expect(s.read()).toBeUndefined();
  });
  it('asks about a partial name even if only one similarly titled tree exists',async()=>{
    const s=session([tree('Engineering · Packaging')]);
    expect(await s.send(add)).toMatch(/Which/);
    expect(ask).not.toHaveBeenCalled();
  });
  it('keeps a plain model answer from masquerading as a saved edit',async()=>{
    const s=session();
    ask.mockResolvedValueOnce({ok:true,reply:'I can draft the changes but cannot edit the tree directly.'} as Awaited<ReturnType<typeof invokeColleague>>);
    expect(await s.send(add)).toMatch(/No editable proposal/);
    expect(s.read()?.dirty).toBe(false);
    expect(s.persist).not.toHaveBeenCalled();
  });
});

describe('Read the design before judging a saved tree',()=>{
  const rows=[eng,base,...extra.map(s=>({...s,plan:{...s.plan,outcome:'FOREIGN'}}))];
  const review=(question:string,history:string[]=[])=>designReview(rows,'owner','plant',question,history);
  it('reads the named hierarchy, leaves admin gaps out and carries a related follow-up',()=>{
    const q='How does the Engineering lever tree look to you? What is missing?';
    for(const answer of [review(q),review('What do you think of those conditions?',['You · '+q,'Luna · Consider simplifying.'])]){
      expect(answer).toContain('Reduce downtime');
      expect(answer).toContain('"key":"1.1","text":"Review downtime","role":"step","parent":"1"');
      expect(answer).not.toMatch(/Back to basics|PRIVATE|FOREIGN|fileLinks|agreements|priorityExamples/);
    }
  });
  it('uses the title supplied after a clarification',()=>{
    const reviewText=review('Engineering',['You · Review my lever tree','Luna · Which tree?']);
    expect(reviewText).toContain('Reduce downtime');
    expect(reviewText).not.toContain('Back to basics');
  });
  it('asks about ambiguity without mixing any branches',()=>{
    const question='Review the Engineering lever tree';
    const text=designReview([eng,{...eng,id:'other'}],'owner','plant',question,[]);
    expect(text).toContain('Ask which');
    expect(text).not.toContain('Reduce downtime');
  });
  it('leaves diagnosis, evidence checks and a new tree brief in their existing routes',()=>{
    for(const q of ['Review the evidence for Engineering','What do you think of the trial results on the Engineering tree?',
      'Help me think about a lever tree. Demand is 600 bottles per shift.','Review Engineering in another customer workspace'])
      expect(review(q)).toBeUndefined();
  });
});
