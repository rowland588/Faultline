import { describe, expect, it, vi } from 'vitest';
import { demoAnswer, demoStart, startDemo } from '../roomDemo';
import { invokeColleague } from '../colleagueAsk';

vi.mock('../colleagueAsk', () => ({ invokeColleague: vi.fn() }));

describe('Luna audience demonstration', () => {
  it('opens for an invitation without taking ordinary customer requests', () => {
    expect(demoStart('Luna, show them.')).toBe(true);
    expect(demoStart('Luna, show them the real project dashboard')).toBe(false);
  });
  it('retains the selected loss for evidence, rates and percentages', async () => {
    const state = await demoAnswer(startDemo(), 'The second one');
    expect(state?.selected).toBe('Film');
    if (!state) throw Error('Demo ended');
    expect((await demoAnswer(state, 'Show the original record'))?.words).toContain('D02 records 20 minutes');
    expect((await demoAnswer(state, 'At 60 pounds per hour'))?.words).toContain('£25.00');
    expect((await demoAnswer(state, 'What percentage is that?'))?.words).toContain('36 percent');
    expect(await demoAnswer(state, 'Finish demo')).toBeNull();
  });
  it('declines model calls that target another source or change records', async () => {
    for (const [name, source] of [
      ['query_data', 'stops:customer'],
      ['raise_problem', 'stops:room-demo'],
    ]) {
      vi.mocked(invokeColleague).mockResolvedValueOnce({
        ok: true,
        reply: 'Invented answer.',
        calls: [{ id: 'x', name, input: { source, measures: [{ op: 'count' }] } }],
      });
      const answer = await demoAnswer(startDemo(), 'What about Tuesday?');
      expect(answer?.view).toBe('overview');
      expect(answer?.words).not.toContain('Invented');
    }
  });
});
