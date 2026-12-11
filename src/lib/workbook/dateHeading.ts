import { periodOf } from './textCells';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_WORD = '(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?';

export interface DateHeading { iso?: string; label: string }

function monthIndex(word: string): number {
  if (!/^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/i.test(word)) return -1;
  return MONTHS.indexOf(word.slice(0, 3).toLowerCase());
}

function isoOf(day: number, month: number, explicit: number | undefined, now: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year: number;
  if (explicit != null) {
    year = explicit < 100 ? 2000 + explicit : explicit;
    if (year < 1990 || year > 2100) return null;
  } else {
    year = new Date(now).getUTCFullYear();
    const ahead = Date.UTC(year, month - 1, day);
    if (ahead > now + 31 * 86_400_000) year -= 1;
  }
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) return null;
  return back.toISOString().slice(0, 10);
}

/** A heading that is a day, a week, or a short date. Months, quarters and years are not — those grids are left alone. */
export function dateHeading(heading: string, now = Date.now()): DateHeading | null {
  const t = heading.trim().replace(/\s+/g, ' ').replace(/(\d)(?:st|nd|rd|th)\b/gi, '$1');
  if (!t || t.length > 32) return null;
  const period = periodOf(t);
  if (period && (period.kind === 'date' || period.kind === 'week' || period.kind === 'day')) {
    if (period.ms != null) {
      const iso = new Date(period.ms).toISOString().slice(0, 10);
      return { iso, label: iso };
    }
    return { label: period.label };
  }
  if (period?.kind === 'month') return null;
  let m = /^(\d{1,2})[/.-](\d{1,2})$/.exec(t);
  if (m) {
    let day = Number(m[1]);
    let month = Number(m[2]);
    if (month > 12 && day <= 12) { const swap = day; day = month; month = swap; }
    const iso = isoOf(day, month, undefined, now);
    return iso ? { iso, label: iso } : null;
  }
  m = new RegExp(`^${DAY_WORD}\\.?\\s+(\\d{1,2})\\s+([A-Za-z]{3,9})(?:\\s+(\\d{2,4}))?$`, 'i').exec(t);
  if (m) {
    const iso = isoOf(Number(m[1]), monthIndex(m[2]) + 1, m[3] ? Number(m[3]) : undefined, now);
    return iso ? { iso, label: iso } : null;
  }
  m = /^(\d{1,2})\s+([A-Za-z]{3,9})(?:\s+(\d{2,4}))?$/.exec(t);
  if (m && monthIndex(m[2]) >= 0) {
    const iso = isoOf(Number(m[1]), monthIndex(m[2]) + 1, m[3] ? Number(m[3]) : undefined, now);
    return iso ? { iso, label: iso } : null;
  }
  m = /^([A-Za-z]{3,9})\s+(\d{1,2})(?:,?\s+(\d{4}))?$/.exec(t);
  if (m && monthIndex(m[1]) >= 0) {
    const iso = isoOf(Number(m[2]), monthIndex(m[1]) + 1, m[3] ? Number(m[3]) : undefined, now);
    return iso ? { iso, label: iso } : null;
  }
  return null;
}
