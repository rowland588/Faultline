import {beforeEach, describe, expect, it, vi} from 'vitest';
import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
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
