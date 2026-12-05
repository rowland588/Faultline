import { expect, it } from 'vitest';
import { learnFromMethodFeedback, observeMethodUse, practiceHint } from '../practiceMemory';
import type { ColleagueTurn } from '../conversation';

it('transfers method feedback across sites without carrying either discussion, and removes a rejected method', () => {
  const data = new Map<string, string>();
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) };
  const turns: ColleagueTurn[] = [
    { id: 'a', at: 1, kind: 'typed', text: 'Acme line 9 has a long changeover' },
    { id: 'b', at: 2, kind: 'reply', used: [{ at: 2, callId: 'c', name: 'method_knowledge', title: 'Read', kind: 'read', status: 'done', says: 'SMED (changeover.smed) — application guidance', refs: [] }] },
  ];
  observeMethodUse('owner', turns[0].text!, turns[1], store);
  expect(data.size).toBe(0);
  turns[1].used!.push({ at: 2, callId: 'd', name: 'build_report', title: 'Private title', kind: 'write', status: 'done', says: 'Private facts', refs: [{kind:'convreport', id:'private', label:'Acme', href:''}] });
  observeMethodUse('owner', turns[0].text!, turns[1], store);
  expect(practiceHint('owner', 'changeovers', store)).toContain('effectiveness unverified');
  learnFromMethodFeedback('owner', 'that approach worked', turns, store);
  expect(new Set(data.values())).toEqual(new Set(['changeover.smed']));
  expect(practiceHint('owner', 'How should Beta tackle changeovers?', store)).toContain('changeover.smed');
  expect(practiceHint('someone-else', 'changeovers', store)).toBe('');
  expect(practiceHint('owner', 'reduce defects', store)).toBe('');
  learnFromMethodFeedback('owner', "that approach didn't work", turns, store);
  expect(practiceHint('owner', 'changeovers', store)).toBe('');
});
