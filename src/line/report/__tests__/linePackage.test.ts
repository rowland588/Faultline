/* THE LINE'S FULL PACKAGE (src/line/report/linePackage, 3 November): which papers go in, in what order — a paper with nothing to
 * print is left out, a dual line says whose each paper is, a record unticked is not in. */
import { describe, expect, it } from 'vitest';
import { lineBundle } from '../lineBundle';
import { ALL_IN, currentLinePackage, packageSections, packageSays, selectedReportRecords, toggleReportRecord, type LineReportChoices, type PackageSection } from '../linePackage';
import { makeLinePackage, type PackageInputs } from '../linePackagePdf';
import type { Workspace } from '../../../types';
import type { Snag } from '../../../snag/types';
import type { Program } from '../../../lib/programs';
import type { ToolStudy } from '../../../lib/study';
import type { Standard } from '../../../tools/linestandard/standard';
import type { Asset } from '../../../lib/testing';

const TODAY = '2026-11-03';
const line = (id: string, name: string, madeOf?: string[]): Workspace =>
  ({ id, name, color: '#000', createdAt: 1, updatedAt: 1, categories: [], subcategories: {}, assets: ['Whole line', 'Bagger'], shifts: [], schemaVersion: 1, ...(madeOf ? { madeOf } : {}) });
const A = line('a', 'Line 2a'), B = { ...line('b', 'Line 2b'), assets: ['Whole line'] }, D = line('d', '2a 2b', ['a', 'b']);
const machine = (id: string, name: string, ws: string): Asset => ({ id, projectId: '', workspaceId: ws, name, sort: 1, createdAt: 1, updatedAt: 1 } as unknown as Asset);
const program = (id: string, ws: string): Program => ({ id, projectId: '', workspaceId: ws, what: 'Program 10', state: 'onMachine', sort: 1, createdAt: 1, updatedAt: 1 } as unknown as Program);
const snag = (id: string, ws: string): Snag => ({ id, workspaceId: ws, problem: 'Miss picks', status: 'open', priority: 'low', raisedAt: Date.parse('2026-11-01'), createdAt: 1, updatedAt: 1 } as unknown as Snag);
const study = (id: string, ws: string, name: string, at: number): ToolStudy => ({ id, tool: 'capability', name, workspaceId: ws, facts: {}, uses: [], startedAt: at, createdAt: at, updatedAt: at } as ToolStudy);
const standard = (id: string, ws: string, product: string, o: Partial<Standard> = {}): Standard => ({ id, workspaceId: ws, product, marks: [{ id: 'k', kind: 'person', x: 1, y: 1, label: 'Op 1' }], createdAt: 1, updatedAt: 5, ...o } as unknown as Standard);

const records = {
  lines: [A, B, D], machines: [machine('m1', 'Bagger', 'a')], programs: [program('p1', 'a')], jobLines: [], snags: [snag('s1', 'a')],
  standards: [standard('st1', 'a', 'All Rounder 2kg', { capacity: { targetPerMin: 60, stations: [{ id: 'x', name: 'Bagger', kind: 'machine', unit: 'packs', contains: 1, rate: 50, ratePer: 'min' }] } as Standard['capacity'] })],
  studies: [study('c1', 'a', 'Weights', 10), study('c2', 'a', 'Older weights', 5)], today: TODAY,
};
const all = (b: ReturnType<typeof lineBundle>) => new Set(b.parts.flatMap(p => p.items.map(i => i.key)));

describe('the full package', () => {
  const b = lineBundle(A, records);
  it('is the line at a glance, then every paper the line has, in a fixed order', () => {
    const ids = packageSections(b, all(b), ALL_IN, { problemsOn: () => ({ open: 1, closed: 2 }), testsOn: () => 3 }).map(s => s.kind);
    expect(ids.slice(0, 6)).toEqual(['glance', 'problems', 'problemcards', 'programs', 'testcards', 'machines']);
    expect(ids).toContain('standards'); expect(ids).toContain('capacity');
    expect(ids.filter(k => k === 'study')).toHaveLength(2);
    expect(ids.indexOf('standards')).toBeLessThan(ids.indexOf('study'));
  });
  it('says what is in each, as the line has it — the closed problems and the test cards among them (Rowland, 3 November)', () => {
    const s = packageSections(b, all(b), ALL_IN, { problemsOn: () => ({ open: 1, closed: 2 }), testsOn: () => 3 });
    expect(s.find(x => x.kind === 'problems')?.what).toBe('1 problem open, 2 closed, each with its plan and journey');
    expect(s.find(x => x.kind === 'problemcards')?.what).toContain('3 cards');
    expect(s.find(x => x.kind === 'testcards')?.what).toContain('3 test cards');
    expect(s.find(x => x.kind === 'programs')?.what).toContain('1 program,');
    expect(s.find(x => x.kind === 'machines')?.what).toContain('1 machine — each one’s status, set-up and what needs doing');
    expect(s.find(x => x.kind === 'standards')?.what).toContain('All Rounder 2kg');
  });
  it('leaves out what is unticked and what the line does not have', () => {
    const none = packageSections(b, new Set(), { ...ALL_IN, problems: false, problemCards: false, testCards: false, machines: false }, { problemsOn: () => ({ open: 1, closed: 2 }), testsOn: () => 3 });
    expect(none.map(s => s.kind)).toEqual(['glance', 'programs']);
    const bare = lineBundle(B, records);
    expect(packageSections(bare, all(bare), ALL_IN, { problemsOn: () => ({ open: 0, closed: 0 }), testsOn: () => 0 }).map(s => s.kind)).toEqual(['glance']);
    /* only closed problems still make a report and cards — what was put right is part of what happened */
    expect(packageSections(bare, all(bare), ALL_IN, { problemsOn: () => ({ open: 0, closed: 2 }), testsOn: () => 0 }).map(s => s.kind)).toEqual(['glance', 'problems', 'problemcards']);
  });
  it('a dual line says whose each paper is', () => {
    const d = lineBundle(D, records);
    const titles = packageSections(d, all(d)).map(s => s.title);
    expect(titles).toContain('Line 2a — Problems');
    expect(packageSays(packageSections(d, all(d)))).toMatch(/papers after the cover/);
  });
});

