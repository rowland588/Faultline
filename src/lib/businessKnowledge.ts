/* WHAT A BUSINESS IS (5 December 2026). The customer’s story keeps what the person confirmed: where it is, what it is,
 * what it makes, and the process in the order they said it. A step they did not say is not here. An earlier wording is
 * struck and kept. One customer’s record is never read as another’s. No new table: it lives on the story the customer
 * already has (facts.business). Pure. */
import type { ToolStudy } from './study';

export interface KeptLine { id: string; text: string; at: number; struck?: number }
export interface KeptStep extends KeptLine { order: number; product?: string }
export interface BusinessKnowledge { where?: KeptLine[]; what?: KeptLine[]; products: KeptLine[]; steps: KeptStep[] }
export interface BusinessKeep { where?: string; what?: string; products?: string[]; steps?: string[]; product?: string; replaceProcess?: boolean }

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const clip = (s: string, max: number) => s.trim().replace(/\s+/g, ' ').slice(0, max);
const live = <T extends { struck?: number }>(rows: readonly T[] | undefined): T[] => (rows ?? []).filter(r => !r.struck);
const last = (rows: readonly KeptLine[] | undefined): KeptLine | undefined => { const open = live(rows); return open.length ? open[open.length - 1] : undefined; };

export const businessOf = (story: Pick<ToolStudy, 'facts'> | undefined): BusinessKnowledge | undefined => {
  const b = story?.facts?.business;
  return b && typeof b === 'object' ? b : undefined;
};

export function hasKept(k: BusinessKnowledge | undefined): boolean {
  return !!(last(k?.where) || last(k?.what) || live(k?.products).length || live(k?.steps).length);
}

/** The record with what they just said added. The same words again change nothing. A new where or what strikes the old. */
export function applyBusiness(cur: BusinessKnowledge | undefined, keep: BusinessKeep, now: number, id: () => string): { knowledge: BusinessKnowledge; changes: string[] } {
  const knowledge: BusinessKnowledge = { where: [...(cur?.where ?? [])], what: [...(cur?.what ?? [])], products: [...(cur?.products ?? [])], steps: [...(cur?.steps ?? [])] };
  const changes: string[] = [];
  const put = (list: KeptLine[], text: string, max: number, label: string) => {
    const t = clip(text, max);
    if (!t) return;
    const had = last(list);
    if (had && key(had.text) === key(t)) return;
    if (had) { const i = list.findIndex(x => x.id === had.id); if (i >= 0) list[i] = { ...list[i], struck: now }; }
    list.push({ id: id(), text: t, at: now });
    changes.push(had ? `${label} is now “${t}” (was “${had.text}”, kept)` : `${label}: “${t}”`);
  };
  if (keep.where) put(knowledge.where ?? [], keep.where, 80, 'Where');
  if (keep.what) put(knowledge.what ?? [], keep.what, 300, 'What it is');
  const addProduct = (name: string) => {
    const t = clip(name, 80);
    if (!t || live(knowledge.products).some(p => key(p.text) === key(t))) return;
    knowledge.products.push({ id: id(), text: t, at: now });
    changes.push(`Product: “${t}”`);
  };
  for (const name of keep.products ?? []) addProduct(name);
  if (keep.product) addProduct(keep.product);
  const incoming = (keep.steps ?? []).map(s => clip(s, 240)).filter(Boolean);
  const product = keep.product ? clip(keep.product, 80) : '';
  const open = live(knowledge.steps).slice().sort((a, b) => a.order - b.order);
  const sameSteps = incoming.length > 0 && open.length === incoming.length && open.every((s, i) => key(s.text) === key(incoming[i]) && key(s.product ?? '') === key(product));
  /* the same process again, even as a correction, changes nothing; a correction with new words strikes the old and keeps it */
  if (keep.replaceProcess && incoming.length && !sameSteps) {
    knowledge.steps = knowledge.steps.map(s => (s.struck ? s : { ...s, struck: now }));
    if (open.length) changes.push('The earlier process is kept and struck');
  }
  if (!(sameSteps && keep.replaceProcess)) {
    let order = live(knowledge.steps).reduce((m, s) => Math.max(m, s.order), 0);
    const seen = new Set(live(knowledge.steps).map(s => `${key(s.product ?? '')}\u0000${key(s.text)}`));
    for (const text of incoming) {
      const mark = `${key(product)}\u0000${key(text)}`;
      if (seen.has(mark)) continue;
      seen.add(mark);
      order += 1;
      knowledge.steps.push({ id: id(), text, at: now, order, ...(product ? { product } : {}) });
      changes.push(`Step ${order}: “${text}”`);
    }
  }
  return { knowledge, changes };
}

/** What Luna is told. `ask` is a new customer with a visit in hand and no line yet — then the first gap is named, and only that. */
export function businessSaid(client: string, k: BusinessKnowledge | undefined, o: { site?: string; ask?: boolean } = {}): string {
  const where = last(k?.where)?.text || o.site?.trim() || '';
  const what = last(k?.what)?.text ?? '';
  const products = live(k?.products);
  const steps = live(k?.steps).slice().sort((a, b) => a.order - b.order);
  const gaps = [!where && 'where it is', !what && 'what the business is', !products.length && 'what it makes', !steps.length && 'how the product is made, in their order'].filter((x): x is string => !!x);
  /* a site on the visit is not, by itself, a reason to speak — an old factory with nothing kept stays quiet */
  if (!hasKept(k) && !o.ask) return '';
  const lines = [`What is known of ${client} (confirmed by the person; use it; never another customer’s; a step that is not listed was not told):`];
  lines.push(where ? `  Where: ${where}` : '  Where: not said');
  lines.push(what ? `  What it is: ${what}` : '  What it is: not said');
  lines.push(products.length ? `  Products: ${products.map(p => p.text).join(', ')}` : '  Products: not said');
  lines.push(steps.length ? `  Process: ${steps.map(s => `${s.order}. ${s.text}${s.product ? ` (${s.product})` : ''}`).join('; ')}` : '  Process: not said');
  if (o.ask && gaps.length) lines.push(`Still to ask, one at a time, the first only: ${gaps[0]}.`);
  return lines.join('\n');
}
