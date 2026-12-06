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

/** Packs a minute when the published unit is packs, units or pieces per second, minute or hour. Anything else stays unconverted. */
export function toPacksPerMin(value: number, unit: string): number | undefined {
  if (!Number.isFinite(value) || value <= 0) return undefined;
  const u = fold(unit);
  const perSec = /(?:\/|\bper\b|\ba\b)\s*(?:s|sec|secs|second|seconds)\b/.test(u);
  const perHour = /(?:\/|\bper\b|\ba\b)\s*(?:h|hr|hrs|hour|hours)\b/.test(u) || /\b(?:uph|pph)\b/.test(u);
  const perMin = !perSec && !perHour && (/(?:\/|\bper\b|\ba\b)\s*(?:m|min|mins|minute|minutes)\b/.test(u) || /\bppm\b/.test(u));
  if (!perSec && !perHour && !perMin) return undefined;
  const count = /\b(?:packs?|units?|pieces?|pcs)\b/.test(u) || /\b(?:ppm|pph|uph)\b/.test(u);
  if (!count) return undefined;
  const per = perSec ? value * 60 : perHour ? value / 60 : value;
  const rounded = Math.round(per * 1000) / 1000;
  return rounded > 0 ? rounded : undefined;
}

export function makerKnownQuote(ratedSpeed: number, unit: string): string {
  return `${ratedSpeed} ${unit}. ${MAKER_RATE_LABEL}`;
}

export function machineMatches(record: { maker: string; model: string }, machine: MachineRef): boolean {
  const model = key(record.model);
  if (model.length < 2) return false;
  const names = [machine.model, machine.name].map(s => (s ? key(s) : '')).filter(Boolean);
  const hit = names.some(n => n === model || (model.length >= 4 && (n.includes(model) || model.includes(n))));
  if (!hit) return false;
  const maker = key(record.maker);
  const theirs = machine.maker ? key(machine.maker) : '';
  if (maker && theirs && maker !== theirs && !maker.includes(theirs) && !theirs.includes(maker)) return false;
  return true;
}

/** The record that matches a machine on the line. A figure just found is considered with the stored ones. */
export function pickMakerRate(records: readonly MakerRate[], machines: readonly MachineRef[], found?: MakerRate): MakerRate | undefined {
  const pool = found ? [found, ...records.filter(r => r.id !== found.id)] : [...records];
  const hits = pool.filter(r => (r.packsPerMin ?? 0) > 0 && machines.some(m => machineMatches(r, m)));
  hits.sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || b.updatedAt - a.updatedAt);
  return hits[0];
}

export function makerRateCardText(r: Pick<MakerRate, 'maker' | 'model' | 'ratedSpeed' | 'unit' | 'packsPerMin' | 'conditions' | 'pageTitle' | 'sourceUrl'> & { effect?: string }): string {
  const lines = [
    MAKER_RATE_LABEL,
    `${r.maker} ${r.model}: ${r.ratedSpeed} ${r.unit}.`,
  ];
  if (r.packsPerMin != null && r.packsPerMin !== r.ratedSpeed) lines.push(`That is ${r.packsPerMin} packs a minute.`);
  if (r.conditions) lines.push(r.conditions);
  lines.push(r.pageTitle, r.sourceUrl);
  if (r.effect) lines.push(r.effect);
  lines.push('Yes writes this as the line’s ideal rate and runs the report again. No changes nothing.');
  return lines.join('\n');
}

/** The confirm card on a loss-report turn. Yes is the only path that writes the line. */
export interface MakerRateAsk {
  lineId: string;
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
  answer?: 'yes' | 'no';
}

/** Sentences from a shadow report that say what confirming would do to OEE. */
export function effectOf(reportText: string): string {
  const keep = reportText.split('\n').filter(l => /OEE |performance |maker's published rate|packs short/i.test(l));
  return keep.join('\n');
}
