import { describe, expect, it } from 'vitest';
import { lineSim } from '../lineSim';

const quiet = { rate: 4, mtbf: 1e12, mttr: 1 };

describe('a line of two machines', () => {
  it('makes the downstream rate every minute when nothing stops and the buffer can hold the difference', () => {
    const r = lineSim({ minutes: 10, buffer: 20, first: { rate: 5, mtbf: 1e12, mttr: 1 }, second: quiet, runs: 30, seed: 1 });
    expect(r.mean).toBe(40);
    expect(r.sd).toBe(0);
    expect(r.p10).toBe(40);
    expect(r.p90).toBe(40);
    expect(r.ceiling).toBe(40);
  });

  it('makes nothing when nothing can sit between them', () => {
    const r = lineSim({ minutes: 10, buffer: 0, first: { rate: 5, mtbf: 1e12, mttr: 1 }, second: quiet, runs: 5, seed: 1 });
    expect(r.mean).toBe(0);
  });

  it('repeats the same range for the same seed, and a larger buffer does not make less', () => {
    const base = { minutes: 120, first: { rate: 100, mtbf: 40, mttr: 6 }, second: { rate: 90, mtbf: 50, mttr: 8 }, runs: 40, seed: 3 };
    const small = lineSim({ ...base, buffer: 0 });
    const again = lineSim({ ...base, buffer: 0 });
    const large = lineSim({ ...base, buffer: 2000 });
    expect(again.mean).toBe(small.mean);
    expect(large.mean).toBeGreaterThan(small.mean);
    expect(large.mean).toBeLessThanOrEqual(large.ceiling);
    expect(large.sd).toBeGreaterThan(0);
  });
});
