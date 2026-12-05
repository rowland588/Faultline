import {beforeEach, describe, expect, it, vi} from 'vitest';
import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
vi.setConfig({testTimeout:30_000});
beforeEach(() => {vi.stubGlobal('indexedDB',new IDBFactory()); vi.resetModules();});
describe('returning to the work without a model', () => {
  it('routes direct recall, leaving a question about causes or a write request intact', async () => {
    const {handoverRequest} = await import('../savedHandover');
    expect(handoverRequest('Luna, where did we get to on Line 2?')).toEqual({line:'Line 2'});
    expect(handoverRequest('Line 2', true)).toEqual({line:'Line 2'});
    expect(handoverRequest('Line 2')).toBeNull();
    expect(handoverRequest('Where did we get to on Line 2 and why did it stop?')).toBeNull();
    expect(handoverRequest('Give me a handover for project Alpha and email it')).toBeNull();
  });
  it('recognises direct tracker questions, asks for scope and keeps other work on its normal path', async () => {
    const {handoverRequest,savedHandover,actionScopeQuestion} = await import('../savedHandover');
    expect(handoverRequest('Luna, who owns the open actions on Cellox B?')).toEqual({line:'Cellox B',actionsOnly:true});
    expect(handoverRequest('Show me the open actions for project North Recovery')).toEqual({project:'North Recovery',actionsOnly:true});
    expect(handoverRequest('What actions are open on this line?')).toEqual({kind:'line',actionsOnly:true});
    expect(handoverRequest('Who owns the open actions on Cellox B and why are they late?')).toBeNull();
    expect((await savedHandover({now:0},{},{actionsOnly:true})).words).toBe(actionScopeQuestion);
    expect((await savedHandover({now:0},{},handoverRequest('Remind me tomorrow', 'actions') ?? {})).unrecognised).toBe(true);
  });
  it('reads the selected project and excludes unrelated work', async () => {
    const {savedHandover} = await import('../savedHandover');
    const {createProject, putPaceTodo} = await import('../../db');
    const project = await createProject('North Recovery', '#ccc');
    const task = {what:'Inspect the guide', who:'Priya', where:'', when:'', why:'', createdAt:1, updatedAt:1};
    await putPaceTodo({...task,id:'project-task',projectId:project.id,state:'todo'});
    await putPaceTodo({...task,id:'unrelated',standalone:true,what:'Different assignment',state:'todo'});
    const read = await savedHandover({now:Date.now()},{projectId:project.id},{actionsOnly:true});
    expect(read.words).toContain('Inspect the guide');
    expect(read.words).not.toContain('Different assignment');
  });
  it('uses the customer of the conversation when two factories have a line of the same name', async () => {
    const {savedHandover, handoverRequest} = await import('../savedHandover');
    const {newConversation} = await import('../conversation');
    const {addLineToFactory} = await import('../../lib/lines');
    const {putStudy, putPaceTodo} = await import('../../db');
    for (const [clientName, owner] of [['North Foods', 'Priya'], ['South Foods', 'Jack']]) {
      const line = await addLineToFactory('Cellox B', undefined, undefined, {clientName});
      await putPaceTodo({id:line.id, workspaceId:line.id, standalone:true, what:'Check the guide', who:owner,
        where:'', when:'', why:'', state:'todo', createdAt:1, updatedAt:1});
    }
    await putStudy(newConversation({id:'north-chat', at:1, name:'Visit', client:'North Foods'}));
    const target = handoverRequest('Cellox B', 'actions');
    expect(target).toBeTruthy();
    const answer = await savedHandover({now:10, conversationId:'north-chat'}, {}, target ?? {});
    expect(answer.words).toContain('Check the guide — Priya');
    expect(answer.words).not.toContain('Jack');
    expect(answer.words).toContain('1 open');
  });
  it('reads an undated open action and its owner, excludes completed work and asks when names collide', async () => {
    const {savedHandover} = await import('../savedHandover');
    const {addLineToFactory} = await import('../../lib/lines');
    const {putPaceTodo} = await import('../../db');
    const a = await addLineToFactory('Line 2');
    const todo = {workspaceId:a.id, standalone:true, what:'Inspect carton guide', who:'Priya', why:'Jam observed', where:'Bagger', when:'', createdAt:1, updatedAt:1};
    await putPaceTodo({...todo,id:'open',state:'todo'});
    await putPaceTodo({...todo,id:'done',what:'Old completed check',state:'done'});
    const context = {now:Date.now()};
    const read = await savedHandover(context,{}, {line:'Line 2'});
    expect(read.words).toContain('Inspect carton guide — Priya');
    expect(read.words).not.toContain('Old completed check');
    expect(read.refs.map(r=>r.id)).toContain('open');
    await addLineToFactory('Line 2');
    const ambiguous = await savedHandover(context,{}, {line:'Line 2'});
    expect(ambiguous.words).toContain('More than one');
    expect(ambiguous.refs).toEqual([]);
  });
});
