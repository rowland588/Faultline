import { previousWalkQuestion } from '../conversationWindow';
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

  it('keeps two consecutive corrections without extending recall into the next topic', () => {
    const history = [person('Monarch is the carton sealer in Hall A.', '1'), luna('Understood.', '2'),
      person('Sorry, Hall B.', '3'), luna('Understood.', '4'), person('Final correction: Hall C.', '5'),
      luna('Understood.', '6'), person('What time is lunch?', '7'), luna('At twelve.', '8'),
      ...Array.from({length: 80}, (_, i) => person('Maintenance handover filed.', String(i+9))),
      person('Where did we put Monarch?', 'now')];
    const sent = conversationWindow(history).turns;
    expect(sent).toContainEqual(history[4]);
    expect(sent).not.toContainEqual(history[6]);
    expect(history[0].text).toContain('Hall A');
  });

  it('keeps a spoken replacement measurement when a later shift asks about the original stop', () => {
    const measured = person('Scratch that, the stopwatch says twelve minutes.', 'measured');
    const history = [person('The capper jam took twenty minutes.', 'initial'), luna('Was that timed?', 'ask'),
      person('That was my estimate.', 'estimate'), luna('Understood.', 'ack'), measured, luna('Understood.', 'ack2'),
      ...Array.from({length: 80}, (_, i) => person('Routine handover filed.', String(i))),
      person('How long did the capper jam take?', 'now')];
    const sent = conversationWindow(history).turns;
    expect(sent).toContainEqual(history[0]);
    expect(sent).toContainEqual(measured);
  });

  it('retrieves the original sentence from the middle of a long pasted shift handover', () => {
    const detail = 'Monarch uses the Kestrel clutch. Its supplier reference is XA-918.';
    const pasted = person('Briefing opens. ' + 'General shift notes. '.repeat(900) + detail + ' Routine shift notes.'.repeat(900) + ' End of briefing.', 'handover');
    const question = person('Which clutch and supplier reference did we give for Monarch?', 'now');
    const history = [pasted, ...Array.from({length:100}, (_, i) => person('Standard handover filed.', String(i))), question];
    const selected = conversationWindow(history);
    const sent = selected.turns.find(t => t.at === 'handover');
    expect(sent?.text).toContain(detail);
    expect(sent?.text).toMatch(/^Briefing opens[\s\S]*End of briefing\.$/);
    expect(sent!.text.length).toBeLessThanOrEqual(12000);
    expect(readColleagueAsk({turns:selected.turns}).ok).toBe(true);
    expect(pasted.text.length).toBeGreaterThan(30000);
  });

  it('keeps the words following a rare label at the edge of a matching passage', () => {
    const detail = 'Kestrel clutch, supplier reference XA-918.';
    for (const gap of [14000, 14958, 14965, 14975, 14990]) {
      const pasted = person('Shift '.repeat(Math.ceil(gap/6)).slice(0,gap) + ' ' + detail + ' Closing notes.'.repeat(900), 'paste');
      const sent = conversationWindow([pasted, person('What was said about Kestrel?', 'now')]);
      expect(sent.turns[0].text).toContain(detail);
      expect(sent.turns[0].text.length).toBeLessThanOrEqual(12000);
    }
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
it('retrieves relevant earlier records even when the question uses different manufacturing terms',()=>{
  const rows=[person('The sealer stopped after a roll change','0'),luna('Check the splice','1'),...Array.from({length:50},(_,i)=>person('Routine checks complete',String(i+2))),person('Any downtime?','60')];
  expect(conversationWindow(rows).turns).toContain(rows[0]);
});

describe('finding a paraphrased passage before clipping a pasted handover', () => {
  for (const [question, fact, correction] of [
    ['What did we say about downtime?', 'Wrapper stopped for 18 minutes.', 'Correction, it was 12 minutes.'],
    ['What about waiting?', 'The anodising queue was 47 racks.', 'Actually, 37 racks.'],
    ['What did we agree about staffing?', 'The headcount was seven.', 'Actually, six.'],
  ]) it(question, () => {
    const pasted = person('Signatures collected. '.repeat(950)+fact+' Checks completed.'.repeat(900),'past');
    const history = [pasted,luna('Understood.','reply'),person(correction,'edit'),
      ...Array.from({length:85},(_,i)=>person('End of shift.',String(i))),person(question,'now')];
    const {turns} = conversationWindow(history);
    expect(turns[0].text).toContain(fact);
    expect(turns[0].text.length).toBeLessThanOrEqual(12000);
    expect(turns[2].text).toBe(correction);
    expect(readColleagueAsk({turns}).ok).toBe(true);
    expect(pasted.text.length).toBeGreaterThan(30000);
  });
  it('keeps an exact label ahead of repeated related vocabulary', () => {
    const pasted = person('A '.repeat(5500)+'Stopped '.repeat(450)+'B '.repeat(3700)+'Downtime register Z90.'+' C'.repeat(4000),'past');
    const {turns} = conversationWindow([pasted,person('Which downtime register?', 'now')]);
    expect(turns[0].text).toContain('Downtime register Z90.');
  });
});

it('distinguishes questions about past walks from navigation and mixed requests', () => {
  expect(previousWalkQuestion('What did we see on yesterday’s line walk?')).toBe(true);
  expect(previousWalkQuestion('What did we agree on the previous walk?')).toBe(true);
  expect(previousWalkQuestion('Open yesterday’s walk')).toBe(false);
  expect(previousWalkQuestion('What did we see on our last walk? Then create an action.')).toBe(false);
  expect(previousWalkQuestion('What did we say about downtime in this chat?')).toBe(false);
});
