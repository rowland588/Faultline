import type { ColleagueTurn } from './conversation';

export function attendanceQuestion(room: readonly string[]) {
  const names = room.map(person => person.split(/\s+[—–-]\s+/)[0]);
  return names.length ? `Last time, ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]} joined this chat. Is everyone here again, or has anyone joined or left?` : '';
}

export function attendanceReply(words: string, previous: readonly string[]) {
  const answer = words.trim().toLowerCase().replace(/[.!?]+$/, '');
  if (/^(yes|yeah|yep|same people|everyone is here|yes,? everyone)$/.test(answer))
    return { room: [...previous], words: 'Good to have you back. Where shall we pick up?' };
  if (/^(just me|only me|nobody else|no one else|i.m alone)$/.test(answer))
    return { room: [], words: 'Just us today. Where shall we pick up?' };
  const only = /^(?:no,? )?(?:only|just) (.+?)(?: is here| is with me)?$/.exec(answer);
  if (only) {
    const names = only[1].split(/,\s*| and /);
    const room = previous.filter(person => names.includes(person.split(/\s+[—–-]\s+/)[0].trim().toLowerCase()));
    if (room.length === names.length) return { room, words: 'Got it. Where shall we pick up?' };
  }
  if (/^(no|nope|not everyone)$/.test(answer))
    return { room: [], words: 'Who is here today?' };
}

function speakerIntroduction(words: string, speaker: string) {
  const name = speaker.trim().toLowerCase();
  const text = words.trim().toLowerCase().replace(/’/g, "'");
  const starts = [name + ':', name + ' speaking,', 'this is ' + name + ' speaking,',
    'this is ' + name + '.', 'this is ' + name + ',', "it's " + name + ' speaking,'];
  return name ? starts.find(prefix => text.startsWith(prefix)) : undefined;
}

export function chatSpeaker(words: string, room: readonly string[]) {
  const names = room.map(person => person.split(/\s+[—–-]\s+/)[0].trim());
  const matches = names.filter(name => speakerIntroduction(words, name));
  return matches.length === 1 ? matches[0] : undefined;
}

/** Local intent excludes the explicitly identified speaker's introduction. The saved utterance stays verbatim. */
export function speakerRequest(words: string, speaker?: string) {
  const prefix = speaker && speakerIntroduction(words, speaker);
  return prefix ? words.trim().slice(prefix.length).trim() : words;
}

// Older turns may have fallen outside the model's turn window. Only bring back
// explicitly attributed words from this chat when someone asks about that speaker.
export function meetingRecall(words: string, turns: readonly ColleagueTurn[]) {
  if (!/\b(previously|last time|before|earlier|recall|remember|said|say|suggest|agree|again)\b/i.test(words)) return '';
  const query = ' ' + words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  const matches = turns.filter(t => !t.struck && (t.kind === 'typed' || t.kind === 'said') && t.meetingSpeaker &&
    query.includes(' ' + t.meetingSpeaker.toLowerCase() + ' ') && (t.text || t.heard)).slice(-4);
  return matches.length ? 'Earlier attributed statements in this chat (historical evidence):\n' + matches.map(t =>
    new Date(t.at).toISOString().slice(0, 10) + ' · ' + t.meetingSpeaker + ': ' + (t.text || t.heard || '').slice(0, 400)).join('\n') : '';
}
