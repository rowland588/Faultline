/* LINE TALK — one person talking on the line, kept as a conversation
 * (docs/LINE-TALK.md; docs/DIRECTION.md: the AI is this one tool).
 *
 * Rowland, 20 October: "Consultant in a line speaking into his phone, the AI
 * listening to everything, allows pause, continue speaking, it remembers
 * everything like Claude chat." So a talk is a study of tool `talk` (no new
 * record: lib/study), on a line or a job, and its conversation is a list of
 * TURNS in its facts — each words said (the phone wrote them into the box as
 * they were said, lib/hearing), words typed, or a photo taken — merged by id
 * between devices as every study's lists are.
 *
 * NOTHING SAID IS LOST. What is sent is kept as sent; a correction after it is
 * kept beside it; struck, never erased. A talk from before 21 October was
 * recorded as well (Rowland, 21 October: "I see my words come up on the
 * interface. I simply press send" replaced the recorder): its recordings are
 * kept for good and played where they were said, and a piece the phone could
 * not write down then says why, the words typed over it.
 *
 * Pure: read the same on every screen and in every test. */
import { niceDay } from '../../lib/weeks';
import type { StudyFacts } from '../../lib/study';
import { docAsText, type TalkAskTurn, type TalkDoc } from './talkAssist';
import type { TalkCapture } from './talkSets';

/** A file a turn keeps — on this device (db putBlob), and in the cloud while
 *  the talk names it (supabase/LINE_TALK.sql). */
export interface TalkMedia {
  blobKey: string;
  mime: string;
  capturedAt: number;
  /** A recording's length, in seconds. */
  durationS?: number;
}

/** A turn: a piece said, words typed, a photo — or Line Talk's answer
 *  (slice 2: ask it — lib/talkAssist), its words and any document it wrote. */
export type TalkKind = 'said' | 'typed' | 'photo' | 'reply';

export interface TalkTurn {
  pins?: import('../../types').MediaPin[];
  id: string;
  at: number;
  who?: string;
  kind: TalkKind;
  /** said: the recording (a talk before 21 October); photo: the picture. */
  media?: TalkMedia;
  /** said: the words as the phone wrote them down — as sent from the box. */
  heard?: string;
  /** said: what it heard word for word. */
  transcript?: string;
  /** typed: the words; said: the person's correction of what was heard;
   *  photo: what it shows, if said; reply: the answer's words. */
  text?: string;
  /** said: not written down (with why) — the words are typed over it.
   *  `waiting` is a piece recorded before the phone wrote the words down
   *  (20 October), and reads the same. Absent once heard. */
  hearing?: 'waiting' | 'failed';
  /** reply: being answered, or could not be (with why). Absent once answered. */
  answering?: 'waiting' | 'failed';
  why?: string;
  struck?: boolean;
  /** reply: the document it wrote, as it now reads — the person edits it. */
  doc?: TalkDoc;
  /** Content change time. Downloading an older PDF never changes this version's standing. */
  docUpdatedAt?: number;
  /** reply: the document as Line Talk first wrote it, kept once it is edited. */
  docFirst?: TalkDoc;
  /** reply: the diagram it kept from a flow-diagram talk, as it now reads — the person edits it (docs/LINE-TALK-TOOLSETS.md). */
  capture?: TalkCapture;
  /** reply: the diagram as Line Talk first kept it, once the person has edited it. */
  captureFirst?: TalkCapture;
  /** reply: figures in it found in nothing it was given — said beside it, to check. */
  unsure?: string[];
  /** reply: the model that answered. */
  model?: string;
  /** reply: the PDFs made of its document and kept in the app (5 November — Rowland: "I don't end up saving it on the app, and that's what I want"). */
  pdfs?: TalkPdf[];
}

/** A PDF of a Line Talk document, kept: the file is in the media store under `key`. */
export interface TalkPdf { id: string; key: string; name: string; at: number }

/** One current document of each type per conversation; all other replies/PDFs remain history. */
export function currentTalkDocuments(turns: readonly TalkTurn[]): (TalkTurn & {doc:TalkDoc})[] {
  const byKind=new Map<TalkDoc['kind'],TalkTurn & {doc:TalkDoc}>();
  const changed=(t:TalkTurn)=>t.docUpdatedAt ?? t.at;
  for(const t of turns){
    if(t.struck || !t.doc)continue;
    const old=byKind.get(t.doc.kind);
    if(!old || changed(t)>changed(old) || (changed(t)===changed(old) && (t.at>old.at || (t.at===old.at && t.id.localeCompare(old.id)>0))))byKind.set(t.doc.kind,{...t,doc:t.doc});
  }
  return [...byKind.values()].sort((a,b)=>changed(b)-changed(a) || b.at-a.at || b.id.localeCompare(a.id));
}

/** The talk's turns, in the order they happened. */
export const turnsOf = (facts: Pick<StudyFacts, 'turns'>): TalkTurn[] =>
  [...(facts.turns ?? [])].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

/** A turn's words as they stand: the correction, else what was heard, else
 *  what was typed. */
export const wordsOf = (t: TalkTurn): string => (t.text ?? t.heard ?? '').trim();

/** The person's own turns — said, typed, photographed — not Line Talk's answers. */
export const isTheirs = (t: TalkTurn): boolean => t.kind !== 'reply';

/** A piece said with no words — the phone could not write it down, and nobody has typed them yet. */
export const notWritten = (t: TalkTurn): boolean => t.kind === 'said' && !t.struck && !wordsOf(t);

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const minutes = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);

/** WHAT A TALK HOLDS, COUNTED — the one count its sentence (talkSaid) and its card on the line's page (line/glance) both read, so the
 *  two can never differ (13 November, docs/LINE-PAGE.md). */
