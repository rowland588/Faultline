import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ToolStudy } from '../../lib/study';
import { newConversation } from '../conversation';
import { WalkButtons } from '../WalkButtons';
import {
  continueLabel, matchWalks, placeAnswer, placeTokens, planWalk, readWalkChoice, readWalkIntent, saysNo, saysYes, walkOf, walksIn, walkWelcome, whenSaid,
} from '../walks';

const NOW = new Date(2026, 11, 10, 9, 30, 0).getTime();
const DAY = 86_400_000;

/** A note with one line kept and, when given, a place. */
function walk(id: string, at: number, place?: { line?: string; area?: string; site?: string }, extra: Partial<{ note: boolean }> = {}): ToolStudy {
  const s = newConversation({ id, at, name: 'AI Mode', note: extra.note ?? true });
  const f = s.facts as unknown as Record<string, unknown>;
  f.turns = [{ id: id + 't', at, kind: 'typed', text: 'filler jam' }];
  if (place) { f.position = { at, how: 'said', ...place }; f.walk = [{ at, how: 'said', ...place }]; }
  return { ...s, updatedAt: at };
}

describe('the walk command, read in code', () => {
  it('hears "go to notes, let\'s continue our walk in U3 divider"', () => {
    for (const line of [
      "Luna, go to notes, let's continue our walk in U3 divider",
      "Luna go to notes let's continue our walk in U3 divider",
      "Hey Luna, go to Notes. Let's continue our walk in U3 Divider.",
      'continue our walk in U3 divider',
      'Luna, continue our walk on U3 divider line',
      'Luna, resume the walk at U3 divider',
      "let's pick up our walk in the U3 divider",
      'continue our U3 divider walk',
    ]) {
      const got = readWalkIntent(line);
      expect(got, line).toMatchObject({ kind: 'continue' });
      expect(placeTokens((got as { place: string }).place), line).toEqual(['u3', 'divider']);
    }
  });

  it('hears a walk with no place, and a start', () => {
    expect(readWalkIntent('Luna, continue my note')).toEqual({kind:'continue', place:'', note:true});
    expect(readWalkIntent('Luna, continue our walk')).toEqual({ kind: 'continue', place: '' });
    expect(readWalkIntent("Luna, go to notes, let's continue the walk")).toEqual({ kind: 'continue', place: '' });
    expect(readWalkIntent('Luna, start a walk on the filler')).toEqual({ kind: 'start', place: 'filler' });
    expect(readWalkIntent("let's start a walk")).toEqual({ kind: 'start', place: '' });
    expect(readWalkIntent('Luna, start a new walk at U3 divider')).toEqual({ kind: 'start', place: 'U3 divider' });
    expect(readWalkIntent('Luna, go to notes')).toEqual({ kind: 'notes' });
  });

  it('leaves the walk controls and ordinary lines alone', () => {
    for (const line of ['Luna continue', 'Luna, continue', 'continue', 'Luna stop', 'continue the run', 'start a note', 'take this down', 'we walked the line and the divider was jamming', 'What is the OEE on U3?', 'go to projects']) {
      expect(readWalkIntent(line), line).toBeNull();
    }
  });
});

describe('finding a walk by loose words', () => {
  it('reads "U3 divider", "U 3 divider", "you three divider line" the same', () => {
    expect(placeTokens('U3 Divider line')).toEqual(['u3', 'divider']);
    expect(placeTokens('U 3 divider')).toEqual(['u3', 'divider']);
    expect(placeTokens('you 3 divider')).toEqual(['u3', 'divider']);
  });

  it('matches a walk kept at "U3 Divider line" from "U3 divider"', () => {
    const walks = walksIn([walk('a', NOW - DAY, { line: 'U3 Divider line' }), walk('b', NOW - 2 * DAY, { line: 'Filler 2' })]);
    expect(matchWalks(walks, 'U3 divider').map(w => w.id)).toEqual(['a']);
    expect(matchWalks(walks, 'the divider on U3').map(w => w.id)).toEqual(['a']);
    expect(matchWalks(walks, 'filler').map(w => w.id)).toEqual(['b']);
    expect(matchWalks(walks, 'capper')).toEqual([]);
  });
});

describe('what the walk list holds', () => {
  it('lists notes with something in them, newest first, and leaves chats, empty notes and deleted ones out', () => {
    const empty = { ...newConversation({ id: 'e', at: NOW, name: 'x', note: true }), updatedAt: NOW };
    const chat = walk('c', NOW, undefined, { note: false });
    const gone = { ...walk('g', NOW), deletedAt: NOW };
    const list = walksIn([walk('old', NOW - 3 * DAY, { line: 'Filler' }), walk('new', NOW - 60_000, { line: 'U3 Divider' }), empty, chat, gone]);
    expect(list.map(w => w.id)).toEqual(['new', 'old']);
    expect(walkOf(empty)).toBeUndefined();
  });

  it('continues an unlocated walk after a newer meeting and a written note', () => {
    const unlocated = walk('original', NOW - DAY);
    Object.assign(unlocated.facts, { noteOrigin: 'walk' });
    const meeting = walk('meeting', NOW - 1);
    Object.assign(meeting.facts, { room: ['Sam'] });
    const typed = walk('typed', NOW);
    const photoMeeting = newConversation({id: 'photos', at: NOW, name: 'Meeting', note: true});
    Object.assign(photoMeeting.facts, {liveWalk:'listening', room: ['Sam'], turns: [{id: 'minutes', kind: 'photo', at: NOW}]});
    const list = walksIn([meeting, typed, photoMeeting, unlocated]);
    expect(list.map(w => w.id)).toEqual(['original']);
    expect(planWalk({ kind: 'continue', place: '' }, list, NOW)).toMatchObject({ kind: 'resume', walk: { id: 'original' } });
  });

  it('says where and when on the Continue button', () => {
    const w = walksIn([walk('a', NOW - DAY, { line: 'U3 Divider' })])[0];
    expect(continueLabel(w, NOW)).toBe('Continue walk – U3 Divider, yesterday');
    expect(whenSaid(NOW - 3600_000, NOW)).toMatch(/^today \d\d:\d\d$/);
    expect(whenSaid(NOW - 10 * DAY, NOW)).toBe('30 Nov');
  });
});

