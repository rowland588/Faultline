import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLossShiftCsv } from '../importShiftCsv';
import { probeLossShift } from '../detectShift';
import { runLossEngine } from '../runLossEngine';
import { FIXTURE_V32_EXPECT, FIXTURE_V32_INPUT } from '../fixtureV32';

const fixtureCsv = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../../scripts/fixtures/loss-engine-v32-shift.csv'), 'utf8');

describe('loss engine CSV import', () => {
  it('retains recorded zero output and zero minutes for a named loss, and refuses absent figures', () => {
    const csv = 'row_type,sigma_minutes,good_packs,family,minutes,label,reason_code\nfact,400,0,,,,\nledger,,,efficiency,0,Guide jam,jam';
    const parsed = parseLossShiftCsv(csv);
    expect(probeLossShift(csv).ok).toBe(true);
    expect(parsed.facts.goodPacks).toBe(0);
    expect(parsed.ledger).toMatchObject([{ reasonCode: 'jam', minutes: 0 }]);
    expect(probeLossShift(csv.replace('400,0', '400,')).ok).toBe(false);
    expect(probeLossShift(csv.replace('efficiency,0', 'efficiency,')).ok).toBe(false);
    expect(probeLossShift(csv.replace('efficiency,0', 'efficiency,-1')).ok).toBe(false);
  });
  it('parses §2.2 fixture and runs to the same money and OEE', () => {
    const p = parseLossShiftCsv(fixtureCsv);
    expect(p.refused).toEqual([]);
    expect(p.facts.sigmaMinutes).toBe(480);
    expect(p.facts.breaksMinutes).toBe(30);
    expect(p.facts.plannedCoMinutes).toBe(50);
    expect(p.facts.goodPacks).toBe(10_047);
    expect(p.facts.rejectPacks).toBe(153);
    expect(p.facts.ratePerMin).toBe(40);
    expect(p.ledger.length).toBe(9);
    const overrun = p.ledger.find(r => r.reasonCode === 'overrun');
    expect(overrun?.minutes).toBe(30);
    expect(p.ledger.find(r => r.reasonCode === 'unaccounted')?.minutes).toBe(5);
    const r = runLossEngine({
      sigmaMinutes: p.facts.sigmaMinutes,
      goodPacks: p.facts.goodPacks,
      rejectPacks: p.facts.rejectPacks,
      economics: { ...FIXTURE_V32_INPUT.economics, ratePerMin: p.facts.ratePerMin ?? FIXTURE_V32_INPUT.economics.ratePerMin },
      ledger: p.ledger,
      structure: {
        breaksMinutes: p.facts.breaksMinutes,
        plannedChangeoverMinutes: p.facts.plannedCoMinutes,
        plannedCleanMinutes: p.facts.plannedCleanMinutes,
      },
    });
    expect(r.oee).toBe(FIXTURE_V32_EXPECT.oee);
    expect(r.money.idleLabourPence).toBe(FIXTURE_V32_EXPECT.idleLabourPence);
    expect(r.money.contributionPence).toBe(FIXTURE_V32_EXPECT.contributionPence);
    expect(r.money.scrapPence).toBe(FIXTURE_V32_EXPECT.scrapPence);
  });

  it('accepts a shift that made zero good packs', () => {
    const p = parseLossShiftCsv('sigma_minutes,good_packs\n480,0\n');
    expect(p.refused).toEqual([]);
    expect(p.facts.goodPacks).toBe(0);
    expect(p.facts.sigmaMinutes).toBe(480);
  });

  it('refuses a file that has no good packs column', () => {
    const p = parseLossShiftCsv('sigma_minutes,minutes\n480,12\n');
    expect(p.refused.some(r => /good_packs/.test(r))).toBe(true);
    expect(p.facts.goodPacks).toBe(0);
  });
});