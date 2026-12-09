/* A PHOTO BECOMES A DOCUMENT SET (9 December 2026).
 *
 * He photographs a board. Luna reads it, he confirms the reading, and documents are built from that
 * reading, from his later words, and from the documents already in the set. A figure is copied from
 * one of those, or it is not written. The model may phrase nothing that is not already there:
 * the layout is this module's. */

export type SectionKind = 'prose' | 'list' | 'table';

export interface TemplateSection {
  id: string;
  heading: string;
  kind: SectionKind;
  /** Words that pull a board line into this section. Short words match as whole words. */
  hints: readonly string[];
  /** A line matching this (from the start) belongs here even when another hint is longer. */
  lead?: string;
  /** Table columns, in order. Required when kind is table. */
  columns?: readonly string[];
}

export interface DocTemplate {
  id: string;
  title: string;
  /** Other names he might say, longest match wins. */
  also: readonly string[];
  summary: string;
  sections: readonly TemplateSection[];
  /** Earlier documents in the set this one reads, by template id. */
  reads: readonly string[];
}

export type SourceKind = 'photo' | 'words' | 'document';

export interface LineSource {
  kind: SourceKind;
  /** the photo, your words, or the earlier document's title */
  label: string;
  documentId?: string;
}

export interface BoardLine {
  text: string;
  unclear: boolean;
  source: 'photo' | 'words';
}

export interface BoardReading {
  title: string;
  lines: BoardLine[];
  /** The transcription as it came back, before anyone edited it. */
  raw: string;
  at: number;
}

export interface DocSectionOut {
  id: string;
  heading: string;
  kind: SectionKind;
  text: string;
  items: string[];
  columns: string[];
  rows: string[][];
  sources: LineSource[];
}

export interface PhotoDocument {
  id: string;
  templateId: string;
  title: string;
  status: 'preview' | 'saved';
  sections: DocSectionOut[];
  artifactId?: string;
  reportId?: string;
  at: number;
}

export interface BoardAddition {
  text: string;
  about?: string;
  at: number;
}

export type PhotoPending =
  | { kind: 'reading' }
  | { kind: 'outline'; name: string; sections: { id: string; heading: string; kind: SectionKind }[] }
  | { kind: 'document'; documentId: string };

export interface PhotoDocSet {
  photoIds: string[];
  draft?: BoardReading;
  confirmed?: BoardReading;
  additions: BoardAddition[];
  documents: PhotoDocument[];
  pending?: PhotoPending;
  updatedAt: number;
}

export const emptySet = (at = 0): PhotoDocSet => ({ photoIds: [], additions: [], documents: [], updatedAt: at });

export const PHOTO_SOURCE: LineSource = { kind: 'photo', label: 'the photo' };
export const WORDS_SOURCE: LineSource = { kind: 'words', label: 'your words' };
export const documentSource = (title: string, documentId: string): LineSource => ({ kind: 'document', label: title, documentId });

export const NOT_ON_BOARD = 'Not on the board.';
export const READING_HEADING = "Here's what I read from the board";
