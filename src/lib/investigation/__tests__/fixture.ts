/* An example investigation for the tests — example figures, not a real site. */
import type { Investigation } from '../model';
import { applyExtraction } from '../extract';
import { investigationFromWalk, type WalkLine } from '../fromWalk';

const T = (m: number) => Date.UTC(2026, 11, 10, 9, m);
export const exampleLines: WalkLine[] = [
  { at: T(0), kind: 'said', text: 'Sack tip: the scales are skipped because they are slow.' },
  { at: T(5), kind: 'said', text: 'Now in mixing: one person feeds three mixers. "I cut corners because I have to."' },
  { at: T(10), kind: 'said', text: 'Upstairs at the divider, Line A: underweights go into a red bin and the line stops 50 times a shift, about 1 minute each.' },
  { at: T(11), kind: 'photo', text: 'Divider checkweigher screen', blobKey: 'blob-1', read: 'Target 890 g, mean 892.1 g, Cp 0.37.' },
  { at: T(12), kind: 'photo', text: 'Red reject bin', blobKey: 'blob-2' },
  { at: T(20), kind: 'said', text: 'Floor 4, the prover on Line C is at 37°C — not sure why, find out with the shift?' },
  { at: T(30), kind: 'said', text: 'Packing: we need to re-centre the checkweigher by Friday.' },
];
export function example(): Investigation {
  const base = investigationFromWalk(exampleLines, { id: 'ex', place: 'Example area', audience: 'out' });
  return applyExtraction(base, {
    stops: [
      { line: 'A', stopsPerShift: 50, minutesPerStop: 1, shifts: 2, ratePerMin: 41, daysPerWeek: 5, rateSource: 'measured' },
      { line: 'B', stopsPerShift: 50, minutesPerStop: 1, shifts: 2, ratePerMin: 35, daysPerWeek: 5, rateSource: 'estimated' },
    ],
    giveaway: [{ label: 'Divider giveaway', targetG: 890, meanG: 892.1, count: 4759, source: 'measured' }, { label: 'Overweights', targetG: 890, overweightCount: 149, overweightKg: 136.4 }],
    capability: [{ label: 'Divider', cp: 0.37, cpk: 0.36 }, { label: 'Packing', cp: 1.33, cpk: 0.43 }],
    target: { title: 'Divider: hold the weight', why: 'The divider runs at Cp 0.37.', stage: 'divider' },
    chain: [{ stage: 'Mixing', cause: 'Corners cut', effect: 'uneven dough' }, { stage: 'Divider', cause: 'Weight not held', effect: 'stops' }],
  });
}
