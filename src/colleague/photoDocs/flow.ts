/* What a phrase does to the set. Saving and keeping the reading still wait for a yes. */

import { applyEditedReading, readingText, rememberPhotos, structureReading } from './reading';
import { bestTemplateId, customOutline, customTemplate, fillDocument } from './chain';
import { PHOTO_DOC_TEMPLATES, templateById, templateByWords } from './templates';
import type { PhotoIntent } from './intent';
import type { PhotoDocSet, PhotoDocument } from './shape';

export interface FlowResult {
  set: PhotoDocSet;
  words: string;
  suggestions: string[];
  photoReading?: boolean;
  /** A preview is waiting. Nothing is saved until yes. */
  document?: PhotoDocument;
  byCode: boolean;
}

const YES_READING = 'Use this reading';
const SAVE = 'Save this document';
const BUILD = 'Build this outline';
const NOT_NOW = 'Not now';

export function listWords(): string {
  const lines = PHOTO_DOC_TEMPLATES.map(t => `• ${t.title} — ${t.summary}`);
  return `I can make these once you have confirmed what I read from the board:\n\n${lines.join('\n')}\n\nI can make another kind too. Name it and I will show the outline before I write it.`;
}

export function proposeReading(set: PhotoDocSet, raw: string, photoIds: readonly string[], at = Date.now()): FlowResult {
  const reading = structureReading(raw, at);
  const next: PhotoDocSet = { ...set, photoIds: rememberPhotos(set.photoIds, photoIds), draft: reading, pending: { kind: 'reading' }, updatedAt: at };
  if (!reading.lines.length) {
    return { set: { ...next, draft: undefined, pending: undefined }, words: 'I could not read any words on the photo. Take it again, flat and in good light, or tell me what the board says.', suggestions: [], byCode: true };
  }
  return { set: next, words: readingText(reading), suggestions: [YES_READING], photoReading: true, byCode: false };
}

function needReading(set: PhotoDocSet): FlowResult {
  return { set, words: 'Confirm what I read from the board first. Correct a line if it is wrong, then use this reading.', suggestions: set.draft ? [YES_READING] : [], photoReading: !!set.draft, byCode: true };
}

function preview(set: PhotoDocSet, doc: PhotoDocument, at: number): FlowResult {
  const next: PhotoDocSet = { ...set, documents: [...set.documents.filter(d => d.id !== doc.id), doc], pending: { kind: 'document', documentId: doc.id }, updatedAt: at };
  const body = doc.sections.map(s => {
    const list = s.items.length ? `\n${s.items.map(i => `- ${i}`).join('\n')}` : '';
    const table = s.rows.length ? `\n${s.columns.join(' | ')}\n${s.rows.map(r => r.join(' | ')).join('\n')}` : '';
    return `${s.heading}\n${s.text}${list}${table}`;
  }).join('\n\n');
  return {
    set: next,
    words: `Here is “${doc.title}”. Each section says where it came from. Say “save this document” and I will put it in Artifacts. Nothing is saved yet.\n\n${body}`,
    suggestions: [SAVE, NOT_NOW],
    document: doc,
    byCode: true,
  };
}

export function flowPhotoDoc(set: PhotoDocSet, intent: PhotoIntent, at = Date.now()): FlowResult {
  if (intent.kind === 'list') return { set, words: listWords(), suggestions: [], byCode: true };
  if (intent.kind === 'decline') {
    return { set: { ...set, pending: undefined, updatedAt: at }, words: 'Nothing was kept.', suggestions: [], byCode: true };
  }
  if (intent.kind === 'confirm-reading') {
    if (!set.draft) return { set, words: 'There is no reading to keep yet. Say “read this board” with the photo.', suggestions: [], byCode: true };
    const reading = intent.edited ? applyEditedReading(set.draft, intent.edited, at) : set.draft;
    if (!reading.lines.length) return { set, words: 'The reading is empty. Tell me what the board says, or take the photo again.', suggestions: [], byCode: true };
    const next: PhotoDocSet = { ...set, draft: undefined, confirmed: reading, pending: undefined, updatedAt: at };
    return { set: next, words: `I'll keep that reading as the source for this set. ${reading.lines.filter(l => l.unclear).length ? 'Some words are still [unclear]. ' : ''}Name the document, or say “make the document”.`, suggestions: ['Make the document', 'Meeting agenda', 'SIPOC'], byCode: true };
  }
  if (intent.kind === 'correct-reading') {
    if (!set.draft) return needReading(set);
    const reading = applyEditedReading(set.draft, intent.text, at);
    const next = { ...set, draft: reading, pending: { kind: 'reading' as const }, updatedAt: at };
    return { set: next, words: readingText(reading), suggestions: [YES_READING], photoReading: true, byCode: true };
  }
  if (intent.kind === 'read') return { set, words: '', suggestions: [], byCode: true };
  if (!set.confirmed && (intent.kind === 'make' || intent.kind === 'add' || intent.kind === 'outline-yes' || intent.kind === 'confirm-document')) return needReading(set);
  if (intent.kind === 'add') {
    const next = { ...set, additions: [...set.additions, { text: intent.text, about: intent.to, at }], updatedAt: at };
    const template = templateByWords(intent.to);
    if (!template) return { set: next, words: `I'll keep “${intent.text}” with your words. Name a document I have and I will put it there, or say “make the document”.`, suggestions: [], byCode: true };
    const doc = fillDocument(template, next, undefined, at);
    return preview(next, doc, at);
  }
  if (intent.kind === 'outline-yes') {
    if (set.pending?.kind !== 'outline') return { set, words: 'There is no outline waiting.', suggestions: [], byCode: true };
    const template = customTemplate(set.pending.name, set.pending.sections);
    const doc = fillDocument(template, set, undefined, at);
    return preview(set, doc, at);
  }
  if (intent.kind === 'confirm-document') {
    return { set, words: '', suggestions: [], document: set.documents.find(d => d.id === (set.pending?.kind === 'document' ? set.pending.documentId : '')), byCode: true };
  }
  if (intent.kind === 'make') {
    const reading = set.confirmed;
    if (!reading) return needReading(set);
    const id = intent.templateId ?? (intent.name ? undefined : bestTemplateId(reading));
    const known = id ? templateById(id) : undefined;
    if (!known && !intent.name) {
      return { set, words: `Which document shall I make?\n\n${listWords()}`, suggestions: ['Tier meeting structure', 'Meeting agenda', 'SIPOC'], byCode: true };
    }
    if (!known) {
      const name = intent.name || 'Document';
      const sections = customOutline(name);
      const shown = sections.map(s => `• ${s.heading}`).join('\n');
      return {
        set: { ...set, pending: { kind: 'outline', name, sections }, updatedAt: at },
        words: `I don't have a “${name}” template. This is the outline I would use. Say “build this outline” and I will fill it from the confirmed reading. I will not add a figure the board does not have.\n\n${shown}`,
        suggestions: [BUILD, NOT_NOW],
        byCode: true,
      };
    }
    return preview(set, fillDocument(known, set, intent.focus, at), at);
  }
  return { set, words: '', suggestions: [], byCode: true };
}
