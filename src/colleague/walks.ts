/* WALKS, FOUND AND RESUMED (10 December 2026 — Rowland: "I expected a button for line walk, full conversational mode, and
 * continue from where I left off … Luna, go to notes, let's continue our walk in U3 divider").
 *
 * A walk is a note started as a walk or carrying walk evidence. Ordinary notes stay in Notes. The phone keeps it. This reads the list of
 * them, finds the one a person means from loose words ("U3 divider", "the U3 Divider line"), and reads the spoken or typed
 * command in code — no model is asked. Pure: the screen hands it the notes and does the opening.
 *
 * It never invents a place or a time. A walk's place is the one that was kept on it. */

import type { ToolStudy } from '../lib/study';
import { conversationTitle, factsOfConversation, turnsOfConversation } from './conversation';
import { captureLabel, isNote } from './note';
import { placeSaid, type WalkStop } from '../lib/walk';

export interface WalkRef {
  id: string;
  /** The place the walk was last at, in words — "Hull › Dispatch" — or nothing when none was kept. */
  place: string;
  /** The note's own name. */
  title: string;
  /** When it was last added to. */
  at: number;
  /** Every place word the walk holds, for finding it by name. */
  words: string[];
}

const stopWords = (s: WalkStop | undefined): string[] => (s ? [s.client, s.site, s.area, s.line, s.machine, s.said].filter((x): x is string => !!x?.trim()) : []);

/** The note as a walk, or nothing when it is not a note, is put away, or is still empty. */
export function walkOf(s: ToolStudy): WalkRef | undefined {
  if (s.deletedAt) return undefined;
  const f = factsOfConversation(s) as ReturnType<typeof factsOfConversation> & { position?: WalkStop; walk?: WalkStop[]; archivedChat?: boolean };
  if (!isNote(f) || f.archivedChat === true) return undefined;
  const label = captureLabel(f);
  if (label !== 'Walk' && label !== 'Meeting · walk') return undefined;
  const turns = turnsOfConversation(f);
  const trail = f.walk ?? [];
  const last = trail.length ? trail[trail.length - 1] : undefined;
  const here = f.position ?? last;
  if (!turns.length && !here) return undefined;
  const lastTurn = turns.reduce((n, t) => Math.max(n, t.at), 0);
  const title = conversationTitle(f, s.name);
  const named = typeof f.named === 'string' ? f.named.trim() : '';
  return {
    id: s.id,
    place: placeSaid(here),
    title,
    at: Math.max(s.updatedAt ?? 0, lastTurn, here?.at ?? 0),
    words: [named, placeSaid(here), ...stopWords(f.position), ...trail.flatMap(stopWords)].filter(Boolean),
  };
}

/** Every walk, the newest first. */
export function walksIn(all: readonly ToolStudy[] | null | undefined): WalkRef[] {
  return (all ?? []).map(walkOf).filter((w): w is WalkRef => !!w).sort((a, b) => b.at - a.at);
}

