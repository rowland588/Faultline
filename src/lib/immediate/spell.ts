/* A misspelt heading, scored below an exact word. Short tokens are left alone: date and rate
 * are one letter apart, and a one-letter slip there would pick the wrong column. */

const ABBREV: Record<string, string> = {
  mins: 'minutes',
  min: 'minutes',
  qty: 'quantity',
  hrs: 'hours',
  hr: 'hours',
  prod: 'production',
  co: 'changeover',
  ln: 'line',
  mc: 'machine',
  op: 'operator',
};

const TIME_UNIT = new Set(['min', 'mins', 'minutes', 'hr', 'hrs', 'hours', 'm', 'sec', 'secs', 'seconds', 'time']);

/** Damerau-Levenshtein for a single transposition, insertion, deletion or substitution. */
export function damerau(a: string, b: string): number {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > 2) return 3;
  const d: number[][] = Array.from({ length: al + 1 }, () => new Array<number>(bl + 1).fill(0));
  for (let i = 0; i <= al; i++) d[i][0] = i;
  for (let j = 0; j <= bl; j++) d[0][j] = j;
  for (let i = 1; i <= al; i++) {
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[al][bl];
}

/** Abbreviations expanded to the words the alias list uses. `dt` only when it is the whole
 *  heading or it sits next to a time unit — "start dt" stays a start, "dt mins" is downtime. */
export function canonTokens(header: string): string[] {
  const parts = header.split(' ').filter(Boolean);
  return parts.map((p, i) => {
    if (p === 'dt') {
      const alone = parts.length === 1;
      const beside = TIME_UNIT.has(parts[i - 1] ?? '') || TIME_UNIT.has(parts[i + 1] ?? '');
      return alone || beside ? 'downtime' : p;
    }
    if (p === 'm' && parts.length > 1 && i === parts.length - 1) return 'minutes';
    return ABBREV[p] ?? p;
  });
}

/** True when two tokens are the same word misspelt. No tolerance under six letters. */
export function tokenEdits(a: string, b: string): number | null {
  if (a === b) return 0;
  const max = Math.max(a.length, b.length);
  const min = Math.min(a.length, b.length);
  if (min < 6 || max - min > 2 || a[0] !== b[0]) return null;
  const limit = max >= 12 ? 2 : 1;
  const dist = damerau(a, b);
  return dist <= limit ? dist : null;
}
