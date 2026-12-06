/* A MAKER'S PUBLISHED RATE (6 December 2026). The number is copied from the cited page, or read back from this store.
 * It is never estimated. It is not the factory's rate until the owner confirms the card labelled MAKER_RATE_LABEL. */

export const MAKER_RATE_LABEL = "the maker's published rate, not the factory's actual rate";

export interface MakerRate {
  id: string;
  maker: string;
  model: string;
  /** The number on the page, unchanged. */
  ratedSpeed: number;
  /** The unit on the page, as published ("packs/min", "units/hr"). */
  unit: string;
  /** Packs a minute when the unit converts. Absent when it does not. */
  packsPerMin?: number;
  conditions?: string;
  sourceUrl: string;
  pageTitle: string;
  /** The day it was found, YYYY-MM-DD. */
  foundOn: string;
  confirmed: boolean;
  confirmedOn?: string;
  appliedLineIds: string[];
  updatedAt: number;
}

export interface MachineRef {
  name: string;
  model?: string;
  maker?: string;
}

const fold = (s: string): string => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9/+]+/g, ' ').replace(/\s+/g, ' ').trim();
const key = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Packs a minute when the published unit is a count per second, minute or hour.
 *  Counts: packs, units, pieces, bags, cases, trays, bottles, cartons, jars, tubs, items, cans.
 *  Anything else stays unconverted — the card says so, and the number is not written as the line's rate. */
export function toPacksPerMin(value: number, unit: string): number | undefined {
  if (!Number.isFinite(value) || value <= 0) return undefined;
  const u = fold(unit);
  const perSec = /(?:\/|\bper\b|\ba\b)\s*(?:s|sec|secs|second|seconds)\b/.test(u);
  const perHour = /(?:\/|\bper\b|\ba\b)\s*(?:h|hr|hrs|hour|hours)\b/.test(u) || /\b(?:uph|pph)\b/.test(u);
  const perMin = !perSec && !perHour && (/(?:\/|\bper\b|\ba\b)\s*(?:m|min|mins|minute|minutes)\b/.test(u) || /\bppm\b/.test(u));
  if (!perSec && !perHour && !perMin) return undefined;
  const count = /\b(?:packs?|units?|pieces?|pcs|bags?|cases?|trays?|bottles?|cartons?|jars?|tubs?|items?|cans?)\b/.test(u) || /\b(?:ppm|pph|uph)\b/.test(u);
  if (!count) return undefined;
  const per = perSec ? value * 60 : perHour ? value / 60 : value;
  const rounded = Math.round(per * 1000) / 1000;
  return rounded > 0 ? rounded : undefined;
}

/** Said on the card when the published unit cannot become packs a minute. */
export function unitNotPacks(unit: string): string {
  return `“${unit}” does not convert to packs a minute. It stays the maker's figure and is not written as the line's rate.`;
}

export function makerKnownQuote(ratedSpeed: number, unit: string): string {
  return `${ratedSpeed} ${unit}. ${MAKER_RATE_LABEL}`;
}

export function machineMatches(record: { maker: string; model: string }, machine: MachineRef): boolean {
  const model = key(record.model);
  if (model.length < 2) return false;
  /* The machine's own name or model has to be at least three characters. A one- or two-letter name must not
   * match the inside of a longer model ("De" inside "Delta"). */
  const names = [machine.model, machine.name].map(s => (s ? key(s) : '')).filter(n => n.length >= 3);
  const hit = names.some(n => n === model || (model.length >= 4 && (n.includes(model) || model.includes(n))));
  if (!hit) return false;
  const maker = key(record.maker);
  const theirs = machine.maker ? key(machine.maker) : '';
  if (maker && theirs && maker !== theirs && !maker.includes(theirs) && !theirs.includes(maker)) return false;
  return true;
}

export interface PickedMaker {
  rate: MakerRate;
  /** Set when more than one confirmed machine on the line matched. Names the slowest. */
  bottleneck?: string;
}

