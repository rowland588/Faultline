/* The engine end to end in code — a walk filed into findings, the extraction applied, the pages planned and drawn, the checks run. No
 * model is asked anywhere. Example figures. */
import { describe, expect, it } from 'vitest';
import { example, exampleLines } from './fixture';
import { investigationFromWalk, figuresIn, stageIn, wastesIn } from '../fromWalk';
import { readExtraction, extractionPrompt, EXTRACTION_SCHEMA } from '../extract';
import { BODY_H, PHOTO_H, findingHeight, photoRowHeight, planFindingPages, planPages, textHeight, COL_W } from '../layout';
import { investigationHtml } from '../html';
import { checksSaid, numbersIn, preHandoverChecks, traces } from '../checks';
import { houseRuleIntent, houseRulesText, layoutOfRules, withRule } from '../houseRules';
import { spills } from '../pdf';
import { investigationReport } from '../toReport';
import { makeCalc } from '../maths';
import type { Finding, Investigation } from '../model';

describe('a walk filed into the model', () => {
  const inv = investigationFromWalk(exampleLines, { id: 'w', place: 'Example area', audience: 'out' });
  it('puts each line at the stage last named, in the order walked', () => {
    expect(inv.stages.map(s => s.id)).toEqual(['intake', 'mixing', 'divider', 'prover', 'packing']);
    expect(inv.stages.find(s => s.id === 'prover')?.floor).toBe('Floor 4');
    const div = inv.findings.find(f => f.stage === 'divider')!;
    expect(div.line).toBe('A');
    expect(div.photos).toEqual(['p1', 'p2']);
    expect(div.waste).toEqual(expect.arrayContaining(['waiting', 'defects']));
    expect(div.severity).toBe('high');
  });
  it('files figures said as stated and figures read from a photo as measured, from that photo', () => {
    const stated = inv.measurements.filter(m => m.source === 'stated').map(m => m.value + ' ' + m.unit);
    expect(stated).toEqual(expect.arrayContaining(['50 times', '1 minute'.replace('minute', 'min'), '37 °C']));
    const read = inv.measurements.filter(m => m.source === 'measured');
    expect(read.map(m => m.value)).toEqual([890, 892.1]);
    expect(read[0].from).toMatch(/photo 1/);
  });
  it('keeps quotes, actions and open questions, and invents nothing', () => {
    expect(inv.findings.find(f => f.stage === 'mixing')?.quotes).toEqual(['I cut corners because I have to.']);
    expect(inv.actions.map(a => a.text)).toEqual([expect.stringMatching(/re-centre the checkweigher/)]);
    expect(inv.openItems.join(' ')).toMatch(/37°C/);
    expect(inv.findings.find(f => f.stage === 'prover')?.severity).toBe('open');
    expect(inv.calcs).toEqual([]);
    expect(inv.moneyNote).toMatch(/none is worked/);
    expect(inv.target.why).toMatch(/Confirm it/);
  });
  it('reads stages, figures and wastes in words', () => {
    expect(stageIn('just been in mixing, asked him about the divider')?.id).toBe('mixing');
    expect(stageIn('lost 52,000 packs a week')).toBeUndefined();
    expect(figuresIn('target 890 g, 41 ppm and 12.5%, line 3')).toEqual([{ value: 890, unit: 'g', said: '890 g' }, { value: 41, unit: 'ppm', said: '41 ppm' }, { value: 12.5, unit: '%', said: '12.5%' }]);
    expect(wastesIn('they skip the scales and do manual paperwork')).toEqual(['overprocessing', 'skills']);
  });
});

