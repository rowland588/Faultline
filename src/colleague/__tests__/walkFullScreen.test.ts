/* A walk full screen (10 December): Conversation mode can start and resume a walk note — the hall takes the walk asked for, once. */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { peekPendingWalk, setPendingWalk, takePendingWalk } from '../lunaPanel';
import { WalkButtons } from '../WalkButtons';

describe('a walk in Conversation mode', () => {
  it('hands the walk to the hall once', () => {
    setPendingWalk({ id: 'walk-u3', walk: { resume: true, place: 'U3 Divider' } });
    const staged = peekPendingWalk();
    expect(staged).toEqual({ id: 'walk-u3', walk: { resume: true, place: 'U3 Divider' } });
    expect(peekPendingWalk()).toBe(staged);
    expect(takePendingWalk()).toBe(staged);
    expect(takePendingWalk()).toBeUndefined();
  });
  it('offers Walk full screen beside Start walk, only where it is asked for', () => {
    const noop = () => undefined;
    expect(renderToStaticMarkup(createElement(WalkButtons, { onStart: noop, onContinue: noop, onFullScreen: noop }))).toContain('data-walk-full');
    expect(renderToStaticMarkup(createElement(WalkButtons, { onStart: noop, onContinue: noop }))).not.toContain('data-walk-full');
  });
  it('the hall is given the walk, the walk commands, and is not muted under a walk', () => {
    const src = readFileSync('src/screens/AiModeScreen.tsx', 'utf8');
    expect(src).toMatch(/shown hall onHallExit=\{exitHall\} walk=\{open\.walk\} walks=\{walkList\} lastChat=\{lastChat\} onResumeWalk=\{resumeWalk\} onWalkWords=\{onWalkWords\}/);
    expect(src).toMatch(/const pw = hall \? peekPendingWalk\(\) : undefined/);
    expect(src).toMatch(/if \(walk\) return;/);
    /* "… in full screen" is read off before the walk command */
    expect(src).toMatch(/full \?screen\|conversation mode/);
  });
});
