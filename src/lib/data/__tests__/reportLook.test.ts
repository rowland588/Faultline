/* THE REPORT KIT'S LOOK BLOCKS — a themed table, a poster page, a fixed page, numbered cards, panels — poured through the real flow engine into a real jsPDF and read back. */
import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';
import { pour, type Frame } from '../../report/flow';
import { fixedPage, text } from '../../report/blocks';
import { keyPointsPage, numberedCards, panelsBlock, posterPage, themedTable } from '../reportLook';
import { reportDocx } from '../reportDocx';
import { investigationReport } from '../investigation/toReport';
import { strFromU8, unzipSync } from 'fflate';
import type { ReportAction, ReportCalc } from '../outputs';

const newDoc = () => new jsPDF({ unit: 'pt', format: 'a4', compress: false });
const frame = (doc: jsPDF): Frame => ({ doc, x: 40, w: 515, top: 40, bottom: 800, density: 'normal', dry: false } as unknown as Frame);
const drawn = (doc: jsPDF) => [...doc.output().matchAll(/\((.*?)\) Tj/g)].map(m => m[1]).join(' ');
const calc = (n: number): ReportCalc => ({ id: 'c' + n, label: 'Packs lost ' + n, result: '34,500', unit: 'packs a week', worked: '20,500 + 14,000 = 34,500', formula: 'a + b', source: 'measured', inputs: [] }) as unknown as ReportCalc;
const action = (n: number): ReportAction => ({ text: 'Do thing number ' + n, owner: n % 2 ? 'Sam' : '', due: n % 2 ? '12 Dec' : '' }) as unknown as ReportAction;
const poster = (actions: ReportAction[], why = ['One short reason.']) => ({ kicker: 'Where we attack', title: 'Hold the weight at the divider', why, calcs: [calc(1), calc(2), calc(3)], actions, mark: 'LUNA' });

