/* WORKING WITHIN AN AGREED INVESTIGATION (docs/LUNA-WORKSPACE.md W3): a capture step goes in without a card only when it writes into a
 * project the person agreed — read from its own input and the record it names; a consequential step never; another project never. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); vi.resetModules(); });

describe('inAgreedScope', () => {
  it('lets a capture step into the agreed project only', async () => {
    const db = await import('../../db'); const sc = await import('../scope');
    const t = Date.now();
    await db.putStudy({ id: 's-in', tool: 'capability', name: 'In', projectId: 'p1', facts: {} as never, uses: [], startedAt: t, createdAt: t, updatedAt: t });
    await db.putStudy({ id: 's-out', tool: 'capability', name: 'Out', projectId: 'p2', facts: {} as never, uses: [], startedAt: t, createdAt: t, updatedAt: t });
    expect(await sc.inAgreedScope('add_readings', { studyId: 's-in', values: [1] }, ['p1'])).toBe(true);
    expect(await sc.inAgreedScope('add_readings', { studyId: 's-out', values: [1] }, ['p1'])).toBe(false);
    expect(await sc.inAgreedScope('start_study', { projectId: 'p1', tool: 'capability' }, ['p1'])).toBe(true);
    expect(await sc.inAgreedScope('raise_problem', { projectId: 'p1', words: 'x' }, ['p1'])).toBe(false);
    expect(await sc.inAgreedScope('decide_hold', { projectId: 'p1' }, ['p1'])).toBe(false);
    expect(await sc.inAgreedScope('add_readings', { studyId: 's-in', values: [1] }, [])).toBe(false);
    expect(await sc.inAgreedScope('add_readings', { studyId: 'nope', values: [1] }, ['p1'])).toBe(false);
  });
});

describe('changesFor — what Luna changed on the page', () => {
  it('lists her writes into the record on screen in the last half hour, newest first', async () => {
    const { changesFor } = await import('../../colleague/LunaChanged');
    const now = Date.UTC(2026, 10, 10, 15);
    const u = (id: string, at: number, kind = 'write', status = 'done') => ({ callId: id, name: 'add_readings', title: 'Add the readings', kind, status, says: `${id} said`, refs: [{ kind: 'study', id: 's1', label: 'S', href: '' }], at });
    const conv = { facts: { colleague: true, turns: [{ id: 't', at: now, kind: 'reply', used: [u('a', now - 60_000), u('b', now - 5 * 60_000), u('old', now - 45 * 60_000), u('read', now, 'read'), u('wait', now, 'write', 'waiting')] }] } };
    expect(changesFor(['s1'], [conv], now).map(c => c.says)).toEqual(['a said', 'b said']);
    expect(changesFor(['other'], [conv], now)).toEqual([]);
  });
});

it('keeps a hypothetical reading out of an approved study until the operator actually records it', async () => {
  const db = await import('../../db');
  const { colleagueLoop } = await import('../../colleague/colleagueAsk');
  const { newConversation, conversationInput } = await import('../../colleague/conversation');
  const { capabilityByName, runCall } = await import('../registry');
  const { prepareCall } = await import('../../colleague/turnRules');
  const at = Date.now();
  const conversation = newConversation({id: 'packing-study-chat', at, name: 'Packing handover'});
  await db.putStudy({...conversation, facts: {...conversation.facts, agreed: ['packing-project']} as typeof conversation.facts});
  const study = { id: 'packing-weight', name: 'Finished pack weight', tool: 'capability' as const, projectId: 'packing-project',
    agreed: {readings: {kind:'limits' as const, unit:'g', count:10}}, facts: {readings: []}, uses: [], startedAt: at, createdAt: at, updatedAt: at };
  await db.putStudy(study);
  const ctx = {conversationId: conversation.id, now: at, me: 'Fixture operator'};
  const exercise = async (text: string, speaker?: string) => {
    let round = 0;
    const steps: string[] = [];
    const heard = [{id:'fixture-turn', at, kind:'said' as const, heard:text, meetingSpeaker:speaker}];
    const input = conversationInput(heard, new Map());
    if (speaker) expect(input.turns[0].text).toContain('[' + speaker + ', explicitly identified]');
    await colleagueLoop({...input, today: '3 December 2026', focus: () => 'Packing study'}, {
      invoke: async () => ++round === 1
        ? {ok: true, reply: '', calls: [{id: 'reading-' + text.length, name: 'add_readings', input: {studyId: study.id, values: [181]}}]}
        : {ok: true, reply: 'Understood.'},
      describe: capabilityByName,
      prepare: call => prepareCall({...ctx, readingWords:text}, conversation.id, call),
      run: (call, confirmed) => runCall({...ctx, readingWords:text}, call, {confirmed}),
      confirm: async () => { throw new Error('A hypothetical or an already approved capture should not show a card'); },
      onStep: step => { steps.push(step.status); },
    });
    return steps;
  };
  expect(await exercise("Let's just discuss what a reading of 181 grams would mean. Don't record anything.")).toContain('refused');
  expect((await db.getStudy(study.id))?.facts.readings).toHaveLength(0);
  expect(await exercise('Maya speaking, what if we recorded 181 grams?', 'Maya')).toContain('refused');
  expect((await db.getStudy(study.id))?.facts.readings).toHaveLength(0);
  expect(await exercise('Please do not log that reading. Show me our existing figures.')).toContain('refused');
  expect((await db.getStudy(study.id))?.facts.readings).toHaveLength(0);
  expect(await exercise('I have measured 181 degrees Celsius. Record it in the study.')).toContain('refused');
  expect((await db.getStudy(study.id))?.facts.readings).toHaveLength(0);
  expect(await exercise('I have now measured 181 grams. Record that reading.')).toContain('done');
  expect((await db.getStudy(study.id))?.facts.readings).toHaveLength(1);
});
