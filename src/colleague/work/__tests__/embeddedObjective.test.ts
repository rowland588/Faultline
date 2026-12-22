import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { invokeColleague } from '../../colleagueAsk';
import { emptyPlan, type Plan, type Stream } from '../tracker';
import { compose, type WorkspaceDraft } from '../workspaceDraft';

vi.mock('../../colleagueAsk', () => ({ invokeColleague: vi.fn() }));
vi.mock('../../../lib/activeClient', () => ({ activeClientNow: async () => ({ client: 'Plant' }) }));

const ask = vi.mocked(invokeColleague);
const request = 'Luna, create a simple Tier 1 board on branch 1.1 for Mixing and Packing with Output (units) and Waste (kg).';
const board = { lines: ['Mixing', 'Packing'], kpis: ['Output (units)', 'Waste (kg)'] };

function session(overrides: Partial<Plan> = {}) {
  const work: Stream = {
    id: 'shift-work', owner_id: 'owner', customer: 'plant', revision: 4, title: 'Shift control',
    plan: {
      ...emptyPlan(), kind: 'work', objective: true, outcome: 'Resolve gaps before handover',
      conditions: [{ id: 'visible', text: 'Each line can see the gap' }],
      steps: [{ id: 'display', condition: 'visible', what: 'Show the shift result on the board' }],
      note: 'PRIVATE diagnosis',
      actions: [{ id: 'call', what: 'PRIVATE supplier call', who: 'Priya', due: '2026-12-22', done: false }],
      ...overrides,
    },
  };
  const other = { ...work, id: 'dispatch', title: 'Unrelated dispatch objective' };
  let current: WorkspaceDraft | undefined = {
    owner: 'owner', customer: 'plant', base: work, plan: work.plan, title: work.title, dirty: false,
  };
  const replace = vi.fn((draft?: WorkspaceDraft) => { current = draft; });
  const rows: Stream[] = [other, work];
  const persist = vi.fn(async (draft: WorkspaceDraft): Promise<Stream> => {
    if (draft.base) return { ...draft.base, revision: draft.base.revision + 1, plan: draft.plan };
    const inserted = {
      id: 'new-tree', owner_id: draft.owner, customer: draft.customer, title: draft.title,
      revision: 1, plan: draft.plan,
    };
    rows.push(inserted);
    return inserted;
  });
  const history: string[] = [];
  const send = async (words: string) => {
    const reply = await compose({
      owner: 'owner', client: 'Plant', rows, current, objective: work.id, node: 'purpose',
      history, replace, persist,
    }, words, new AbortController().signal);
    if (reply) history.push('You · ' + words, 'Luna · ' + reply);
    return reply;
  };
  return { work, rows, send, replace, persist, read: () => current };
}

