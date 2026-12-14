/* The engine end to end in code — a walk filed into findings, the extraction applied, poured into the report kit and drawn by its builders, the checks run. No
 * model is asked anywhere. Example figures. */
import { describe, expect, it } from 'vitest';
import { example, exampleLines } from './fixture';
import { investigationFromWalk, figuresIn, stageIn, wastesIn } from '../fromWalk';
import { readExtraction, extractionPrompt, EXTRACTION_SCHEMA } from '../extract';
import { checksSaid, numbersIn, preHandoverChecks, traces } from '../checks';
import { houseRuleIntent, houseRulesText, layoutOfRules, withRule } from '../houseRules';
import { investigationReport } from '../toReport';
import { makeCalc } from '../maths';
import type { Investigation } from '../model';
import { unzipSync, strFromU8 } from 'fflate';
import { reportHtmlDocument } from '../../reportHtml';
import { reportDocx } from '../../reportDocx';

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
    expect(stated).toEqual(expect.arrayContaining(['50 times', '37 °C']));
    expect(inv.measurements.filter(m=>m.source==='estimated').map(m=>m.value+' '+m.unit)).toContain('1 min');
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

describe('the report, poured into the kit', () => {
  const r = investigationReport(example(), 1, 1);
  const heads = r.sections.map(s => s.heading);
  it('keeps the fixed order, with the investigation look and a cover', () => {
    expect(r.look).toBe('investigation');
    expect(r.cover?.kicker).toBe('INVESTIGATION REPORT');
    expect(r.cover?.drawing?.svg).toMatch(/^<svg/);
    const at = (h: string | RegExp) => heads.findIndex(x => (typeof h === 'string' ? x === h : h.test(x ?? '')));
    const order = [at('The problem'), at('The impact'), at('Top three actions'), at(/^The flow/), r.sections.findIndex(s => s.kind === 'finding'), at('Impact — every number worked'), at('Cause and effect'), at('Where we attack'), at('Key points'), at(/^Appendix/)];
    expect(order.every(n => n >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(r.sections[0].ownPage).toBe(true);
  });
  it('carries every figure in a compact table and the headline figures worked in full, estimates marked', () => {
    const inv = example();
    const impact = r.sections.find(s => s.heading === 'The impact')!;
    expect(impact.tiles).toBe(true);
    const table = r.sections.find(s => s.heading === 'Impact — every number worked')!;
    expect(table.text).toMatch(/\| Figure \| Result \| Source \| Working \|/);
    expect(table.text).toMatch(/50 stops × 1 min × 2 shifts × 41 ppm/);
    expect(table.text).toMatch(/ESTIMATE/);
    const work = r.sections.find(s => /^Appendix — workings/.test(s.heading ?? ''))!;
    expect(work.ownPage).toBe(true);
    const all = work.calcs!;
    expect(all.length).toBeLessThan(inv.calcs.length);
    expect(all.some(x => x.source === 'estimated')).toBe(true);
    expect(all.flatMap(x => x.inputs).length).toBeGreaterThan(0);
    expect(r.cover?.figures?.length).toBe(3);
    expect(r.sections.some(s => (s.panels ?? []).length === 2)).toBe(true);
  });
  it('gives a finding its severity, stage, meaning and photos by their keys', () => {
    const f = r.sections.find(s => s.kind === 'finding' && s.severity === 'high')!;
    expect(f).toBeDefined();
    expect(r.sections.filter(s => s.kind === 'finding').every(s => !!s.severity)).toBe(true);
    expect(f.stage).toMatch(/^Stage \d+ · /);
    expect(r.sections.flatMap(s => s.photos ?? []).map(p => p.blobKey)).toEqual(expect.arrayContaining(['blob-1', 'blob-2']));
  });
  it('makes Where we attack a page of its own, every action with its owner or none', () => {
    const w = r.sections.find(s => s.heading === 'Where we attack')!;
    expect(w.ownPage).toBe(true);
    expect(w.actions?.length).toBeGreaterThan(0);
    expect(w.actions!.some(x => !x.owner)).toBe(true);
    expect(w.drawing?.svg).toMatch(/^<svg/);
  });
  it('follows a house rule: money first', () => {
    const money = investigationReport(example(), 1, 1, [{ id: 'money-first' }]).sections.map(s => s.heading);
    expect(heads.indexOf('The problem')).toBeLessThan(heads.indexOf('The impact'));
    expect(money.indexOf('The impact')).toBeLessThan(money.indexOf('The problem'));
  });
  it('is drawn by the kit’s HTML and Word builders, with the look’s parts, and “to assign” for a blank owner', () => {
    const html = reportHtmlDocument({ report: r, results: new Map(), charts: new Map(), images: new Map(), printed: '10/12/2026' });
    expect(html).toContain('lk-sev');
    expect(html).toMatch(/ESTIMATE/);
    expect(html).toMatch(/to assign/);
    expect(html).not.toMatch(/(?:src="|url\(')https?:/);
    const doc = strFromU8(unzipSync(reportDocx(r, new Map(), '10/12/2026'))['word/document.xml']);
    expect(doc).toMatch(/Where we attack/);
    expect(doc).toMatch(/to assign/);
    expect(doc).toMatch(/4,100/);
  });
  it('draws the flow and the chain as SVG made by code, nothing remote', () => {
    for (const s of r.sections.filter(s => s.drawing)) { expect(s.drawing!.svg).toMatch(/^<svg/); expect(s.drawing!.svg).not.toMatch(/href="https?:/); }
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