describe('the extraction — inputs only, the sums are code', () => {
  it('drops what does not fit, never shapes a guess', () => {
    const ex = readExtraction({ findings: [{ stage: 'divider', title: 'x', observation: 'y', severity: 'awful' }, { title: 'no stage' }], measurements: [{ label: 'a', value: 'ten', unit: 'g', source: 'measured' }, { label: 'b', value: 4, unit: 'g', source: 'maybe' }], stops: [{ line: 'A', stopsPerShift: -1, minutesPerStop: 1, shifts: 2, ratePerMin: 4, daysPerWeek: 5 }] });
    expect(ex.findings).toHaveLength(1);
    expect(ex.findings![0].severity).toBe('medium');
    expect(ex.measurements).toEqual([{ label: 'b', value: 4, unit: 'g', source: 'stated' }]);
    expect(ex.stops).toEqual([]);
    expect(readExtraction('nonsense')).toMatchObject({ findings: [], stops: [] });
  });
  it('works every figure: lines measured and estimated apart, giveaway from the mean, an open item when it cannot be worked', () => {
    const inv = example();
    const ids = inv.calcs.map(c => c.id);
    expect(ids).toEqual(expect.arrayContaining(['stops-a-day', 'stops-a-week', 'stops-b-week', 'stops-measured-week', 'stops-measured-month', 'stops-all-week', 'stops-all-month', 'give-1', 'give-1-pieces', 'give-2']));
    expect(inv.calcs.find(c => c.id === 'stops-measured-week')?.result).toBe(20500);
    expect(inv.calcs.find(c => c.id === 'stops-all-week')?.source).toBe('estimated');
    expect(inv.headline[0]).toBe('stops-measured-week');
    expect(inv.calcs.find(c => c.id === 'give-2')?.result).toBeCloseTo(3.79, 2);
    expect(inv.openItems.join(' ')).toMatch(/needs the mean weight/);
    expect(inv.comparisons[0].rows.map(r => r.cells[2])).toEqual(['Too much variation', 'Off-centre — a setting problem']);
    expect(inv.target).toMatchObject({ title: 'Divider: hold the weight', stage: 'divider' });
  });
  it('asks for inputs only, with the house rules', () => {
    const p = extractionPrompt([{ id: 'money-first', text: 'Lead with the money.', at: 1 }]);
    expect(p).toMatch(/never work out a result/i);
    expect(p).toMatch(/total weight of those pieces, not the giveaway/);
    expect(p).toMatch(/Lead with the money/);
    expect(Object.keys(EXTRACTION_SCHEMA.properties)).not.toContain('layout');
  });
});

describe('the pages, planned by code', () => {
  const f = (id: string, words: number, photos: string[] = []): Finding => ({ id, stage: 'divider', waste: [], title: id, observation: 'word '.repeat(words), severity: 'medium', photos, measurements: [], quotes: [] });
  it('measures text conservatively and grows with it', () => {
    expect(textHeight('', 600)).toBe(0);
    expect(textHeight('a '.repeat(400), 600)).toBeGreaterThan(textHeight('a '.repeat(100), 600));
  });
  it('sizes a photo row to its photos, no taller than the frame', () => {
    expect(photoRowHeight([{ aspect: 0.5 }], false)).toBeCloseTo(COL_W * 0.5, 5);
    expect(photoRowHeight([{ aspect: 2 }, { aspect: 0.5 }], false)).toBe(PHOTO_H);
    expect(photoRowHeight([{}], false)).toBe(PHOTO_H);
  });
  it('gives findings new pages when the page is full, and names one too long for any page', () => {
    const plan = planFindingPages({ stages: [{ id: 'divider', name: 'Divider', icon: 'divider' }], findings: [f('a', 60, ['p1', 'p2']), f('b', 60, ['p3']), f('c', 60, ['p4']), f('d', 4000)] });
    expect(plan.pages.length).toBeGreaterThanOrEqual(3);
    for (const p of plan.pages.slice(0, -1)) expect(p.need).toBeLessThanOrEqual(BODY_H);
    expect(plan.overflow).toEqual([expect.stringMatching(/“d” is too long for one page/)]);
    expect(findingHeight(f('a', 10, ['p1']), {}, true)).toBeGreaterThan(findingHeight(f('a', 10, ['p1'])));
  });
  it('keeps the fixed skeleton, in order', () => {
    const plan = planPages(example());
    const kinds = [...new Set(plan.pages.map(p => p.kind))];
    expect(kinds).toEqual(['cover', 'summary', 'flow', 'findings', 'impact', 'compare', 'chain', 'attack', 'points', 'appendix']);
    expect(plan.overflow).toEqual([]);
  });
  it('leaves an enlarged part of a photo out of the appendix', () => {
    const inv = example();
    inv.photos.push({ id: 'p1c', of: 'p1', caption: 'screen, enlarged' });
    const ap = planPages(inv).pages.filter(p => p.kind === 'appendix').flatMap(p => p.photos ?? []);
    expect(ap.map(p => p.id)).toEqual(['p1', 'p2']);
  });
  it('says a page that spills in the browser', () => {
    expect(spills([{ kind: 'summary', scrollHeight: 900, clientHeight: 929 }, { kind: 'findings', scrollHeight: 1000, clientHeight: 929 }])).toEqual([expect.stringMatching(/^Page 2 \(findings\) runs 71 px past its page/)]);
  });
});

