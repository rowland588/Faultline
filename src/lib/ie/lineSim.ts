/* LINE SIMULATION — two machines, one buffer, many shifts (FC-047).
 *
 * A minute at a time. While a machine is up it fails with chance 1 / MTBF.
 * A repair is drawn from an exponential distribution around the MTTR.
 * The first machine fills the buffer; the second empties it. That is the output.
 * The shift is repeated. The answer is the mean and the spread, never one run.
 * The same seed repeats the same range. This is not a whole factory. */

export interface SimMachine {
  /** Packs a minute while it is running. */
  rate: number;
  /** Mean minutes between its own stops, counted only while it is up. */
  mtbf: number;
  /** Mean minutes a stop lasts. */
  mttr: number;
}

export interface LineSimIn {
  minutes: number;
  /** Packs that can sit between the two machines. Zero means nothing can sit. */
  buffer: number;
  first: SimMachine;
  second: SimMachine;
  runs: number;
  seed: number;
}

export interface LineSimOut {
  runs: number;
  seed: number;
  mean: number;
  /** Sample standard deviation. Zero when every shift made the same. */
  sd: number;
  p10: number;
  p90: number;
  /** What the second machine would make if neither ever stopped and it were never waiting. */
  ceiling: number;
  /** Minutes a shift the first machine was up but the buffer was full, on average. */
  blocked: number;
  /** Minutes a shift the second machine was up but the buffer was empty, on average. */
  starved: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function exponential(rng: () => number, mean: number): number {
  return -mean * Math.log(Math.max(rng(), 1e-12));
}

function quantile(sorted: number[], p: number): number {
  const i = Math.round(p * (sorted.length - 1));
  return sorted[Math.min(sorted.length - 1, Math.max(0, i))];
}

interface Shift { out: number; blocked: number; starved: number }

function oneShift(input: LineSimIn, rng: () => number): Shift {
  let buffer = 0;
  let out = 0;
  let blocked = 0;
  let starved = 0;
  let up1 = true;
  let up2 = true;
  let left1 = 0;
  let left2 = 0;
  for (let m = 0; m < input.minutes; m++) {
    if (up1 && rng() < 1 / input.first.mtbf) {
      up1 = false;
      left1 = Math.max(1, Math.round(exponential(rng, input.first.mttr)));
    }
    if (up2 && rng() < 1 / input.second.mtbf) {
      up2 = false;
      left2 = Math.max(1, Math.round(exponential(rng, input.second.mttr)));
    }
    if (!up1) { left1 -= 1; up1 = left1 <= 0; }
    if (!up2) { left2 -= 1; up2 = left2 <= 0; }
    const room = Math.max(0, input.buffer - buffer);
    const made1 = up1 ? Math.min(input.first.rate, room) : 0;
    if (up1 && made1 < input.first.rate) blocked += 1;
    buffer += made1;
    const made2 = up2 ? Math.min(input.second.rate, buffer) : 0;
    if (up2 && made2 < input.second.rate) starved += 1;
    buffer -= made2;
    out += made2;
  }
  return { out, blocked, starved };
}

/** Many shifts. Same seed, same range. */
export function lineSim(input: LineSimIn): LineSimOut {
  const rng = mulberry32(input.seed);
  const shifts: Shift[] = [];
  for (let i = 0; i < input.runs; i++) shifts.push(oneShift(input, rng));
  const outs = shifts.map(s => s.out).sort((a, b) => a - b);
  const mean = outs.reduce((a, b) => a + b, 0) / outs.length;
  const variance = outs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, outs.length - 1);
  const avg = (pick: (s: Shift) => number) => shifts.reduce((a, s) => a + pick(s), 0) / shifts.length;
  return {
    runs: input.runs,
    seed: input.seed,
    mean,
    sd: outs.length < 2 ? 0 : Math.sqrt(variance),
    p10: quantile(outs, 0.1),
    p90: quantile(outs, 0.9),
    ceiling: input.second.rate * input.minutes,
    blocked: avg(s => s.blocked),
    starved: avg(s => s.starved),
  };
}
