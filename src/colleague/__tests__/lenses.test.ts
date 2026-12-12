/* The three lenses joined up (10 December): every main page reachable by voice, "continue" carrying the last conversation on, the
 * page beside Luna said to her in words, and a page she opens shown — not only offered. */
import { describe, expect, it } from 'vitest';
import { navigationIntent, plainRequest } from '../voiceNavigation';
import { pickResume, resumeIntent } from '../resume';
import { describePage } from '../pageLens';
import { parseRoute } from '../../state/useRoute';
import { openPage } from '../../capabilities/locals';
import type { ToolStudy } from '../../lib/study';

const href = (w: string, here = {}) => { const r = navigationIntent(w, false, here); return r && r.kind === 'section' ? r.href : r; };

describe('voice lens — every main page by its loose name', () => {
  it('takes the polite words off', () => {
    expect(plainRequest('Luna, can you take me to the library please')).toBe('take me to the library');
    expect(plainRequest("Hey Luna, let's go to today")).toBe('go to today');
  });
  it('opens each main page', () => {
    const cases: [string, string][] = [
      ['Luna, can you take me to the library please', '/library'],
      ['bring up my actions', '/actions'],
      ['show me all the problems', '/snags'],
      ['open my customers', '/clients?customer=manage'],
      ['go to today', '/today'],
      ['open the tools page', '/tools'],
      ['show me the machines', '/machines'],
      ['open my email contacts', '/ai/contacts'],
      ['go to data connections', '/factory/data'],
      ['open conversation mode', '/ai/conversation'],
      ['take me to my templates', '/templates'],
      ['go home', '/'],
      ['open the logs', '/logs'],
    ];
    for (const [w, h] of cases) expect([w, href(w)]).toEqual([w, h]);
  });
  it("opens the tab of the line or project on the screen when the person says 'this line'", () => {
    expect(href("show this line's machines", { lineId: 'u3' })).toBe('/lines/u3?view=machines');
    expect(href('open the actions for this line', { lineId: 'u3' })).toBe('/lines/u3?view=actions');
    expect(href("show me this line's report", { lineId: 'u3' })).toBe('/lines/u3/report');
    expect(href("open this project's journey", { projectId: 'p1' })).toBe('/project/p1/journey');
    /* no line beside her: nothing guessed */
    expect(navigationIntent("show this line's machines")).toBeNull();
  });
  it('never takes a question or a walk', () => {
    expect(navigationIntent('show me top losses')).toBeNull();
    expect(navigationIntent('Show me the projects on Line 2')).toBeNull();
    expect(navigationIntent('what actions are overdue?')).toBeNull();
    expect(navigationIntent("let's continue our walk in U3 divider")).toBeNull();
    expect(navigationIntent('go to notes and continue the walk')).toBeNull();
  });
  it('distinguishes the line or project in hand from a named record', () => {
    expect(navigationIntent('Luna, show me the line on screen.')).toEqual({ kind: 'show-current', target: 'line' });
    expect(navigationIntent('Put this project on the screen')).toEqual({ kind: 'show-current', target: 'project' });
    expect(navigationIntent('show me the line called Screen Print')).toEqual({ kind: 'line', name: 'Screen Print' });
    expect(navigationIntent('Luna, open the line called U3 Divider')).toEqual({ kind: 'line', name: 'U3 Divider' });
    expect(navigationIntent('open project Packing week please')).toEqual({ kind: 'project', name: 'Packing week' });
  });
});

describe('voice lens — continue', () => {
  it('hears only a request to carry on', () => {
    for (const w of ['continue', 'Carry on.', 'Luna, where were we?', "let's pick up where we left off", 'continue our last conversation', 'ok luna, keep going please']) expect([w, resumeIntent(w)]).toEqual([w, true]);
    for (const w of ['continue the SMED study', 'continue our walk in U3 divider', 'carry on walking', 'continue with the report on line 2', '']) expect([w, resumeIntent(w)]).toEqual([w, false]);
  });
  const c = (id: string, at: number, facts: object, deletedAt?: number) => ({ id, updatedAt: at, facts, ...(deletedAt ? { deletedAt } : {}) }) as unknown as ToolStudy;
  const all = [
    c('newest-other', 50, { turns: [1], threads: [{ scope: { lineId: 'l2' } }] }),
    c('u3-old', 20, { turns: [1], threads: [{ scope: { lineId: 'u3' } }] }),
    c('u3-walk', 60, { note: true, turns: [1], threads: [{ scope: { lineId: 'u3' } }] }),
    c('u3-empty', 70, { turns: [], threads: [{ scope: { lineId: 'u3' } }] }),
    c('u3-gone', 80, { turns: [1], threads: [{ scope: { lineId: 'u3' } }] }, 81),
  ];
  it('picks the last conversation about the page, never a walk, an empty or a put-away one', () => {
    expect(pickResume(all, { lineId: 'u3' })).toEqual({ id: 'u3-old', onScreen: true });
  });
  it('falls back to the last conversation at all, and says so', () => {
    expect(pickResume(all, { lineId: 'nowhere' })).toEqual({ id: 'newest-other', onScreen: false });
    expect(pickResume(all, {})).toEqual({ id: 'newest-other', onScreen: false });
    expect(pickResume([], {})).toBeUndefined();
  });
});

describe('data lens — the page beside Luna in words', () => {
  it('names the page', () => {
    expect(describePage(parseRoute('/lines/u3?view=machines'))).toBe("the line's Machines tab");
    expect(describePage(parseRoute('/lines/u3'))).toBe("the line's overview");
    expect(describePage(parseRoute('/actions'))).toBe('the Actions list');
    expect(describePage(parseRoute('/changeover/abc'))).toBe('a SMED changeover study');
    expect(describePage(parseRoute('/project/p1/actions'))).toBe("the project's Actions");
    expect(describePage(parseRoute('/library'))).toBe('the Library of papers and photos');
  });
});

describe('data lens — a page Luna opens is shown', () => {
  it('returns the page to show, only one of the app’s own', async () => {
    const ok = openPage.validate({ href: '#/lines/u3?view=machines' });
    expect(ok.ok).toBe(true);
    const r = await openPage.run({} as never, (ok as { input: { href: string } }).input);
    expect(r.ok && r.show).toEqual({ kind: 'page', id: '/lines/u3?view=machines', label: '/lines/u3?view=machines', href: '/lines/u3?view=machines' });
    expect(openPage.validate({ href: 'https://evil.example' }).ok).toBe(false);
  });
});
