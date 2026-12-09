/* The board, as text he can correct. [unclear] is kept. Nothing is guessed into the gap. */

import { READING_HEADING, type BoardLine, type BoardReading } from './shape';

const PAGE_EMPTY = /^\[page \d+: no readable text\]$/i;

export function structureReading(raw: string, at = Date.now()): BoardReading {
  const lines: BoardLine[] = [];
  for (const part of raw.split(/\n+/)) {
    const text = part.replace(/^\s*[-•*]\s*/, '').replace(/\s+/g, ' ').trim();
    if (!text || PAGE_EMPTY.test(text)) continue;
    if (/^photo \d+$/i.test(text)) continue;
    lines.push({ text, unclear: /\[unclear\]/i.test(text), source: 'photo' });
  }
  const title = lines[0] && lines[0].text.length <= 80 ? lines[0].text : 'The board';
  return { title, lines, raw: raw.trim(), at };
}

export function readingBody(reading: BoardReading): string {
  return reading.lines.map(l => `- ${l.text}${l.source === 'words' ? ' (your words)' : ''}`).join('\n');
}

export function readingText(reading: BoardReading): string {
  return `${READING_HEADING}\n\n${readingBody(reading)}\n\nNothing was added. A word I could not read is marked [unclear]. Correct a line in the box, then use this reading.`;
}

/** The box he edited, read back onto the draft. A line he changed is his words. [unclear] stays if he left it. */
export function applyEditedReading(reading: BoardReading, edited: string, at = Date.now()): BoardReading {
  const stripped = edited
    .replace(/^use this reading\s*/i, '')
    .replace(new RegExp(`^${READING_HEADING.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '')
    .replace(/\n*Nothing was added[\s\S]*$/i, '')
    .trim();
  const next: BoardLine[] = [];
  for (const part of stripped.split(/\n+/)) {
    const text = part.replace(/^\s*[-•*]\s*/, '').replace(/\s*\(your words\)\s*$/i, '').replace(/\s+/g, ' ').trim();
    if (!text || /^nothing was added/i.test(text) || /^a word i could not read/i.test(text) || /^correct a line/i.test(text)) continue;
    const before = reading.lines.find(l => l.text === text);
    next.push({ text, unclear: /\[unclear\]/i.test(text), source: before?.source ?? 'words' });
  }
  return { ...reading, lines: next.length ? next : reading.lines, at };
}

export function joinTranscriptions(parts: readonly string[]): string {
  const kept = parts.map(p => p.trim()).filter(Boolean);
  if (kept.length < 2) return kept[0] ?? '';
  return kept.map((p, i) => `Photo ${i + 1}\n${p}`).join('\n\n');
}

export function rememberPhotos(ids: readonly string[], more: readonly string[]): string[] {
  return [...new Set([...ids, ...more].filter(Boolean))];
}
