import { walkReadings, unresolvedWalkCorrection, correctionReview } from './walkReadings';
/* A LIVE WALK (9 December 2026). Rowland talks while he walks the line. Luna keeps every word and
 * every photograph. She stops replying when he tells her to, and she stays quiet through a long
 * stretch until he addresses her again.
 *
 * The phrases are read in code. No model is asked to decide them. A later write-up may be narrated.
 * A time, a place and a caption are only the ones recorded with the turn. A figure is never made here.
 *
 * An ordinary chat does not call this. A note — the walk — does. */

import { addressesLuna, wantsDocument } from './note';
import { placeSaid, type WalkPlace, type WalkStop } from '../lib/walk';

export const STOPPING = 'Stopping';
export const CONTINUING = 'Continuing';

/** The long edge of a walk photograph, in pixels. Larger shots are scaled down before they are stored. */
export const WALK_PHOTO_MAX_EDGE = 1600;
/** JPEG quality for a photograph that had to be scaled. */
export const WALK_PHOTO_QUALITY = 0.72;
/** A file already this large is scaled even when the edge is inside the limit. */
export const WALK_PHOTO_MAX_BYTES = 1_200_000;
/** Words in one turn, with no address to Luna, that are a monologue she must not answer. */
export const LONG_WALK_WORDS = 40;

export type WalkVoiceMode = 'replying' | 'paused' | 'listening';

export type WalkCueKind = 'stop' | 'continue' | 'listen' | 'recap' | 'write' | 'caption' | 'none';

export interface WalkCue {
  kind: WalkCueKind;
  /** The words after “that photo is”, when the line captions the latest photograph. */
  caption?: string;
}

export interface WalkDecision {
  mode: WalkVoiceMode;
  /** Keep the line in the note and do not ask the model. */
  hold: boolean;
  /** The one word she says. Absent when she stays silent. */
  say?: typeof STOPPING | typeof CONTINUING;
  cue: WalkCueKind;
  caption?: string;
  /** Answer from the lines already kept, in code. */
  recap: boolean;
}

export type WalkVoiceEvent = 'stop' | 'continue' | 'listen' | 'recap' | 'write' | 'address' | 'monologue' | 'aside' | 'caption';

const bare = (text: string): string => text.trim()
  .replace(/[’‘]/g, "'")
  .replace(/[.!?]+$/g, '')
  .replace(/\s+/g, ' ')
  .trim();

/** The command with the greeting, her name and “please” taken off both ends. */
function command(text: string): string {
  return bare(text)
    .replace(/^(?:hey|hi|okay|ok)[, ]+/i, '')
    .replace(/^(?:please[, ]+)/i, '')
    .replace(/^(?:hey[, ]+)?luna[, ]+/i, '')
    .replace(/[, ]+luna$/i, '')
    .replace(/^(?:please[, ]+)/i, '')
    .replace(/[, ]+please$/i, '')
    .trim();
}

function namesLuna(text: string): boolean {
  return /\bluna\b/i.test(bare(text));
}

/** “Luna stop”, “Luna, stop”, “stop Luna”, and the same with please or hey. Not “stop the line”. */
export function isWalkStop(text: string): boolean {
  if (!namesLuna(text)) return false;
  return /^(?:stop|stop talking|stop speaking|stop replying)$/i.test(command(text));
}

/** “Luna continue”, “continue Luna”, “Luna, carry on”. The rest of the line is not a continue. */
export function isWalkContinue(text: string): boolean {
  if (!namesLuna(text)) return false;
  return /^(?:continue|carry on|go on)$/i.test(command(text));
}

