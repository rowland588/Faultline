/* The sums a trusted report rests on — worked by code, tested here (the U3 walk figures, 10 December). */
import { describe, expect, it } from 'vitest';
import { WEEKS_PER_MONTH, calcLine, capabilityAgrees, cpCpk, giveawayFromMean, giveawayFromOverweights, lostFromStops, makeCalc, perMonth, piecesWorth, readCapability, sumCalcs, totalMassCheck, worstSource } from '../maths';

const stated = { stops: 'stated', minutes: 'stated', shifts: 'stated', days: 'stated' } as const;

describe('lost output from stops', () => {
  it('is stops × minutes × shifts × rate a day, × days a week, one piece one pack', () => {
    const a = lostFromStops({ id: 'a', line: 'A', stopsPerShift: 50, minutesPerStop: 1, shifts: 2, ratePerMin: 41, daysPerWeek: 5, sources: { ...stated, rate: 'measured' } });
    expect(a.minutes.result).toBe(100);
    expect(a.day.result).toBe(4100);
    expect(a.week.result).toBe(20500);
    expect(a.day.unit).toBe('packs a day');
    expect(a.day.assumptions).toContain('One piece is one pack.');
    expect(calcLine(a.day)).toBe('50 stops × 1 min × 2 shifts × 41 ppm = 4,100 packs a day');
    expect(a.week.source).toBe('stated');
  });
  it('makes the result an estimate when one input is', () => {
    const b = lostFromStops({ id: 'b', line: 'B', stopsPerShift: 50, minutesPerStop: 1, shifts: 2, ratePerMin: 35, daysPerWeek: 5, sources: { ...stated, rate: 'estimated' } });
    expect(b.week.source).toBe('estimated');
    expect(worstSource([{ source: 'measured' }, { source: 'stated' }])).toBe('stated');
    expect(worstSource([{ source: 'measured' }, { source: 'estimated', constant: true }])).toBe('measured');
  });
  it('adds lines only in the same unit, and says the month factor', () => {
    const mk = (l: string, r: number, s: 'measured' | 'estimated') => lostFromStops({ id: l, line: l, stopsPerShift: 50, minutesPerStop: 1, shifts: 2, ratePerMin: r, daysPerWeek: 5, sources: { ...stated, rate: s } }).week;
    const ac = sumCalcs('ac', 'Lost a week, lines A and C', [mk('A', 41, 'measured'), mk('C', 28, 'measured')]);
    expect(ac.result).toBe(34500);
    const all = sumCalcs('all-week', 'Lost a week, all lines', [mk('A', 41, 'measured'), mk('B', 35, 'estimated'), mk('C', 28, 'measured')]);
    expect(all.result).toBe(52000);
    expect(all.source).toBe('estimated');
    const month = perMonth(all);
    expect(month.result).toBeCloseTo(52000 * WEEKS_PER_MONTH, 6);
    expect(month.label).toBe('Lost a month, all lines');
    expect(month.unit).toBe('packs a month');
    expect(month.assumptions.join(' ')).toMatch(/4\.33 weeks a month/);
    const day = lostFromStops({ id: 'x', line: 'X', stopsPerShift: 1, minutesPerStop: 1, shifts: 1, ratePerMin: 1, daysPerWeek: 1, sources: { ...stated, rate: 'stated' } }).day;
    expect(() => sumCalcs('bad', 'bad', [all, day])).toThrow(/adds/);
  });
  it('refuses a figure that is not a number', () => {
    expect(() => makeCalc({ id: 'n', label: 'nothing', inputs: [], formula: '', result: Number.NaN, unit: 'kg' })).toThrow();
  });
});

describe('capability, in plain English', () => {
  it('reads Cp good with Cpk low as off-centre, never as good', () => {
    const r = readCapability(1.33, 0.43);
    expect(r.verdict).toBe('off-centre');
    expect(r.plain).toMatch(/centring problem, not a good result/);
  });
  it('reads Cp and Cpk low together as too much variation', () => {
    expect(readCapability(0.37, 0.36).verdict).toBe('spread');
    expect(readCapability(0.66, 0.5).verdict).toBe('spread-and-off-centre');
    expect(readCapability(1.6, 1.5).verdict).toBe('capable');
  });
  it('works Cp and Cpk from the screen’s own mean, SD and limits, and checks the screen', () => {
    const c = cpCpk({ mean: 891.9, sd: 15.55, lsl: 875, usl: 910 });
    expect(c.cp).toBeCloseTo(0.375, 3);
    expect(c.cpk).toBeCloseTo(0.362, 3);
    expect(capabilityAgrees({ cp: 0.37, cpk: 0.36 }, { mean: 891.9, sd: 15.55, lsl: 875, usl: 910 })).toBe(true);
    expect(capabilityAgrees({ cp: 1.2, cpk: 0.36 }, { mean: 891.9, sd: 15.55, lsl: 875, usl: 910 })).toBe(false);
    expect(() => cpCpk({ mean: 1, sd: 0, lsl: 0, usl: 2 })).toThrow();
  });
});

describe('giveaway', () => {
  it('is (mean − target) × pieces', () => {
    const g = giveawayFromMean({ id: 'g', label: 'Divider giveaway', meanG: 892.1, targetG: 890, count: 4759, sources: { mean: 'measured', target: 'measured', count: 'measured' } });
    expect(g.result).toBeCloseTo(9.99, 2);
    expect(g.unit).toBe('kg');
    expect(piecesWorth('p', 'in pieces', g, 890, 'measured').result).toBeCloseTo(11.23, 2);
  });
  it('from an overweight count and its kg, is kg − count × target — never kg ÷ target', () => {
    const g = giveawayFromOverweights({ id: 'o', label: 'Excess on the overweights', count: 149, totalKg: 136.4, targetG: 890, source: 'measured' });
    expect(g.result).toBeCloseTo(3.79, 2);
    expect(136.4 / 0.89).toBeCloseTo(153.3, 1); /* the wrong "153 free pieces" */
  });
  it('flags a kg overweight that is really the total mass of the pieces', () => {
    const m = totalMassCheck({ count: 149, kg: 136.4, targetG: 890 });
    expect(m.totalMass).toBe(true);
    expect(m.expectedTotalKg).toBeCloseTo(132.61, 2);
    expect(m.message).toMatch(/total weight/);
    expect(totalMassCheck({ count: 149, kg: 3.8, targetG: 890 }).totalMass).toBe(false);
  });
});