describe('Continue resumes the last walk, and the command is routed', () => {
  const list = walksIn([
    walk('mon', NOW - 3 * DAY, { line: 'U3 Divider' }),
    walk('wed', NOW - DAY, { line: 'Filler' }),
    walk('thu', NOW - 3600_000, { line: 'U3 Divider line' }),
    walk('tue', NOW - 2 * DAY, { line: 'Capper' }),
  ]);

  it('"continue our walk" with no place goes to the newest walk', () => {
    const plan = planWalk({ kind: 'continue', place: '' }, list, NOW);
    expect(plan).toMatchObject({ kind: 'resume', walk: { id: 'thu' } });
  });

  it('a place that has one walk resumes it', () => {
    const plan = planWalk(readWalkIntent("Luna, go to notes, let's continue our walk in the filler")!, list, NOW);
    expect(plan).toMatchObject({ kind: 'resume', walk: { id: 'wed' } });
    expect(planWalk(readWalkIntent('continue our walk in Capper')!, list, NOW)).toMatchObject({ kind: 'resume', walk: { id: 'tue' } });
  });

  it('"U3 divider" with two walks there asks which, newest first, and the answer picks one', () => {
    const plan = planWalk(readWalkIntent("Luna, go to notes, let's continue our walk in U3 divider")!, list, NOW);
    expect(plan.kind).toBe('choose');
    if (plan.kind !== 'choose') return;
    expect(plan.walks.map(w => w.id)).toEqual(['thu', 'mon']);
    expect(plan.says).toMatch(/Which one\?$/);
    expect(plan.walks[readWalkChoice('the first one', 2) as number].id).toBe('thu');
    expect(plan.walks[readWalkChoice('the older one', 2) as number].id).toBe('mon');
    expect(plan.walks[readWalkChoice('oldest', 2) as number].id).toBe('mon');
    expect(readWalkChoice('latest', 2)).toBe(0);
    expect(readWalkChoice('second', 2)).toBe(1);
    expect(readWalkChoice('third', 2)).toBeUndefined();
    expect(readWalkChoice('not now', 2)).toBe('cancel');
  });

  it('with no walk there, it offers to start one — and yes starts it', () => {
    const plan = planWalk(readWalkIntent('continue our walk in the bagger')!, list, NOW);
    expect(plan).toMatchObject({ kind: 'offer', place: 'bagger' });
    expect(saysYes('yes please')).toBe(true);
    expect(saysYes('yes')).toBe(true);
    expect(saysNo('not now')).toBe(true);
    expect(planWalk({ kind: 'continue', place: '' }, [], NOW)).toMatchObject({ kind: 'offer', place: '' });
  });

  it('start goes straight to a new walk at the place said', () => {
    expect(planWalk(readWalkIntent('Luna, start a walk on U3 divider')!, list, NOW)).toMatchObject({ kind: 'start', place: 'U3 divider' });
    expect(walkWelcome({ place: 'U3 divider' })).toBe('Walk started at U3 divider. Go ahead.');
    expect(walkWelcome({ resume: true, place: 'Hull › Dispatch' })).toBe('Back in your walk at Hull, Dispatch. Go ahead.');
    expect(walkWelcome({})).toMatch(/Where are you\?/);
  });
});

describe('a new customer with no lines', () => {
  it('shows Start walk and no Continue; the place is asked, or typed', () => {
    const html = renderToStaticMarkup(createElement(WalkButtons, { onStart: () => undefined, onContinue: () => undefined }));
    expect(html).toContain('data-walk-start');
    expect(html).toContain('Start walk');
    expect(html).not.toContain('data-walk-continue-last');
    expect(placeAnswer('the filler')).toBe('filler');
    expect(placeAnswer("I'm at U3 divider")).toBe('U3 divider');
    expect(placeAnswer('Luna, what is the OEE?')).toBeUndefined();
    expect(placeAnswer('why is the line down?')).toBeUndefined();
    expect(placeAnswer('continue')).toBeUndefined();
    expect(placeAnswer('we walked past the capper and it was running slowly again today')).toBeUndefined();
  });

  it('shows Continue walk – place, when, once a walk exists', () => {
    const last = walksIn([walk('a', NOW - DAY, { line: 'U3 Divider' })])[0];
    const html = renderToStaticMarkup(createElement(WalkButtons, { last, onStart: () => undefined, onContinue: () => undefined }));
    expect(html).toContain('data-walk-start');
    expect(html).toContain('data-walk-continue-last');
    expect(html).toContain('Continue walk – U3 Divider');
  });
});