/** “don’t reply, just listen”, “wait”, “I’ll talk, you listen”. “Wait for the filler” is not this. */
export function isWalkListen(text: string): boolean {
  const n = command(text);
  if (/^(?:wait|just wait)$/i.test(n)) return true;
  if (/^(?:just listen|only listen|you just listen|you listen)$/i.test(n)) return true;
  if (/^(?:don'?t|do not) reply$/i.test(n)) return true;
  if (/^(?:(?:don'?t|do not) (?:reply|answer|talk)|no replies?)(?:,)? just listen$/i.test(n)) return true;
  if (/^i(?:'ll| will) talk,? you (?:just )?listen$/i.test(n)) return true;
  if (/^you listen,? i(?:'ll| will) talk$/i.test(n)) return true;
  return false;
}

/** “Luna, that photo is the filler jam.” The words after “is” or “shows” are the caption. */
export function photoCaption(text: string): string | undefined {
  const n = bare(text)
    .replace(/^(?:hey|hi|okay|ok)[, ]+/i, '')
    .replace(/^(?:please[, ]+)?(?:hey[, ]+)?luna[, ]+/i, '')
    .replace(/^(?:please[, ]+)/i, '')
    .trim();
  const matched = /^(?:(?:that|this|the) (?:last |latest )?(?:photo|picture|image)(?: here)? (?:is(?: of)?|shows|was of)|(?:in|on) (?:that|this|the) (?:last |latest )?(?:photo|picture|image)[, ]+you can see)\s+(.+)$/i.exec(n);
  const caption = matched?.[1]?.replace(/[.!?]+$/g, '').trim();
  if (!caption || caption.length > 240) return undefined;
  return caption;
}

function isRecap(text: string): boolean {
  if (!namesLuna(text)) return false;
  return /^(?:what did you get|what have you got|what did you hear|what did you catch|what have you got down)$/i.test(command(text));
}

function isWrite(text: string): boolean {
  return /^(?:write (?:that|this|it) up|write up (?:the|this|that) walk)$/i.test(command(text));
}

/** The phrase, if it is one of the walk controls. Anything else is none — including “bus stop” and “don’t stop the line”. */
export function readWalkCue(text: string): WalkCue {
  const s = bare(text);
  if (!s) return { kind: 'none' };
  if (isWalkStop(s)) return { kind: 'stop' };
  if (isWalkContinue(s)) return { kind: 'continue' };
  if (isWalkListen(s)) return { kind: 'listen' };
  const caption = photoCaption(s);
  if (caption) return { kind: 'caption', caption };
  if (isRecap(s)) return { kind: 'recap' };
  if (isWrite(s) || wantsDocument(s)) return { kind: 'write' };
  return { kind: 'none' };
}

/** A turn long enough, and not addressed to her, that she waits it out. */
export function isLongMonologue(text: string): boolean {
  const s = bare(text);
  if (!s || addressesLuna(s)) return false;
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length >= LONG_WALK_WORDS) return true;
  const sentences = s.split(/[.!?]+/).map(part => part.trim()).filter(Boolean);
  return sentences.length >= 3 && words.length >= 24;
}

/** The next mode. A pause ignores an address. A listen mode answers a clear address. A monologue does not leave a pause. */
export function walkVoiceStep(mode: WalkVoiceMode, event: WalkVoiceEvent): WalkVoiceMode {
  switch (event) {
    case 'stop': return 'paused';
    case 'continue':
    case 'recap':
    case 'write': return 'replying';
    case 'listen': return 'listening';
    case 'monologue': return mode === 'paused' ? 'paused' : 'listening';
    case 'address': return mode === 'paused' ? 'paused' : 'replying';
    case 'aside':
    case 'caption': return mode;
  }
}

/** What this line does to the walk. Ordinary lines in replying mode are left to the note, which already keeps them. */
export function decideWalk(mode: WalkVoiceMode, text: string): WalkDecision {
  const cue = readWalkCue(text);
  const event: WalkVoiceEvent = cue.kind === 'stop' ? 'stop'
    : cue.kind === 'continue' ? 'continue'
      : cue.kind === 'listen' ? 'listen'
        : cue.kind === 'recap' ? 'recap'
          : cue.kind === 'write' ? 'write'
            : cue.kind === 'caption' ? 'caption'
              : isLongMonologue(text) ? 'monologue'
                : addressesLuna(text) ? 'address'
                  : 'aside';
  const next = walkVoiceStep(mode, event);
  const hold = cue.kind === 'stop' || cue.kind === 'continue' || cue.kind === 'listen' || cue.kind === 'caption' || cue.kind === 'recap'
    || event === 'monologue'
    || (mode === 'paused' && cue.kind !== 'write')
    || (mode === 'listening' && event === 'aside');
  return {
    mode: next,
    hold,
    ...(cue.kind === 'stop' ? { say: STOPPING } : {}),
    ...(cue.kind === 'continue' ? { say: CONTINUING } : {}),
    cue: cue.kind,
    ...(cue.caption ? { caption: cue.caption } : {}),
    recap: cue.kind === 'recap',
  };
}

/** The words under the walk controls. Replying keeps the note’s own listening line. */
export function walkStatus(mode: WalkVoiceMode): string {
  if (mode === 'paused') return 'Paused, listening';
  if (mode === 'listening') return 'Listening, not replying';
  return '';
}

/** The clock on a kept line, in the reader’s own hours. */
export function walkClock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface WalkPhotoRecord {
  id: string;
  at: number;
  kind: 'photo';
  text?: string;
  media: { blobKey: string; mime: string; capturedAt: number };
  where?: WalkStop;
  visitId?: string;
}

/** The photograph as a note turn. The place is the one already kept. Nothing is guessed. */
export function walkPhotoRecord(o: {
  id: string;
  at: number;
  blobKey: string;
  mime?: string;
  where?: WalkStop;
  caption?: string;
  visitId?: string;
}): WalkPhotoRecord {
  const caption = o.caption?.trim();
  return {
    id: o.id,
    at: o.at,
    kind: 'photo',
    media: { blobKey: o.blobKey, mime: o.mime || 'image/jpeg', capturedAt: o.at },
    ...(o.where ? { where: o.where } : {}),
    ...(caption ? { text: caption } : {}),
    ...(o.visitId ? { visitId: o.visitId } : {}),
  };
}

/** Put the spoken caption on the latest photograph. No photograph: the turns stay as they are. */
export function attachPhotoCaption<T extends { id: string; kind?: string; struck?: boolean; text?: string }>(
  turns: readonly T[],
  caption: string,
): { turns: T[]; photoId?: string } {
  const cap = caption.trim();
  if (!cap) return { turns: [...turns] };
  let photoId: string | undefined;
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i];
    if (t?.kind === 'photo' && !t.struck) { photoId = t.id; break; }
  }
  if (!photoId) return { turns: [...turns] };
  return { photoId, turns: turns.map(t => (t.id === photoId ? { ...t, text: cap } : t)) };
}

/** One photograph in the write-up: the time, the place, and the caption that was said. */
export function walkPhotoLine(t: { at: number; text?: string; where?: WalkPlace }, label?: string): string {
  const where = placeSaid(t.where);
  const caption = t.text?.trim();
  const name = label ? `Photo ${label}` : 'Photo';
  return `${walkClock(t.at)} — ${name}${where ? ` at ${where}` : ''}${caption ? `. Caption: ${caption}` : '. No caption was said'}`;
}

export interface WalkNoteLine {
  id?: string;
  at: number;
  kind?: string;
  text?: string;
  heard?: string;
  transcript?: string;
  struck?: boolean;
  where?: WalkPlace;
}

/** What the walk holds, from the turns themselves. A control phrase is left out. No figure is added. */
export function walkReceipt(turns: readonly WalkNoteLine[]): string {
  const lines: string[] = ['Here is what the walk holds.'];
  let photos = 0;
  for (const t of walkReadings(turns)) {
    if (t.struck || t.kind === 'reply') continue;
    if (t.kind === 'photo') {
      photos += 1;
      lines.push(walkPhotoLine(t, `P${photos}`));
      continue;
    }
    const words = (t.text || t.heard || t.transcript || '').trim();
    if (!words || readWalkCue(words).kind !== 'none') continue;
    lines.push(`${walkClock(t.at)} — ${unresolvedWalkCorrection(words)?correctionReview(words):words}`);
  }
  if (lines.length === 1) lines.push('Nothing has been taken down yet.');
  lines.push('The sound was not kept.');
  return lines.join('\n');
}

/** The size a photograph is stored at. A shot already inside the edge stays that size. */
export function photoFit(width: number, height: number, maxEdge = WALK_PHOTO_MAX_EDGE): { width: number; height: number } {
  const w = Math.max(0, Math.round(width));
  const h = Math.max(0, Math.round(height));
  const edge = Math.max(w, h);
  if (edge <= maxEdge || edge === 0) return { width: w, height: h };
  const scale = maxEdge / edge;
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** Whether the file should be scaled before it is kept. */
export function shouldShrinkPhoto(width: number, height: number, bytes: number, maxEdge = WALK_PHOTO_MAX_EDGE, maxBytes = WALK_PHOTO_MAX_BYTES): boolean {
  return Math.max(width, height) > maxEdge || bytes > maxBytes;
}

/** Scale a walk photograph down and store it as JPEG. A failure, or a file that is not a picture, keeps the original. */
export async function fitWalkPhoto(blob: Blob): Promise<Blob> {
  if (typeof document === 'undefined' || !blob.type.startsWith('image/')) return blob;
  let url: string | undefined;
  try {
    url = URL.createObjectURL(blob);
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('photo'));
      img.src = url as string;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!shouldShrinkPhoto(w, h, blob.size)) return blob;
    const fit = photoFit(w, h);
    const cv = document.createElement('canvas');
    cv.width = fit.width;
    cv.height = fit.height;
    const ctx = cv.getContext('2d');
    if (!ctx) return blob;
    ctx.drawImage(img, 0, 0, fit.width, fit.height);
    const next = await new Promise<Blob | null>(res => cv.toBlob(b => res(b), 'image/jpeg', WALK_PHOTO_QUALITY));
    if (!next) return blob;
    if (Math.max(w, h) > WALK_PHOTO_MAX_EDGE) return next;
    return next.size < blob.size ? next : blob;
  } catch {
    return blob;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
