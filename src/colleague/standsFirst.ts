/* THE ONE THING THAT WANTS THE PERSON, SAID WHEN LUNA OPENS (5 December 2026, rung 4).
 *
 * Today's briefing already says what is late, what was raised since this device was last in, which project is furthest behind,
 * and what is due soon (lib/today briefing). Until now that was told to Luna only after the person spoke. This picks the one
 * sentence that is news. A clear day is not news: a colleague with nothing to bring does not announce it.
 *
 * The words stay the briefing's. No figure is worked here. Whose it is, and that another customer's rows stay out, is the
 * picture's read (colleague/picture openingBrief). Pure. */
import type { BriefItem } from '../lib/today';

/** The first thing in Today's order that has not already been put away. A clear day, and a sentence already acknowledged, are skipped. */
export function openingMatter(brief: readonly BriefItem[], acked: ReadonlySet<string>, client: string): BriefItem | undefined {
  return brief.find(b => b.key !== 'clear' && !acked.has(matterId(client, b)));
}

/** One sentence for one customer. The same words stay put away. A changed sentence is news again. */
export function matterId(client: string, item: Pick<BriefItem, 'key' | 'says'>): string {
  return `${client.trim().toLowerCase()}|${item.key}|${item.says}`;
}

const KEPT = 24;

/** The ids put away on this device, newest last, at most the last 24. A bad note is no note. */
export function readAcked(raw: string | null): Set<string> {
  try {
    const list = raw ? JSON.parse(raw) as unknown : [];
    const ids = Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
    return new Set(ids.slice(-KEPT));
  } catch {
    return new Set();
  }
}

/** The acknowledged ids after this sentence is put away. The same id is kept once, and the list stays at 24. */
export function ackList(prev: readonly string[], id: string): string[] {
  return [...prev.filter(x => x !== id), id].slice(-KEPT);
}