describe('the report drawn', () => {
  const { html, plan } = investigationHtml({ inv: example(), images: new Map([['p1', { dataUrl: 'data:image/jpeg;base64,AAAA' }]]), printed: '10/12/2026' });
  it('draws a fixed A4 page for each planned page, in order', () => {
    expect([...html.matchAll(/<section class="page[^"]*" data-kind="(\w+)"/g)].map(m => m[1])).toEqual(plan.pages.map(p => p.kind));
    expect(html).toMatch(/@page \{ size: A4; margin: 0 \}/);
    expect(html).toMatch(/height: 1122px/);
  });
  it('prints every formula and marks an estimate in plain sight', () => {
    expect(html).toMatch(/50 stops × 1 min × 2 shifts × 41 ppm = 4,100 packs a day/);
    expect(html).toMatch(/<span class="tag e">ESTIMATE<\/span>/);
    expect(html).toMatch(/Convention/);
  });
  it('makes Where we attack a page of its own, with “to assign” for a blank owner', () => {
    const attack = html.split('data-kind="attack"')[1].split('</section>')[0];
    expect(attack).toMatch(/Where we attack/);
    expect(attack).toMatch(/Divider: hold the weight/);
    expect(attack).toMatch(/to assign/);
    expect(attack).toMatch(/stands on its own/);
  });
  it('names a photo that is not on this device, never replaces it', () => {
    expect(html).toMatch(/Photo 2 is not on this device: Red reject bin/);
    expect(html).toMatch(/LUNA/);
  });
  it('follows a house rule: money first', () => {
    const plain = investigationHtml({ inv: example(), images: new Map(), printed: 'x' }).html.split('data-kind="summary"')[1];
    const money = investigationHtml({ inv: example(), images: new Map(), printed: 'x', rules: [{ id: 'money-first', text: '', at: 1 }] }).html.split('data-kind="summary"')[1];
    expect(plain.indexOf('The problem')).toBeLessThan(plain.indexOf('The impact'));
    expect(money.indexOf('The impact')).toBeLessThan(money.indexOf('The problem'));
  });
  it('pours the same report into Word sections, photos by their keys', () => {
    const r = investigationReport(example(), 1);
    expect(r.sections.map(s => s.heading)).toEqual(expect.arrayContaining(['Executive summary', 'Impact — every number worked', 'Where we attack', 'Key points']));
    expect(r.sections.flatMap(s => s.photos ?? []).map(p => p.blobKey)).toEqual(['blob-1', 'blob-2']);
    expect(r.sections.find(s => s.heading === 'Where we attack')?.text).toMatch(/owner: to assign/);
  });
});

describe('check before sending', () => {
  const base = (): Investigation => example();
  it('flags a finding with no evidence, and never one marked open', () => {
    const inv = base();
    inv.findings.push({ id: 'bare', stage: 'divider', waste: [], title: 'A bare claim', observation: 'It is bad.', severity: 'medium', photos: [], measurements: [], quotes: [] });
    inv.findings.push({ id: 'open', stage: 'divider', waste: [], title: 'An open one', observation: 'To see.', severity: 'medium', photos: [], measurements: [], quotes: [], open: 'ask the shift' });
    const t = preHandoverChecks(inv).map(i => i.text).join('\n');
    expect(t).toMatch(/“A bare claim” has no photo, figure or quote/);
    expect(t).not.toMatch(/An open one/);
  });
  it('blocks a weight divided by the target when the weight is not giveaway', () => {
    const inv = base();
    const raw = makeCalc({ id: 'raw', label: 'Overweight kg', unit: 'kg', inputs: [{ label: 'kg', value: 136.4, unit: 'kg', source: 'measured' }], formula: 'as read', result: 136.4 });
    const free = makeCalc({ id: 'free', label: 'Free pieces', unit: 'pieces', inputs: [{ label: 'kg', value: 136.4, unit: 'kg', source: 'measured', calc: 'raw' }, { label: 'target', value: 890, unit: 'g', source: 'measured' }], formula: 'kg ÷ target', result: 153 });
    inv.calcs.push(raw, free);
    const issues = preHandoverChecks(inv);
    expect(issues[0]).toMatchObject({ level: 'block', text: expect.stringMatching(/“Free pieces” divides a weight by the target/) });
    expect(issues.filter(i => /give-1-pieces/.test(i.ref ?? ''))).toEqual([]);
  });
  it('flags a number in the words that is not measured or worked — quotes and dates aside', () => {
    expect(numbersIn('“153 free pieces” was said on 25 November; 2026; 3 lines; 812.0 g and 52,000 packs')).toEqual([812, 52000]);
    expect(traces(52000, [52000])).toBe(true);
    expect(traces(52, [52000])).toBe(true);
    expect(traces(999, [1])).toBe(false);
    expect(traces(0.89, [0.89])).toBe(true);
    const inv = base();
    inv.keyPoints = ['We lose 999 packs a week.', 'Line A runs at Cp 0.37 against 1.33.'];
    const t = preHandoverChecks(inv).map(i => i.text);
    expect(t).toContainEqual(expect.stringMatching(/^999 in key point 1 is not a measurement or a worked figure/));
    expect(t.join(' ')).not.toMatch(/key point 2/);
  });
  it('says actions with no owner, estimates on the summary, a missing figure and a page that spills', () => {
    const inv = base();
    inv.headline.push('nowhere');
    const issues = preHandoverChecks(inv, { overflow: ['The summary page needs 1000 px of 929.'] });
    const t = issues.map(i => i.level + ': ' + i.text);
    expect(t).toContainEqual(expect.stringMatching(/^block: The summary names a figure that is not worked/));
    expect(t).toContainEqual('block: The summary page needs 1000 px of 929.');
    expect(t).toContainEqual(expect.stringMatching(/^flag: 1 of 1 action has no owner or date — printed as “to assign”/));
    expect(t).toContainEqual(expect.stringMatching(/ESTIMATES? on the summary/));
    expect(issues.findIndex(i => i.level === 'flag')).toBeGreaterThan(issues.findIndex(i => i.level === 'block'));
    expect(checksSaid(issues)).toMatch(/^Check before sending: 2 to fix and \d+ to look at/);
    expect(checksSaid([])).toMatch(/every number is worked/);
  });
});

describe('house rules', () => {
  it('reads a correction of the report’s style, and nothing else', () => {
    expect(houseRuleIntent('Luna, lead with money')?.id).toBe('money-first');
    expect(houseRuleIntent('the report is too wordy')?.id).toBe('concise');
    expect(houseRuleIntent('put the pictures side by side')?.id).toBe('photos-side');
    expect(houseRuleIntent('house rule: actions in bold')).toEqual({ id: 'own-actions-in-bold', text: 'Actions in bold.' });
    for (const w of ['the line is too long today', 'the divider stops 50 times', 'side by side the two lines look the same', 'what is giveaway']) expect(houseRuleIntent(w), w).toBeNull();
  });
  it('keeps one of each rule, newest last, and gives the layout what it can do', () => {
    const rs = withRule(withRule(withRule([], { id: 'concise', text: 'a' }, 1), { id: 'money-first', text: 'b' }, 2), { id: 'concise', text: 'c' }, 3);
    expect(rs.map(r => r.id + r.text)).toEqual(['money-firstb', 'concisec']);
    expect(layoutOfRules(rs)).toEqual({ moneyFirst: true, concise: true, photosLarge: false });
    expect(houseRulesText(rs)).toMatch(/^MY HOUSE RULES FOR REPORTS/);
    expect(houseRulesText([])).toBe('');
  });
});

describe('the look — LUNA, drawn by code', () => {
  it('draws the designed parts: cover art, numbered sections, headline tiles with their working, finding cards and the poster', () => {
    const { html } = investigationHtml({ inv: example(), images: new Map(), printed: '10 December 2026', fonts: { display: '/assets/display.woff2', body: '/assets/body.woff2' } });
    expect(html).toContain('@font-face { font-family: LunaDisplay');
    expect(html).toContain('class="art"');
    expect(html).toMatch(/class="tile hero/);
    expect(html).toMatch(/class="fx">[^<]+=/);
    expect(html).toContain('<div class="band" style="background:');
    expect(html).toContain('.callout');
    expect(html).toContain('ONE-PAGE HANDOUT');
    expect(html).toContain('pill assign');
    expect(html).not.toMatch(/(?:src="|url\(')https?:/);
  });
  it('falls back to the faces the device has when no font is given', () => {
    const { html } = investigationHtml({ inv: example(), images: new Map(), printed: '10 December 2026' });
    expect(html).not.toContain('@font-face');
    expect(html).toContain('Outfit');
  });
});
