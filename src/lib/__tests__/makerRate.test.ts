/* A published rate stays the maker's until the labelled card is confirmed. Conversion is exact. */
import { describe, expect, it } from 'vitest';
import { fileCarriesRate, lossReport, type ImmediateSheet } from '../immediate/lossReport';
import { MAKER_RATE_LABEL, machineMatches, makerRateCardText, pickMakerRate, pickedMaker, toPacksPerMin, type MakerRate } from '../makerRate';
import { nameOnlyStart, nextOnboardingQuestion, researchScope } from '../../colleague/onboarding';

const row = (over: Partial<MakerRate> = {}): MakerRate => ({
  id: 'm1', maker: 'Ilapak', model: 'Delta 200', ratedSpeed: 7200, unit: 'units/hr', packsPerMin: 120,
  sourceUrl: 'https://maker.example/delta-200', pageTitle: 'Delta 200 specifications', foundOn: '2026-12-06',
  confirmed: false, appliedLineIds: [], updatedAt: 2, ...over,
});

const sheet = (columns: string[], rows: ImmediateSheet['rows']): ImmediateSheet => ({
  name: 'Output', columns: columns.map(name => ({ name })), rows,
});

describe('unit conversion', () => {
  it('converts a count by the minute, the hour and the second', () => {
    expect(toPacksPerMin(120, 'packs/min')).toBe(120);
    expect(toPacksPerMin(120, 'packs a minute')).toBe(120);
    expect(toPacksPerMin(7200, 'units/hr')).toBe(120);
    expect(toPacksPerMin(2, 'pieces per second')).toBe(120);
    expect(toPacksPerMin(90, 'ppm')).toBe(90);
    expect(toPacksPerMin(40, 'bags/min')).toBe(40);
    expect(toPacksPerMin(60, 'cases/hr')).toBe(1);
    expect(toPacksPerMin(30, 'trays/min')).toBe(30);
    expect(toPacksPerMin(120, 'bottles/hr')).toBe(2);
    expect(toPacksPerMin(15, 'cartons a minute')).toBe(15);
    expect(toPacksPerMin(90, 'jars per min')).toBe(90);
    expect(toPacksPerMin(180, 'tubs/hour')).toBe(3);
    expect(toPacksPerMin(12, 'items/min')).toBe(12);
    expect(toPacksPerMin(600, 'cans per hour')).toBe(10);
  });

  it('does not invent a conversion for a unit that is not a count', () => {
    expect(toPacksPerMin(40, 'cycles/min')).toBeUndefined();
    expect(toPacksPerMin(40, 'metres/min')).toBeUndefined();
    expect(toPacksPerMin(0, 'packs/min')).toBeUndefined();
    expect(toPacksPerMin(40, 'fast')).toBeUndefined();
  });
});

describe('matching a line’s machine', () => {
  it('matches the model, and keeps the maker when both are named', () => {
    expect(machineMatches(row(), { name: 'Wrapper', model: 'Delta 200', maker: 'Ilapak' })).toBe(true);
    expect(machineMatches(row(), { name: 'Delta 200' })).toBe(true);
    expect(machineMatches(row(), { name: 'Wrapper', model: 'Delta 200', maker: 'Bosch' })).toBe(false);
    expect(machineMatches(row({ model: 'ABC' }), { name: 'ABC' })).toBe(true);
    expect(pickMakerRate([row(), row({ id: 'other', model: 'Other', packsPerMin: 10 })], [{ name: 'Delta 200' }])?.id).toBe('m1');
    expect(pickMakerRate([row()], [])).toBeUndefined();
  });

  it('does not match a machine name shorter than three characters', () => {
    expect(machineMatches(row(), { name: 'De' })).toBe(false);
    expect(machineMatches(row(), { name: 'A', model: 'De' })).toBe(false);
    expect(machineMatches(row({ model: 'L2' }), { name: 'L2', model: 'L2' })).toBe(false);
  });

  it('prefers the slowest confirmed machine and names it', () => {
    const fast = row({ id: 'fast', packsPerMin: 120, confirmed: true, updatedAt: 9 });
    const slow = row({ id: 'slow', maker: 'Ishida', model: 'Mini', packsPerMin: 40, confirmed: true, updatedAt: 1 });
    const machines = [{ name: 'Wrapper', model: 'Delta 200' }, { name: 'Bagger', model: 'Mini' }];
    const picked = pickedMaker([fast, slow], machines);
    expect(picked?.rate.id).toBe('slow');
    expect(picked?.bottleneck).toContain('Bagger');
    expect(picked?.bottleneck).toContain('slowest confirmed machine');
    expect(picked?.bottleneck).toContain('40 packs a minute');
    const onlyConfirmed = pickMakerRate([
      row({ id: 'unconfirmed', maker: 'Ishida', model: 'Mini', packsPerMin: 10, confirmed: false, updatedAt: 20 }),
      fast,
    ], machines);
    expect(onlyConfirmed?.id).toBe('fast');
  });
});

