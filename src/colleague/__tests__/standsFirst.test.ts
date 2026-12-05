/* The one thing Luna says when she opens — Today's briefing, and only what has not been put away. */
import { describe, expect, it } from 'vitest';
import type { BriefItem } from '../../lib/today';
import { ackList, matterId, openingMatter, readAcked } from '../standsFirst';

const late: BriefItem = { key: 'late', state: 'r', word: 'Late', to: '/actions', says: '1 action past its day — the oldest “Replace the splice table”, Sam, due 2026-11-12.' };
const fresh: BriefItem = { key: 'new', state: 'a', word: 'New', to: '/snags?open=p1', says: '1 problem raised since you were last in — the newest “Bags not opening” on Line 2.' };
const clear: BriefItem = { key: 'clear', state: 'g', word: 'Clear', to: '/actions', says: 'Nothing is late, nothing new has been raised since you were last in and nothing is due in the next few days.' };

describe('what she brings when she opens', () => {
  it('the most pressing sentence, and a clear day is silence', () => {
    expect(openingMatter([late, fresh], new Set(), 'Acme')).toEqual(late);
    expect(openingMatter([clear], new Set(), 'Acme')).toBeUndefined();
    expect(openingMatter([], new Set(), 'Acme')).toBeUndefined();
  });

  it('a sentence put away stays away, and the next one is said; the same words from another customer are not that ack', () => {
    const acked = new Set([matterId('Acme', late)]);
    expect(openingMatter([late, fresh], acked, 'Acme')).toEqual(fresh);
    expect(openingMatter([late], acked, 'Brook')).toEqual(late);
  });

  it('a changed sentence is news again', () => {
    const moved = { ...late, says: '2 actions past their day — the oldest “Replace the splice table”, Sam, due 2026-11-12.' };
    expect(openingMatter([moved], new Set([matterId('Acme', late)]), 'Acme')).toEqual(moved);
  });

  it('the note on this device keeps the last 24 ids, and a bad note is none', () => {
    expect(ackList(['a', 'b'], 'b')).toEqual(['a', 'b']);
    expect(ackList(Array.from({ length: 24 }, (_, i) => String(i)), 'new')).toEqual([...Array.from({ length: 23 }, (_, i) => String(i + 1)), 'new']);
    expect([...readAcked(null)]).toEqual([]);
    expect([...readAcked('not json')]).toEqual([]);
    expect([...readAcked(JSON.stringify(['keep', 4, 'this']))]).toEqual(['keep', 'this']);
  });
});
