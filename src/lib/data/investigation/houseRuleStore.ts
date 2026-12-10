/* The house rules, kept on this device (IndexedDB, the app's own meta store — as the rest of a walk is). Read once, then held. */
import { getDB } from '../../../db/core';
import { withRule, type HouseRule } from './houseRules';

const KEY = 'report.houseRules';
let held: HouseRule[] | undefined;
const clean = (v: unknown): HouseRule[] => (Array.isArray(v) ? v.filter((r): r is HouseRule => !!r && typeof r === 'object' && typeof (r as HouseRule).id === 'string' && typeof (r as HouseRule).text === 'string') : []);

/** The rules, read from this device the first time. */
export async function loadHouseRules(): Promise<HouseRule[]> {
  if (held) return held;
  let got: HouseRule[];
  try { got = clean(await (await getDB()).get('meta', KEY)); } catch { got = []; }
  held ??= got;
  return held;
}
/** The rules as held now — empty until loaded (AI Mode loads them when it opens). */
export const houseRulesNow = (): HouseRule[] => held ?? [];
export async function addHouseRule(r: { id: string; text: string }, at: number): Promise<HouseRule[]> {
  const next = withRule(await loadHouseRules(), r, at);
  held = next;
  await (await getDB()).put('meta', next, KEY);
  return next;
}
export async function dropHouseRule(id: string): Promise<HouseRule[]> {
  const next = (await loadHouseRules()).filter(r => r.id !== id);
  held = next;
  await (await getDB()).put('meta', next, KEY);
  return next;
}
