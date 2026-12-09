/* Who “John” is and what “this” attaches (24 November 2026, docs/LUNA-MAIL.md) — pure: no send, no AI, no figure invented. */
import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { matchPerson, nameFromEmail, uniquePeople, type Person } from '../people';
import { decodeBytes, emailBody, emailSubject, encodeBytes, filesSendable, thisOf, type MailOutputs } from '../draft';
import type { Chart, ConvReport, DataResult } from '../../data/outputs';

const people: Person[] = [
  { name: 'john smith', email: 'john.smith@acme.test', how: 'People' },
  { name: 'John Patel', email: 'john.patel@acme.test', how: 'People' },
  { name: 'Sam', how: 'Line A · owner' },
];

const result = (id: string, groups: { key: string; v: number }[]): DataResult => ({
  id, title: 'Downtime by category', source: { kind: 'workbook', id: 'w', name: 'shift.xlsx' },
  query: {}, at: 1,
  result: {
    sheet: 'Log', rowsScanned: groups.length, rowsMatched: groups.length,
    groups: groups.map(g => ({ key: [g.key], values: [g.v], rows: 1, refs: ['A1'] })),
    groupsTotal: groups.length, totals: [groups.reduce((s, g) => s + g.v, 0)], measures: ['minutes'], groupBy: ['category'], skipped: [], notes: [],
  },
});
const chart = (id: string, resultId: string, title = 'Downtime by category'): Chart => ({
  id, at: 1, versions: [{ resultId, type: 'column', measure: 0, title }],
});
const report = (id: string, title: string, text: string): ConvReport => ({
  id, title, form: 'report', at: 1, updated: 1, version: 1,
  sections: [{ id: 's1', kind: 'finding', heading: 'Where the time goes', text, evidence: ['R1'] }],
});

describe('who John is', () => {
  it('an address typed is that address, even when they are not in the list', () => {
    const m = matchPerson('pat@site.test', people);
    expect(m.kind).toBe('one');
    if (m.kind === 'one') expect(m.hits[0]).toMatchObject({ email: 'pat@site.test', how: 'typed' });
  });
  it('one John with an address is that person; several Johns are named, never picked', () => {
    expect(matchPerson('john smith', people).kind).toBe('one');
    const several = matchPerson('John', people);
    expect(several.kind).toBe('several');
    if (several.kind === 'several') expect(several.hits.map(p => p.email)).toEqual(['john.smith@acme.test', 'john.patel@acme.test']);
  });
  it('a name with no address is said so; nobody is none; never a guessed address', () => {
    expect(matchPerson('Sam', people)).toMatchObject({ kind: 'no-email' });
    expect(matchPerson('Rowland', people).kind).toBe('none');
    expect(nameFromEmail('john.smith@acme.test')).toBe('john smith');
  });
  it('the same person once', () => {
    expect(uniquePeople([...people, people[0]]).map(p => p.email ?? p.name)).toEqual(['john.smith@acme.test', 'john.patel@acme.test', 'Sam']);
  });
});

describe('what this attaches', () => {
  const jam = result('R1', [{ key: 'Jam', v: 15 }, { key: 'Film', v: 12 }]);
  const c = chart('C1', 'R1');
  const r = report('D1', 'Line 2 downtime', 'Jams cost 15 minutes.');
  const o: MailOutputs = { results: [jam], charts: [c], reports: [r] };

  it('this is the latest chart, with the chart’s own figures — never a number invented', () => {
    const t = thisOf(o);
    expect('why' in t).toBe(false);
    if ('why' in t) return;
    expect(t.kind).toBe('chart');
    expect(t.body).toContain('Jam: 15');
    expect(t.body).toContain('Film: 12');
    expect(t.body).not.toMatch(/\b99\b/);
    expect(t.file?.contentType).toBe('image/svg+xml');
    expect(t.file?.name).toMatch(/\.svg$/);
  });
  it('with no chart, this is the latest report’s own sections', () => {
    const t = thisOf({ results: [jam], charts: [], reports: [r] });
    expect('why' in t).toBe(false);
    if ('why' in t) return;
    expect(t.kind).toBe('report');
    expect(t.body).toContain('Jams cost 15 minutes.');
    expect(t.file?.contentType).toBe('text/html');
    expect(t.file?.name).toMatch(/\.html$/);
    expect(t.file?.bytes).toBeTruthy();
  });
  it('utf-8 bytes round-trip, and a one-byte file is refused', () => {
    const text = 'The filler stopped — 15 minutes.';
    const encoded = encodeBytes(new TextEncoder().encode(text));
    expect(new TextDecoder().decode(decodeBytes(encoded)!)).toBe(text);
    expect(filesSendable([{ name: 'note.html', contentType: 'text/html', bytes: 'YQ==' }])).toMatch(/empty/);
  });
  it('a report with no words is refused, and a document just saved is attached ahead of an older chart', () => {
    const empty = report('D0', 'Empty note', '');
    empty.sections = [{ id: 's0', kind: 'text', heading: 'Title only' }];
    expect(thisOf({ results: [], charts: [], reports: [empty] }, { now: empty.updated + 1 })).toEqual({ why: expect.stringMatching(/no content yet/) });
    const words = 'The filler stopped for a jam at the infeed and the crew cleared it.';
    const made = report('D9', 'Shift handover', words);
    made.updated = 100;
    const older = chart('C1', 'R1');
    older.at = 1;
    const t = thisOf({ results: [jam], charts: [older], reports: [made] }, { now: 101 });
    expect('why' in t).toBe(false);
    if ('why' in t) return;
    expect(t.kind).toBe('report');
    expect(t.files?.map(f => f.contentType)).toEqual(['text/html', 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
    const html = new TextDecoder().decode(decodeBytes(t.files![0].bytes)!);
    expect(html).toContain(words);
    expect(html.length).toBeGreaterThan(words.length);
    const pdf = new TextDecoder().decode(decodeBytes(t.files![1].bytes)!);
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('filler stopped');
    const docx = decodeBytes(t.files![2].bytes)!;
    expect(String.fromCharCode(docx[0], docx[1])).toBe('PK');
    expect(strFromU8(unzipSync(docx)['word/document.xml'])).toContain('filler stopped');
    const later = thisOf({ results: [jam], charts: [older], reports: [made] }, { now: made.updated + 10 * 60 * 1000 });
    expect('why' in later).toBe(false);
    if (!('why' in later)) expect(later.kind).toBe('chart');
  });
  it('nothing to send is said; a covering line sits above and does not replace the figures', () => {
    expect(thisOf({ results: [], charts: [], reports: [] })).toEqual({ why: expect.stringMatching(/nothing in this conversation/i) });
    const t = thisOf(o);
    if ('why' in t) throw new Error(t.why);
    expect(emailSubject(t)).toBe('Downtime by category');
    expect(emailBody(t, 'Please see this.')).toMatch(/^Please see this\.\n\nDowntime by category/);
    expect(emailBody(t, 'Please see this.')).toContain('Jam: 15');
  });
});