export interface TalkCounts { said: number; secs: number; photos: number; typed: number; answers: number; docs: number; unwritten: number; live: number }
export function talkCounts(turns: readonly TalkTurn[]): TalkCounts {
  const answers = turns.filter(t => t.kind === 'reply' && !t.answering && !t.struck);
  const live = turns.filter(t => !t.struck && isTheirs(t));
  const said = live.filter(t => t.kind === 'said');
  return { said: said.length, secs: said.reduce((n, t) => n + (t.media?.durationS ?? 0), 0), photos: live.filter(t => t.kind === 'photo').length,
    typed: live.filter(t => t.kind === 'typed').length, answers: answers.length, docs: answers.filter(t => t.doc).length, unwritten: said.filter(notWritten).length, live: live.length };
}
/** How long was said, as the sentence says it — "14 min". */
export const talkMinutes = (secs: number): string => minutes(secs);

/** A talk in a line — "6 pieces said, 14 min · 2 photos · 1 typed — 1 not written down". */
export function talkSaid(turns: readonly TalkTurn[]): string {
  const c = talkCounts(turns);
  if (!c.live) return 'Nothing said yet.';
  const parts = [
    c.said ? `${many(c.said, 'piece')} said${c.secs > 0 ? `, ${minutes(c.secs)}` : ''}` : '',
    c.photos ? many(c.photos, 'photo') : '',
    c.typed ? `${c.typed} typed` : '',
    c.answers ? many(c.answers, 'answer') : '',
    c.docs ? many(c.docs, 'document') : '',
  ].filter(Boolean);
  return `${parts.join(' · ')}${c.unwritten ? ` — ${c.unwritten} not written down` : ''}.`;
}

/** THE LATEST ANSWER a talk holds — its words as they stand on the talk's page (a document's title when it wrote one), with its time. */
export function talkLatest(turns: readonly TalkTurn[]): { at: number; text: string } | undefined {
  const a = turns.filter(t => t.kind === 'reply' && !t.answering && !t.struck && (t.text?.trim() || t.doc?.title?.trim())).sort((x, y) => y.at - x.at)[0];
  if (!a) return undefined;
  return { at: a.at, text: (a.text?.trim() || a.doc?.title?.trim()) as string };
}

/** A new talk's name — "Line 7 — 20 Oct". */
export const talkName = (lineName: string | undefined, day: string): string => `${lineName?.trim() || 'Line Talk'} — ${niceDay(day)}`;

/** The files a talk names: every recording and photo, a struck turn's too
 *  (struck is never erased, and the recordings are kept for good) — what
 *  goes up to the cloud with it (cloud/mappers studies mediaKeys). */
export function talkMediaKeys(facts: Pick<StudyFacts, 'turns'>): { key: string; mime: string }[] {
  return (facts.turns ?? []).flatMap(t => [...(t.media?.blobKey ? [{ key: t.media.blobKey, mime: t.media.mime }] : []), ...(t.pdfs ?? []).map(p => ({ key: p.key, mime: 'application/pdf' }))]);
}

/* ------------------------------------------------ slice 2: asking Line Talk */

/** Each photo's label — P1, P2 … in the order the talk's photos were taken,
 *  a struck one's too, so a label never moves once a document has used it. */
export function photoLabels(turns: readonly TalkTurn[]): Map<string, string> {
  return new Map(turns.filter(t => t.kind === 'photo').map((t, i) => [t.id, `P${i + 1}`]));
}

/** The person's turns since Line Talk last answered — what the next answer is to. */
export function unanswered(turns: readonly TalkTurn[]): TalkTurn[] {
  let from = 0;
  turns.forEach((t, i) => { if (t.kind === 'reply' && !t.answering) from = i + 1; });
  return turns.slice(from).filter(t => isTheirs(t) && !t.struck);
}

/** The reply being answered or not answered yet, if there is one — asked again in its place. */
export const pendingReply = (turns: readonly TalkTurn[]): TalkTurn | undefined =>
  [...turns].reverse().find(t => t.kind === 'reply' && !!t.answering && !t.struck);

const clockOf = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** The conversation as it goes to the gateway (lib/talkAssist TalkAsk): every
 *  turn not struck, in order — its words as they stand, a photo by its label,
 *  Line Talk's own answers with any document as words — each marked with its
 *  time, and with its day where the talk goes on to another. An answer not
 *  given yet is left out. */
export function askTurnsOf(turns: readonly TalkTurn[]): TalkAskTurn[] {
  const labels = photoLabels(turns);
  let day = '';
  return turns.filter(t => !t.struck && !(t.kind === 'reply' && t.answering)).flatMap((t): TalkAskTurn[] => {
    const d = dayOf(t.at);
    const at = d === day ? clockOf(t.at) : `${d} ${clockOf(t.at)}`;
    day = d;
    if (t.kind === 'photo') return [{ kind: 'photo', at, text: wordsOf(t), photo: labels.get(t.id) ?? 'P0' }];
    if (t.kind === 'reply') return [{ kind: 'reply', at, text: [wordsOf(t), t.doc ? docAsText(t.doc) : ''].filter(Boolean).join('\n\n') }];
    const w = wordsOf(t);
    return [{ kind: t.kind, at, text: w || (t.kind === 'said' ? '(a piece not written down)' : '') }];
  }).filter(t => t.kind === 'photo' || t.text);
}

/** The photos whose pictures go with the next question: the newest, as many
 *  as the gateway takes — older ones go by their label alone. */
export function photosToSend(turns: readonly TalkTurn[], max: number): TalkTurn[] {
  return turns.filter(t => t.kind === 'photo' && !t.struck && t.media).slice(-max);
}
