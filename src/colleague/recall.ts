import { previousWalkQuestion } from './conversationWindow';
import { walkReadings, unresolvedWalkCorrection, correctionReview } from './walkReadings';
/* WHAT WE WERE WORKING ON (10 December — Rowland: "Morning Luna, go to notes, find what we were working on yesterday, right, let's
 * continue"). Like a good chat assistant she knows the past conversations and where they were left: "yesterday", "last time", "this
 * morning", "on Monday" are read in code against the conversations and walks this device keeps, and the newest one on that day is
 * opened — a walk back in voice, a chat in hand. The same list is said to her each round (turnRules conversationFocus), so a looser
 * question is answered from it. Never a made-up day or place: what is said is what was kept. Pure but for the clock passed in. */
import type { ToolStudy } from '../lib/study';
import { conversationTitle, factsOfConversation, isConversation, turnsOfConversation } from './conversation';
import { walkOf, whenSaid, placeSpoken } from './walks';

export type RecallDay = { kind: 'yesterday' | 'today' | 'last' | 'morning' } | { kind: 'weekday'; day: number };
export interface RecallIntent { day: RecallDay; walk: boolean; only?: 'walk' | 'note' }

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const clean = (s: string) => s.trim().replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/[.!?]+$/g, '').replace(/\s+/g, ' ').trim();