describe('An objective on an existing workstream', () => {
  beforeEach(() => {
    ask.mockReset();
    // Keep the legitimate "today" field distinct from the private action deadline.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('drafts on the requested step and saves once on the original workstream after approval', async () => {
    const s = session();
    const original = structuredClone(s.work);
    ask.mockResolvedValueOnce({ ok: true, reply: JSON.stringify({
      reply: 'Compare the two lines at handover.',
      material: { title: 'Tier 1 board', pages: [{ heading: 'Shift results', body: 'Enter the shift totals.', board }] },
    }) });

    await s.send(request);
    expect(ask).toHaveBeenCalledTimes(1);
    const prompt = ask.mock.calls[0][0];
    expect(prompt.workspace).toBe('objective');
    expect(prompt.turns).toHaveLength(1);
    expect(JSON.stringify(prompt)).not.toMatch(/PRIVATE|Priya|2026-12-22|Unrelated dispatch/);
    const text = prompt.turns[0].text;
    expect(JSON.parse(text.slice(text.lastIndexOf('\n') + 1))).toMatchObject({
      objective: s.work.title, question: request, focus: '1.1',
      nodes: [
        { at: 'root', text: s.work.plan.outcome },
        { at: '1', text: 'Each line can see the gap' },
        { at: '1.1', text: 'Show the shift result on the board' },
      ],
    });
    expect(s.replace).toHaveBeenCalledTimes(1);
    const draft = s.read()!;
    expect(draft).toMatchObject({ dirty: true, materialDraft: true, base: original });
    expect(draft.plan.materials).toHaveLength(1);
    const [material] = draft.plan.materials!;
    expect(material).toMatchObject({
      origin: { node: 'display', subject: 'Show the shift result on the board', revision: 5 },
      pages: [{ board }],
    });
    expect(draft.plan).toEqual({ ...original.plan, materials: [material] });
    expect(s.work).toEqual(original);
    expect(s.persist).not.toHaveBeenCalled();

    await s.send('Save it');
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(s.persist.mock.calls[0][0]).toMatchObject({ base: original, plan: draft.plan });
    expect(s.read()?.dirty).toBe(false);
    expect(s.read()?.base).toEqual({ ...original, revision: 5, plan: { ...original.plan, materials: [material] } });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  describe.each(['work', 'tree'] as const)('Pinned %s conversation', kind => {
    const newTree = 'Create a new Lever Tree for faster changeovers.';
    const proposal = {
      title: 'Faster changeovers', purpose: 'Reduce time between batches',
      branches: [{ condition: 'Tools are ready', steps: ['Check the kit before the line stops'] }],
    };
    const propose = () => ask.mockResolvedValueOnce({ ok: true, reply: JSON.stringify(proposal) });

    it('inserts only the approved new tree and returns to the original objective', async () => {
      const s = session({ kind });
      const original = structuredClone(s.rows);
      propose();
      await s.send(newTree);
      expect(ask).toHaveBeenCalledTimes(1);
      const prompt = ask.mock.calls[0][0];
      expect(prompt.workspace).toBe('tree');
      expect(prompt.turns[0].text).toContain(newTree);
      expect(JSON.stringify(prompt)).not.toMatch(/PRIVATE|Priya|Unrelated dispatch/);
      const draft = s.read()!;
      expect(draft.base).toBeUndefined();
      expect(draft).toMatchObject({
        owner: 'owner', customer: 'plant', title: proposal.title, dirty: true,
        fromObjective: { id: s.work.id, revision: s.work.revision },
        plan: { kind: 'tree', outcome: proposal.purpose, actions: [],
          conditions: [{ text: proposal.branches[0].condition }],
          steps: [{ what: proposal.branches[0].steps[0] }] },
      });
      expect(s.rows).toEqual(original);
      expect(s.persist).not.toHaveBeenCalled();

      await s.send('Create a new Lever Tree for dispatch accuracy.');
      expect(s.read()).toBe(draft);
      expect(s.replace).toHaveBeenCalledTimes(1);
      expect(ask).toHaveBeenCalledTimes(1);
      await s.send('Save it?');
      expect(s.persist).not.toHaveBeenCalled();

      await s.send('save it');
      expect(s.persist).toHaveBeenCalledTimes(1);
      expect(s.persist.mock.calls[0][0].base).toBeUndefined();
      expect(s.rows).toEqual([...original, {
        id: 'new-tree', owner_id: 'owner', customer: 'plant', title: proposal.title,
        revision: 1, plan: draft.plan,
      }]);
      expect(s.read()).toMatchObject({ base: original[1], plan: original[1].plan, title: s.work.title, dirty: false });
      await s.send('save it');
      expect(s.persist).toHaveBeenCalledTimes(1);
      expect(ask).toHaveBeenCalledTimes(1);
    });

    it.each([
      { changed: false, result: 'inserts only a new tree after approval' },
      { changed: true, result: 'refuses approval after the second source changes' },
    ])('merges the two named trees privately and $result', async ({ changed }) => {
      const s = session({ kind });
      const dispatch: Stream = {
        ...s.rows[0], id: 'dispatch-tree-id', revision: 8, title: 'Unrelated dispatch',
        plan: {
          ...emptyPlan(), kind: 'tree', outcome: 'Release complete orders on time',
          conditions: [{ id: 'dispatch-condition-id', text: 'Every load has a confirmed bay' }],
          steps: [{ id: 'dispatch-step-id', condition: 'dispatch-condition-id', what: 'Check the loading schedule' }],
          note: 'PRIVATE loading issue',
          materials: [{ id: 'dispatch-doc-id', title: 'PRIVATE driver list', pages: [
            { heading: 'PRIVATE details', body: 'PRIVATE contact', question: '', answer: 'PRIVATE answer' },
          ] }],
        },
      };
      s.rows[0] = dispatch;
      const original = structuredClone(s.rows);
      const merged = {
        title: 'Shift and dispatch readiness', purpose: 'Resolve gaps before loading',
        branches: [{ condition: 'The team can see each load', steps: ['Review the schedule at handover'] }],
      };
      ask.mockResolvedValueOnce({ ok: true, reply: JSON.stringify(merged) });
      await s.send('Merge the Lever Trees Shift control and Unrelated dispatch');
      expect(ask).toHaveBeenCalledTimes(1);
      const prompt = ask.mock.calls[0][0];
      expect(prompt.workspace).toBe('tree');
      const text = prompt.turns[0].text;
      for (const source of original) {
        expect(text).toContain(source.title);
        expect(text).toContain(source.plan.outcome);
        expect(text).toContain(source.plan.conditions![0].text);
        expect(text).toContain(source.plan.steps![0].what);
      }
      expect(JSON.stringify(prompt)).not.toMatch(/PRIVATE|Priya|2026-12-22|shift-work|dispatch-\w+-id/);
      expect(text).not.toMatch(/"(?:visible|display|call|owner|plant)"/);
      const draft = s.read()!;
      expect(draft.base).toBeUndefined();
      expect(draft).toMatchObject({
        title: merged.title, dirty: true, fromObjective: { id: s.work.id, revision: s.work.revision },
        plan: { kind: 'tree', outcome: merged.purpose, actions: [],
          conditions: [{ text: merged.branches[0].condition }], steps: [{ what: merged.branches[0].steps[0] }] },
      });
      expect(draft.mergeSources).toHaveLength(2);
      expect(draft.mergeSources).toEqual(expect.arrayContaining(original.map(({ id, revision }) => ({ id, revision }))));
      expect(s.persist).not.toHaveBeenCalled();
      expect(s.rows).toEqual(original);

      if (changed) s.rows[0] = { ...dispatch, revision: dispatch.revision + 1 };
      await s.send('save it');
      expect(ask).toHaveBeenCalledTimes(1);
      if (changed) {
        expect(s.persist).not.toHaveBeenCalled();
        expect(s.read()).toBe(draft);
        expect(s.rows).toEqual([{ ...original[0], revision: dispatch.revision + 1 }, original[1]]);
      } else {
        expect(s.persist).toHaveBeenCalledTimes(1);
        expect(s.persist.mock.calls[0][0].base).toBeUndefined();
        expect(s.rows).toEqual([...original, {
          id: 'new-tree', owner_id: 'owner', customer: 'plant', title: merged.title,
          revision: 1, plan: draft.plan,
        }]);
        expect(s.read()).toMatchObject({ base: original[1], dirty: false });
      }
    });

    it('does not save a proposal after the parent changes', async () => {
      const s = session({ kind });
      propose();
      await s.send(newTree);
      const draft = s.read()!;
      expect(draft.dirty).toBe(true);
      s.rows[1] = { ...s.work, revision: s.work.revision + 1 };
      await s.send('save it');
      expect(s.persist).not.toHaveBeenCalled();
      expect(s.read()).toBe(draft);
    });

    it('treats a named tree as the destination for a whiteboard and protects the unsaved board', async () => {
      const s = session({ kind });
      const words = 'Design a whiteboard for branch 1.1 of the Shift control Lever Tree';
      ask.mockResolvedValueOnce({ ok: true, reply: JSON.stringify({
        reply: 'A row for each line.',
        material: { title: 'Line results', pages: [{ heading: 'Shift totals', body: 'Record the totals.', board }] },
      }) });
      await s.send(words);
      expect(ask).toHaveBeenCalledTimes(1);
      const prompt = ask.mock.calls[0][0];
      expect(prompt.workspace).toBe('objective');
      const text = prompt.turns[0].text;
      expect(JSON.parse(text.slice(text.lastIndexOf('\n') + 1))).toMatchObject({
        objective: s.work.title, question: words, focus: '1.1',
      });
      const draft = s.read()!;
      expect(draft).toMatchObject({ base: s.work, dirty: true, materialDraft: true,
        plan: { materials: [{ origin: { node: 'display' }, pages: [{ board }] }] } });
      await s.send(newTree);
      expect(s.read()).toBe(draft);
      expect(s.replace).toHaveBeenCalledTimes(1);
      expect(ask).toHaveBeenCalledTimes(1);
      expect(s.persist).not.toHaveBeenCalled();
    });
  });

  it.each<[string, Partial<Plan>]>([
    ['no longer an objective', { objective: false }],
    ['deleted', { deletedOn: '2026-12-21' }],
    ['tree removed', { removedTree: { at: '2026-12-21' } }],
    ['no tree', { outcome: '', conditions: [], steps: [] }],
  ])('keeps a stale objective out of the private workstream prompt when %s', async (_, plan) => {
    const s = session(plan);
    await s.send(request);
    expect(ask).not.toHaveBeenCalled();
    expect(s.replace).not.toHaveBeenCalled();
    expect(s.persist).not.toHaveBeenCalled();
  });
});
