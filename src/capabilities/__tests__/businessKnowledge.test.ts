/* WHAT A BUSINESS IS (5 December 2026). Kept only on the person's yes, on that customer's story, struck never deleted.
 * A customer with no line can be kept. Another customer in hand is refused. An old factory with nothing kept is left quiet.
 * The same words again change nothing. A corrected process strikes the earlier steps and keeps them. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { CapCtx } from '../types';
import { applyBusiness, businessSaid } from '../../lib/businessKnowledge';
import { focusText } from '../../colleague/conversation';
import { JOB_WRITE_ALWAYS_ASK, jobWriteMayAuto, jobWriteMayBatch } from '../../colleague/jobWrites';
import { COLLEAGUE_SYSTEM } from '../../tools/colleague/colleagueAssist';
import type { ColleagueJob } from '../types';

vi.setConfig({ testTimeout: 30_000 });
const store = new Map<string, string>();
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.resetModules();
});

const call = (name: string, input: unknown) => ({ id: `c-${name}`, name, input });
const openJob = (): ColleagueJob => ({ goal: 'Learn the bakery', startedAt: 1, steps: [{ what: 'Ask', status: 'doing' }] });

async function seed() {
  const db = await import('../../db');
  const reg = await import('../registry');
  const lines = await import('../../lib/lines');
  const customers = await import('../../lib/customers');
  const ac = await import('../../lib/activeClient');
  const biz = await import('../businessKnowledge');
  const acme = await lines.addLineToFactory('Line 4');
  await db.updateWorkspace({ ...acme, clientName: 'Acme Foods' });
  const brook = await lines.addLineToFactory('Line 7');
  await db.updateWorkspace({ ...brook, clientName: 'Brook Dairy' });
  await customers.addCustomer('North Bakery', 'Leeds');
  const ctx = (o: Partial<CapCtx> = {}): CapCtx => ({ now: 1_700_000_000_000, me: 'Rowland', ...o });
  return { db, reg, customers, ac, biz, acme, brook, ctx };
}

describe('the record itself', () => {
  it('strikes a changed where, ignores the same words, and a correction keeps the earlier steps', () => {
    let n = 0;
    const id = () => `k${n += 1}`;
    const first = applyBusiness(undefined, { where: 'Leeds', what: 'A bakery', products: ['loaves'], steps: ['Mix', 'Bake', 'Pack'], product: 'loaves' }, 10, id);
    const same = applyBusiness(first.knowledge, { where: 'Leeds', steps: ['Mix', 'Bake', 'Pack'], product: 'loaves', replaceProcess: true }, 11, id);
    expect(same.changes).toEqual([]);
    const corrected = applyBusiness(first.knowledge, { steps: ['Mix', 'Prove', 'Bake'], product: 'loaves', replaceProcess: true }, 12, id);
    expect(corrected.changes[0]).toBe('The earlier process is kept and struck');
    expect(corrected.knowledge.steps.filter(s => s.struck).map(s => s.text)).toEqual(['Mix', 'Bake', 'Pack']);
    expect(corrected.knowledge.steps.filter(s => !s.struck).map(s => s.text)).toEqual(['Mix', 'Prove', 'Bake']);
    const moved = applyBusiness(first.knowledge, { where: 'York' }, 13, id);
    expect(moved.knowledge.where?.filter(w => w.struck).map(w => w.text)).toEqual(['Leeds']);
    expect(moved.knowledge.where?.filter(w => !w.struck).map(w => w.text)).toEqual(['York']);
    const bare = applyBusiness(first.knowledge, { replaceProcess: true }, 14, id);
    expect(bare.knowledge.steps.filter(s => s.struck)).toEqual([]);
    expect(bare.changes).toEqual([]);
  });

  it('names only the first gap, and stays quiet when nothing is kept and nobody is asking', () => {
    expect(businessSaid('Acme Foods', undefined, { site: 'Hull' })).toBe('');
    const asked = businessSaid('North Bakery', undefined, { ask: true });
    expect(asked).toMatch(/Still to ask, one at a time, the first only: where it is\./);
    expect(asked).not.toMatch(/Still to ask[\s\S]*what the business is/);
    const where = applyBusiness(undefined, { where: 'Leeds', what: 'A bakery', products: ['loaves'] }, 10, () => 'k');
    const next = businessSaid('North Bakery', where.knowledge, { ask: true });
    expect(next).toMatch(/Still to ask, one at a time, the first only: how the product is made, in their order\./);
    expect(next).not.toMatch(/Still to ask[\s\S]*where it is/);
  });

  it('is told on the turn, and the card is never covered by a job yes', () => {
    expect(focusText([], { works: 'What is known of North Bakery (confirmed by the person)' })).toContain('What is known of North Bakery (confirmed by the person)');
    expect(JOB_WRITE_ALWAYS_ASK.has('keep_business')).toBe(true);
    expect(jobWriteMayBatch(openJob(), 'keep_business')).toBe(false);
    expect(jobWriteMayAuto({ ...openJob(), writesApproved: true }, 'keep_business')).toBe(false);
    expect(COLLEAGUE_SYSTEM).toMatch(/keep_business with only the words they said/);
    expect(COLLEAGUE_SYSTEM).toMatch(/A process step is not a place and not a line/);
    expect(COLLEAGUE_SYSTEM).toMatch(/start_project still needs a real line that exists/);
  });
});

describe('keep_business', () => {
  it('waits for the yes, then keeps it on the new customer — never on another', async () => {
    const { db, reg, ctx } = await seed();
    expect(reg.capabilityByName('keep_business')?.validate({})?.ok).toBe(false);
    expect(reg.capabilityByName('keep_business')?.validate({ replaceProcess: true })?.ok).toBe(false);
    expect(reg.capabilityByName('keep_business')?.validate({ steps: Array.from({ length: 25 }, (_, i) => `Step ${i + 1}`) })?.ok).toBe(false);
    expect((await reg.runCall(ctx(), call('keep_business', { what: 'A bakery', products: ['loaves'] }), { confirmed: false })).ok).toBe(false);
    const prev = await reg.capabilityByName('keep_business')?.preview?.(ctx(), { what: 'A bakery', products: ['loaves'] });
    expect(prev).toMatch(/Keep for North Bakery/);
    expect(prev).toMatch(/A bakery/);
    expect(prev).toMatch(/loaves/);
    const r = await reg.runCall(ctx(), call('keep_business', { what: 'A bakery', products: ['loaves'], steps: ['Mix', 'Bake'], product: 'loaves' }), { confirmed: true });
    expect(r.ok && r.says).toMatch(/Kept for North Bakery/);
    const again = await reg.runCall(ctx(), call('keep_business', { what: 'A bakery' }), { confirmed: true });
    expect(again.ok && again.says).toMatch(/already has those words/);
    const studies = await db.listAllStudies();
    const north = studies.find(s => s.tool === 'story' && /north bakery/i.test(s.agreed?.story?.client ?? ''));
    expect(north?.facts.chapters).toEqual([]);
    expect(north?.facts.business?.products.filter(p => !p.struck).map(p => p.text)).toEqual(['loaves']);
    expect(north?.facts.business?.steps.filter(s => !s.struck).map(s => s.text)).toEqual(['Mix', 'Bake']);
    expect(studies.some(s => /brook/i.test(s.agreed?.story?.client ?? '') && JSON.stringify(s.facts.business ?? {}).includes('loaves'))).toBe(false);
    const other = await reg.runCall(ctx(), call('keep_business', { client: 'Brook Dairy', what: 'A dairy' }), { confirmed: true });
    expect(other.ok).toBe(false);
    expect(!other.ok && other.why).toMatch(/Switch to Brook Dairy/);
    const read = await reg.runCall(ctx(), call('business_knowledge', {}), { confirmed: true });
    expect(read.ok && read.says).toMatch(/loaves/);
    expect(read.ok && read.data && (read.data as { lines: number }).lines).toBe(0);
  });

  it('a corrected process keeps the earlier steps, and the same steps again change nothing', async () => {
    const { db, reg, ctx } = await seed();
    await reg.runCall(ctx(), call('keep_business', { steps: ['Mix', 'Bake', 'Pack'], product: 'loaves' }), { confirmed: true });
    const same = await reg.runCall(ctx(), call('keep_business', { steps: ['Mix', 'Bake', 'Pack'], product: 'loaves', replaceProcess: true }), { confirmed: true });
    expect(same.ok && same.says).toMatch(/already has those words/);
    const next = await reg.runCall(ctx(), call('keep_business', { steps: ['Mix', 'Prove', 'Bake'], product: 'loaves', replaceProcess: true }), { confirmed: true });
    expect(next.ok && next.says).toMatch(/The earlier process is kept and struck/);
    const studies = await db.listAllStudies();
    const north = studies.find(s => s.tool === 'story' && /north bakery/i.test(s.agreed?.story?.client ?? ''));
    expect(north?.facts.business?.steps.filter(s => s.struck).map(s => s.text)).toEqual(['Mix', 'Bake', 'Pack']);
    expect(north?.facts.business?.steps.filter(s => !s.struck).map(s => s.text)).toEqual(['Mix', 'Prove', 'Bake']);
  });

  it('refuses an unknown name, an archived customer, and a keep with nobody in hand', async () => {
    const { reg, customers, ac, ctx } = await seed();
    const unknown = await reg.runCall(ctx(), call('keep_business', { client: 'Nobody Ltd', what: 'A mill' }), { confirmed: true });
    expect(unknown.ok).toBe(false);
    expect(!unknown.ok && unknown.why).toMatch(/Add them from the customer menu/);
    await customers.archiveCustomer('North Bakery');
    const gone = await reg.runCall(ctx(), call('keep_business', { client: 'North Bakery', what: 'A bakery' }), { confirmed: true });
    expect(gone.ok).toBe(false);
    expect(!gone.ok && gone.why).toMatch(/archived/);
    ac.setActiveClient('');
    const none = await reg.runCall(ctx(), call('keep_business', { what: 'A mill' }), { confirmed: true });
    expect(none.ok).toBe(false);
    expect(!none.ok && none.why).toBe('Which customer is this for?');
  });

  it('leaves an old factory quiet, asks a new one the first gap, and can anchor a line that has no story yet', async () => {
    const { db, reg, ac, biz, ctx } = await seed();
    expect(await biz.businessFocus('Acme Foods', false)).toBe('');
    expect(await biz.businessFocus('Acme Foods', true)).toBe('');
    expect(await biz.businessFocus('North Bakery', false)).toBe('');
    const gap = await biz.businessFocus('North Bakery', true);
    expect(gap).toMatch(/Where: Leeds/);
    expect(gap).toMatch(/Still to ask, one at a time, the first only: what the business is/);
    ac.setActiveClient('Acme Foods');
    const kept = await reg.runCall(ctx(), call('keep_business', { where: 'Hull' }), { confirmed: true });
    expect(kept.ok && kept.says).toMatch(/Kept for Acme Foods/);
    const studies = await db.listAllStudies();
    const acme = studies.find(s => s.tool === 'story' && /acme foods/i.test(s.agreed?.story?.client ?? ''));
    expect(acme?.facts.business?.where?.some(w => w.text === 'Hull' && !w.struck)).toBe(true);
    const shown = await biz.businessFocus('Acme Foods', false);
    expect(shown).toMatch(/Hull/);
    expect(shown).not.toMatch(/Still to ask/);
    ac.setActiveClient('Brook Dairy');
    const north = await reg.runCall(ctx(), call('business_knowledge', { client: 'North Bakery' }), { confirmed: true });
    expect(north.ok).toBe(false);
    expect(!north.ok && north.why).toMatch(/Switch to North Bakery/);
    const brook = await reg.runCall(ctx(), call('business_knowledge', {}), { confirmed: true });
    expect(brook.ok && brook.says).toMatch(/Nothing is kept yet of how Brook Dairy works/);
  });
});
