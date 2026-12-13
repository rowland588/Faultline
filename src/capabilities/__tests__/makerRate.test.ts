/* The maker store and the confirm. Nothing is written as the line's rate until Yes. */
import { describe, expect, it, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { CapCtx } from '../types';
import { MAKER_RATE_LABEL } from '../../lib/makerRate';
import { JOB_WRITE_ALWAYS_ASK } from '../../colleague/jobWrites';

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
});

const ctx = (o: Partial<CapCtx> = {}): CapCtx => ({ now: Date.parse('2026-12-06T12:00:00Z'), ...o });
const call = (name: string, input: unknown) => ({ id: `c-${name}`, name, input });

const figure = {
  maker: 'Ilapak', model: 'Delta 200', ratedSpeed: 7200, unit: 'units/hr',
  sourceUrl: 'https://maker.example/delta-200', pageTitle: 'Delta 200 specifications', foundOn: '2026-12-06',
};

async function seed() {
  const db = await import('../../db');
  const reg = await import('../registry');
  const lines = await import('../../lib/lines');
  const flow = await import('../../colleague/makerRateFlow');
  const line = await lines.addLineToFactory('Line 2');
  await db.putAsset({ id: 'bagger', projectId: '', workspaceId: line.id, name: 'Wrapper', oem: 'Ilapak', model: 'Delta 200', state: 'running', sort: 0, updatedAt: 1 });
  return { db, reg, flow, line, lines };
}

describe('save_maker_rate', () => {
  it('stores the page’s number only after confirm, and does not write the line', async () => {
    const { db, reg, line } = await seed();
    expect(JOB_WRITE_ALWAYS_ASK.has('save_maker_rate')).toBe(true);
    expect((await reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: false })).ok).toBe(false);
    expect(await db.listMakerRates()).toEqual([]);
    const saved = await reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: true });
    expect(saved.ok).toBe(true);
    const rows = await db.listMakerRates();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ratedSpeed: 7200, unit: 'units/hr', packsPerMin: 120, confirmed: true, sourceUrl: figure.sourceUrl, appliedLineIds: [] });
    expect((await db.getWorkspace(line.id))?.packsPerMin).toBeUndefined();
  });

  it('refuses a speed that is not a number on the page', async () => {
    const { reg } = await seed();
    expect(reg.capabilityByName('save_maker_rate')?.validate({ ...figure, ratedSpeed: 0 })?.ok).toBe(false);
  });
});