describe('the loss report', () => {
  const plain = sheet(['Shift length', 'Good'], [[480, 4000]]);

  it('does not use a maker rate unless the line was given one after confirm', () => {
    const before = lossReport({ fileName: 'week.csv', sheets: [plain] });
    expect(before.text).not.toContain(MAKER_RATE_LABEL);
    expect(before.text).toContain('a rate, or Line economics');
    expect(fileCarriesRate({ fileName: 'week.csv', sheets: [plain] })).toBe(false);
  });

  it('labels OEE performance from the maker once that rate is the line’s', () => {
    const after = lossReport({
      fileName: 'week.csv', sheets: [plain],
      line: { packsPerMin: 10, rateBasis: 'maker', makerTitle: 'Delta 200 specifications' },
    });
    expect(after.text).toContain(MAKER_RATE_LABEL);
    expect(after.text).toContain("OEE performance is based on the maker's published rate.");
    expect(after.text).toContain('Delta 200 specifications');
  });

  it('leaves a file rate and Line economics as they were', () => {
    const rated = sheet(['Shift length', 'Good', 'Ideal rate'], [[480, 4000, 8]]);
    const fromFile = lossReport({
      fileName: 'week.csv', sheets: [rated],
      line: { packsPerMin: 10, rateBasis: 'maker', makerTitle: 'Delta 200 specifications' },
    });
    expect(fileCarriesRate({ fileName: 'week.csv', sheets: [rated] })).toBe(true);
    expect(fromFile.text).toContain('Ideal rate');
    expect(fromFile.text).not.toContain("OEE performance is based on the maker's published rate.");
    const economics = lossReport({ fileName: 'week.csv', sheets: [plain], line: { packsPerMin: 12 } });
    expect(economics.text).toContain('from Line economics');
    expect(economics.text).not.toContain(MAKER_RATE_LABEL);
  });
});

describe('the card', () => {
  it('uses the exact label and shows the page', () => {
    const text = makerRateCardText({ ...row(), effect: "OEE performance is based on the maker's published rate." });
    expect(text.startsWith(MAKER_RATE_LABEL)).toBe(true);
    expect(text).toContain('7200 units/hr');
    expect(text).toContain('120 packs a minute');
    expect(text).toContain('https://maker.example/delta-200');
    expect(text).toContain('No changes nothing');
  });

  it('says plainly when the unit does not convert', () => {
    const text = makerRateCardText({ ...row(), unit: 'cycles/min', ratedSpeed: 40, packsPerMin: undefined });
    expect(text.startsWith(MAKER_RATE_LABEL)).toBe(true);
    expect(text).toContain('“cycles/min” does not convert to packs a minute');
    expect(text).toContain('not written as the line\'s rate');
    expect(text).not.toContain('Yes writes this');
  });
});

describe('guided onboarding', () => {
  it('a name alone asks a question and does not open a search of the mix', () => {
    const start = nameOnlyStart('North Bakery');
    expect(start.searchSpree).toBe(false);
    expect(start.question).toBe('Which products does this site make?');
    expect(start.lightCompany).toBe(true);
    expect(researchScope({ name: 'North Bakery', products: [], machines: [], lines: [] })).toEqual({ lightCompany: true, products: [], machines: [] });
  });

  it('research stays on the products and machines he named, then asks the next fact', () => {
    const named = { name: 'North Bakery', products: ['loaves'], machines: [{ maker: 'Ilapak', model: 'Delta 200' }], lines: [], what: '' };
    expect(researchScope(named)).toEqual({ lightCompany: false, products: ['loaves'], machines: [{ maker: 'Ilapak', model: 'Delta 200' }] });
    expect(nextOnboardingQuestion(named)).toBe('What does the business actually do at this site?');
    expect(nextOnboardingQuestion({ ...named, what: 'It bakes and packs loaves.' })).toBeNull();
  });
});
