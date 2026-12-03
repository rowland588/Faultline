/* LINE SIMULATION — two machines, one buffer, many shifts (FC-047).
 * The range is the answer. One shift is not. */
import { lineSim } from '../../../lib/ie/lineSim';
import { fmt } from '../format';
import type { CalcDef, Values } from '../types';

const num = (v: Values, id: string): number => v[id] as number;
const called = (v: Values, id: string, fallback: string) => (typeof v[id] === 'string' && v[id].trim() ? (v[id] as string).trim() : fallback);
const packs = (n: number) => fmt(n, 0);

const def: CalcDef = {
  key: 'line-simulation',
  fc: 'FC-047',
  title: 'Line simulation',
  says: 'What a buffer is worth when both machines stop at random — a range over many shifts, not one lucky one',
  question: 'What will this buffer, or a faster second machine, really make in a shift?',
  group: 'Flow and lead time',
  see: [{ key: 'utilisation-variability', why: 'One station’s queue, before a whole line is simulated' }],
  inputs: [
    { id: 'minutes', label: 'Minutes in the shift', unit: 'minutes', kind: 'number', min: 1, max: 720, integer: true, help: 'The planned running minutes. Eight hours is 480. Do not include a break the line is not asked to run.' },
    { id: 'buffer', label: 'Packs that can sit between them', unit: 'packs', kind: 'number', min: 0, integer: true, help: 'Zero means nothing can sit, so the second machine only takes what was already there at the start of a minute.' },
    { id: 'runs', label: 'Shifts to run', unit: 'shifts', kind: 'number', min: 30, max: 500, integer: true, default: 200, chosen: 'Two hundred shifts. Thirty is the least that can be called a range. The same question run again uses the same seed.', help: 'More shifts tighten the range. They do not make it a measurement of your line.' },
    { id: 'seed', label: 'Seed', kind: 'number', min: 1, max: 999999, integer: true, default: 3, chosen: 'Seed 3, so the same inputs give the same range tomorrow.', help: 'Change it only to see whether the range moves.' },
    { id: 'name1', label: 'First machine', kind: 'text', optional: true, help: 'The one that fills the buffer.' },
    { id: 'rate1', label: 'First machine, while running', unit: 'packs a minute', kind: 'number', min: 1, help: 'Its speed with no stop in the minute. From the plate only if you have timed it.' },
    { id: 'mtbf1', label: 'First machine, minutes between stops', unit: 'minutes', kind: 'number', min: 1, help: 'The mean time between its own stops, counted while it is running. From timed stops, not a guess. Under a minute cannot be seen by this step.' },
    { id: 'mttr1', label: 'First machine, a stop lasts', unit: 'minutes', kind: 'number', min: 1, help: 'The mean repair. A stop is drawn at random around this, and counted in whole minutes.' },
    { id: 'name2', label: 'Second machine', kind: 'text', optional: true, help: 'The one that empties the buffer. Its packs are the line’s output.' },
    { id: 'rate2', label: 'Second machine, while running', unit: 'packs a minute', kind: 'number', min: 1, help: 'Its speed with no stop in the minute.' },
    { id: 'mtbf2', label: 'Second machine, minutes between stops', unit: 'minutes', kind: 'number', min: 1, help: 'The mean time between its own stops, while it is running.' },
    { id: 'mttr2', label: 'Second machine, a stop lasts', unit: 'minutes', kind: 'number', min: 1, help: 'The mean repair, drawn at random and counted in whole minutes.' },
  ],
  check() { return []; },
  compute(v) {
    const input = {
      minutes: num(v, 'minutes'), buffer: num(v, 'buffer'), runs: num(v, 'runs'), seed: num(v, 'seed'),
      first: { rate: num(v, 'rate1'), mtbf: num(v, 'mtbf1'), mttr: num(v, 'mttr1') },
      second: { rate: num(v, 'rate2'), mtbf: num(v, 'mtbf2'), mttr: num(v, 'mttr2') },
    };
    const r = lineSim(input);
    const first = called(v, 'name1', 'first machine');
    const second = called(v, 'name2', 'second machine');
    const sentence = `Over ${packs(input.runs)} shifts of ${packs(input.minutes)} minutes, the ${second} makes about ${packs(r.mean)} packs. Most shifts fall between ${packs(r.p10)} and ${packs(r.p90)}. If neither machine stopped, it could make ${packs(r.ceiling)}. The spread is where the stops landed, not a count from this line.`;
    const caps = [...new Set([0, Math.round(input.buffer / 2), input.buffer, input.buffer * 2])].sort((a, b) => a - b);
    const points = caps.map(buffer => [buffer, lineSim({ ...input, buffer }).mean] as [number, number]);
    const top = Math.max(r.ceiling, ...points.map(p => p[1]));
    return {
      verdict: `${packs(r.mean)} packs`,
      tone: 'n' as const,
      sentence,
      more: [
        `The ${first} is held for about ${fmt(r.blocked, 1)} minutes a shift because the buffer is full. The ${second} waits about ${fmt(r.starved, 1)} minutes because it is empty.`,
        `Seed ${packs(input.seed)}. The same inputs give this range again.`,
      ],
      tiles: [
        { k: 'A typical shift', v: packs(r.mean), of: `mean of ${packs(input.runs)} shifts`, n: r.mean, better: 'higher' as const, fmt: packs },
        { k: 'A low shift', v: packs(r.p10), of: 'about 1 in 10 shifts is at or below this', n: r.p10, better: 'higher' as const, fmt: packs },
        { k: 'A high shift', v: packs(r.p90), of: 'about 1 in 10 shifts is at or above this', n: r.p90, better: 'higher' as const, fmt: packs },
        { k: 'The spread', v: packs(r.sd), of: 'how far a shift typically sits from the mean', n: r.sd, better: 'lower' as const, fmt: packs },
        { k: 'If nothing stopped', v: packs(r.ceiling), of: `${packs(input.second.rate)} a minute for ${packs(input.minutes)} minutes`, n: r.ceiling },
        { k: 'Minutes waiting', v: fmt(r.starved, 1), of: `the ${second}, buffer empty`, n: r.starved, better: 'lower' as const, fmt: (n: number) => fmt(n, 1) },
      ],
      money: { missing: ['To estimate the gain per shift, multiply the extra packs you can sell compared with the current setup by the contribution per pack. Estimating payback also requires the cost of the change.'] },
      working: [
        { label: 'One minute', value: 'While a machine is up it stops with chance 1 ÷ the minutes between stops. A repair is drawn around the mean repair and counted in whole minutes.' },
        { label: 'The buffer', value: `${packs(input.buffer)} packs. The ${first} fills it at ${packs(input.first.rate)} a minute. The ${second} empties it at ${packs(input.second.rate)}.` },
        { label: 'The range', value: `${packs(input.runs)} shifts, seed ${packs(input.seed)}: mean ${packs(r.mean)}, low ${packs(r.p10)}, high ${packs(r.p90)}.` },
      ],
      caveats: [
        'Two machines and one buffer. A longer line, a changeover and a shared crew are not in this.',
        'Time moves a minute at a time. A stop shorter than a minute is counted as a minute, and two stops in the same minute are one.',
        'The times between stops are what you typed. They are not read from the stop log. A guess makes a precise-looking range.',
        'This is not a forecast of next shift. It is the spread of these times, landed at random.',
      ],
      picture: {
        title: 'What the buffer is worth',
        caption: 'The same stops, the same seed, and only the buffer changed. The height is the mean packs a shift.',
        x: { label: 'Packs that can sit', min: 0, max: Math.max(...caps, 1), ticks: [0, caps[caps.length - 1]], fmt: packs },
        y: { label: 'Packs a shift', min: 0, max: top || 1, ticks: [0, top || 1], fmt: packs },
        lines: [{ points, mark: 'brand' }],
        verticals: [],
        horizontals: [],
        dots: points.map(([x, y]) => ({ x, y, label: packs(y) })),
      },
      closing: `${packs(r.mean)} packs in a typical shift, most of them between ${packs(r.p10)} and ${packs(r.p90)}, against ${packs(r.ceiling)} if nothing stopped.`,
    };
  },
  examples: [
    {
      name: 'A filler and a labeller, buffer 600, the knowledge-case times',
      source: 'scripts/knowledge/cases-capacity.py — two stations, time-stepped, MTBF 60 and 90, MTTR 4 and 6; figures from src/lib/ie/lineSim.ts seed 3, 200 shifts (the case used NumPy and 40 shifts, so the counts are this engine’s)',
      inputs: { minutes: 480, buffer: 600, runs: 200, seed: 3, name1: 'filler', rate1: 100, mtbf1: 60, mttr1: 4, name2: 'labeller', rate2: 90, mtbf2: 90, mttr2: 6 },
      expect: {
        verdict: '40,327 packs', tone: 'n',
        sentence: 'Over 200 shifts of 480 minutes, the labeller makes about 40,327 packs. Most shifts fall between 38,040 and 42,270. If neither machine stopped, it could make 43,200. The spread is where the stops landed, not a count from this line.',
        tiles: { 'A typical shift': '40,327', 'A low shift': '38,040', 'A high shift': '42,270', 'The spread': '1,745', 'If nothing stopped': '43,200', 'Minutes waiting': '8.8' },
      },
    },
    {
      name: 'A short shift with a small buffer',
      source: 'src/lib/ie/lineSim.ts seed 7, 80 shifts of 60 minutes — a second independent draw of the same engine',
      inputs: { minutes: 60, buffer: 30, runs: 80, seed: 7, name1: 'depositor', rate1: 20, mtbf1: 15, mttr1: 3, name2: 'wrapper', rate2: 18, mtbf2: 20, mttr2: 4 },
      expect: {
        verdict: '818 packs', tone: 'n',
        sentence: 'Over 80 shifts of 60 minutes, the wrapper makes about 818 packs. Most shifts fall between 648 and 1,002. If neither machine stopped, it could make 1,080. The spread is where the stops landed, not a count from this line.',
        tiles: { 'A typical shift': '818', 'A low shift': '648', 'A high shift': '1,002', 'The spread': '145', 'If nothing stopped': '1,080', 'Minutes waiting': '6.3' },
      },
    },
  ],
  refused: [
    { name: 'A time between stops shorter than the minute this steps', inputs: { minutes: 60, buffer: 10, runs: 30, seed: 1, rate1: 10, mtbf1: 0.5, mttr1: 2, rate2: 10, mtbf2: 30, mttr2: 2 }, blocked: 'must be at least' },
  ],
};

export default def;