describe('the report kit’s look blocks', () => {
  it('draws a table with its header, every cell and the note as its last row', async () => {
    const doc = newDoc();
    await pour(frame(doc), [themedTable({ headings: ['Figure', 'Result', 'Source'], rows: [['Lost a week', '34,500', 'Measured'], ['Lost a month', '149,385', 'Estimate']] }, 'Worked by code.')], () => doc.addPage());
    const t = drawn(doc);
    for (const w of ['Figure', 'Lost a month', '149,385', 'Worked by code.']) expect(t).toContain(w);
    expect(doc.getNumberOfPages()).toBe(1);
  });
  it('lets a long table run over onto the next page without losing a row', async () => {
    const doc = newDoc();
    const body = Array.from({ length: 90 }, (_, n) => ['Row ' + n, String(n), 'Measured']);
    await pour(frame(doc), [themedTable({ headings: ['Figure', 'Result', 'Source'], rows: body })], () => doc.addPage());
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    const t = drawn(doc);
    for (const n of [0, 45, 89]) expect(t).toContain('Row ' + n);
  });
  it('puts a fixed page of its own between the flow’s pages, then carries on after it', async () => {
    const doc = newDoc();
    await pour(frame(doc), [text({ text: 'Before' }), fixedPage((d, g) => { d.text('POSTER', 40, 60); expect(g.w).toBeCloseTo(595, -1); }), text({ text: 'After' })], () => doc.addPage());
    expect(doc.getNumberOfPages()).toBe(3);
    expect(drawn(doc)).toMatch(/Before[\s\S]*POSTER[\s\S]*After/);
  });
  it('draws the poster with every action and “to assign” for a blank owner, and says so when it will not fit', () => {
    const g = { w: 595.28, h: 841.89 }, doc = newDoc();
    expect(posterPage(doc, poster([action(1), action(2), action(3)]), g, true)).toBe(true);
    const t = drawn(doc);
    expect(t).toContain('Do thing number 2');
    expect(t).toContain('to assign');
    expect(t).toContain('Sam');
    const empty = newDoc();
    expect(posterPage(empty, poster(Array.from({ length: 40 }, (_, n) => action(n))), g, true)).toBe(false);
    expect(drawn(empty)).not.toContain('Do thing number');
  });
  it('measures a poster without drawing it', () => {
    const doc = newDoc();
    expect(posterPage(doc, poster([action(1)]), { w: 595.28, h: 841.89 }, false)).toBe(true);
    expect(drawn(doc)).toBe('');
  });
  it('draws key points as a page of their own with both panels, and says so when they will not fit', () => {
    const g = { w: 595.28, h: 841.89 }, doc = newDoc();
    const kp = { kicker: 'What to take away', title: 'Key points', sub: '3 points', points: ['First point', 'Second point', 'Third point'], panels: [{ label: 'To find out', items: ['Cost of a pack'], tone: 'open' as const }, { label: 'Assumed', items: ['5 days a week'] }], mark: 'LUNA' };
    expect(keyPointsPage(doc, kp, g, true)).toBe(true);
    const t = drawn(doc);
    for (const w of ['Key points', 'First point', 'Third point', 'Cost of a pack', '5 days a week']) expect(t).toContain(w);
    const crowded = newDoc();
    expect(keyPointsPage(crowded, { ...kp, points: Array.from({ length: 40 }, (_, n) => 'Point number ' + n) }, g, true)).toBe(false);
    expect(drawn(crowded)).not.toContain('Point number');
  });
  it('makes a card for each numbered point and two panels for what is open and assumed', async () => {
    const doc = newDoc();
    const cards = numberedCards(['First point', 'Second point']);
    expect(cards).toHaveLength(2);
    await pour(frame(doc), [...cards, panelsBlock([{ label: 'To find out', items: ['Cost of a pack'], tone: 'open' }, { label: 'Assumed', items: ['5 days a week'] }])], () => doc.addPage());
    const t = drawn(doc);
    for (const w of ['First point', 'Second point', 'Cost of a pack', '5 days a week']) expect(t).toContain(w);
  });
  it('hands Word the same look: ink table header, zebra rows, tiles, a footer and drawings as pictures', () => {
    const report = {
      id: 'r', title: 'T', form: 'report', at: 1, updated: 1, version: 1, look: 'investigation',
      cover: { kicker: 'INVESTIGATION REPORT', meta: ['U3'], drawing: { svg: '<svg id="strip"/>' }, figures: [calc(1)] },
      sections: [
        { id: 's1', kind: 'text', heading: 'Figures', text: '| Figure | Result | Source |\n| --- | --- | --- |\n| Lost | 1 | Measured |\n| Month | 2 | ESTIMATE |', meaning: 'Worked by code.', drawing: { svg: '<svg id="chain"/>' } },
        { id: 's2', kind: 'text', heading: 'Where', actions: [{ text: 'Do it', owner: '' }] },
      ],
    } as unknown as Parameters<typeof reportDocx>[0];
    const px = 'data:image/png;base64,iVBORw0KGgo=';
    const files = unzipSync(reportDocx(report, new Map(), '10 December 2026', new Map([['<svg id="chain"/>', { dataUrl: px, width: 100, height: 50, bytes: 8 }]])));
    const doc = strFromU8(files['word/document.xml']);
    expect(doc).toContain('w:fill="13294B"');
    expect(doc).toContain('w:fill="EEF6FB"');
    expect(doc).toMatch(/<w:tblHeader\/>/);
    expect(doc).toContain('34,500');
    expect(doc).toMatch(/to assign/);
    expect(doc).toMatch(/Worked by code\./);
    expect(Object.keys(files).some(f => f.startsWith('word/media/') && f.endsWith('.png'))).toBe(true);
    expect(strFromU8(files['word/footer1.xml'])).toMatch(/PAGE/);
  });
  it('closes the cause-and-effect page with the headline figures and where the chain starts, from the investigation’s own data', () => {
    const inv = { id: 'i', title: 'T', area: 'A', date: 'd', stages: [], findings: [], photos: [], measurements: [], comparisons: [], actions: [], keyPoints: ['one'], openItems: ['o'], assumptions: ['a'], headline: ['c1'], chainResult: 'It costs money', chain: [{ stage: 'Sack tip', cause: 'Usage on paper', effect: 'x' }], calcs: [{ id: 'c1', label: 'Lost', formula: 'a', unit: 'packs', result: 5, source: 'measured', inputs: [] }], target: { title: 'Target', why: 'why', expected: [] }, problem: 'p', flowLine: 'f' } as unknown as Parameters<typeof investigationReport>[0];
    const r = investigationReport(inv, 1);
    const chain = r.sections.find(s => s.heading === 'Cause and effect');
    expect(chain?.band?.said).toContain('Sack tip: Usage on paper');
    expect(chain?.band?.said).toContain('It costs money');
    expect(chain?.tiles).toBe(true);
    const kp = r.sections.find(s => s.heading === 'Key points');
    expect(kp?.poster).toBe('points');
    expect(kp?.panels).toHaveLength(2);
  });
});