describe('the full package when a Line Talk changes while the chooser is open', () => {
  const walk = (id: string, title: string, at: number) => ({id, at, kind: 'reply' as const,
    doc: {kind: 'line-walk' as const, title, sections: [{heading: 'Finding', text: title + ' finding', points: [], photos: []}]}});
  const talk: ToolStudy = {...study('talk','a','Shift walk',20), tool:'talk', facts:{turns:[walk('old','Earlier walk',2)]}};
  const raw: ToolStudy = {...study('raw','a','Spoken walk',21), tool:'talk', facts:{turns:[]}};
  const old = lineBundle(A, {...records, studies:[talk,raw], reportDocuments:true});
  const revised = {...talk, facts:{turns:[walk('old','Earlier walk',2),walk('new','Edited walk',5),
    {id:'summary',at:6,kind:'reply' as const,doc:{kind:'summary' as const,title:'Shift summary',sections:[]}}]}};
  const converted = {...raw, facts:{turns:[walk('first','First authored walk',7)]}};
  it('follows a checked revision, reconciles late documents, and keeps a deliberately empty selection empty', () => {
    const fresh = currentLinePackage(old, {standards:records.standards,studies:[revised, converted, {...talk, id:'other', workspaceId:'b'}]}, new Map());
    const sections = packageSections(fresh.bundle, fresh.picks);
    expect(sections.filter(s => s.group === 'Line Talk documents').map(s => s.items[0].name).sort()).toEqual(['Edited walk','First authored walk','Shift summary']);
    expect(sections.find(s => s.id === 'talkdoc:talk:line-walk')?.items[0].talkTurnId).toBe('new');
    const none = new Map([['a',{include:false}]]);
    expect(currentLinePackage(old,{standards:records.standards,studies:[revised,converted]},none).picks.size).toBe(0);
    const removed = new Map([['a',{records:new Map([['study:raw',false],['talkdoc:talk:line-walk',false]])}]]);
    expect([...currentLinePackage(old,{standards:records.standards,studies:[revised,converted]},removed,['Line Talk']).picks]).toEqual(['talkdoc:talk:summary']);
    expect(selectedReportRecords(old,new Map(),[]).size).toBe(0);
    let individually: LineReportChoices = new Map();
    for (const item of old.parts[0].items) individually = toggleReportRecord(old, individually, old.parts[0], item.key);
    expect(currentLinePackage(old, {standards:records.standards, studies:[revised, converted, {...talk,id:'new-on-line'}]}, individually).picks.size).toBe(0);
  });
  it('does not substitute a different paper or a private conversation when the selected document disappears', () => {
    expect(() => currentLinePackage(old,{standards:records.standards,studies:[{...talk, facts:{turns:[]}}, raw]},new Map())).toThrow('Earlier walk');
    const privateTalk = {...talk,id:'private',facts:{...talk.facts,colleague:true}};
    const latest = currentLinePackage(old,{standards:records.standards,studies:[talk,raw,privateTalk]},new Map());
    expect([...latest.picks]).not.toContain('talkdoc:private:line-walk');
  });
  it('names every missing selected renderer before it can deliver a partial PDF', async () => {
    const sections: PackageSection[] = [
      {id:'p', kind:'programs', group:'Programs and tests', title:'Packaging programs',what:'',items:[]},
      {id:'w', kind:'study', group:'Line Talk documents', title:'Shift walk',what:'',items:[]},
    ];
    const inputs: PackageInputs = {
      bundle: old, programs: new Map(), picks: new Set(['talkdoc:talk:line-walk']),
      printed: TODAY, today: TODAY, readings: new Map(), standards: [], snags: [],
      lineName: id => id, jobName: () => undefined, testsOf: () => [],
      projectOf: id => ({ name: id }),
    };
    await expect(makeLinePackage(sections,inputs)).rejects.toMatchObject({missing:['Earlier walk','Packaging programs','Shift walk']});
  });
});
