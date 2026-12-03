import { describe, expect, it } from 'vitest';
import { conversationWindow } from '../conversationWindow';
import type { GatewayTurn } from '../conversation';
import { readColleagueAsk } from '../../tools/colleague/colleagueAssist';

const person = (text: string, at: string): GatewayTurn => ({ role: 'person', text, at });
const luna = (text: string, at: string): GatewayTurn => ({ role: 'colleague', text, at });

describe('the history shared with the model', () => {
  it('passes a short conversation through intact', () => {
    const history = [person('Compare the two shifts', '1'), luna('On which machine?', '2'), person('Monarch', '3')];
    expect(conversationWindow(history).turns).toBe(history);
  });

  it('resolves a short follow-up using the subject of the preceding question', () => {
    const definition = person('Monarch is the carton sealer.', 'first');
    const history = [definition, ...Array.from({length: 80}, (_, i) => person('Maintenance update', String(i))),
      luna('Which shift on Monarch?', 'later'), person('Nights', 'now')];
    expect(conversationWindow(history).turns).toContainEqual(definition);
  });

  it('keeps a spoken correction after the matched exchange even when the speaker omits the machine name', () => {
    const correction = person('Sorry, Line B.', '3');
    const history = [person('Monarch is a carton sealer on Line A.', '1'), luna('Understood.', '2'),
      correction, luna('Got it.', '4'), ...Array.from({length: 80}, (_, i) => person('Shift handover logged.', String(i + 5))),
      person('Where did we say Monarch belongs?', 'now')];
    const selected = conversationWindow(history).turns;
    expect(selected).toContainEqual(correction);
    expect(selected.indexOf(correction)).toBeGreaterThan(selected.indexOf(history[0]));
  });

  it('fits a text-heavy chat including the original request and its final qualification across tool continuations', () => {
    const history = Array.from({length: 35}, (_, i) => person('weekly handover '.repeat(800), String(i)));
    const request = person('Compare the shifts. ' + 'detail '.repeat(2200) + 'Exclude planned downtime.', 'request');
    const carry = [luna('working '.repeat(1600), 'working'), person('Continue the comparison.', 'now')];
    const window = conversationWindow([...history, request, ...carry], history.length);
    expect(window.excerpted).toBe(true);
    const sent = window.turns.find(t => t.at === 'request');
    expect(sent?.text).toMatch(/^Compare the shifts\.[\s\S]*Exclude planned downtime\.$/);
    expect(window.turns[window.turns.length - 1]).toEqual(carry[1]);
    expect(readColleagueAsk({turns: window.turns}).ok).toBe(true);
    expect(window.turns.reduce((n, t) => n + t.text.length, 0)).toBeLessThan(75_000);
  });
});