/** "today 09:14", "yesterday", "Mon", "3 Dec" — when the walk was last added to. */
export function whenSaid(at: number, now: number = Date.now()): string {
  const day = (ms: number) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const gone = Math.round((day(now) - day(at)) / 86_400_000);
  if (gone <= 0) return 'today ' + new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (gone === 1) return 'yesterday';
  if (gone < 7) return new Date(at).toLocaleDateString('en-GB', { weekday: 'short' });
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The place as it is spoken: "Hull, Dispatch". */
export const placeSpoken = (place: string): string => place.replace(/\s*›\s*/g, ', ').trim();

/** The button's words: "Continue walk – U3 Divider, yesterday". */
export function continueLabel(w: WalkRef, now: number = Date.now()): string {
  const where = w.place || w.title;
  return 'Continue walk – ' + (where.length > 40 ? where.slice(0, 37).trimEnd() + '…' : where) + ', ' + whenSaid(w.at, now);
}

/* ---------------------------------------------------------------- finding it by name */

const SKIP = new Set(['the', 'a', 'an', 'line', 'lines', 'area', 'section', 'machine', 'zone', 'department', 'dept', 'on', 'in', 'at', 'of', 'our', 'my', 'walk', 'cell', 'please', 'again', 'there', 'around', 'near']);

/** The words of a place, loosely: lower case, "U 3" and "you 3" and "U3" the same, and the filler words left out. */
export function placeTokens(text: string): string[] {
  const s = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/\byou\s*(?=\d)/g, 'u')
    .replace(/\b([a-z])\s+(?=\d)/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  return s.split(' ').filter(t => t && !SKIP.has(t));
}

const holds = (have: readonly string[], want: string): boolean => have.some(h => h === want || (want.length >= 3 && h.startsWith(want)));

/** The walks that carry every word of the place, the newest first. One that is exactly that place stands alone. */
export function matchWalks(walks: readonly WalkRef[], place: string): WalkRef[] {
  const want = placeTokens(place);
  if (!want.length) return [];
  const hit = walks.filter(w => { const have = w.words.flatMap(placeTokens); return want.every(t => holds(have, t)); });
  const exact = hit.filter(w => { const mine = placeTokens(w.place || w.title); return mine.length === want.length && want.every(t => mine.includes(t)); });
  return exact.length === 1 ? exact : hit;
}

/* ---------------------------------------------------------------- the words */

export type WalkIntent = { kind: 'continue' | 'start'; place: string; note?: true } | { kind: 'notes' };

const clean = (s: string): string => s.trim().replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/[.!?,;:]+$/g, '').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hey|hi|ok|okay|please|luna|and|so|then|now)[,\s]+)+/i;
const GO_NOTES = /^(?:go to|open|take me to|show me|switch to|bring up)\s+(?:the\s+|my\s+)?(?:luna\s+)?notes?(?:\s+page)?\b[,.;:\s]*(?:and\s+|then\s+)?/i;
const LETS = /^(?:(?:and|so|then|ok|okay|now)[,\s]+)*(?:let'?s|let us|can we|could we|shall we|i(?: want|'d like| would like|'m going) to|we(?:'ll| will| should| can)|can you|could you|please)\s+/i;
const AT = '(?:in|on|at|of|for|around|from|near|by|through)';
const CONTINUE = '(?:continue|carry on(?: with)?|resume|pick up|go back to|get back to|back to|return to)';
const PLACE = (s: string | undefined): string => clean((s ?? '').replace(/^(?:the|our|my)\s+/i, '').replace(/\s+(?:please|again|now)$/i, ''));
const MAX_WORDS = 8;

/** The walk command in the words, or nothing. "continue" alone is a walk control, never this. */
export function readWalkIntent(text: string): WalkIntent | null {
  let s = clean(text);
  if (!s) return null;
  s = s.replace(LEAD, '');
  const nav = GO_NOTES.exec(s);
  if (nav) s = s.slice(nav[0].length);
  s = clean(s);
  if (!s) return nav ? { kind: 'notes' } : null;
  let prev = '';
  while (prev !== s) { prev = s; s = s.replace(LETS, '').replace(LEAD, '').trim(); }
  const ok = (p: string) => p.split(/\s+/).filter(Boolean).length <= MAX_WORDS;

  const a = new RegExp('^' + CONTINUE + '\\s+(?:with\\s+)?(?:(?:our|the|my|that|this|last|previous|same)\\s+)*(?:walk|note)s?(?:\\s+' + AT + '\\s+(.+))?$', 'i').exec(s);
  if (a) { const place = PLACE(a[1]); return ok(place) ? { kind: 'continue', place, ...(!place && /notes?$/i.test(s) ? { note: true as const } : {}) } : null; }
  const b = new RegExp('^' + CONTINUE + '\\s+(?:with\\s+)?(?:(?:our|the|my)\\s+)?(.+?)\\s+(?:walk|note)s?$', 'i').exec(s);
  if (b) { const place = PLACE(b[1]); return place && ok(place) ? { kind: 'continue', place } : null; }

  const c = new RegExp('^(?:start|begin|do|take|have|go on|kick off)\\s+(?:a|another|our|the|my|new|a new|one)\\s+(?:new\\s+)?walk(?:\\s+' + AT + '\\s+(.+))?$', 'i').exec(s);
  if (c) { const place = PLACE(c[1]); return ok(place) ? { kind: 'start', place } : null; }
  const d = new RegExp('^(?:start|begin)\\s+(?:a|another|our|the|my|new)\\s+(.+?)\\s+walk$', 'i').exec(s);
  if (d) { const place = PLACE(d[1]); return place && ok(place) ? { kind: 'start', place } : null; }
  return null;
}

/** What Luna does with the command, and what she says. */
export type WalkPlan =
  | { kind: 'resume'; walk: WalkRef; says: string }
  | { kind: 'start'; place: string; says: string }
  | { kind: 'choose'; place: string; walks: WalkRef[]; says: string }
  | { kind: 'offer'; place: string; says: string }
  | { kind: 'notes'; says: string };