describe('the loss-report card', () => {
  it('appears when a matching record exists and the file and the line have no rate, and Yes is the only write', async () => {
    const { db, reg, flow, line } = await seed();
    await reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: true });
    const input = { fileName: 'week.csv', sheets: [{ name: 'Output', columns: [{ name: 'Shift length' }, { name: 'Good' }], rows: [[480, 4000]] }] };
    const ask = await flow.makerAskFor(input, line.id, 'file-1');
    expect(ask?.pageTitle).toBe('Delta 200 specifications');
    expect(ask?.packsPerMin).toBe(120);
    expect(ask?.effect).toContain(MAKER_RATE_LABEL);
    expect((await db.getWorkspace(line.id))?.packsPerMin).toBeUndefined();

    const preview = await reg.capabilityByName('apply_maker_rate')?.preview?.(ctx(), { lineId: line.id, recordId: (await db.listMakerRates())[0].id });
    expect(preview).toContain(MAKER_RATE_LABEL);
    expect((await reg.runCall(ctx(), call('apply_maker_rate', { lineId: line.id, recordId: (await db.listMakerRates())[0].id }), { confirmed: false })).ok).toBe(false);
    expect((await db.getWorkspace(line.id))?.packsPerMin).toBeUndefined();

    const applied = await reg.runCall(ctx(), call('apply_maker_rate', { lineId: line.id, recordId: (await db.listMakerRates())[0].id }), { confirmed: true });
    expect(applied.ok).toBe(true);
    const ws = await db.getWorkspace(line.id);
    expect(ws?.packsPerMin).toBe(120);
    expect(ws?.known?.packsPerMin?.source?.quote).toContain(MAKER_RATE_LABEL);
    expect(ws?.lossEngineEconomics?.packsPerMinSource).toBe('maker');
    const kept = await db.listMakerRates();
    expect(kept[0].appliedLineIds).toEqual([line.id]);
    expect(kept[0].confirmed).toBe(true);

    const again = await flow.makerAskFor({ ...input, line: { packsPerMin: ws?.packsPerMin } }, line.id, 'file-1');
    expect(again).toBeUndefined();
  });

  it('does not offer the card when the file has a rate column or Line economics already has a rate', async () => {
    const { reg, flow, line } = await seed();
    await reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: true });
    const rated = { fileName: 'week.csv', sheets: [{ name: 'Output', columns: [{ name: 'Shift length' }, { name: 'Good' }, { name: 'Ideal rate' }], rows: [[480, 4000, 8]] }] };
    expect(await flow.makerAskFor(rated, line.id, 'file-1')).toBeUndefined();
    const economics = { fileName: 'week.csv', sheets: [{ name: 'Output', columns: [{ name: 'Shift length' }, { name: 'Good' }], rows: [[480, 4000]] }], line: { packsPerMin: 12 } };
    expect(await flow.makerAskFor(economics, line.id, 'file-1')).toBeUndefined();
  });

  it('No on the card writes nothing', async () => {
    const { db, reg, flow, line } = await seed();
    await reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: true });
    const studyId = 'chat-1';
    const talk = await import('../../colleague/conversation');
    await db.putStudy(talk.newConversation({ id: studyId, at: 1, name: 'Week' }));
    const input = { fileName: 'week.csv', sheets: [{ name: 'Output', columns: [{ name: 'Good' }, { name: 'Shift length' }], rows: [[4000, 480]] }] };
    const ask = await flow.makerAskFor(input, line.id, 'missing-file');
    expect(ask).toBeTruthy();
    await db.patchStudy(studyId, cur => ({ facts: { ...cur.facts, turns: [{ id: 't1', at: 1, kind: 'reply', who: 'The app', text: 'report', workbookReceipt: true, makerRateAsk: ask }] } }));
    expect(await flow.answerMakerRate({ ...ctx(), conversationId: studyId }, 't1', false)).toBe(true);
    expect((await db.getWorkspace(line.id))?.packsPerMin).toBeUndefined();
    const after = talk.turnsOfConversation(talk.factsOfConversation((await db.getStudy(studyId))!));
    expect(after.find(t => t.id === 't1')?.makerRateAsk?.answer).toBe('no');
  });

  it('says so when the unit does not convert, and does not offer a write', async () => {
    const { reg, line } = await seed();
    const preview = await reg.capabilityByName('apply_maker_rate')?.preview?.(ctx(), {
      lineId: line.id, maker: 'Ilapak', model: 'Delta 200', ratedSpeed: 40, unit: 'cycles/min',
      sourceUrl: 'https://maker.example/delta-200', pageTitle: 'Delta 200 specifications', foundOn: '2026-12-06',
    });
    expect(preview).toContain('does not convert to packs a minute');
    expect(preview).not.toContain('Yes writes this');
  });

  it('re-runs the report with the customer and the column the person confirmed', async () => {
    const { db, reg, flow, line } = await seed();
    await reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: true });
    const client = await import('../../lib/workbook/client');
    client.setWorkbookBackend({
      read: async () => { throw new Error('not used'); },
      stop() {},
      profile: async () => ({ name: 'week.csv', sheets: [] }) as never,
      recordedDays: async () => { throw new Error('not used'); },
      query: async () => { throw new Error('not used'); },
      rows: async () => { throw new Error('not used'); },
      grid: async () => ({ sheet: 'Output', matched: 0, capped: false, columns: [], rows: [] }),
      amend: async () => { throw new Error('not used'); },
    });
    const attach = await import('../../colleague/immediateAttach');
    const spy = vi.spyOn(attach, 'immediateFromWorkbook').mockResolvedValue({
      text: 'Read again with the confirmed columns.',
      suggestions: [], analysable: true, input: { fileName: 'week.csv', sheets: [] },
    });
    const input = {
      fileName: 'week.csv',
      sheets: [{ name: 'Output', columns: [{ name: 'Shift length' }, { name: 'Good' }], rows: [[480, 4000]] }],
      force: { role: 'downtime', column: 'DT mins', sheet: 'Output' },
    };
    const ask = await flow.makerAskFor(input, line.id, 'file-1', undefined, { customer: 'Acme' });
    expect(ask?.customer).toBe('Acme');
    expect(ask?.force).toEqual({ role: 'downtime', column: 'DT mins', sheet: 'Output' });
    const studyId = 'chat-rerun';
    const talk = await import('../../colleague/conversation');
    await db.putStudy(talk.newConversation({ id: studyId, at: 1, name: 'Week' }));
    await db.patchStudy(studyId, cur => ({ facts: { ...cur.facts, turns: [{ id: 't1', at: 1, kind: 'reply', who: 'The app', text: 'report', workbookReceipt: true, makerRateAsk: ask }] } }));
    expect(await flow.answerMakerRate({ ...ctx(), conversationId: studyId }, 't1', true)).toBe(true);
    expect(spy).toHaveBeenCalledWith('file-1', expect.anything(), expect.objectContaining({
      customer: 'Acme',
      force: { role: 'downtime', column: 'DT mins', sheet: 'Output' },
    }));
    const after = talk.turnsOfConversation(talk.factsOfConversation((await db.getStudy(studyId))!));
    expect(after.some(t => t.text?.includes('Read again with the confirmed columns.'))).toBe(true);
    spy.mockRestore();
    client.setWorkbookBackend(null);
  });
});

