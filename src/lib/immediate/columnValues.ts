/* A column the heading did not name, read from the profile the workbook reader already built.
 * This only SUGGESTS. The report does not add the column up until the person confirms it. */

import type { Role } from './guessColumns';

export interface ValueColumn {
  name: string;
  type?: string;
  min?: number;
  max?: number;
  distinct?: number;
  top?: readonly (readonly [string, number])[];
  duration?: boolean;
  filled?: number;
  /** A percentage, by the cells' own format. Not minutes. */
  percent?: boolean;
  /** A number that only counts the rows. Not minutes. */
  seq?: boolean;
  /** A colour the reader lifted off the cells. Not a reason. */
  colour?: boolean;
}

export interface ValueHit { role: Role; why: string }

const CLOCK = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const NAME = /^[A-Z][a-z]{1,20}(?:[-'][A-Z][a-z]{1,20})?(?: [A-Z][a-z]{1,20})?$/;
const SKU = /^(?=.*\d)[A-Za-z0-9][A-Za-z0-9\-_/]{1,24}$/;

function samples(col: ValueColumn): string[] {
  return (col.top ?? []).map(([t]) => t.trim()).filter(Boolean);
}

function clockKind(texts: readonly string[]): 'duration' | 'clock' | null {
  if (texts.length < 2) return null;
  const hours: number[] = [];
  for (const t of texts) {
    const m = CLOCK.exec(t);
    if (!m) return null;
    hours.push(Number(m[1]));
  }
  if (hours.some(h => h > 23) || hours.every(h => h <= 2)) return 'duration';
  return 'clock';
}

function minuteKind(col: ValueColumn): 'downtime' | 'shiftLength' | null {
  if (col.percent || col.seq || col.colour) return null;
  const distinct = col.distinct;
  if (col.duration) {
    if (distinct != null && distinct <= 3 && col.min != null && col.min >= 300 && col.max != null && col.max <= 900) return 'shiftLength';
    return 'downtime';
  }
  if (col.type !== 'number' && col.type !== 'mixed') return null;
  if (col.min == null || col.max == null) return null;
  if (col.min < 0 || col.max <= 0 || col.max > 600) return null;
  if (distinct != null && distinct <= 3 && col.min >= 360 && col.max <= 780) return 'shiftLength';
  if (distinct == null || distinct < 3 || col.max < 5) return null;
  return 'downtime';
}

function nameLike(col: ValueColumn): boolean {
  if (col.colour) return false;
  if (col.type && col.type !== 'text' && col.type !== 'mixed') return false;
  const texts = samples(col);
  if (texts.length < 2) return false;
  const hits = texts.filter(t => NAME.test(t));
  if (hits.length < 2 || hits.length < Math.ceil(texts.length * 0.8)) return false;
  const distinct = col.distinct ?? hits.length;
  return distinct >= 2 && distinct <= 80;
}

function skuLike(col: ValueColumn): boolean {
  if (col.colour) return false;
  if (col.type && col.type !== 'text' && col.type !== 'mixed') return false;
  const texts = samples(col);
  if (texts.length < 2) return false;
  const hits = texts.filter(t => t.length >= 3 && SKU.test(t));
  return hits.length >= 2 && hits.length >= Math.ceil(texts.length * 0.8);
}

function reasonLike(col: ValueColumn): boolean {
  if (col.colour) return false;
  if (col.type && col.type !== 'text' && col.type !== 'mixed') return false;
  const top = col.top ?? [];
  const texts = samples(col);
  if (top.length < 2 || texts.length < 2) return false;
  if (texts.some(t => t.length > 48)) return false;
  const distinct = col.distinct ?? texts.length;
  const filled = col.filled ?? top.reduce((n, [, c]) => n + c, 0);
  if (distinct < 2 || distinct > 40 || filled < 4) return false;
  if (distinct / filled > 0.75) return false;
  return top.some(([, c]) => c >= 2);
}

/** One role this column's values resemble, or nothing. Never a figure. */
export function valueRole(col: ValueColumn): ValueHit | null {
  if (!col.name.trim() || col.type === 'empty' || col.filled === 0) return null;
  if (col.type === 'date') return { role: 'date', why: 'the values are dates' };
  const minutes = minuteKind(col);
  if (minutes === 'shiftLength') return { role: 'shiftLength', why: 'the same length comes up, like a shift' };
  if (minutes === 'downtime') {
    return { role: 'downtime', why: col.duration ? 'the workbook keeps this column as a time' : 'the values read as minutes' };
  }
  const texts = samples(col);
  const clock = clockKind(texts);
  if (clock === 'duration') return { role: 'downtime', why: 'the values read as a time' };
  if (clock === 'clock') return { role: 'start', why: 'the values read as times of day' };
  if (nameLike(col)) return { role: 'person', why: "the values read as people's names" };
  if (skuLike(col)) return { role: 'product', why: 'the values read as product codes' };
  if (reasonLike(col)) return { role: 'reason', why: 'the same short reasons come up again' };
  return null;
}