export function planWalk(intent: WalkIntent, walks: readonly WalkRef[], now: number = Date.now()): WalkPlan {
  if (intent.kind === 'notes') return { kind: 'notes', says: 'Here are your notes.' };
  if (intent.kind === 'start') return { kind: 'start', place: intent.place, says: intent.place ? 'Starting a walk at ' + placeSpoken(intent.place) + '.' : 'Starting a walk.' };
  if (!intent.place) {
    const last = walks[0];
    return last
      ? { kind: 'resume', walk: last, says: 'Back in your last walk' + (last.place ? ', ' + placeSpoken(last.place) : '') + '.' }
      : { kind: 'offer', place: '', says: 'You have no walk to continue yet. Shall I start one?' };
  }
  const found = matchWalks(walks, intent.place);
  if (found.length === 1) return { kind: 'resume', walk: found[0], says: 'Back in your walk' + (found[0].place ? ' at ' + placeSpoken(found[0].place) : '') + '.' };
  if (found.length > 1) {
    const shown = found.slice(0, 4);
    const list = shown.map((w, i) => (['first', 'second', 'third', 'fourth'][i]) + ', ' + whenSaid(w.at, now)).join('; ');
    return { kind: 'choose', place: intent.place, walks: shown, says: 'I found ' + found.length + ' walks at ' + intent.place + ': ' + list + '. Which one?' };
  }
  return { kind: 'offer', place: intent.place, says: 'I cannot find a walk at ' + intent.place + '. Shall I start one?' };
}

/** "the first", "latest", "yesterday's" is not read — only the order. Index into the list the question gave, or a cancel. */
export function readWalkChoice(text: string, count: number): number | 'cancel' | undefined {
  const s = clean(text).toLowerCase();
  if (!s || s.split(/\s+/).length > 6) return undefined;
  if (/^(?:no|nope|cancel|never ?mind|not now|none|neither|forget it)\b/.test(s)) return 'cancel';
  const pick = (n: number) => (n >= 0 && n < count ? n : undefined);
  if (/\b(?:oldest|earliest)\b/.test(s)) return pick(count - 1);
  if (/\b(?:older|previous|earlier)\b/.test(s)) return pick(1);
  if (/\b(?:latest|newest|most recent|recent|last one|last)\b/.test(s)) return pick(0);
  if (/\b(?:first|1st|one|1)\b/.test(s)) return pick(0);
  if (/\b(?:second|2nd|two|2)\b/.test(s)) return pick(1);
  if (/\b(?:third|3rd|three|3)\b/.test(s)) return pick(2);
  if (/\b(?:fourth|4th|four|4)\b/.test(s)) return pick(3);
  return undefined;
}

export const saysYes = (text: string): boolean => /^(?:yes(?: please)?|yeah|yep|yup|ok(?:ay)?|sure|do it|go ahead|start (?:one|it|a walk)|please do|please)$/i.test(clean(text).replace(/^luna[,\s]+/i, ''));
export const saysNo = (text: string): boolean => /^(?:no|nope|not now|cancel|never ?mind|leave it|don'?t)$/i.test(clean(text).replace(/^luna[,\s]+/i, ''));

/** The place, from an answer to "where are you?" — a short phrase, not a command or a question. */
export function placeAnswer(text: string): string | undefined {
  let s = clean(text);
  if (!s || /\?/.test(text) || /^luna\b/i.test(s)) return undefined;
  for (let i = 0; i < 3; i++) s = s.replace(/^(?:i'?m|i am|we'?re|we are|it'?s|it is|this is|starting|start|beginning|at|in|on|the)\s+/i, '');
  s = clean(s);
  if (!s || s.split(/\s+/).length > 6) return undefined;
  if (/^(?:yes|no|nope|yeah|ok|okay|skip|not now|nothing|none|stop|continue|wait|listen)$/i.test(s)) return undefined;
  return s;
}

/** What a conversation opened as a walk is told: resume the saved walk, or begin one (at a place, if said). */
export interface WalkStart { opening?: {words:string;voice:boolean;tapped?:boolean}; resume?: boolean; place?: string; /** What she says instead, when the walk was found by its day (colleague/recall). */ recap?: string }

/** The line she says as the walk opens in voice. */
export function walkWelcome(w: WalkStart): string {
  if (w.recap) return w.recap;
  if (w.resume) return 'Back in your walk' + (w.place ? ' at ' + placeSpoken(w.place) : '') + '. Go ahead.';
  if (w.place) return 'Walk started at ' + placeSpoken(w.place) + '. Go ahead.';
  return 'Walk started. Where are you? Say the line or place, or type it.';
}

/** What the screen does with a walk command it was handed. */
export interface WalkReply { says: string; /** The screen moves to another note, so this one says nothing. */ leaves: boolean }