function machineLabel(rate: MakerRate, machines: readonly MachineRef[]): string {
  const machine = machines.find(m => machineMatches(rate, m));
  const name = machine?.name?.trim();
  const detail = `${rate.maker} ${rate.model}`.trim();
  if (!name || name.toLowerCase() === rate.model.toLowerCase()) return detail;
  return `${name} (${detail})`;
}

/** The record that matches a machine on the line, and which machine when several confirmed ones do.
 *  Several confirmed matches: the slowest, the line's bottleneck. Otherwise a confirmed record, then the newest. */
export function pickedMaker(records: readonly MakerRate[], machines: readonly MachineRef[], found?: MakerRate): PickedMaker | undefined {
  const pool = found ? [found, ...records.filter(r => r.id !== found.id)] : [...records];
  const hits = pool.filter(r => (r.packsPerMin ?? 0) > 0 && machines.some(m => machineMatches(r, m)));
  if (!hits.length) return undefined;
  const confirmed = hits.filter(r => r.confirmed);
  if (confirmed.length >= 2) {
    const sorted = [...confirmed].sort((a, b) => (a.packsPerMin ?? 0) - (b.packsPerMin ?? 0) || b.updatedAt - a.updatedAt);
    const rate = sorted[0];
    return {
      rate,
      bottleneck: `The bottleneck is ${machineLabel(rate, machines)}, the slowest confirmed machine on the line, at ${rate.packsPerMin} packs a minute.`,
    };
  }
  hits.sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || b.updatedAt - a.updatedAt);
  return { rate: hits[0] };
}

/** The record that matches a machine on the line. A figure just found is considered with the stored ones. */
export function pickMakerRate(records: readonly MakerRate[], machines: readonly MachineRef[], found?: MakerRate): MakerRate | undefined {
  return pickedMaker(records, machines, found)?.rate;
}

export function makerRateCardText(r: Pick<MakerRate, 'maker' | 'model' | 'ratedSpeed' | 'unit' | 'packsPerMin' | 'conditions' | 'pageTitle' | 'sourceUrl'> & { effect?: string }): string {
  const lines = [
    MAKER_RATE_LABEL,
    `${r.maker} ${r.model}: ${r.ratedSpeed} ${r.unit}.`,
  ];
  if (r.packsPerMin != null && r.packsPerMin !== r.ratedSpeed) lines.push(`That is ${r.packsPerMin} packs a minute.`);
  if (r.conditions) lines.push(r.conditions);
  lines.push(r.pageTitle, r.sourceUrl);
  if (r.packsPerMin == null) {
    lines.push(unitNotPacks(r.unit));
    return lines.join('\n');
  }
  if (r.effect) lines.push(r.effect);
  lines.push('Yes writes this as the line’s ideal rate and runs the report again. No changes nothing.');
  return lines.join('\n');
}

/** One line the card can be confirmed onto, with the rate that matched a machine on it. */
export interface MakerLineChoice {
  id: string;
  name: string;
  recordId?: string;
  maker: string;
  model: string;
  ratedSpeed: number;
  unit: string;
  packsPerMin: number;
  conditions?: string;
  sourceUrl: string;
  pageTitle: string;
  foundOn: string;
}

/** The confirm card on a loss-report turn. Yes is the only path that writes the line.
 *  lineId is absent when the file was dropped with no line: the card asks which line, and nothing is written until one is named and confirmed. */
export interface MakerRateAsk {
  lineId?: string;
  lineName?: string;
  lineChoices?: MakerLineChoice[];
  fileId: string;
  recordId?: string;
  maker: string;
  model: string;
  ratedSpeed: number;
  unit: string;
  packsPerMin: number;
  conditions?: string;
  sourceUrl: string;
  pageTitle: string;
  foundOn: string;
  effect: string;
  /** The customer the columns were confirmed against, so the report is read again the same way. */
  customer?: string;
  /** The column the person confirmed, so the re-run uses it. */
  force?: { role: string; column: string; sheet: string };
  answer?: 'yes' | 'no';
}

/** Sentences from a shadow report that say what confirming would do to OEE. */
export function effectOf(reportText: string): string {
  const keep = reportText.split('\n').filter(l => /OEE |performance |maker's published rate|packs short/i.test(l));
  return keep.join('\n');
}
