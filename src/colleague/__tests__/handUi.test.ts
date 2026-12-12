// @vitest-environment jsdom
/* THE THREE SMALL JOINS (10 December): the phone's bar starts voice, a new chat offers the last conversation, a voice resume keeps the mic. */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { lunaPanel, peekPendingOpen, resumeConversation, setLunaPanel, takePendingOpen, takePendingVoice, talkToLuna, VOICE_EVENT } from '../lunaPanel';
import { ContinueChip, lastChatOf } from '../ContinueChip';
import { newConversation } from '../conversation';
import type { ToolStudy } from '../../lib/study';

const src = (p: string) => readFileSync(p, 'utf8');
const convo = (id: string, at: number, said: string, scope?: { lineId?: string }): ToolStudy => {
  const c = newConversation({ id, at, name: 'Chat' });
  const turns = said ? [{ id: id + '-t', at, kind: 'typed', text: said }] : [];
  return { ...c, updatedAt: at, facts: { ...c.facts, turns, ...(scope ? { threads: [{ id: 'th', title: said, scope, at, current: true }] } : {}) } } as unknown as ToolStudy;
};

describe('the phone’s minimised bar', () => {
  it('starts her voice, as the Talk button does', () => {
    setLunaPanel('min');
    const heard: string[] = [];
    window.addEventListener(VOICE_EVENT, () => heard.push('voice'));
    talkToLuna();
    expect(lunaPanel()).toBe('open');
    expect(heard).toEqual(['voice']);
    expect(takePendingVoice()).toBe(true);
    expect(takePendingVoice()).toBe(false);
    const frame = src('src/ui/Frame.tsx');
    expect(frame).toMatch(/<button type="button" className="luna-min" data-luna-min onClick=\{talkToLuna\}/);
    expect(frame).not.toMatch(/data-luna-min onClick=\{\(\) => setLunaPanel\('open'\)\}/);
  });
});

describe('a conversation carried on by voice', () => {
  it('asks for her voice in the conversation it opens', () => {
    takePendingOpen(); takePendingVoice();
    resumeConversation('chat-1', true);
    expect(peekPendingOpen()).toBe('chat-1');
    expect(takePendingVoice()).toBe(true);
    takePendingOpen();
    resumeConversation('chat-2', false);
    expect(takePendingVoice()).toBe(false);
    takePendingOpen();
  });
  it('treats being heard as listening — not only a voice conversation already open', () => {
    const screen = src('src/screens/AiModeScreen.tsx');
    expect(screen).toMatch(/const inVoice = voiceOn\.current;\s*const listening = inVoice \|\| wasSpoken;/);
    expect(screen).toMatch(/if \(inVoice && wasSpoken && canSpeak\(\)\)/);
  });
});

describe('Continue: <last conversation> on a new chat', () => {
  const two = [convo('old', 1000, 'OEE on line 2', { lineId: 'l2' }), convo('new', 5000, 'Tray stacker downtime')];
  it('names the newest conversation, and the one about this page when there is one', () => {
    expect(lastChatOf(two, {})).toEqual({ id: 'new', title: 'Tray stacker downtime', onScreen: false });
    expect(lastChatOf(two, { lineId: 'l2' })).toEqual({ id: 'old', title: 'OEE on line 2', onScreen: true });
    expect(lastChatOf([], {})).toBeUndefined();
    expect(lastChatOf(null, {})).toBeUndefined();
    expect(lastChatOf([convo('blank', 9000, '')], {})).toBeUndefined();
  });
  it('never offers a walk or the chat in hand', () => {
    const walk = { ...convo('walk', 7000, 'Divider guard loose') } as ToolStudy;
    walk.facts = { ...walk.facts, note: true } as ToolStudy['facts'];
    expect(lastChatOf([walk, ...two], {})?.id).toBe('new');
    expect(lastChatOf(two, {}, 'new')?.id).toBe('old');
  });
  it('skips archived discussions when offering to resume', () => {
    const archived = { ...two[1], facts: { ...two[1].facts, archivedChat: true } };
    expect(lastChatOf([two[0], archived], {})?.id).toBe('old');
    expect(lastChatOf([archived], {})).toBeUndefined();
  });
  it('is a button that says what it carries on', () => {
    const html = renderToStaticMarkup(createElement(ContinueChip, { chat: { id: 'new', title: 'Tray stacker downtime', onScreen: false }, onContinue: () => undefined }));
    expect(html).toContain('data-continue-chat="new"');
    expect(html).toContain('Continue: Tray stacker downtime');
    expect(html).toContain('Pick up where you left off');
    expect(renderToStaticMarkup(createElement(ContinueChip, { chat: { id: 'o', title: 'OEE', onScreen: true }, onContinue: () => undefined }))).toContain('Last chat about this page');
  });
  it('is on the empty chat only, in both places Luna is shown', () => {
    const screen = src('src/screens/AiModeScreen.tsx');
    expect(screen.match(/lastChat=\{lastChat\}/g)).toHaveLength(2);
    expect(screen).toMatch(/lastChat && !study && lastChat\.id !== sid\.current && (?:[^\n]*? && )?<ContinueChip chat=\{lastChat\} onContinue=\{\(\) => resumeConversation\(lastChat\.id, voiceOn\.current\)\}/);
  });
});

describe('the Hand over button and words', () => {
  it('is in a walk with a report, and the words are read before the model is asked', () => {
    const screen = src('src/screens/AiModeScreen.tsx');
    expect(screen).toMatch(/data-hand-over disabled=\{handing\} onClick=\{handOverPress\}/);
    expect(screen).toMatch(/const handable = takingDown && \(walkReportStatus === 'building' \|\| walkReportStatus === 'done'\)/);
    expect(screen).toMatch(/if \(handOverIntent\(text\)\) \{\s*const handed = await handOverTurn\(cid, text, Date\.now\(\)\);/);
  });
  it('finishes a pending report before returning to Notes', () => {
    const exit = src('src/screens/AiModeScreen.tsx').split('const saveAndLeaveNote = async () => {')[1].split('/** The person names')[0];
    expect(exit.indexOf('await finishWalkReport')).toBeGreaterThan(0);
    expect(exit.indexOf('(onEndNote ?? onNew)()')).toBeGreaterThan(exit.indexOf('await finishWalkReport'));
  });
});