/** "find what we were working on yesterday", "what were we doing last time", "open yesterday's walk", "where did we get to on Monday". */
export function recallIntent(text: string): RecallIntent | null {
  if (previousWalkQuestion(text)) return null;
  let s = clean(text).toLowerCase();
  s = s.replace(/^(?:(?:good )?(?:morning|afternoon|evening)|hey|hi|ok(?:ay)?|right|so)[,\s]+/g, '').replace(/^(?:luna)[,\s]+/, '');
  s = s.replace(/^(?:(?:good )?(?:morning|afternoon|evening)|hey|hi|ok(?:ay)?|right|so)[,\s]+/g, '');
  const notes = /^(?:go to|open|take me to|show me|switch to|bring up)\s+(?:the\s+|my\s+)?(?:luna\s+)?notes?(?:\s+page)?[,.;:\s]*(?:and\s+|then\s+)?/.exec(s);
  if (notes) s = s.slice(notes[0].length);
  s = s.replace(/^(?:can you |could you |please |let'?s )+/, '');
  const when = /\b(yesterday|last time|this morning|earlier today|today|(?:on |last )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday))(?:'s)?\b/.exec(s);
  if (!when) return null;
  const asks = /^(?:find|show(?: me)?|open|get|pull up|bring up|go back to|take me back to|back to|load|what (?:were|was|did) (?:we|i)|where (?:were|did|had) (?:we|i)|what (?:we|i) (?:were|was))\b/.test(s)
    || /^(?:yesterday|last time|this morning|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)'?s? (?:walk|note|notes|conversation|chat|work)$/.test(s);
  if (!asks) return null;
  /* only about the past work — never "show me yesterday's downtime" or "what was the OEE yesterday" */
  if (!/\b(?:work(?:ing|ed)? on|doing|walk|note|notes|conversation|chat|talking about|discuss|get to|leave (?:it|off)|left (?:it|off)|were we|did we|we were|i was|i were)\b/.test(s)) return null;
  const w = when[2] ? WEEKDAYS.indexOf(when[2]) : -1;
  const day: RecallDay = w >= 0 ? { kind: 'weekday', day: w } : when[1] === 'yesterday' ? { kind: 'yesterday' } : when[1] === 'last time' ? { kind: 'last' } : when[1] === 'this morning' ? { kind: 'morning' } : { kind: 'today' };
  const only = /\bwalk\b/.test(s) ? 'walk' : /\bnotes?\b/.test(s) ? 'note' : undefined;
  return { day, walk: !!notes || !!only, ...(only ? { only } : {}) };
}

const dayStart = (ms: number) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** The span of days the words mean, local time. "Last time" is any day before today. */
export function recallSpan(day: RecallDay, now: number): { from: number; to: number } {
  const today = dayStart(now);
  const DAY = 86_400_000;
  switch (day.kind) {
    case 'today': return { from: today, to: now + 1 };
    case 'morning': return { from: today, to: today + 12 * 3_600_000 };
    case 'yesterday': return { from: dayStart(today - DAY / 2), to: today };
    case 'last': return { from: 0, to: today };
    case 'weekday': {
      const back = ((new Date(today).getDay() - day.day + 7) % 7) || 7;
      const from = dayStart(today - back * DAY + DAY / 2);
      return { from, to: dayStart(from + DAY + DAY / 2) };
    }
  }
}

export interface Recalled { id: string; walk: boolean; title: string; place: string; at: number; lines: number; photos: number; last: string }

/** When a conversation was worked: its newest turn, else its record's time. */
const workedAt = (s: ToolStudy): number => Math.max(0, ...turnsOfConversation(factsOfConversation(s)).filter(t => !t.struck).map(t => t.at)) || s.updatedAt;

function recalled(s: ToolStudy, at: number): Recalled {
  const f = factsOfConversation(s);
  const raw = turnsOfConversation(f);
  const turns = (f.note ? walkReadings(raw) : raw).filter(t => !t.struck);
  const mine = turns.filter(t => t.kind !== 'reply' && t.kind !== 'photo' && (t.text || t.heard || t.transcript)?.trim());
  const w = walkOf(s);
  const lastRaw = (mine[mine.length - 1]?.text || mine[mine.length - 1]?.heard || mine[mine.length - 1]?.transcript || '').trim();
  const lastWords = w&&unresolvedWalkCorrection(lastRaw)?correctionReview(lastRaw):lastRaw;
  return { id: s.id, walk: !!w, title: w?.title ?? conversationTitle(f, s.name), place: w?.place ?? '', at, lines: mine.length, photos: turns.filter(t => t.kind === 'photo').length, last: lastWords.length > 90 ? lastWords.slice(0, 87) + '…' : lastWords };
}

/** The newest conversation or walk worked in the span — a walk first when the words named notes or a walk. */
export function pickRecall(all: readonly ToolStudy[], intent: RecallIntent, now: number, notId?: string): Recalled | undefined {
  const span = recallSpan(intent.day, now);
  const hits = all.filter(s => !s.deletedAt && s.id !== notId && isConversation(s) && !(s.facts as { archivedChat?: boolean }).archivedChat && turnsOfConversation(factsOfConversation(s)).some(t => !t.struck))
    .map(s => ({ s, at: workedAt(s) })).filter(x => x.at >= span.from && x.at < span.to).sort((a, b) => b.at - a.at);
  const walks = hits.filter(x => !!walkOf(x.s));
  const hit = intent.only === 'walk' ? walks[0] : intent.only === 'note'
    ? hits.find(x => factsOfConversation(x.s).note)
    : (intent.walk ? walks[0] : undefined) ?? hits[0];
  return hit ? recalled(hit.s, hit.at) : undefined;
}

/** What she says as she opens it — when, where, how much, and the last thing said, so the person knows where they left off. */
export function recallSays(r: Recalled, now: number): string {
  const when = whenSaid(r.at, now);
  const what = r.walk ? `your walk${r.place ? ' at ' + placeSpoken(r.place) : ''}` : `“${r.title}”`;
  const size = [r.lines ? `${r.lines} line${r.lines === 1 ? '' : 's'}` : '', r.photos ? `${r.photos} photo${r.photos === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  return `Found it — ${when}, ${what}${size ? `, ${size}` : ''}.${r.last ? ` You left off at: “${r.last}”.` : ''} Carry on when you're ready.`;
}

/** Nothing on that day: said plainly, with the newest there is. */
export function recallNone(intent: RecallIntent, newest: Recalled | undefined, now: number): string {
  const day = intent.day.kind === 'yesterday' ? 'yesterday' : intent.day.kind === 'last' ? 'before today' : intent.day.kind === 'weekday' ? 'on ' + WEEKDAYS[intent.day.day][0].toUpperCase() + WEEKDAYS[intent.day.day].slice(1) : 'today';
  return newest ? `I can't find anything we worked on ${day}. The newest is ${newest.walk ? 'your walk' + (newest.place ? ' at ' + placeSpoken(newest.place) : '') : '“' + newest.title + '”'}, ${whenSaid(newest.at, now)}. Say “open the latest” or tell me where.` : `I can't find anything we worked on ${day}.`;
}

/** THE RECENT CONVERSATIONS, said to her each round: the newest few on this device, each with its id, when, where and its last words —
 *  so "yesterday", "last time" and "where were we" resolve to the right one. */
export function recentLines(all: readonly ToolStudy[], now: number, notId?: string, max = 6, keep: (s: ToolStudy) => boolean = () => true): string[] {
  const rows = all.filter(s => !s.deletedAt && s.id !== notId && keep(s) && isConversation(s) && turnsOfConversation(factsOfConversation(s)).some(t => !t.struck))
    .map(s => recalled(s, workedAt(s))).sort((a, b) => b.at - a.at).slice(0, max);
  if (!rows.length) return [];
  return [
    'Recent conversations and walks on this device (newest first) — "yesterday", "last time", "where were we" mean these; to reopen one use open_page with /ai?c=<id>:',
    ...rows.map(r => `  - [${r.id}] ${r.walk ? 'walk' + (r.place ? ' at ' + r.place : '') : '“' + r.title + '”'} · ${whenSaid(r.at, now)} · ${r.lines} line${r.lines === 1 ? '' : 's'}${r.photos ? `, ${r.photos} photo${r.photos === 1 ? '' : 's'}` : ''}${r.last ? ` · last: “${r.last}”` : ''}`),
  ];
}
