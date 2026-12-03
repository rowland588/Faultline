import { describe, expect, it, vi } from 'vitest';
import { demoAnswer, demoStart, startDemo } from '../roomDemo';
import { invokeColleague } from '../colleagueAsk';

vi.mock('../colleagueAsk', () => ({ invokeColleague: vi.fn() }));

describe('Luna audience demonstration', () => {
  it('shows how an unfinished project charter is continued in the next meeting', async () => {
    const state = await demoAnswer(startDemo(), 'Show us an unfinished charter');
    expect(state?.analysis?.rows.map(r => r.label)).toEqual(['First meeting', 'Next meeting', 'Save']);
    expect(state?.words).toContain('confirm the save');
  });
  it('shows the original machine definition in the long-chat demonstration', async () => {
    const state = await demoAnswer(startDemo(), 'Show us a long chat');
    expect(state?.analysis?.rows[0].value).toBe('Monarch is our carton sealer.');
    expect(state?.analysis?.rows[1].value).toBe('Sorry, Line B.');
    expect(state?.analysis?.rows[2].value).toBe('Final correction: Line C.');
  });
  it('opens for an invitation without taking ordinary customer requests', () => {
    expect(demoStart('Luna, show them.')).toBe(true);
    expect(demoStart('Luna, play the demo')).toBe(true);
    expect(demoStart('Luna, show them the real project dashboard')).toBe(false);
  });
  it('grounds an unspecified loss graph in the measure the demo records', async () => {
    expect((await demoAnswer(startDemo(), 'Show our top losses as graphs'))?.words).toContain('lost time in minutes');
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
  it('teaches the full sequence and hands the room over to questions', async () => {
    let state = startDemo();
    const seen: number[] = [];
    while (state.view === 'tutorial' && seen.length < 20) {
      seen.push(state.lesson);
      const next = await demoAnswer(state, 'next');
      if (!next) throw Error('Tour ended early');
      state = next;
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 4, 5, 6, 7, 8, 9, 10]);
    expect(state.view).toBe('overview');
    expect(state.playing).toBe(false);
    expect(state.words).toContain('What would you like to ask me?');
    expect((await demoAnswer(state, 'How do you connect to SharePoint?'))?.lesson).toBe(1);
  });
  it('shows how to test a suspected constraint when the audience asks about bottlenecks', async () => {
    const state = await demoAnswer(startDemo(), 'Show me how to find the bottleneck');
    expect(state?.words).toContain('lowest theoretical rate');
    expect(state?.words).toContain('good output from the whole line');
  });
  it('starts the same showcase for a customer introduction and carries audience follow-ups', async () => {
    const invitation = 'Luna, introduce yourself to the team';
    expect(demoStart(invitation)).toBe(true);
    const meeting = startDemo();
    expect(meeting.playing).toBe(true);
    expect(meeting.words).toContain('I’m Luna');
    vi.mocked(invokeColleague).mockResolvedValue({ ok: true, reply: 'Which changeover takes longest?' });
    const reply = await demoAnswer(meeting, 'How would you help us reduce changeover cost?');
    expect(reply?.words).toContain('Which changeover');
    await demoAnswer(reply!, 'Usually the label change. Where would we start?');
    expect(vi.mocked(invokeColleague).mock.lastCall?.[0].turns.some(t => t.text.includes('reduce changeover cost'))).toBe(true);
  });
  it('demonstrates transferable method feedback in an isolated room example', async () => {
    const state = await demoAnswer(startDemo(), 'How do you learn?');
    expect(state?.analysis?.rows[1].value).toBe('SMED');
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
      expect(answer?.view).toBe('tutorial');
      expect(answer?.words).not.toContain('Invented');
    }
  });
});
