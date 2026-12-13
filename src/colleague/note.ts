/* A NOTE (5 December 2026). One capture, not a mode.
 *
 * Writing, a picture, and what the phone heard all land in the same chat. Luna does not answer, spend, or
 * start a job until the line addresses her or asks for a document, a report, a reminder, or a send.
 * The phone keeps the words. Faultline does not keep the sound (docs/VOICE.md). She may tidy wording.
 * She may not add a figure, a time, or a name that is not already written in the note.
 * The sidebar names what the note became. The person does not pick meeting, walk, or note first.
 * Writing, the room, and a walk stay in that same note. Opening it again, including weeks later, adds to it. */

import { placeSaid, type WalkPlace } from '../lib/walk';
import { isoDay, niceDay } from '../lib/weeks';
import { conversationAct } from './acts';
import { conversationalDoc } from './conversationalDocs';
import { photoDocInterruptsNote } from './photoDocs/intent';

export const isNote = (f: { note?: boolean } | undefined): boolean => f?.note === true;

/** The line, without a leading “Luna,” and without a trailing please. */
function bare(text: string): string {
  return text.trim()
    .replace(/^(?:hey\s+)?luna[, ]+/i, '')
    .replace(/[.!?]+$/g, '')
    .replace(/^(?:please[, ]+)/i, '')
    .replace(/\s+please$/i, '')
    .trim();
}

/** The line names her. A mention later in a sentence does not. */
export function addressesLuna(text: string): boolean {
  return /^(?:hey\s+)?luna\b/i.test(text.trim());
}

/** The whole line asks to record the room. The same control as the button. The sound is not kept. */
export function recordsRoom(text: string): boolean {
  return /^(?:(?:can|could|would) you )?(?:record(?: (?:the|this|a))? (?:room|meeting)|start recording(?: the (?:room|meeting))?)$/i.test(bare(text));
}

/** The whole line asks to stop the room. She does not answer it. */
export function stopsRoom(text: string): boolean {
  return /^(?:stop recording(?: the (?:room|meeting))?|stop the (?:room|meeting|recording))$/i.test(bare(text));
}

/** The whole line asks to start taking things down. She does not answer it. */
export function startsNote(text: string): boolean {
  return recordsRoom(text) || /^(?:take (?:this|it) down|start (?:a )?(?:meeting )?note|take notes|(?:take|start|capture) (?:some )?(?:meeting notes|notes (?:for|in|during|at) (?:this|the|a) meeting)|just write)$/i.test(bare(text));
}

/** The whole line asks for a document from what is already written. Not a chart report. */
export function wantsDocument(text: string): boolean {
  return /^(?:tidy(?:\s+(?:this|it|the wording))?|improve(?:\s+the)?\s+wording|clean(?:\s+this)?\s+up|write(?:\s+(?:this|it))?\s+up|make(?:\s+(?:this|it))?(?:\s+into)?\s+a\s+document|turn(?:\s+(?:this|it))?\s+into\s+a\s+document)$/i.test(bare(text));
}

/** True when the line stays in the note and Luna is not asked. A question mark alone does not ask her. */
export function noteKeeps(text: string, today: string): boolean {
  const s = text.trim();
  if (!s) return true;
  if (startsNote(s) || stopsRoom(s)) return true;
  if (addressesLuna(s)) return false;
  if (photoDocInterruptsNote(s)) return false;
  if (wantsDocument(s)) return false;
  const said = bare(s);
  if (conversationAct(said, today) || conversationAct(s, today)) return false;
  if (conversationalDoc(said) || conversationalDoc(s)) return false;
  return true;
}

/** A kept line that is only a place. The screen may ask. The sentence does not set the place. */
export function placeOffer(text: string): string | undefined {
  if (/\?/.test(text) || addressesLuna(text)) return undefined;
  const line = bare(text);
  const matched = /^(?:i(?:['’]m| am) (?:at|in|on)|at|in|on)\s+(.+)$/i.exec(line);
  if (!matched) return undefined;
  const place = matched[1].trim();
  if (!place || place.length > 80) return undefined;
  if (/[.,;:]|\b(?:and|but|because|so|then)\b/i.test(place)) return undefined;
  const words = place.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 6) return undefined;
  if (/^(?:it|here|there|now|(?:the )?(?:room|meeting))$/i.test(place)) return undefined;
  return place;
}

/** The place is already where they are. Asking again would only repeat the question. */
export function placeAlready(position: WalkPlace | undefined, place: string): boolean {
  const want = place.trim().toLowerCase();
  if (!want) return false;
  const said = placeSaid(position).toLowerCase();
  if (!said) return false;
  if (said === want) return true;
  const parts = said.split(' › ');
  for (const part of parts) if (part.trim().toLowerCase() === want) return true;
  return false;
}

/** What the sidebar says the note became, from what is already in it. */
export function captureLabel(f: {
  room?: readonly string[];
  noteOrigin?: 'note' | 'walk';
  liveWalk?: string;
  walkReport?: unknown;
  position?: unknown;
  walk?: readonly unknown[];
  turns?: readonly { kind?: string; meetingSpeaker?: string }[];
}): 'Note' | 'Walk' | 'Meeting' | 'Meeting · walk' {
  const turns = f.turns ?? [];
  const walk = f.noteOrigin === 'walk' || (!f.noteOrigin && !!f.liveWalk) || !!f.walkReport || (f.walk?.length ?? 0) > 0 || !!f.position
    || (!f.noteOrigin && turns.some(t => t.kind === 'photo'));
  const meeting = (f.room?.length ?? 0) > 0 || turns.some(t => !!t.meetingSpeaker?.trim());
  if (walk && meeting) return 'Meeting · walk';
  if (walk) return 'Walk';
  if (meeting) return 'Meeting';
  return 'Note';
}

/** A new calendar day in the reader's own zone. The first line of a note is a new day. */
export function noteDayBreak(prevAt: number | undefined, at: number): boolean {
  if (prevAt === undefined) return true;
  return isoDay(prevAt) !== isoDay(at);
}

/** The day a line was kept, as a person says it: "Fri 5 Dec". */
export function noteDayLabel(at: number): string {
  return niceDay(isoDay(at), { weekday: 'short' });
}

/** The note's span for the list. One day, or the first day through the last. */
export function noteSpan(turns: readonly { at?: number }[] | undefined): string {
  const times = (turns ?? []).map(t => t.at).filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  if (times.length === 0) return '';
  let first = times[0];
  let last = times[0];
  for (const n of times) {
    if (n < first) first = n;
    if (n > last) last = n;
  }
  const a = niceDay(isoDay(first));
  const b = niceDay(isoDay(last));
  return a === b ? a : `${a} – ${b}`;
}
