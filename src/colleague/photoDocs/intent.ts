/* The phrases he says. Anything else is left for Luna as before. */

import { templateByWords } from './templates';
import type { PhotoPending } from './shape';

export type PhotoIntent =
  | { kind: 'list' }
  | { kind: 'read' }
  | { kind: 'make'; templateId?: string; name?: string; focus?: string }
  | { kind: 'add'; text: string; to: string }
  | { kind: 'confirm-reading'; edited?: string }
  | { kind: 'correct-reading'; text: string }
  | { kind: 'confirm-document' }
  | { kind: 'outline-yes' }
  | { kind: 'decline' };

export interface IntentContext {
  pending?: PhotoPending;
  hasReading?: boolean;
  hasPhotos?: boolean;
}

export function commandOf(text: string): string {
  return text.trim()
    .replace(/^(?:hey\s+)?luna[, ]+/i, '')
    .replace(/^(?:please[, ]+)/i, '')
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** True when a note should let the line through to this flow. */
export function photoDocInterruptsNote(text: string): boolean {
  const s = commandOf(text);
  if (/^use this reading\b/i.test(s) || /^save this document$/i.test(s) || /^build this outline$/i.test(s)) return true;
  const intent = photoDocIntent(text, { hasPhotos: false, hasReading: false });
  return !!intent && intent.kind !== 'correct-reading' && intent.kind !== 'decline';
}

export function photoDocIntent(text: string, ctx: IntentContext = {}): PhotoIntent | undefined {
  const raw = text.trim();
  const edited = /^use this reading\b([\s\S]*)$/i.exec(raw);
  if (edited) return { kind: 'confirm-reading', ...(edited[1].trim() ? { edited: edited[1].trim() } : {}) };
  const s = commandOf(text);
  if (!s) return undefined;
  if (/^what documents can you make$/i.test(s) || /^what can you make from (?:a |the )?(?:board|photo|this)$/i.test(s)) return { kind: 'list' };
  if (/^(?:read|transcribe) (?:this |the |that )?(?:board|whiteboard|flip ?chart|tier board|photo|photos|picture|pictures)$/i.test(s)) return { kind: 'read' };
  const add = /^add (.+?) to (?:the |this )?(.+)$/i.exec(s);
  if (add) {
    // A study or project can have a document name in its title. Only an explicit
    // document destination belongs here, even after an earlier board reading.
    const to = add[2].trim();
    const template = templateByWords(to);
    const named = template && [template.title, ...template.also].some(name => name.toLowerCase() === to.toLowerCase());
    if (named || (ctx.hasReading && /^(?:document|board|reading|notes)$/i.test(to))) {
      return { kind: 'add', text: add[1].trim(), to };
    }
    return undefined;
  }
  if (ctx.pending?.kind === 'outline' && /^build this outline$/i.test(s)) return { kind: 'outline-yes' };
  if (ctx.pending?.kind === 'document' && /^save this document$/i.test(s)) return { kind: 'confirm-document' };
  if (ctx.pending && /^(?:not now|leave it)$/i.test(s)) return { kind: 'decline' };
  if (/^make (?:me )?the document$/i.test(s) || /^make (?:me )?a document from (?:that|this|the board|the photo)$/i.test(s)) {
    if (ctx.hasReading || ctx.hasPhotos || /from (?:that|this|the board|the photo)/i.test(s)) return { kind: 'make' };
    return undefined;
  }
  const made = /^(?:make|draft|write|build|prepare)(?: me)?(?: (?:an|a|the))? (.+)$/i.exec(s);
  if (made && !/^report\b/i.test(made[1])) {
    const rest = made[1].trim();
    // An explicit data source wins even after a board was read in this chat.
    if (/\bfrom (?:this|that|the) (?:chart|graph|workbook|spreadsheet|table|dashboard|data|result)s?\b/i.test(rest)) return;
    const known = templateByWords(rest);
    /* “this workbench” is not the board. Only a board, a photo, a meeting, or “from that”. */
    const fromBoard = /\b(?:board|whiteboard|flip ?chart|tier board|photo|photos|picture|pictures)\b/i.test(rest)
      || /\bfor (?:this|that|the) meeting\b/i.test(rest)
      || /\bfrom (?:that|this)\b/i.test(rest);
    const named = !!known && (fromBoard || !!ctx.hasReading);
    if (named && known) {
      const focus = rest.replace(new RegExp(known.also.concat(known.title).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i'), '').replace(/^(?:for|from|of|on)\s+/i, '').trim();
      return { kind: 'make', templateId: known.id, ...(focus ? { focus } : {}) };
    }
    if (fromBoard && !known && !/^this outline$/i.test(rest)) return { kind: 'make', name: rest.replace(/\b(?:from|of|on) (?:the |that |this )?(?:board|photo|whiteboard|meeting)\b/i, '').trim() || rest };
  }
  if (ctx.pending?.kind === 'reading' && looksLikeCorrection(s)) return { kind: 'correct-reading', text: s };
  return undefined;
}

function looksLikeCorrection(s: string): boolean {
  if (/^(?:it says|change|correct|the board says)\b/i.test(s)) return true;
  if (/[?]/.test(s) || /^(?:what|who|why|how|when|where)\b/i.test(s)) return false;
  return s.length > 8;
}
