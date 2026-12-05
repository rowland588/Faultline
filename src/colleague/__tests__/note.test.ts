import { describe, expect, it } from 'vitest';
import { isoDay, niceDay } from '../../lib/weeks';
import { focusText, newConversation, NOTE_FOCUS } from '../conversation';
import { captureLabel, noteDayBreak, noteDayLabel, noteKeeps, noteSpan, placeAlready, placeOffer, recordsRoom, startsNote, stopsRoom, wantsDocument } from '../note';
import { voiceHeardHint, voiceStatus } from '../speech';

const day = '2026-12-05';

describe('a note keeps a line until Luna is addressed', () => {
  it('keeps a place, a question, and ordinary writing', () => {
    expect(noteKeeps("I'm at the filler", day)).toBe(true);
    expect(noteKeeps('At the filler', day)).toBe(true);
    expect(noteKeeps('What is the OEE?', day)).toBe(true);
    expect(noteKeeps('Sarah said the capper is slow', day)).toBe(true);
  });

  it('starts a note and does not treat that line as a question for her', () => {
    expect(startsNote('take this down')).toBe(true);
    expect(startsNote('record the room')).toBe(true);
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
    expect(captureLabel({})).toBe('Note');
    expect(captureLabel({ turns: [{ kind: 'photo' }] })).toBe('Walk');
    expect(captureLabel({ room: ['Sarah — quality'] })).toBe('Meeting');
    expect(captureLabel({ room: ['Sarah'], turns: [{ kind: 'photo' }] })).toBe('Meeting · walk');
  });

  it('marks a new conversation as a note and tells her the note law only then', () => {
    const s = newConversation({ id: 'n', at: 1, name: 'Note', note: true });
    expect(s.facts).toMatchObject({ colleague: true, note: true });
    expect(focusText([], { note: true })).toContain(NOTE_FOCUS);
    expect(focusText([])).not.toContain('This is a note');
  });

  it('keeps one note across days, so a meeting can run for weeks', () => {
    const fri = new Date(2026, 11, 4, 15, 0, 0).getTime();
    const friLater = new Date(2026, 11, 4, 18, 30, 0).getTime();
    const afterMidnight = new Date(2026, 11, 5, 0, 10, 0).getTime();
    const twoWeeks = new Date(2026, 11, 18, 9, 0, 0).getTime();
    expect(noteDayBreak(undefined, fri)).toBe(true);
    expect(noteDayBreak(fri, friLater)).toBe(false);
    expect(noteDayBreak(new Date(2026, 11, 4, 23, 50, 0).getTime(), afterMidnight)).toBe(true);
    expect(noteDayBreak(fri, twoWeeks)).toBe(true);
    expect(noteSpan([])).toBe('');
    expect(noteSpan([{ at: friLater }, { at: fri }])).toBe(niceDay(isoDay(fri)));
    expect(noteSpan([{ at: fri }, { at: twoWeeks }])).toBe(`${niceDay(isoDay(fri))} – ${niceDay(isoDay(twoWeeks))}`);
    expect(noteSpan([{ at: fri }, { at: friLater }])).not.toContain('–');
    expect(noteDayLabel(fri)).toBe(niceDay(isoDay(fri), { weekday: 'short' }));
  });

  it('starts the room from the sentence, and stops it from the sentence', () => {
    expect(recordsRoom('record the room')).toBe(true);
    expect(recordsRoom('Luna, record the meeting')).toBe(true);
    expect(recordsRoom('Hey Luna, please start recording')).toBe(true);
    expect(recordsRoom('can you record this room')).toBe(true);
    expect(recordsRoom('record the room and tell me the OEE')).toBe(false);
    expect(noteKeeps('Luna, record the room', day)).toBe(true);
    expect(stopsRoom('stop recording')).toBe(true);
    expect(stopsRoom('stop the room')).toBe(true);
    expect(stopsRoom('Luna, stop recording the meeting')).toBe(true);
    expect(stopsRoom('stop the line')).toBe(false);
    expect(noteKeeps('stop recording', day)).toBe(true);
    expect(startsNote('stop recording')).toBe(false);
  });

  it('asks before a place is kept, and does not set it from the sentence', () => {
    expect(placeOffer("I'm at the filler")).toBe('the filler');
    expect(placeOffer('At the filler')).toBe('the filler');
    expect(placeOffer('I am in dispatch')).toBe('dispatch');
    expect(placeOffer("I'm on line 3.")).toBe('line 3');
    expect(placeOffer("I'm at the filler?")).toBeUndefined();
    expect(placeOffer('Luna, I am at the filler')).toBeUndefined();
    expect(placeOffer("I'm at the filler and the capper is slow")).toBeUndefined();
    expect(placeOffer('Sarah said the capper is slow')).toBeUndefined();
    expect(placeOffer('record the room')).toBeUndefined();
    expect(placeOffer("I'm in the room")).toBeUndefined();
    expect(noteKeeps("I'm at the filler", day)).toBe(true);
    expect(placeAlready({ area: 'the filler' }, 'the filler')).toBe(true);
    expect(placeAlready({ line: 'Line 3' }, 'line 3')).toBe(true);
    expect(placeAlready({ area: 'the capper' }, 'the filler')).toBe(false);
    expect(placeAlready(undefined, 'the filler')).toBe(false);
  });

  it('says Recording the room while listening, and Listening on an ordinary chat', () => {
    expect(voiceStatus('listening', true, false)).toBe('Recording the room');
    expect(voiceStatus('listening', false, false)).toBe('Listening');
    expect(voiceStatus('processing', true, false)).toBe('Luna is thinking…');
    expect(voiceHeardHint(false)).toBe('Say what you need — pause and Luna answers.');
  });
});
