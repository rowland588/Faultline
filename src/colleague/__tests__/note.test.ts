import { describe, expect, it } from 'vitest';
import { focusText, newConversation, NOTE_FOCUS } from '../conversation';
import { captureLabel, noteKeeps, startsNote, wantsDocument } from '../note';
import { voiceHeardHint, voiceStatus } from '../speech';

const day = '2026-12-05';

describe('a note keeps a line until Luna is addressed', () => {
  it('keeps a place, a question, and ordinary writing', () => {
    expect(noteKeeps("I'm at the filler", day)).toBe(true);
    expect(noteKeeps('What is the OEE?', day)).toBe(true);
    expect(noteKeeps('Sarah said the capper is slow', day)).toBe(true);
  });

  it('starts a note and does not treat that line as a question for her', () => {
    expect(startsNote('take this down')).toBe(true);
    expect(startsNote('Hey Luna, just write')).toBe(true);
    expect(noteKeeps('Luna, take this down', day)).toBe(true);
    expect(noteKeeps('take this down and tell me the OEE', day)).toBe(true);
  });

  it('asks her when the line addresses her or asks for a document, a report, or a reminder', () => {
    expect(noteKeeps('Luna, what is the OEE?', day)).toBe(false);
    expect(wantsDocument('Luna, please tidy this')).toBe(true);
    expect(noteKeeps('write this up', day)).toBe(false);
    expect(noteKeeps('make me a report', day)).toBe(false);
    expect(noteKeeps('remind me tomorrow', day)).toBe(false);
  });

  it('names a walk, a meeting, or both from what is already there', () => {
    expect(captureLabel({ colleague: true })).toBe('Note');
    expect(captureLabel({ colleague: true, turns: [{ id: 'p', at: 1, kind: 'photo' }] })).toBe('Walk');
    expect(captureLabel({ colleague: true, room: ['Sarah — quality'] })).toBe('Meeting');
    expect(captureLabel({ colleague: true, room: ['Sarah'], turns: [{ id: 'p', at: 1, kind: 'photo' }] })).toBe('Meeting · walk');
  });

  it('marks a new conversation as a note and tells her the note law only then', () => {
    const s = newConversation({ id: 'n', at: 1, name: 'Note', note: true });
    expect(s.facts).toMatchObject({ colleague: true, note: true });
    expect(focusText([], { note: true })).toContain(NOTE_FOCUS);
    expect(focusText([])).not.toContain('This is a note');
  });

  it('says Taking this down while listening, and Listening on an ordinary chat', () => {
    expect(voiceStatus('listening', true, false)).toBe('Taking this down');
    expect(voiceStatus('listening', false, false)).toBe('Listening');
    expect(voiceStatus('processing', true, false)).toBe('Luna is thinking…');
    expect(voiceHeardHint(false)).toBe('Say what you need — pause and Luna answers.');
  });
});