describe('a file dropped with no line', () => {
  const input = { fileName: 'week.csv', sheets: [{ name: 'Output', columns: [{ name: 'Shift length' }, { name: 'Good' }], rows: [[480, 4000]] }] };

  async function twoLines() {
    const seeded = await seed();
    const other = await seeded.lines.addLineToFactory('Line 4');
    await seeded.db.putAsset({ id: 'mini', projectId: '', workspaceId: other.id, name: 'Bagger', oem: 'Ishida', model: 'Mini', state: 'running', sort: 0, updatedAt: 1 });
    await seeded.reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: true });
    await seeded.reg.runCall(ctx(), call('save_maker_rate', { ...figure, maker: 'Ishida', model: 'Mini', ratedSpeed: 40, unit: 'bags/min', sourceUrl: 'https://maker.example/mini', pageTitle: 'Mini specifications' }), { confirmed: true });
    return { ...seeded, other };
  }

  it('offers the rate for the line the file names, and writes only on Yes', async () => {
    const { db, flow, line, other } = await twoLines();
    const named = {
      fileName: 'week.csv',
      sheets: [{ name: 'Output', columns: [{ name: 'Line' }, { name: 'Shift length' }, { name: 'Good' }], rows: [['Line 4', 480, 4000]] }],
    };
    expect(flow.lineNamesIn(named)).toEqual(['Line 4']);
    const ask = await flow.makerAskFor(named, undefined, 'file-1');
    expect(ask?.lineId).toBe(other.id);
    expect(ask?.effect).toContain('Offered for Line 4');
    expect(ask?.packsPerMin).toBe(40);
    expect((await db.getWorkspace(other.id))?.packsPerMin).toBeUndefined();
    expect((await db.getWorkspace(line.id))?.packsPerMin).toBeUndefined();
  });

  it('asks which line when several match, and Yes alone writes nothing', async () => {
    const { db, flow, line, other } = await twoLines();
    const ask = await flow.makerAskFor(input, undefined, 'file-1');
    expect(ask?.lineId).toBeUndefined();
    expect(ask?.lineChoices?.map(c => c.name)).toEqual(['Line 2', 'Line 4']);
    expect(ask?.effect).toContain('Which line should this apply to?');
    const studyId = 'chat-which';
    const talk = await import('../../colleague/conversation');
    await db.putStudy(talk.newConversation({ id: studyId, at: 1, name: 'Week' }));
    await db.patchStudy(studyId, cur => ({ facts: { ...cur.facts, turns: [{ id: 't1', at: 1, kind: 'reply', who: 'The app', text: 'report', workbookReceipt: true, makerRateAsk: ask }] } }));
    const c = { ...ctx(), conversationId: studyId };
    expect(await flow.answerMakerRate(c, 't1', true)).toBe(true);
    expect((await db.getWorkspace(line.id))?.packsPerMin).toBeUndefined();
    expect((await db.getWorkspace(other.id))?.packsPerMin).toBeUndefined();
    expect(await flow.speakMakerRate(c, 'Line 4')).toBe(true);
    expect((await db.getWorkspace(other.id))?.packsPerMin).toBeUndefined();
    const open = talk.turnsOfConversation(talk.factsOfConversation((await db.getStudy(studyId))!)).find(t => t.id === 't1');
    expect(open?.makerRateAsk?.lineId).toBe(other.id);
    expect(open?.makerRateAsk?.answer).toBeUndefined();
    expect(open?.makerRateAsk?.packsPerMin).toBe(40);
    expect(await flow.answerMakerRate(c, 't1', true)).toBe(true);
    expect((await db.getWorkspace(other.id))?.packsPerMin).toBe(40);
    expect((await db.getWorkspace(line.id))?.packsPerMin).toBeUndefined();
  });

  it('does not offer a line of another customer', async () => {
    const { db, flow, lines, reg } = await seed();
    const brook = await lines.addLineToFactory('Brook line', undefined, undefined, { clientName: 'Brook' });
    const acme = await lines.addLineToFactory('Acme line', undefined, undefined, { clientName: 'Acme' });
    await db.putAsset({ id: 'brook-m', projectId: '', workspaceId: brook.id, name: 'Wrapper', oem: 'Ilapak', model: 'Delta 200', state: 'running', sort: 0, updatedAt: 1 });
    await db.putAsset({ id: 'acme-m', projectId: '', workspaceId: acme.id, name: 'Wrapper', oem: 'Ilapak', model: 'Delta 200', state: 'running', sort: 0, updatedAt: 1 });
    await reg.runCall(ctx(), call('save_maker_rate', figure), { confirmed: true });
    const ask = await flow.makerAskFor(input, undefined, 'file-1', undefined, { customer: 'Brook' });
    expect(ask?.lineId).toBe(brook.id);
    expect(ask?.effect).toContain('Offered for Brook line');
    expect(await flow.makerAskFor(input, undefined, 'file-1', undefined, { customer: 'Nobody' })).toBeUndefined();
  });
});
